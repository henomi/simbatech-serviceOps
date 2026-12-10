package memory

import (
	"context"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
)

// AuthMemoryRepository is an in-memory repository implementing both AuthRepository and TenantRepository.
type AuthMemoryRepository struct {
	mu          sync.RWMutex
	companies   map[uuid.UUID]domain.Company
	slugIndex   map[string]uuid.UUID
	settings    map[uuid.UUID]domain.TenantSettings
	users       map[uuid.UUID]domain.User
	emailIndex  map[string]uuid.UUID
	refresh     map[string]domain.RefreshToken
	refreshByID map[uuid.UUID]string
	resets      map[string]domain.PasswordResetToken
}

func NewAuthMemoryRepository() *AuthMemoryRepository {
	return &AuthMemoryRepository{
		companies:   make(map[uuid.UUID]domain.Company),
		slugIndex:   make(map[string]uuid.UUID),
		settings:    make(map[uuid.UUID]domain.TenantSettings),
		users:       make(map[uuid.UUID]domain.User),
		emailIndex:  make(map[string]uuid.UUID),
		refresh:     make(map[string]domain.RefreshToken),
		refreshByID: make(map[uuid.UUID]string),
		resets:      make(map[string]domain.PasswordResetToken),
	}
}

func (r *AuthMemoryRepository) RegisterCompanyAndAdmin(_ context.Context, company domain.Company, admin domain.User) error {
	r.mu.Lock()
	defer r.mu.Unlock()

	if _, exists := r.slugIndex[company.Slug]; exists {
		return domain.ErrCompanySlugExists
	}
	if _, exists := r.emailIndex[admin.Email]; exists {
		return domain.ErrEmailAlreadyExists
	}

	if company.Branches == nil {
		company.Branches = []string{}
	}
	r.companies[company.ID] = company
	r.slugIndex[company.Slug] = company.ID
	r.settings[company.ID] = domain.DefaultTenantSettings(company, company.CreatedAt)
	r.users[admin.ID] = admin
	r.emailIndex[admin.Email] = admin.ID
	return nil
}

func (r *AuthMemoryRepository) GetUserByEmail(_ context.Context, email string) (domain.User, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()

	id, ok := r.emailIndex[email]
	if !ok {
		return domain.User{}, domain.ErrUserNotFound
	}
	return r.users[id], nil
}

func (r *AuthMemoryRepository) GetUserWithCompanyByID(_ context.Context, userID uuid.UUID) (domain.User, domain.Company, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()

	u, ok := r.users[userID]
	if !ok {
		return domain.User{}, domain.Company{}, domain.ErrUserNotFound
	}
	c, ok := r.companies[u.CompanyID]
	if !ok {
		return domain.User{}, domain.Company{}, domain.ErrUserNotFound
	}
	c.SeatsUsed = r.countActiveSeatsLocked(c.ID)
	return u, c, nil
}

func (r *AuthMemoryRepository) UpdateUserPassword(_ context.Context, userID uuid.UUID, newPasswordHash string, updatedAt time.Time) error {
	r.mu.Lock()
	defer r.mu.Unlock()

	u, ok := r.users[userID]
	if !ok {
		return domain.ErrUserNotFound
	}
	u.PasswordHash = newPasswordHash
	u.UpdatedAt = updatedAt
	r.users[userID] = u
	return nil
}

func (r *AuthMemoryRepository) CreateRefreshToken(_ context.Context, token domain.RefreshToken) error {
	r.mu.Lock()
	defer r.mu.Unlock()

	r.refresh[token.TokenHash] = token
	r.refreshByID[token.ID] = token.TokenHash
	return nil
}

func (r *AuthMemoryRepository) GetRefreshTokenByHash(_ context.Context, tokenHash string) (domain.RefreshToken, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()

	rt, ok := r.refresh[tokenHash]
	if !ok {
		return domain.RefreshToken{}, domain.ErrInvalidRefreshToken
	}
	return rt, nil
}

func (r *AuthMemoryRepository) RotateRefreshToken(_ context.Context, oldTokenID uuid.UUID, newToken domain.RefreshToken, now time.Time) error {
	r.mu.Lock()
	defer r.mu.Unlock()

	oldHash, ok := r.refreshByID[oldTokenID]
	if !ok {
		return domain.ErrInvalidRefreshToken
	}
	oldToken := r.refresh[oldHash]
	if oldToken.RevokedAt != nil {
		return domain.ErrRefreshTokenReused
	}

	revokedAt := now
	replacedBy := newToken.ID
	oldToken.RevokedAt = &revokedAt
	oldToken.ReplacedByID = &replacedBy
	r.refresh[oldHash] = oldToken

	r.refresh[newToken.TokenHash] = newToken
	r.refreshByID[newToken.ID] = newToken.TokenHash
	return nil
}

func (r *AuthMemoryRepository) RevokeRefreshTokenByHash(_ context.Context, tokenHash string, now time.Time) error {
	r.mu.Lock()
	defer r.mu.Unlock()

	rt, ok := r.refresh[tokenHash]
	if !ok || rt.RevokedAt != nil {
		return nil
	}
	revokedAt := now
	rt.RevokedAt = &revokedAt
	r.refresh[tokenHash] = rt
	return nil
}

func (r *AuthMemoryRepository) RevokeAllUserRefreshTokens(_ context.Context, userID uuid.UUID, now time.Time) error {
	r.mu.Lock()
	defer r.mu.Unlock()

	for hash, rt := range r.refresh {
		if rt.UserID == userID && rt.RevokedAt == nil {
			revokedAt := now
			rt.RevokedAt = &revokedAt
			r.refresh[hash] = rt
		}
	}
	return nil
}

func (r *AuthMemoryRepository) ReplacePasswordResetToken(_ context.Context, token domain.PasswordResetToken, now time.Time) error {
	r.mu.Lock()
	defer r.mu.Unlock()

	for hash, existing := range r.resets {
		if existing.UserID == token.UserID && existing.UsedAt == nil {
			usedAt := now
			existing.UsedAt = &usedAt
			r.resets[hash] = existing
		}
	}
	r.resets[token.TokenHash] = token
	return nil
}

func (r *AuthMemoryRepository) ConsumePasswordResetTokenAndUpdatePassword(_ context.Context, tokenHash string, newPasswordHash string, now time.Time) (uuid.UUID, error) {
	r.mu.Lock()
	defer r.mu.Unlock()

	rt, ok := r.resets[tokenHash]
	if !ok || rt.UsedAt != nil || !rt.ExpiresAt.After(now) {
		return uuid.Nil, domain.ErrInvalidResetToken
	}

	u, ok := r.users[rt.UserID]
	if !ok {
		return uuid.Nil, domain.ErrInvalidResetToken
	}

	usedAt := now
	rt.UsedAt = &usedAt
	r.resets[tokenHash] = rt

	u.PasswordHash = newPasswordHash
	u.UpdatedAt = now
	r.users[u.ID] = u

	for hash, tok := range r.refresh {
		if tok.UserID == u.ID && tok.RevokedAt == nil {
			revokedAt := now
			tok.RevokedAt = &revokedAt
			r.refresh[hash] = tok
		}
	}

	return u.ID, nil
}
