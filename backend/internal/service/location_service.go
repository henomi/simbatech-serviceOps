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

type LocationService struct {
	repo repository.LocationRepository
	now  func() time.Time
}

func NewLocationService(repo repository.LocationRepository) *LocationService {
	return &LocationService{repo: repo, now: time.Now}
}

func (s *LocationService) CreateLocation(ctx context.Context, actor AccessClaims, req domain.CreateLocationRequest) (domain.Location, error) {
	if !canCreateCustomer(actor) {
		return domain.Location{}, domain.ErrForbidden
	}
	customerID, err := uuid.Parse(strings.TrimSpace(req.CustomerID))
	fields := make(map[string]string)
	if err != nil {
		fields["customer_id"] = "customer_id must be a valid UUID"
	}
	companyID, err := resolveResourceCompany(actor, req.CompanyID, fields)
	if err != nil {
		return domain.Location{}, err
	}
	if actor.Role != domain.RoleSuperAdmin {
		companyID = actor.CompanyID
	}
	location := domain.Location{
		ID: uuid.New(), CompanyID: companyID, CustomerID: customerID,
		Name: strings.TrimSpace(req.Name), Tag: normalizeLocationTag(req.Tag),
		Address: strings.TrimSpace(req.Address), City: strings.TrimSpace(req.City),
		GPS: strings.TrimSpace(req.GPS), ContactPerson: strings.TrimSpace(req.ContactPerson),
		ContactPhone: strings.TrimSpace(req.ContactPhone), AccessInstructions: strings.TrimSpace(req.AccessInstructions),
	}
	if location.Name == "" {
		fields["name"] = "name is required"
	}
	if !validLocationTag(location.Tag) {
		fields["tag"] = "tag must be Primary, Branch, Regional, or Site"
	}
	if len(fields) > 0 {
		return domain.Location{}, &domain.ValidationError{Message: "invalid location input", Fields: fields}
	}
	now := s.now().UTC()
	location.CreatedAt = now
	location.UpdatedAt = now
	if err := s.repo.CreateLocation(ctx, location); err != nil {
		return domain.Location{}, err
	}
	return location, nil
}

func (s *LocationService) ListLocations(ctx context.Context, actor AccessClaims, filter domain.LocationFilter) (domain.LocationListResponse, error) {
	if !canReadCustomers(actor) {
		return domain.LocationListResponse{}, domain.ErrForbidden
	}
	if actor.Role != domain.RoleSuperAdmin {
		if actor.CompanyID == uuid.Nil {
			return domain.LocationListResponse{}, domain.ErrForbidden
		}
		companyID := actor.CompanyID
		filter.CompanyID = &companyID
	}
	filter.Limit = normalizeLimit(filter.Limit)
	if filter.Offset < 0 {
		filter.Offset = 0
	}
	locations, total, err := s.repo.ListLocations(ctx, filter)
	if err != nil {
		return domain.LocationListResponse{}, err
	}
	return domain.LocationListResponse{Locations: locations, Total: total}, nil
}

func (s *LocationService) GetLocation(ctx context.Context, actor AccessClaims, locationID uuid.UUID) (domain.Location, error) {
	if !canReadCustomers(actor) {
		return domain.Location{}, domain.ErrForbidden
	}
	companyID, err := customerReadScope(actor)
	if err != nil {
		return domain.Location{}, err
	}
	return s.repo.GetLocation(ctx, companyID, locationID)
}

func (s *LocationService) UpdateLocation(ctx context.Context, actor AccessClaims, locationID uuid.UUID, req domain.UpdateLocationRequest) (domain.Location, error) {
	if !canManageCustomers(actor) {
		return domain.Location{}, domain.ErrForbidden
	}
	companyID, err := customerReadScope(actor)
	if err != nil {
		return domain.Location{}, err
	}
	location, err := s.repo.GetLocation(ctx, companyID, locationID)
	if err != nil {
		return domain.Location{}, err
	}
	fields := make(map[string]string)
	if req.Name != nil {
		location.Name = strings.TrimSpace(*req.Name)
		if location.Name == "" {
			fields["name"] = "name cannot be empty"
		}
	}
	if req.Tag != nil {
		location.Tag = normalizeLocationTag(*req.Tag)
		if !validLocationTag(location.Tag) {
			fields["tag"] = "tag must be Primary, Branch, Regional, or Site"
		}
	}
	if req.Address != nil {
		location.Address = strings.TrimSpace(*req.Address)
	}
	if req.City != nil {
		location.City = strings.TrimSpace(*req.City)
	}
	if req.GPS != nil {
		location.GPS = strings.TrimSpace(*req.GPS)
	}
	if req.ContactPerson != nil {
		location.ContactPerson = strings.TrimSpace(*req.ContactPerson)
	}
	if req.ContactPhone != nil {
		location.ContactPhone = strings.TrimSpace(*req.ContactPhone)
	}
	if req.AccessInstructions != nil {
		location.AccessInstructions = strings.TrimSpace(*req.AccessInstructions)
	}
	if len(fields) > 0 {
		return domain.Location{}, &domain.ValidationError{Message: "invalid location update", Fields: fields}
	}
	location.UpdatedAt = s.now().UTC()
	return s.repo.UpdateLocation(ctx, location)
}

func (s *LocationService) ArchiveLocation(ctx context.Context, actor AccessClaims, locationID uuid.UUID) (domain.Location, error) {
	if !canManageCustomers(actor) {
		return domain.Location{}, domain.ErrForbidden
	}
	companyID, err := customerReadScope(actor)
	if err != nil {
		return domain.Location{}, err
	}
	return s.repo.ArchiveLocation(ctx, companyID, locationID, s.now().UTC())
}

func (s *LocationService) ListLocationAssets(ctx context.Context, actor AccessClaims, locationID uuid.UUID) ([]json.RawMessage, error) {
	if !canReadCustomers(actor) {
		return nil, domain.ErrForbidden
	}
	companyID, err := customerReadScope(actor)
	if err != nil {
		return nil, err
	}
	return s.repo.ListLocationAssets(ctx, companyID, locationID)
}

func customerReadScope(actor AccessClaims) (*uuid.UUID, error) {
	if actor.Role == domain.RoleSuperAdmin {
		return nil, nil
	}
	if actor.CompanyID == uuid.Nil {
		return nil, domain.ErrForbidden
	}
	companyID := actor.CompanyID
	return &companyID, nil
}

func normalizeLocationTag(value string) string {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case "primary":
		return "Primary"
	case "branch":
		return "Branch"
	case "regional":
		return "Regional"
	case "site":
		return "Site"
	default:
		return strings.TrimSpace(value)
	}
}

func validLocationTag(value string) bool {
	switch value {
	case "Primary", "Branch", "Regional", "Site":
		return true
	default:
		return false
	}
}

func resolveResourceCompany(actor AccessClaims, rawCompanyID string, fields map[string]string) (uuid.UUID, error) {
	if actor.Role != domain.RoleSuperAdmin {
		if actor.CompanyID == uuid.Nil {
			return uuid.Nil, domain.ErrForbidden
		}
		return actor.CompanyID, nil
	}
	companyID, err := uuid.Parse(strings.TrimSpace(rawCompanyID))
	if err != nil {
		fields["company_id"] = "company_id must be a valid UUID"
		return uuid.Nil, &domain.ValidationError{Message: "invalid location input", Fields: fields}
	}
	return companyID, nil
}
