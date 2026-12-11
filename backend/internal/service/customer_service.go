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

type CustomerService struct {
	repo          repository.CustomerRepository
	locationRepo  repository.LocationRepository
	assetRepo     repository.AssetRepository
	requestRepo   repository.ServiceRequestRepository
	workOrderRepo repository.WorkOrderRepository
	now           func() time.Time
}

func NewCustomerService(
	repo repository.CustomerRepository,
	locationRepo repository.LocationRepository,
	assetRepo repository.AssetRepository,
	requestRepo repository.ServiceRequestRepository,
	workOrderRepos ...repository.WorkOrderRepository,
) *CustomerService {
	service := &CustomerService{repo: repo, locationRepo: locationRepo, assetRepo: assetRepo, requestRepo: requestRepo, now: time.Now}
	if len(workOrderRepos) > 0 {
		service.workOrderRepo = workOrderRepos[0]
	}
	return service
}

func (s *CustomerService) CreateCustomer(ctx context.Context, actor AccessClaims, req domain.CreateCustomerRequest) (domain.Customer, error) {
	companyID, err := s.resolveCustomerCompany(actor, req.CompanyID)
	if err != nil {
		return domain.Customer{}, err
	}
	fields := make(map[string]string)
	customer := domain.Customer{
		CompanyID:         companyID,
		Name:              strings.TrimSpace(req.Name),
		Type:              normalizeCustomerType(req.Type),
		Industry:          strings.TrimSpace(req.Industry),
		PrimaryContact:    strings.TrimSpace(req.PrimaryContact),
		Phone:             strings.TrimSpace(req.Phone),
		Email:             strings.TrimSpace(req.Email),
		HeadOfficeAddress: strings.TrimSpace(req.HeadOfficeAddress),
		City:              strings.TrimSpace(req.City),
		ContractTier:      strings.TrimSpace(req.ContractTier),
		Status:            "Active",
		Notes:             strings.TrimSpace(req.Notes),
	}
	if customer.Name == "" {
		fields["name"] = "name is required"
	}
	if customer.Type != "Business" && customer.Type != "Individual" {
		fields["type"] = "type must be Business or Individual"
	}
	if customer.PrimaryContact == "" {
		fields["primary_contact"] = "primary_contact is required"
	}
	if customer.Phone == "" {
		fields["phone"] = "phone is required"
	}
	if customer.Email != "" {
		customer.Email, err = normalizeAndValidateEmail(customer.Email)
		if err != nil {
			fields["email"] = "email must be a valid email address"
		}
	}
	if !canCreateCustomer(actor) {
		return domain.Customer{}, domain.ErrForbidden
	}
	if len(fields) > 0 {
		return domain.Customer{}, &domain.ValidationError{Message: "invalid customer input", Fields: fields}
	}
	now := s.now().UTC()
	customer.ID = uuid.New()
	customer.CreatedAt = now
	customer.UpdatedAt = now
	if err := s.repo.CreateCustomer(ctx, customer); err != nil {
		return domain.Customer{}, err
	}
	return customer, nil
}

func (s *CustomerService) ListCustomers(ctx context.Context, actor AccessClaims, filter domain.CustomerFilter) (domain.CustomerListResponse, error) {
	if !canReadCustomers(actor) {
		return domain.CustomerListResponse{}, domain.ErrForbidden
	}
	if actor.Role != domain.RoleSuperAdmin {
		companyID := actor.CompanyID
		filter.CompanyID = &companyID
	}
	if filter.Type != "" {
		filter.Type = normalizeCustomerType(filter.Type)
		if filter.Type != "Business" && filter.Type != "Individual" {
			return domain.CustomerListResponse{}, &domain.ValidationError{Message: "invalid customer type", Fields: map[string]string{"type": "type must be Business or Individual"}}
		}
	}
	if filter.Status != "" {
		filter.Status = normalizeCustomerStatus(filter.Status)
		if filter.Status != "Active" && filter.Status != "Inactive" {
			return domain.CustomerListResponse{}, &domain.ValidationError{Message: "invalid customer status", Fields: map[string]string{"status": "status must be Active or Inactive"}}
		}
	}
	filter.Limit = normalizeLimit(filter.Limit)
	if filter.Offset < 0 {
		filter.Offset = 0
	}
	customers, total, err := s.repo.ListCustomers(ctx, filter)
	if err != nil {
		return domain.CustomerListResponse{}, err
	}
	return domain.CustomerListResponse{Customers: customers, Total: total}, nil
}

