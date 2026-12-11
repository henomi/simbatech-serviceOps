package repository

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
)

// AuthRepository defines persistence operations for companies, users, sessions, and password resets.
type AuthRepository interface {
	RegisterCompanyAndAdmin(ctx context.Context, company domain.Company, admin domain.User) error
	GetUserByEmail(ctx context.Context, email string) (domain.User, error)
	GetUserWithCompanyByID(ctx context.Context, userID uuid.UUID) (domain.User, domain.Company, error)
	UpdateUserPassword(ctx context.Context, userID uuid.UUID, newPasswordHash string, updatedAt time.Time) error
	CreateUser(ctx context.Context, user domain.User) error
	ListUsers(ctx context.Context, filter domain.UserFilter) ([]domain.User, int, error)
	GetUserByID(ctx context.Context, userID uuid.UUID) (domain.User, error)
	UpdateUser(ctx context.Context, user domain.User) (domain.User, error)
	DeactivateUser(ctx context.Context, userID uuid.UUID, updatedAt time.Time) (domain.User, error)
	UpdateUserRole(ctx context.Context, userID uuid.UUID, role string, updatedAt time.Time) (domain.User, error)
	UpdateUserStatus(ctx context.Context, userID uuid.UUID, isActive bool, updatedAt time.Time) (domain.User, error)

	CreateRefreshToken(ctx context.Context, token domain.RefreshToken) error
	GetRefreshTokenByHash(ctx context.Context, tokenHash string) (domain.RefreshToken, error)
	RotateRefreshToken(ctx context.Context, oldTokenID uuid.UUID, newToken domain.RefreshToken, now time.Time) error
	RevokeRefreshTokenByHash(ctx context.Context, tokenHash string, now time.Time) error
	RevokeAllUserRefreshTokens(ctx context.Context, userID uuid.UUID, now time.Time) error

	ReplacePasswordResetToken(ctx context.Context, token domain.PasswordResetToken, now time.Time) error
	ConsumePasswordResetTokenAndUpdatePassword(ctx context.Context, tokenHash string, newPasswordHash string, now time.Time) (uuid.UUID, error)
}
