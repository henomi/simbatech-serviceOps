package memory

import (
	"context"
	"encoding/json"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
)

type CustomerMemoryRepository struct {
	mu        sync.RWMutex
	customers map[uuid.UUID]domain.Customer
	records   map[uuid.UUID]map[string][]json.RawMessage
}

func NewCustomerMemoryRepository() *CustomerMemoryRepository {
	return &CustomerMemoryRepository{
		customers: make(map[uuid.UUID]domain.Customer),
		records:   make(map[uuid.UUID]map[string][]json.RawMessage),
	}
}

func (r *CustomerMemoryRepository) CreateCustomer(_ context.Context, customer domain.Customer) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.customers[customer.ID] = customer
	return nil
}

func (r *CustomerMemoryRepository) ListCustomers(_ context.Context, filter domain.CustomerFilter) ([]domain.Customer, int, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	search := strings.ToLower(strings.TrimSpace(filter.Search))
	customers := make([]domain.Customer, 0)
	for _, customer := range r.customers {
		if customer.ArchivedAt != nil || (filter.CompanyID != nil && customer.CompanyID != *filter.CompanyID) {
			continue
		}
		if filter.Type != "" && customer.Type != filter.Type {
			continue
		}
		if filter.Status != "" && customer.Status != filter.Status {
			continue
		}
		if search != "" && !strings.Contains(strings.ToLower(customer.Name+" "+customer.PrimaryContact+" "+customer.Email+" "+customer.City), search) {
			continue
		}
		customers = append(customers, customer)
	}
	sort.Slice(customers, func(i, j int) bool { return customers[i].CreatedAt.After(customers[j].CreatedAt) })
	total := len(customers)
	start := filter.Offset
	if start < 0 {
		start = 0
	}
	if start > total {
		start = total
	}
	end := start + filter.Limit
	if filter.Limit <= 0 {
		end = total
	}
	if end > total {
		end = total
	}
	return customers[start:end], total, nil
}

func (r *CustomerMemoryRepository) GetCustomer(_ context.Context, companyID *uuid.UUID, customerID uuid.UUID) (domain.Customer, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	customer, ok := r.customers[customerID]
	if !ok || customer.ArchivedAt != nil || (companyID != nil && customer.CompanyID != *companyID) {
		return domain.Customer{}, domain.ErrCustomerNotFound
	}
	return customer, nil
}

func (r *CustomerMemoryRepository) UpdateCustomer(_ context.Context, customer domain.Customer) (domain.Customer, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	existing, ok := r.customers[customer.ID]
	if !ok || existing.ArchivedAt != nil || existing.CompanyID != customer.CompanyID {
		return domain.Customer{}, domain.ErrCustomerNotFound
	}
	r.customers[customer.ID] = customer
	return customer, nil
}

func (r *CustomerMemoryRepository) ArchiveCustomer(_ context.Context, companyID *uuid.UUID, customerID uuid.UUID, archivedAt time.Time) (domain.Customer, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	customer, ok := r.customers[customerID]
	if !ok || customer.ArchivedAt != nil || (companyID != nil && customer.CompanyID != *companyID) {
		return domain.Customer{}, domain.ErrCustomerNotFound
	}
	customer.ArchivedAt = &archivedAt
	customer.Status = "Inactive"
	customer.UpdatedAt = archivedAt
	r.customers[customerID] = customer
	return customer, nil
}

func (r *CustomerMemoryRepository) ListCustomerRecords(_ context.Context, companyID *uuid.UUID, customerID uuid.UUID, resourceType string) ([]json.RawMessage, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	customer, ok := r.customers[customerID]
	if !ok || customer.ArchivedAt != nil || (companyID != nil && customer.CompanyID != *companyID) {
		return nil, domain.ErrCustomerNotFound
	}
	items := r.records[customerID][resourceType]
	if items == nil {
		return []json.RawMessage{}, nil
	}
	return append([]json.RawMessage(nil), items...), nil
}
