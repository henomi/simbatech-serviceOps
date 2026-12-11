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

type AssetMemoryRepository struct {
	mu        sync.RWMutex
	assets    map[uuid.UUID]domain.Asset
	customers *CustomerMemoryRepository
	locations *LocationMemoryRepository
	records   map[uuid.UUID]map[string][]json.RawMessage
}

func NewAssetMemoryRepository(customers *CustomerMemoryRepository, locations *LocationMemoryRepository) *AssetMemoryRepository {
	return &AssetMemoryRepository{
		assets:    make(map[uuid.UUID]domain.Asset),
		customers: customers,
		locations: locations,
		records:   make(map[uuid.UUID]map[string][]json.RawMessage),
	}
}

func (r *AssetMemoryRepository) CreateAsset(ctx context.Context, asset domain.Asset) error {
	if _, err := r.customers.GetCustomer(ctx, &asset.CompanyID, asset.CustomerID); err != nil {
		return domain.ErrCustomerNotFound
	}
	location, err := r.locations.GetLocation(ctx, &asset.CompanyID, asset.LocationID)
	if err != nil || location.CustomerID != asset.CustomerID {
		return domain.ErrLocationNotFound
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	for _, existing := range r.assets {
		if existing.ArchivedAt == nil && existing.CompanyID == asset.CompanyID && strings.EqualFold(existing.SerialNumber, asset.SerialNumber) {
			return domain.ErrAssetSerialNumberExists
		}
	}
	r.assets[asset.ID] = asset
	return nil
}

func (r *AssetMemoryRepository) ListAssets(_ context.Context, filter domain.AssetFilter) ([]domain.Asset, int, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	search := strings.ToLower(strings.TrimSpace(filter.Search))
	assets := make([]domain.Asset, 0)
	for _, asset := range r.assets {
		if asset.ArchivedAt != nil ||
			(filter.CompanyID != nil && asset.CompanyID != *filter.CompanyID) ||
			(filter.CustomerID != nil && asset.CustomerID != *filter.CustomerID) ||
			(filter.LocationID != nil && asset.LocationID != *filter.LocationID) ||
			(filter.Category != "" && asset.Category != filter.Category) ||
			(filter.Status != "" && asset.Status != filter.Status) {
			continue
		}
		if search != "" && !strings.Contains(strings.ToLower(asset.Name+" "+asset.SerialNumber+" "+asset.Manufacturer+" "+asset.Model), search) {
			continue
		}
		assets = append(assets, asset)
	}
	sort.Slice(assets, func(i, j int) bool { return assets[i].CreatedAt.After(assets[j].CreatedAt) })
	total := len(assets)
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
	return assets[start:end], total, nil
}

func (r *AssetMemoryRepository) GetAsset(_ context.Context, companyID *uuid.UUID, assetID uuid.UUID) (domain.Asset, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	asset, ok := r.assets[assetID]
	if !ok || asset.ArchivedAt != nil || (companyID != nil && asset.CompanyID != *companyID) {
		return domain.Asset{}, domain.ErrAssetNotFound
	}
	return asset, nil
}

func (r *AssetMemoryRepository) UpdateAsset(ctx context.Context, asset domain.Asset) (domain.Asset, error) {
	location, err := r.locations.GetLocation(ctx, &asset.CompanyID, asset.LocationID)
	if err != nil || location.CustomerID != asset.CustomerID {
		return domain.Asset{}, domain.ErrLocationNotFound
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	existing, ok := r.assets[asset.ID]
	if !ok || existing.ArchivedAt != nil || existing.CompanyID != asset.CompanyID {
		return domain.Asset{}, domain.ErrAssetNotFound
	}
	for id, other := range r.assets {
		if id != asset.ID && other.ArchivedAt == nil && other.CompanyID == asset.CompanyID && strings.EqualFold(other.SerialNumber, asset.SerialNumber) {
			return domain.Asset{}, domain.ErrAssetSerialNumberExists
		}
	}
	r.assets[asset.ID] = asset
	return asset, nil
}

func (r *AssetMemoryRepository) UpdateAssetStatus(_ context.Context, companyID *uuid.UUID, assetID uuid.UUID, status string, updatedAt time.Time) (domain.Asset, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	asset, ok := r.assets[assetID]
	if !ok || asset.ArchivedAt != nil || (companyID != nil && asset.CompanyID != *companyID) {
		return domain.Asset{}, domain.ErrAssetNotFound
	}
	asset.Status = status
	asset.UpdatedAt = updatedAt
	r.assets[assetID] = asset
	return asset, nil
}

func (r *AssetMemoryRepository) ArchiveAsset(_ context.Context, companyID *uuid.UUID, assetID uuid.UUID, archivedAt time.Time) (domain.Asset, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	asset, ok := r.assets[assetID]
	if !ok || asset.ArchivedAt != nil || (companyID != nil && asset.CompanyID != *companyID) {
		return domain.Asset{}, domain.ErrAssetNotFound
	}
	asset.ArchivedAt = &archivedAt
	asset.UpdatedAt = archivedAt
	r.assets[assetID] = asset
	return asset, nil
}

func (r *AssetMemoryRepository) ListAssetRecords(ctx context.Context, companyID *uuid.UUID, assetID uuid.UUID, resourceType string) ([]json.RawMessage, error) {
	asset, err := r.GetAsset(ctx, companyID, assetID)
	if err != nil {
		return nil, err
	}
	r.customers.mu.RLock()
	defer r.customers.mu.RUnlock()
	recordSource := r.customers.records
	if resourceType == "maintenance-history" {
		return []json.RawMessage{}, nil
	}
	records := recordSource[asset.CustomerID][resourceType]
	result := make([]json.RawMessage, 0)
	for _, record := range records {
		var data map[string]json.RawMessage
		if err := json.Unmarshal(record, &data); err != nil {
			return nil, fmt.Errorf("decode asset related record: %w", err)
		}
		var recordAssetID string
		for _, key := range []string{"asset_id", "assetId"} {
			if raw := data[key]; len(raw) > 0 {
				if err := json.Unmarshal(raw, &recordAssetID); err != nil {
					return nil, fmt.Errorf("decode related record %s: %w", key, err)
				}
				if recordAssetID != "" {
					break
				}
			}
		}
		if recordAssetID == assetID.String() {
			result = append(result, append(json.RawMessage(nil), record...))
		}
	}
	return result, nil
}

func (r *AssetMemoryRepository) ListAssetsAtLocation(ctx context.Context, companyID *uuid.UUID, locationID uuid.UUID) ([]json.RawMessage, error) {
	assets, _, err := r.ListAssets(ctx, domain.AssetFilter{CompanyID: companyID, LocationID: &locationID})
	if err != nil {
		return nil, err
	}
	result := make([]json.RawMessage, 0, len(assets))
	for _, asset := range assets {
		data, err := json.Marshal(asset)
		if err != nil {
			return nil, fmt.Errorf("encode location asset: %w", err)
		}
		result = append(result, data)
	}
	return result, nil
}
