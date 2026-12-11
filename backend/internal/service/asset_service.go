package service

import (
	"context"
	"encoding/json"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
	"github.com/henomi/simbatech-serviceOps.git/internal/repository"
)

type AssetService struct {
	repo          repository.AssetRepository
	requestRepo   repository.ServiceRequestRepository
	workOrderRepo repository.WorkOrderRepository
	now           func() time.Time
}

func NewAssetService(
	repo repository.AssetRepository,
	requestRepo repository.ServiceRequestRepository,
	workOrderRepos ...repository.WorkOrderRepository,
) *AssetService {
	service := &AssetService{repo: repo, requestRepo: requestRepo, now: time.Now}
	if len(workOrderRepos) > 0 {
		service.workOrderRepo = workOrderRepos[0]
	}
	return service
}

func (s *AssetService) CreateAsset(ctx context.Context, actor AccessClaims, req domain.CreateAssetRequest) (domain.Asset, error) {
	if !canCreateCustomer(actor) {
		return domain.Asset{}, domain.ErrForbidden
	}
	fields := make(map[string]string)
	customerID, err := uuid.Parse(strings.TrimSpace(req.CustomerID))
	if err != nil {
		fields["customer_id"] = "customer_id must be a valid UUID"
	}
	locationID, err := uuid.Parse(strings.TrimSpace(req.LocationID))
	if err != nil {
		fields["location_id"] = "location_id must be a valid UUID"
	}
	companyID, err := resolveAssetCompany(actor, req.CompanyID, fields)
	if err != nil {
		return domain.Asset{}, err
	}
	asset := domain.Asset{
		ID: uuid.New(), CompanyID: companyID, CustomerID: customerID, LocationID: locationID,
		Name: strings.TrimSpace(req.Name), Category: strings.TrimSpace(req.Category),
		Manufacturer: strings.TrimSpace(req.Manufacturer), Model: strings.TrimSpace(req.Model),
		SerialNumber: strings.TrimSpace(req.SerialNumber), Status: normalizeAssetStatus(req.Status),
		WarrantyStatus:     normalizeWarrantyStatus(req.WarrantyStatus),
		InstallationDate:   strings.TrimSpace(req.InstallationDate),
		CommissioningDate:  strings.TrimSpace(req.CommissioningDate),
		WarrantyExpiration: strings.TrimSpace(req.WarrantyExpiration),
		Documents:          []domain.AssetDocument{},
	}
	if asset.Name == "" {
		fields["name"] = "name is required"
	}
	if asset.Category == "" {
		fields["category"] = "category is required"
	}
	if asset.Manufacturer == "" {
		fields["manufacturer"] = "manufacturer is required"
	}
	if asset.Model == "" {
		fields["model"] = "model is required"
	}
	if asset.SerialNumber == "" {
		fields["serial_number"] = "serial_number is required"
	}
	if !validAssetStatus(asset.Status) {
		fields["status"] = "status must be Active, Under Maintenance, or Decommissioned"
	}
	if !validWarrantyStatus(asset.WarrantyStatus) {
		fields["warranty_status"] = "warranty_status must be Under Warranty, Expiring Soon, or Expired"
	}
	if len(fields) > 0 {
		return domain.Asset{}, &domain.ValidationError{Message: "invalid asset input", Fields: fields}
	}
	now := s.now().UTC()
	asset.CreatedAt = now
	asset.UpdatedAt = now
	if err := s.repo.CreateAsset(ctx, asset); err != nil {
		return domain.Asset{}, err
	}
	return asset, nil
}

