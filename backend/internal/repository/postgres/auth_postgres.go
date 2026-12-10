package postgres

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

type AuthPostgresRepository struct {
	pool *pgxpool.Pool
}

func NewAuthPostgresRepository(pool *pgxpool.Pool) *AuthPostgresRepository {
	return &AuthPostgresRepository{pool: pool}
}

func (r *AuthPostgresRepository) RegisterCompanyAndAdmin(ctx context.Context, company domain.Company, admin domain.User) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin register tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	const insertCompany = `
		INSERT INTO companies (id, name, slug, created_at, updated_at)
		VALUES ($1, $2, $3, $4, $5)`
	if _, err := tx.Exec(ctx, insertCompany, company.ID, company.Name, company.Slug, company.CreatedAt, company.UpdatedAt); err != nil {
		return mapUniqueViolation(err)
	}

	const insertUser = `
		INSERT INTO users (id, company_id, email, password_hash, first_name, last_name, role, is_active, created_at, updated_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`
	if _, err := tx.Exec(
		ctx,
		insertUser,
		admin.ID,
		admin.CompanyID,
		admin.Email,
		admin.PasswordHash,
		admin.FirstName,
		admin.LastName,
		admin.Role,
		admin.IsActive,
		admin.CreatedAt,
		admin.UpdatedAt,
	); err != nil {
		return mapUniqueViolation(err)
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit register tx: %w", err)
	}
	return nil
}

func (r *AuthPostgresRepository) GetUserByEmail(ctx context.Context, email string) (domain.User, error) {
	const query = `
		SELECT id, company_id, email, password_hash, first_name, last_name, role, is_active, created_at, updated_at
		FROM users
		WHERE email = $1`
	var u domain.User
	err := r.pool.QueryRow(ctx, query, email).Scan(
		&u.ID, &u.CompanyID, &u.Email, &u.PasswordHash,
		&u.FirstName, &u.LastName, &u.Role, &u.IsActive, &u.CreatedAt, &u.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.User{}, domain.ErrUserNotFound
	}
	if err != nil {
		return domain.User{}, fmt.Errorf("get user by email: %w", err)
	}
	return u, nil
}

func (r *AuthPostgresRepository) GetUserWithCompanyByID(ctx context.Context, userID uuid.UUID) (domain.User, domain.Company, error) {
	const query = `
		SELECT
			u.id, u.company_id, u.email, u.password_hash, u.first_name, u.last_name, u.role, u.is_active, u.created_at, u.updated_at,
			c.id, c.name, c.slug, c.created_at, c.updated_at
		FROM users u
		JOIN companies c ON c.id = u.company_id
		WHERE u.id = $1`
	var u domain.User
	var c domain.Company
	err := r.pool.QueryRow(ctx, query, userID).Scan(
		&u.ID, &u.CompanyID, &u.Email, &u.PasswordHash, &u.FirstName, &u.LastName, &u.Role, &u.IsActive, &u.CreatedAt, &u.UpdatedAt,
		&c.ID, &c.Name, &c.Slug, &c.CreatedAt, &c.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.User{}, domain.Company{}, domain.ErrUserNotFound
	}
	if err != nil {
		return domain.User{}, domain.Company{}, fmt.Errorf("get user with company: %w", err)
	}
	return u, c, nil
}

