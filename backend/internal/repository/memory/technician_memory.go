package memory

import (
	"context"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
)

type TechnicianMemoryRepository struct {
	mu           sync.RWMutex
	technicians  map[uuid.UUID]domain.Technician
	availability map[uuid.UUID]domain.TechnicianAvailability
}

func NewTechnicianMemoryRepository() *TechnicianMemoryRepository {
	return &TechnicianMemoryRepository{
		technicians:  make(map[uuid.UUID]domain.Technician),
		availability: make(map[uuid.UUID]domain.TechnicianAvailability),
	}
}

func cloneStrings(values []string) []string {
	if values == nil {
		return []string{}
	}
	result := make([]string, len(values))
	copy(result, values)
	return result
}

func (r *TechnicianMemoryRepository) CreateTechnician(_ context.Context, technician domain.Technician) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	if _, exists := r.technicians[technician.ID]; exists {
		return domain.ErrTechnicianExists
	}
	technician.Skills = cloneStrings(technician.Skills)
	technician.Certifications = cloneStrings(technician.Certifications)
	r.technicians[technician.ID] = technician
	r.availability[technician.ID] = domain.TechnicianAvailability{
		TechnicianID: technician.ID.String(), Status: technician.Availability, UpdatedAt: technician.UpdatedAt,
	}
	return nil
}

func (r *TechnicianMemoryRepository) ListTechnicians(_ context.Context, filter domain.TechnicianFilter) ([]domain.Technician, int, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	search := strings.ToLower(strings.TrimSpace(filter.Search))
	status := strings.TrimSpace(filter.Status)
	result := make([]domain.Technician, 0)
	for _, technician := range r.technicians {
		if !technician.IsActive || (filter.CompanyID != nil && technician.CompanyID != *filter.CompanyID) {
			continue
		}
		if filter.TeamID != "" && technician.TeamID != filter.TeamID {
			continue
		}
		if status != "" && technician.Availability != status {
			continue
		}
		haystack := strings.ToLower(technician.Name + " " + technician.TeamName + " " + technician.Email + " " + technician.City)
		if search != "" && !strings.Contains(haystack, search) &&
			!containsStringFold(technician.Skills, search) {
			continue
		}
		result = append(result, technician)
	}
	sort.Slice(result, func(i, j int) bool { return result[i].Name < result[j].Name })
	total := len(result)
	start := filter.Offset
	if start < 0 {
		start = 0
	}
	if start > total {
		start = total
	}
	end := start + filter.Limit
	if filter.Limit <= 0 || end > total {
		end = total
	}
	return cloneTechnicians(result[start:end]), total, nil
}

func containsStringFold(values []string, search string) bool {
	for _, value := range values {
		if strings.Contains(strings.ToLower(value), search) {
			return true
		}
	}
	return false
}

func cloneTechnicians(values []domain.Technician) []domain.Technician {
	result := make([]domain.Technician, len(values))
	for i, technician := range values {
		technician.Skills = cloneStrings(technician.Skills)
		technician.Certifications = cloneStrings(technician.Certifications)
		result[i] = technician
	}
	return result
}

func (r *TechnicianMemoryRepository) GetTechnician(_ context.Context, companyID *uuid.UUID, id uuid.UUID) (domain.Technician, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	technician, exists := r.technicians[id]
	if !exists || (companyID != nil && technician.CompanyID != *companyID) {
		return domain.Technician{}, domain.ErrTechnicianNotFound
	}
	return technician, nil
}

func (r *TechnicianMemoryRepository) UpdateTechnician(_ context.Context, technician domain.Technician) (domain.Technician, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if _, exists := r.technicians[technician.ID]; !exists {
		return domain.Technician{}, domain.ErrTechnicianNotFound
	}
	r.technicians[technician.ID] = technician
	if availability, exists := r.availability[technician.ID]; exists {
		availability.Status = technician.Availability
		availability.UpdatedAt = technician.UpdatedAt
		r.availability[technician.ID] = availability
	}
	return technician, nil
}

func (r *TechnicianMemoryRepository) DeactivateTechnician(_ context.Context, companyID *uuid.UUID, id uuid.UUID, updatedAt time.Time) (domain.Technician, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	technician, exists := r.technicians[id]
	if !exists || (companyID != nil && technician.CompanyID != *companyID) {
		return domain.Technician{}, domain.ErrTechnicianNotFound
	}
	technician.IsActive = false
	technician.Availability = "Off Duty"
	technician.UpdatedAt = updatedAt
	r.technicians[id] = technician
	return technician, nil
}

func (r *TechnicianMemoryRepository) GetAvailability(_ context.Context, companyID *uuid.UUID, id uuid.UUID) (domain.TechnicianAvailability, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	technician, exists := r.technicians[id]
	if !exists || (companyID != nil && technician.CompanyID != *companyID) {
		return domain.TechnicianAvailability{}, domain.ErrTechnicianNotFound
	}
	availability, exists := r.availability[id]
	if !exists {
		availability = domain.TechnicianAvailability{TechnicianID: id.String(), Status: technician.Availability, UpdatedAt: technician.UpdatedAt}
	}
	return availability, nil
}

func (r *TechnicianMemoryRepository) UpdateAvailability(_ context.Context, companyID *uuid.UUID, id uuid.UUID, availability domain.TechnicianAvailability) (domain.TechnicianAvailability, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	technician, exists := r.technicians[id]
	if !exists || (companyID != nil && technician.CompanyID != *companyID) {
		return domain.TechnicianAvailability{}, domain.ErrTechnicianNotFound
	}
	technician.Availability = availability.Status
	technician.UpdatedAt = availability.UpdatedAt
	r.technicians[id] = technician
	r.availability[id] = availability
	return availability, nil
}

func (r *TechnicianMemoryRepository) UpdateLocation(_ context.Context, companyID *uuid.UUID, id uuid.UUID, latitude, longitude *float64, updatedAt time.Time) (domain.Technician, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	technician, exists := r.technicians[id]
	if !exists || (companyID != nil && technician.CompanyID != *companyID) {
		return domain.Technician{}, domain.ErrTechnicianNotFound
	}
	technician.Latitude = latitude
	technician.Longitude = longitude
	technician.LocationUpdatedAt = &updatedAt
	technician.UpdatedAt = updatedAt
	r.technicians[id] = technician
	return technician, nil
}