func (s *AssetService) ListAssets(ctx context.Context, actor AccessClaims, filter domain.AssetFilter) (domain.AssetListResponse, error) {
	if !canReadCustomers(actor) {
		return domain.AssetListResponse{}, domain.ErrForbidden
	}
	if actor.Role != domain.RoleSuperAdmin {
		if actor.CompanyID == uuid.Nil {
			return domain.AssetListResponse{}, domain.ErrForbidden
		}
		companyID := actor.CompanyID
		filter.CompanyID = &companyID
	}
	if filter.Status != "" {
		filter.Status = normalizeAssetStatus(filter.Status)
		if !validAssetStatus(filter.Status) {
			return domain.AssetListResponse{}, &domain.ValidationError{Message: "invalid asset status", Fields: map[string]string{"status": "status must be Active, Under Maintenance, or Decommissioned"}}
		}
	}
	filter.Limit = normalizeLimit(filter.Limit)
	if filter.Offset < 0 {
		filter.Offset = 0
	}
	assets, total, err := s.repo.ListAssets(ctx, filter)
	if err != nil {
		return domain.AssetListResponse{}, err
	}
	return domain.AssetListResponse{Assets: assets, Total: total}, nil
}

func (s *AssetService) GetAsset(ctx context.Context, actor AccessClaims, assetID uuid.UUID) (domain.Asset, error) {
	if !canReadCustomers(actor) {
		return domain.Asset{}, domain.ErrForbidden
	}
	companyID, err := customerReadScope(actor)
	if err != nil {
		return domain.Asset{}, err
	}
	return s.repo.GetAsset(ctx, companyID, assetID)
}

func (s *AssetService) UpdateAsset(ctx context.Context, actor AccessClaims, assetID uuid.UUID, req domain.UpdateAssetRequest) (domain.Asset, error) {
	if !canManageCustomers(actor) {
		return domain.Asset{}, domain.ErrForbidden
	}
	companyID, err := customerReadScope(actor)
	if err != nil {
		return domain.Asset{}, err
	}
	asset, err := s.repo.GetAsset(ctx, companyID, assetID)
	if err != nil {
		return domain.Asset{}, err
	}
	fields := make(map[string]string)
	if req.LocationID != nil {
		asset.LocationID, err = uuid.Parse(strings.TrimSpace(*req.LocationID))
		if err != nil {
			fields["location_id"] = "location_id must be a valid UUID"
		}
	}
	if req.Name != nil {
		asset.Name = strings.TrimSpace(*req.Name)
		if asset.Name == "" {
			fields["name"] = "name cannot be empty"
		}
	}
	if req.Category != nil {
		asset.Category = strings.TrimSpace(*req.Category)
		if asset.Category == "" {
			fields["category"] = "category cannot be empty"
		}
	}
	if req.Manufacturer != nil {
		asset.Manufacturer = strings.TrimSpace(*req.Manufacturer)
		if asset.Manufacturer == "" {
			fields["manufacturer"] = "manufacturer cannot be empty"
		}
	}
	if req.Model != nil {
		asset.Model = strings.TrimSpace(*req.Model)
		if asset.Model == "" {
			fields["model"] = "model cannot be empty"
		}
	}
	if req.SerialNumber != nil {
		asset.SerialNumber = strings.TrimSpace(*req.SerialNumber)
		if asset.SerialNumber == "" {
			fields["serial_number"] = "serial_number cannot be empty"
		}
	}
	if req.WarrantyStatus != nil {
		asset.WarrantyStatus = normalizeWarrantyStatus(*req.WarrantyStatus)
		if !validWarrantyStatus(asset.WarrantyStatus) {
			fields["warranty_status"] = "warranty_status must be Under Warranty, Expiring Soon, or Expired"
		}
	}
	if req.InstallationDate != nil {
		asset.InstallationDate = strings.TrimSpace(*req.InstallationDate)
	}
	if req.CommissioningDate != nil {
		asset.CommissioningDate = strings.TrimSpace(*req.CommissioningDate)
	}
	if req.WarrantyExpiration != nil {
		asset.WarrantyExpiration = strings.TrimSpace(*req.WarrantyExpiration)
	}
	if len(fields) > 0 {
		return domain.Asset{}, &domain.ValidationError{Message: "invalid asset update", Fields: fields}
	}
	asset.UpdatedAt = s.now().UTC()
	return s.repo.UpdateAsset(ctx, asset)
}