func (s *CustomerService) GetCustomer(ctx context.Context, actor AccessClaims, customerID uuid.UUID) (domain.Customer, error) {
	if !canReadCustomers(actor) {
		return domain.Customer{}, domain.ErrForbidden
	}
	companyID, err := s.customerReadScope(actor)
	if err != nil {
		return domain.Customer{}, err
	}
	return s.repo.GetCustomer(ctx, companyID, customerID)
}

func (s *CustomerService) UpdateCustomer(ctx context.Context, actor AccessClaims, customerID uuid.UUID, req domain.UpdateCustomerRequest) (domain.Customer, error) {
	if !canManageCustomers(actor) {
		return domain.Customer{}, domain.ErrForbidden
	}
	companyID, err := s.customerReadScope(actor)
	if err != nil {
		return domain.Customer{}, err
	}
	customer, err := s.repo.GetCustomer(ctx, companyID, customerID)
	if err != nil {
		return domain.Customer{}, err
	}
	fields := make(map[string]string)
	if req.Name != nil {
		customer.Name = strings.TrimSpace(*req.Name)
		if customer.Name == "" {
			fields["name"] = "name cannot be empty"
		}
	}
	if req.Type != nil {
		customer.Type = normalizeCustomerType(*req.Type)
		if customer.Type != "Business" && customer.Type != "Individual" {
			fields["type"] = "type must be Business or Individual"
		}
	}
	if req.Industry != nil {
		customer.Industry = strings.TrimSpace(*req.Industry)
	}
	if req.PrimaryContact != nil {
		customer.PrimaryContact = strings.TrimSpace(*req.PrimaryContact)
		if customer.PrimaryContact == "" {
			fields["primary_contact"] = "primary_contact cannot be empty"
		}
	}
	if req.Phone != nil {
		customer.Phone = strings.TrimSpace(*req.Phone)
		if customer.Phone == "" {
			fields["phone"] = "phone cannot be empty"
		}
	}
	if req.Email != nil {
		customer.Email = strings.TrimSpace(*req.Email)
		if customer.Email != "" {
			normalized, emailErr := normalizeAndValidateEmail(customer.Email)
			if emailErr != nil {
				fields["email"] = "email must be a valid email address"
			} else {
				customer.Email = normalized
			}
		}
	}
	if req.HeadOfficeAddress != nil {
		customer.HeadOfficeAddress = strings.TrimSpace(*req.HeadOfficeAddress)
	}
	if req.City != nil {
		customer.City = strings.TrimSpace(*req.City)
	}
	if req.ContractTier != nil {
		customer.ContractTier = strings.TrimSpace(*req.ContractTier)
	}
	if req.Status != nil {
		customer.Status = normalizeCustomerStatus(*req.Status)
		if customer.Status != "Active" && customer.Status != "Inactive" {
			fields["status"] = "status must be Active or Inactive"
		}
	}
	if req.Notes != nil {
		customer.Notes = strings.TrimSpace(*req.Notes)
	}
	if len(fields) > 0 {
		return domain.Customer{}, &domain.ValidationError{Message: "invalid customer update", Fields: fields}
	}
	customer.UpdatedAt = s.now().UTC()
	return s.repo.UpdateCustomer(ctx, customer)
}

func (s *CustomerService) ArchiveCustomer(ctx context.Context, actor AccessClaims, customerID uuid.UUID) (domain.Customer, error) {
	if !canManageCustomers(actor) {
		return domain.Customer{}, domain.ErrForbidden
	}
	companyID, err := s.customerReadScope(actor)
	if err != nil {
		return domain.Customer{}, err
	}
	return s.repo.ArchiveCustomer(ctx, companyID, customerID, s.now().UTC())
}

