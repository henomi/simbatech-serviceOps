package repository

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
)

// TenantRepository defines persistence operations for companies (tenants) and their settings.
type TenantRepository interface {
	CreateTenant(ctx context.Context, company domain.Company, settings domain.TenantSettings) error
	ListTenants(ctx context.Context, filter domain.TenantFilter) ([]domain.Company, int, error)
	GetTenantByID(ctx context.Context, tenantID uuid.UUID) (domain.Company, error)
	UpdateTenant(ctx context.Context, company domain.Company) (domain.Company, error)
	UpdateTenantStatus(ctx context.Context, tenantID uuid.UUID, status string, updatedAt time.Time) (domain.Company, error)
	GetTenantSettings(ctx context.Context, tenantID uuid.UUID) (domain.TenantSettings, error)
	UpdateTenantSettings(ctx context.Context, settings domain.TenantSettings) (domain.TenantSettings, error)
}