func (s *AssetService) UpdateAssetStatus(ctx context.Context, actor AccessClaims, assetID uuid.UUID, status string) (domain.Asset, error) {
	if !canManageCustomers(actor) {
		return domain.Asset{}, domain.ErrForbidden
	}
	status = normalizeAssetStatus(status)
	if !validAssetStatus(status) {
		return domain.Asset{}, &domain.ValidationError{Message: "invalid asset status", Fields: map[string]string{"status": "status must be Active, Under Maintenance, or Decommissioned"}}
	}
	companyID, err := customerReadScope(actor)
	if err != nil {
		return domain.Asset{}, err
	}
	return s.repo.UpdateAssetStatus(ctx, companyID, assetID, status, s.now().UTC())
}

func (s *AssetService) ArchiveAsset(ctx context.Context, actor AccessClaims, assetID uuid.UUID) (domain.Asset, error) {
	if !canManageCustomers(actor) {
		return domain.Asset{}, domain.ErrForbidden
	}
	companyID, err := customerReadScope(actor)
	if err != nil {
		return domain.Asset{}, err
	}
	return s.repo.ArchiveAsset(ctx, companyID, assetID, s.now().UTC())
}

func (s *AssetService) ListAssetRecords(ctx context.Context, actor AccessClaims, assetID uuid.UUID, resourceType string) ([]json.RawMessage, error) {
	if !canReadCustomers(actor) {
		return nil, domain.ErrForbidden
	}
	companyID, err := customerReadScope(actor)
	if err != nil {
		return nil, err
	}
	if resourceType == "service-requests" {
		if _, err := s.repo.GetAsset(ctx, companyID, assetID); err != nil {
			return nil, err
		}
		requests, _, err := s.requestRepo.ListServiceRequests(ctx, domain.ServiceRequestFilter{
			CompanyID: companyID, AssetID: &assetID, Limit: 100,
		})
		if err != nil {
			return nil, err
		}
		records := make([]json.RawMessage, 0, len(requests))
		for _, request := range requests {
			data, err := json.Marshal(request)
			if err != nil {
				return nil, err
			}
			records = append(records, data)
		}
		return records, nil
	}
	if resourceType == "work-orders" && s.workOrderRepo != nil {
		asset, err := s.repo.GetAsset(ctx, companyID, assetID)
		if err != nil {
			return nil, err
		}
		workOrders, _, err := s.workOrderRepo.ListWorkOrders(ctx, domain.WorkOrderFilter{
			CompanyID: companyID, AssetID: &assetID, CustomerID: &asset.CustomerID, Limit: 100,
		})
		if err != nil {
			return nil, err
		}
		records := make([]json.RawMessage, 0, len(workOrders))
		for _, workOrder := range workOrders {
			data, err := json.Marshal(workOrder)
			if err != nil {
				return nil, err
			}
			records = append(records, data)
		}
		return records, nil
	}
	return s.repo.ListAssetRecords(ctx, companyID, assetID, resourceType)
}

func resolveAssetCompany(actor AccessClaims, rawCompanyID string, fields map[string]string) (uuid.UUID, error) {
	if actor.Role != domain.RoleSuperAdmin {
		if actor.CompanyID == uuid.Nil {
			return uuid.Nil, domain.ErrForbidden
		}
		return actor.CompanyID, nil
	}
	companyID, err := uuid.Parse(strings.TrimSpace(rawCompanyID))
	if err != nil {
		fields["company_id"] = "company_id must be a valid UUID"
		return uuid.Nil, &domain.ValidationError{Message: "invalid asset input", Fields: fields}
	}
	return companyID, nil
}

func normalizeAssetStatus(value string) string {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case "":
		return "Active"
	case "active":
		return "Active"
	case "under maintenance":
		return "Under Maintenance"
	case "decommissioned":
		return "Decommissioned"
	default:
		return strings.TrimSpace(value)
	}
}

func validAssetStatus(value string) bool {
	switch value {
	case "Active", "Under Maintenance", "Decommissioned":
		return true
	default:
		return false
	}
}

func normalizeWarrantyStatus(value string) string {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case "", "under warranty":
		return "Under Warranty"
	case "expiring soon":
		return "Expiring Soon"
	case "expired":
		return "Expired"
	default:
		return strings.TrimSpace(value)
	}
}

func validWarrantyStatus(value string) bool {
	switch value {
	case "Under Warranty", "Expiring Soon", "Expired":
		return true
	default:
		return false
	}
}
