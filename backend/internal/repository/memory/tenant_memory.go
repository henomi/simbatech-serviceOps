package memory

import (
	"context"
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
)

func (r *AuthMemoryRepository) countActiveSeatsLocked(companyID uuid.UUID) int {
	count := 0
	for _, u := range r.users {
		if u.CompanyID == companyID && u.IsActive {
			count++
		}
	}
	return count
}

func (r *AuthMemoryRepository) CreateTenant(_ context.Context, company domain.Company, settings domain.TenantSettings) error {
	r.mu.Lock()
	defer r.mu.Unlock()

	if _, exists := r.slugIndex[company.Slug]; exists {
		return domain.ErrCompanySlugExists
	}
	if company.Branches == nil {
		company.Branches = []string{}
	}
	r.companies[company.ID] = company
	r.slugIndex[company.Slug] = company.ID
	r.settings[company.ID] = settings
	return nil
}

func (r *AuthMemoryRepository) ListTenants(_ context.Context, filter domain.TenantFilter) ([]domain.Company, int, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()

	search := strings.ToLower(strings.TrimSpace(filter.Search))
	matched := make([]domain.Company, 0, len(r.companies))
	for _, c := range r.companies {
		if filter.Status != "" && c.Status != filter.Status {
			continue
		}
		if search != "" {
			if !strings.Contains(strings.ToLower(c.Name), search) &&
				!strings.Contains(strings.ToLower(c.Slug), search) &&
				!strings.Contains(strings.ToLower(c.City), search) &&
				!strings.Contains(strings.ToLower(c.Domain), search) {
				continue
			}
		}
		c.SeatsUsed = r.countActiveSeatsLocked(c.ID)
		matched = append(matched, c)
	}

	sort.Slice(matched, func(i, j int) bool {
		return matched[i].CreatedAt.After(matched[j].CreatedAt)
	})

	total := len(matched)
	start := filter.Offset
	if start > total {
		start = total
	}
	end := start + filter.Limit
	if end > total {
		end = total
	}
	return matched[start:end], total, nil
}

func (r *AuthMemoryRepository) GetTenantByID(_ context.Context, tenantID uuid.UUID) (domain.Company, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()

	c, ok := r.companies[tenantID]
	if !ok {
		return domain.Company{}, domain.ErrTenantNotFound
	}
	c.SeatsUsed = r.countActiveSeatsLocked(c.ID)
	return c, nil
}

func (r *AuthMemoryRepository) UpdateTenant(_ context.Context, company domain.Company) (domain.Company, error) {
	r.mu.Lock()
	defer r.mu.Unlock()

	existing, ok := r.companies[company.ID]
	if !ok {
		return domain.Company{}, domain.ErrTenantNotFound
	}
	if company.Slug != existing.Slug {
		if ownerID, taken := r.slugIndex[company.Slug]; taken && ownerID != company.ID {
			return domain.Company{}, domain.ErrCompanySlugExists
		}
		delete(r.slugIndex, existing.Slug)
		r.slugIndex[company.Slug] = company.ID
	}
	if company.Branches == nil {
		company.Branches = []string{}
	}
	r.companies[company.ID] = company
	company.SeatsUsed = r.countActiveSeatsLocked(company.ID)
	return company, nil
}

func (r *AuthMemoryRepository) UpdateTenantStatus(_ context.Context, tenantID uuid.UUID, status string, updatedAt time.Time) (domain.Company, error) {
	r.mu.Lock()
	defer r.mu.Unlock()

	c, ok := r.companies[tenantID]
	if !ok {
		return domain.Company{}, domain.ErrTenantNotFound
	}
	c.Status = status
	c.UpdatedAt = updatedAt
	r.companies[tenantID] = c
	c.SeatsUsed = r.countActiveSeatsLocked(c.ID)
	return c, nil
}

func (r *AuthMemoryRepository) GetTenantSettings(_ context.Context, tenantID uuid.UUID) (domain.TenantSettings, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()

	c, ok := r.companies[tenantID]
	if !ok {
		return domain.TenantSettings{}, domain.ErrTenantNotFound
	}
	s, ok := r.settings[tenantID]
	if !ok {
		return domain.DefaultTenantSettings(c, c.UpdatedAt), nil
	}
	s.CompanyName = c.Name
	return s, nil
}

func (r *AuthMemoryRepository) UpdateTenantSettings(_ context.Context, settings domain.TenantSettings) (domain.TenantSettings, error) {
	r.mu.Lock()
	defer r.mu.Unlock()

	c, ok := r.companies[settings.CompanyID]
	if !ok {
		return domain.TenantSettings{}, domain.ErrTenantNotFound
	}
	if settings.CompanyName != "" {
		c.Name = settings.CompanyName
		c.UpdatedAt = settings.UpdatedAt
		r.companies[c.ID] = c
	} else {
		settings.CompanyName = c.Name
	}
	r.settings[settings.CompanyID] = settings
	return settings, nil
}