func (r *AuthPostgresRepository) UpdateUserPassword(ctx context.Context, userID uuid.UUID, newPasswordHash string, updatedAt time.Time) error {
	const query = `UPDATE users SET password_hash = $2, updated_at = $3 WHERE id = $1`
	tag, err := r.pool.Exec(ctx, query, userID, newPasswordHash, updatedAt)
	if err != nil {
		return fmt.Errorf("update user password: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrUserNotFound
	}
	return nil
}

func (r *AuthPostgresRepository) CreateRefreshToken(ctx context.Context, token domain.RefreshToken) error {
	const query = `
		INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at, revoked_at, replaced_by_id, user_agent, ip_address, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`
	_, err := r.pool.Exec(
		ctx,
		query,
		token.ID, token.UserID, token.TokenHash, token.ExpiresAt,
		token.RevokedAt, token.ReplacedByID, token.UserAgent, token.IPAddress, token.CreatedAt,
	)
	if err != nil {
		return fmt.Errorf("create refresh token: %w", err)
	}
	return nil
}

func (r *AuthPostgresRepository) GetRefreshTokenByHash(ctx context.Context, tokenHash string) (domain.RefreshToken, error) {
	const query = `
		SELECT id, user_id, token_hash, expires_at, revoked_at, replaced_by_id, user_agent, ip_address, created_at
		FROM refresh_tokens
		WHERE token_hash = $1`
	var rt domain.RefreshToken
	err := r.pool.QueryRow(ctx, query, tokenHash).Scan(
		&rt.ID, &rt.UserID, &rt.TokenHash, &rt.ExpiresAt,
		&rt.RevokedAt, &rt.ReplacedByID, &rt.UserAgent, &rt.IPAddress, &rt.CreatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.RefreshToken{}, domain.ErrInvalidRefreshToken
	}
	if err != nil {
		return domain.RefreshToken{}, fmt.Errorf("get refresh token: %w", err)
	}
	return rt, nil
}

func (r *AuthPostgresRepository) RotateRefreshToken(ctx context.Context, oldTokenID uuid.UUID, newToken domain.RefreshToken, now time.Time) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin rotate tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	const insertNew = `
		INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at, user_agent, ip_address, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7)`
	if _, err := tx.Exec(
		ctx,
		insertNew,
		newToken.ID, newToken.UserID, newToken.TokenHash, newToken.ExpiresAt,
		newToken.UserAgent, newToken.IPAddress, newToken.CreatedAt,
	); err != nil {
		return fmt.Errorf("insert rotated refresh token: %w", err)
	}

	const revokeOld = `
		UPDATE refresh_tokens
		SET revoked_at = $2, replaced_by_id = $3
		WHERE id = $1 AND revoked_at IS NULL`
	tag, err := tx.Exec(ctx, revokeOld, oldTokenID, now, newToken.ID)
	if err != nil {
		return fmt.Errorf("revoke old refresh token: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrRefreshTokenReused
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit rotate tx: %w", err)
	}
	return nil
}

func (r *AuthPostgresRepository) RevokeRefreshTokenByHash(ctx context.Context, tokenHash string, now time.Time) error {
	const query = `
		UPDATE refresh_tokens
		SET revoked_at = $2
		WHERE token_hash = $1 AND revoked_at IS NULL`
	if _, err := r.pool.Exec(ctx, query, tokenHash, now); err != nil {
		return fmt.Errorf("revoke refresh token: %w", err)
	}
	return nil
}

func (r *AuthPostgresRepository) RevokeAllUserRefreshTokens(ctx context.Context, userID uuid.UUID, now time.Time) error {
	const query = `
		UPDATE refresh_tokens
		SET revoked_at = $2
		WHERE user_id = $1 AND revoked_at IS NULL`
	if _, err := r.pool.Exec(ctx, query, userID, now); err != nil {
		return fmt.Errorf("revoke user refresh tokens: %w", err)
	}
	return nil
}

func (r *AuthPostgresRepository) ReplacePasswordResetToken(ctx context.Context, token domain.PasswordResetToken, now time.Time) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin reset token tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	const invalidatePrior = `
		UPDATE password_reset_tokens
		SET used_at = $2
		WHERE user_id = $1 AND used_at IS NULL`
	if _, err := tx.Exec(ctx, invalidatePrior, token.UserID, now); err != nil {
		return fmt.Errorf("invalidate prior reset tokens: %w", err)
	}

	const insertReset = `
		INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at, created_at)
		VALUES ($1, $2, $3, $4, $5)`
	if _, err := tx.Exec(ctx, insertReset, token.ID, token.UserID, token.TokenHash, token.ExpiresAt, token.CreatedAt); err != nil {
		return fmt.Errorf("insert password reset token: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit reset token tx: %w", err)
	}
	return nil
}

func (r *AuthPostgresRepository) ConsumePasswordResetTokenAndUpdatePassword(ctx context.Context, tokenHash string, newPasswordHash string, now time.Time) (uuid.UUID, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return uuid.Nil, fmt.Errorf("begin consume reset tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	const consumeQuery = `
		UPDATE password_reset_tokens
		SET used_at = $2
		WHERE token_hash = $1 AND used_at IS NULL AND expires_at > $2
		RETURNING user_id`
	var userID uuid.UUID
	err = tx.QueryRow(ctx, consumeQuery, tokenHash, now).Scan(&userID)
	if errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil, domain.ErrInvalidResetToken
	}
	if err != nil {
		return uuid.Nil, fmt.Errorf("consume reset token: %w", err)
	}

	const updatePassword = `UPDATE users SET password_hash = $2, updated_at = $3 WHERE id = $1`
	if _, err := tx.Exec(ctx, updatePassword, userID, newPasswordHash, now); err != nil {
		return uuid.Nil, fmt.Errorf("update password on reset: %w", err)
	}

	const revokeSessions = `UPDATE refresh_tokens SET revoked_at = $2 WHERE user_id = $1 AND revoked_at IS NULL`
	if _, err := tx.Exec(ctx, revokeSessions, userID, now); err != nil {
		return uuid.Nil, fmt.Errorf("revoke sessions on reset: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return uuid.Nil, fmt.Errorf("commit consume reset tx: %w", err)
	}
	return userID, nil
}

func mapUniqueViolation(err error) error {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == "23505" {
		if strings.Contains(pgErr.ConstraintName, "email") {
			return domain.ErrEmailAlreadyExists
		}
		if strings.Contains(pgErr.ConstraintName, "slug") {
			return domain.ErrCompanySlugExists
		}
	}
	return fmt.Errorf("database error: %w", err)
}
