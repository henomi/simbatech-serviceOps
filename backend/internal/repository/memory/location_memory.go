package memory

import (
	"context"
	"encoding/json"
	"fmt"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
)

type locationAssetReader interface {
	ListAssetsAtLocation(context.Context, *uuid.UUID, uuid.UUID) ([]json.RawMessage, error)
}

type LocationMemoryRepository struct {
	mu        sync.RWMutex
	locations map[uuid.UUID]domain.Location
	customers *CustomerMemoryRepository
	assets    locationAssetReader
}

func NewLocationMemoryRepository(customers *CustomerMemoryRepository) *LocationMemoryRepository {
	return &LocationMemoryRepository{
		locations: make(map[uuid.UUID]domain.Location),
		customers: customers,
	}
}

func (r *LocationMemoryRepository) SetAssetRepository(assets locationAssetReader) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.assets = assets
}

func (r *LocationMemoryRepository) CreateLocation(ctx context.Context, location domain.Location) error {
	if _, err := r.customers.GetCustomer(ctx, &location.CompanyID, location.CustomerID); err != nil {
		return domain.ErrCustomerNotFound
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	r.locations[location.ID] = location
	return nil
}

func (r *LocationMemoryRepository) ListLocations(_ context.Context, filter domain.LocationFilter) ([]domain.Location, int, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	search := strings.ToLower(strings.TrimSpace(filter.Search))
	locations := make([]domain.Location, 0)
	for _, location := range r.locations {
		if location.ArchivedAt != nil ||
			(filter.CompanyID != nil && location.CompanyID != *filter.CompanyID) ||
			(filter.CustomerID != nil && location.CustomerID != *filter.CustomerID) {
			continue
		}
		if search != "" && !strings.Contains(strings.ToLower(location.Name+" "+location.Address+" "+location.City), search) {
			continue
		}
		locations = append(locations, location)
	}
	sort.Slice(locations, func(i, j int) bool { return locations[i].CreatedAt.After(locations[j].CreatedAt) })
	total := len(locations)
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
	return locations[start:end], total, nil
}

func (r *LocationMemoryRepository) GetLocation(_ context.Context, companyID *uuid.UUID, locationID uuid.UUID) (domain.Location, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	location, ok := r.locations[locationID]
	if !ok || location.ArchivedAt != nil || (companyID != nil && location.CompanyID != *companyID) {
		return domain.Location{}, domain.ErrLocationNotFound
	}
	return location, nil
}

func (r *LocationMemoryRepository) UpdateLocation(_ context.Context, location domain.Location) (domain.Location, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	existing, ok := r.locations[location.ID]
	if !ok || existing.ArchivedAt != nil || existing.CompanyID != location.CompanyID {
		return domain.Location{}, domain.ErrLocationNotFound
	}
	r.locations[location.ID] = location
	return location, nil
}

func (r *LocationMemoryRepository) ArchiveLocation(_ context.Context, companyID *uuid.UUID, locationID uuid.UUID, archivedAt time.Time) (domain.Location, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	location, ok := r.locations[locationID]
	if !ok || location.ArchivedAt != nil || (companyID != nil && location.CompanyID != *companyID) {
		return domain.Location{}, domain.ErrLocationNotFound
	}
	location.ArchivedAt = &archivedAt
	location.UpdatedAt = archivedAt
	r.locations[locationID] = location
	return location, nil
}

func (r *LocationMemoryRepository) ListLocationAssets(ctx context.Context, companyID *uuid.UUID, locationID uuid.UUID) ([]json.RawMessage, error) {
	r.mu.RLock()
	location, ok := r.locations[locationID]
	assetReader := r.assets
	if !ok || location.ArchivedAt != nil || (companyID != nil && location.CompanyID != *companyID) {
		r.mu.RUnlock()
		return nil, domain.ErrLocationNotFound
	}
	r.mu.RUnlock()
	if assetReader != nil {
		return assetReader.ListAssetsAtLocation(ctx, companyID, locationID)
	}

	r.customers.mu.RLock()
	defer r.customers.mu.RUnlock()
	records := r.customers.records[location.CustomerID]["assets"]
	assets := make([]json.RawMessage, 0)
	for _, record := range records {
		var data map[string]json.RawMessage
		if err := json.Unmarshal(record, &data); err != nil {
			return nil, fmt.Errorf("decode location asset: %w", err)
		}
		var assetLocationID string
		if raw := data["location_id"]; len(raw) > 0 {
			if err := json.Unmarshal(raw, &assetLocationID); err != nil {
				return nil, fmt.Errorf("decode asset location_id: %w", err)
			}
		}
		if assetLocationID == "" && len(data["locationId"]) > 0 {
			if err := json.Unmarshal(data["locationId"], &assetLocationID); err != nil {
				return nil, fmt.Errorf("decode asset locationId: %w", err)
			}
		}
		if assetLocationID == locationID.String() {
			assets = append(assets, append(json.RawMessage(nil), record...))
		}
	}
	return assets, nil
}