func (s *CustomerService) ListRelatedRecords(ctx context.Context, actor AccessClaims, customerID uuid.UUID, resourceType string) ([]json.RawMessage, error) {
	if !canReadCustomers(actor) {
		return nil, domain.ErrForbidden
	}
	companyID, err := s.customerReadScope(actor)
	if err != nil {
		return nil, err
	}
	if resourceType == "locations" {
		if _, err := s.repo.GetCustomer(ctx, companyID, customerID); err != nil {
			return nil, err
		}
		locations, _, err := s.locationRepo.ListLocations(ctx, domain.LocationFilter{
			CompanyID:  companyID,
			CustomerID: &customerID,
			Limit:      100,
		})
		if err != nil {
			return nil, err
		}
		records := make([]json.RawMessage, 0, len(locations))
		for _, location := range locations {
			data, err := json.Marshal(location)
			if err != nil {
				return nil, err
			}
			records = append(records, data)
		}
		return records, nil
	}
	if resourceType == "assets" {
		if _, err := s.repo.GetCustomer(ctx, companyID, customerID); err != nil {
			return nil, err
		}
		assets, _, err := s.assetRepo.ListAssets(ctx, domain.AssetFilter{
			CompanyID:  companyID,
			CustomerID: &customerID,
			Limit:      100,
		})
		if err != nil {
			return nil, err
		}
		records := make([]json.RawMessage, 0, len(assets))
		for _, asset := range assets {
			data, err := json.Marshal(asset)
			if err != nil {
				return nil, err
			}
			records = append(records, data)
		}
		return records, nil
	}
	if resourceType == "service-requests" {
		if _, err := s.repo.GetCustomer(ctx, companyID, customerID); err != nil {
			return nil, err
		}
		requests, _, err := s.requestRepo.ListServiceRequests(ctx, domain.ServiceRequestFilter{
			CompanyID: companyID, CustomerID: &customerID, Limit: 100,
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
		if _, err := s.repo.GetCustomer(ctx, companyID, customerID); err != nil {
			return nil, err
		}
		workOrders, _, err := s.workOrderRepo.ListWorkOrders(ctx, domain.WorkOrderFilter{
			CompanyID: companyID, CustomerID: &customerID, Limit: 100,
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
	return s.repo.ListCustomerRecords(ctx, companyID, customerID, resourceType)
}

func (s *CustomerService) customerReadScope(actor AccessClaims) (*uuid.UUID, error) {
	if actor.Role == domain.RoleSuperAdmin {
		return nil, nil
	}
	if actor.CompanyID == uuid.Nil {
		return nil, domain.ErrForbidden
	}
	companyID := actor.CompanyID
	return &companyID, nil
}

func (s *CustomerService) resolveCustomerCompany(actor AccessClaims, rawCompanyID string) (uuid.UUID, error) {
	if !canCreateCustomer(actor) {
		return uuid.Nil, domain.ErrForbidden
	}
	if actor.Role != domain.RoleSuperAdmin {
		if actor.CompanyID == uuid.Nil {
			return uuid.Nil, domain.ErrForbidden
		}
		return actor.CompanyID, nil
	}
	if strings.TrimSpace(rawCompanyID) == "" {
		return uuid.Nil, &domain.ValidationError{Message: "company_id is required", Fields: map[string]string{"company_id": "company_id is required for platform admin"}}
	}
	companyID, err := uuid.Parse(rawCompanyID)
	if err != nil {
		return uuid.Nil, &domain.ValidationError{Message: "invalid company_id", Fields: map[string]string{"company_id": "company_id must be a valid UUID"}}
	}
	return companyID, nil
}

func canReadCustomers(actor AccessClaims) bool {
	switch actor.Role {
	case domain.RoleSuperAdmin, domain.RoleAdmin, domain.RoleManager, domain.RoleTechnician, domain.RoleMember:
		return true
	default:
		return false
	}
}

func canCreateCustomer(actor AccessClaims) bool {
	return actor.Role == domain.RoleSuperAdmin || actor.Role == domain.RoleAdmin || actor.Role == domain.RoleManager
}

func canManageCustomers(actor AccessClaims) bool {
	return actor.Role == domain.RoleSuperAdmin || actor.Role == domain.RoleAdmin || actor.Role == domain.RoleManager
}

func normalizeCustomerType(value string) string {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case "business":
		return "Business"
	case "individual":
		return "Individual"
	default:
		return strings.TrimSpace(value)
	}
}

func normalizeCustomerStatus(value string) string {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case "active":
		return "Active"
	case "inactive":
		return "Inactive"
	default:
		return strings.TrimSpace(value)
	}
}

func normalizeLimit(limit int) int {
	if limit <= 0 {
		return 25
	}
	if limit > 100 {
		return 100
	}
	return limit
}
