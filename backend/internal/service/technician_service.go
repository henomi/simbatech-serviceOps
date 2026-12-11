package service

import (
	"context"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
	"github.com/henomi/simbatech-serviceOps.git/internal/repository"
)

type TechnicianService struct {
	repo          repository.TechnicianRepository
	authRepo      repository.AuthRepository
	workOrderRepo repository.WorkOrderRepository
	now           func() time.Time
}

func NewTechnicianService(repo repository.TechnicianRepository, authRepo repository.AuthRepository, workOrderRepo repository.WorkOrderRepository) *TechnicianService {
	return &TechnicianService{repo: repo, authRepo: authRepo, workOrderRepo: workOrderRepo, now: time.Now}
}

func (s *TechnicianService) CreateTechnician(ctx context.Context, actor AccessClaims, req domain.CreateTechnicianRequest) (domain.Technician, error) {
	if !canManageTechnicians(actor) {
		return domain.Technician{}, domain.ErrForbidden
	}
	companyID, err := s.resolveCompany(actor, req.CompanyID)
	if err != nil {
		return domain.Technician{}, err
	}
	userID, err := uuid.Parse(strings.TrimSpace(req.UserID))
	if err != nil {
		return domain.Technician{}, invalidTechnicianField("user_id", "user_id must be a valid UUID")
	}
	user, err := s.authRepo.GetUserByID(ctx, userID)
	if err != nil {
		return domain.Technician{}, err
	}
	if user.CompanyID != companyID {
		return domain.Technician{}, domain.ErrForbidden
	}
	if user.Role != domain.RoleTechnician {
		return domain.Technician{}, invalidTechnicianField("user_id", "user must have technician role")
	}
	availability := strings.TrimSpace(req.Availability)
	if availability == "" {
		availability = "Available"
	}
	fields := make(map[string]string)
	if !validAvailability(availability) {
		fields["availability"] = "availability is invalid"
	}
	if len(fields) > 0 {
		return domain.Technician{}, &domain.ValidationError{Message: "invalid technician input", Fields: fields}
	}
	now := s.now().UTC()
	technician := domain.Technician{
		ID: userID, CompanyID: companyID, Name: strings.TrimSpace(user.FirstName + " " + user.LastName),
		TeamID: strings.TrimSpace(req.TeamID), TeamName: strings.TrimSpace(req.TeamName),
		Phone: strings.TrimSpace(req.Phone), Email: user.Email, City: strings.TrimSpace(req.City),
		Availability: availability, Skills: normalizeStrings(req.Skills), Certifications: normalizeStrings(req.Certifications),
		IsActive: user.IsActive, CreatedAt: now, UpdatedAt: now,
	}
	technician.Initials = initials(technician.Name)
	if err := s.repo.CreateTechnician(ctx, technician); err != nil {
		return domain.Technician{}, err
	}
	return s.repo.GetTechnician(ctx, &companyID, technician.ID)
}

func (s *TechnicianService) ListTechnicians(ctx context.Context, actor AccessClaims, filter domain.TechnicianFilter) (domain.TechnicianListResponse, error) {
	if !canReadTechnicians(actor) {
		return domain.TechnicianListResponse{}, domain.ErrForbidden
	}
	companyID, err := technicianReadScope(actor)
	if err != nil {
		return domain.TechnicianListResponse{}, err
	}
	filter.CompanyID = companyID
	filter.Limit = normalizeLimit(filter.Limit)
	if filter.Offset < 0 {
		filter.Offset = 0
	}
	technicians, total, err := s.repo.ListTechnicians(ctx, filter)
	if err != nil {
		return domain.TechnicianListResponse{}, err
	}
	for i := range technicians {
		if err := s.applyPerformance(ctx, &technicians[i]); err != nil {
			return domain.TechnicianListResponse{}, err
		}
	}
	return domain.TechnicianListResponse{Technicians: technicians, Total: total}, nil
}

func (s *TechnicianService) GetTechnician(ctx context.Context, actor AccessClaims, id uuid.UUID) (domain.Technician, error) {
	if !canReadTechnicians(actor) {
		return domain.Technician{}, domain.ErrForbidden
	}
	companyID, err := technicianReadScope(actor)
	if err != nil {
		return domain.Technician{}, err
	}
	technician, err := s.repo.GetTechnician(ctx, companyID, id)
	if err != nil {
		return domain.Technician{}, err
	}
	if err := s.applyPerformance(ctx, &technician); err != nil {
		return domain.Technician{}, err
	}
	return technician, nil
}

func (s *TechnicianService) UpdateTechnician(ctx context.Context, actor AccessClaims, id uuid.UUID, req domain.UpdateTechnicianRequest) (domain.Technician, error) {
	if !canManageTechnicians(actor) {
		return domain.Technician{}, domain.ErrForbidden
	}
	companyID, err := technicianReadScope(actor)
	if err != nil {
		return domain.Technician{}, err
	}
	technician, err := s.repo.GetTechnician(ctx, companyID, id)
	if err != nil {
		return domain.Technician{}, err
	}
	fields := make(map[string]string)
	if req.TeamID != nil {
		technician.TeamID = strings.TrimSpace(*req.TeamID)
	}
	if req.TeamName != nil {
		technician.TeamName = strings.TrimSpace(*req.TeamName)
	}
	if req.Phone != nil {
		technician.Phone = strings.TrimSpace(*req.Phone)
	}
	if req.City != nil {
		technician.City = strings.TrimSpace(*req.City)
	}
	if req.Availability != nil {
		status := strings.TrimSpace(*req.Availability)
		if !validAvailability(status) {
			fields["availability"] = "availability is invalid"
		} else {
			technician.Availability = status
		}
	}
	if req.Skills != nil {
		technician.Skills = normalizeStrings(req.Skills)
	}
	if req.Certifications != nil {
		technician.Certifications = normalizeStrings(req.Certifications)
	}
	if req.IsActive != nil {
		technician.IsActive = *req.IsActive
	}
	if len(fields) > 0 {
		return domain.Technician{}, &domain.ValidationError{Message: "invalid technician update", Fields: fields}
	}
	technician.UpdatedAt = s.now().UTC()
	updated, err := s.repo.UpdateTechnician(ctx, technician)
	if err != nil {
		return domain.Technician{}, err
	}
	if err := s.applyPerformance(ctx, &updated); err != nil {
		return domain.Technician{}, err
	}
	return updated, nil
}

func (s *TechnicianService) DeactivateTechnician(ctx context.Context, actor AccessClaims, id uuid.UUID) (domain.Technician, error) {
	if !canManageTechnicians(actor) {
		return domain.Technician{}, domain.ErrForbidden
	}
	companyID, err := technicianReadScope(actor)
	if err != nil {
		return domain.Technician{}, err
	}
	return s.repo.DeactivateTechnician(ctx, companyID, id, s.now().UTC())
}

func (s *TechnicianService) GetAvailability(ctx context.Context, actor AccessClaims, id uuid.UUID) (domain.TechnicianAvailability, error) {
	companyID, err := technicianReadScope(actor)
	if err != nil {
		return domain.TechnicianAvailability{}, err
	}
	if !canReadTechnicians(actor) {
		return domain.TechnicianAvailability{}, domain.ErrForbidden
	}
	return s.repo.GetAvailability(ctx, companyID, id)
}

func (s *TechnicianService) UpdateAvailability(ctx context.Context, actor AccessClaims, id uuid.UUID, req domain.UpdateTechnicianAvailabilityRequest) (domain.TechnicianAvailability, error) {
	if !canManageTechnicians(actor) && actor.UserID != id {
		return domain.TechnicianAvailability{}, domain.ErrForbidden
	}
	companyID, err := technicianReadScope(actor)
	if err != nil {
		return domain.TechnicianAvailability{}, err
	}
	status := strings.TrimSpace(req.Status)
	if !validAvailability(status) {
		return domain.TechnicianAvailability{}, invalidTechnicianField("status", "status is invalid")
	}
	var availableFrom, availableTo *time.Time
	if strings.TrimSpace(req.AvailableFrom) != "" {
		value, err := time.Parse(time.RFC3339, strings.TrimSpace(req.AvailableFrom))
		if err != nil {
			return domain.TechnicianAvailability{}, invalidTechnicianField("available_from", "available_from must be RFC3339")
		}
		availableFrom = &value
	}
	if strings.TrimSpace(req.AvailableTo) != "" {
		value, err := time.Parse(time.RFC3339, strings.TrimSpace(req.AvailableTo))
		if err != nil {
			return domain.TechnicianAvailability{}, invalidTechnicianField("available_to", "available_to must be RFC3339")
		}
		availableTo = &value
	}
	availability := domain.TechnicianAvailability{TechnicianID: id.String(), Status: status,
		AvailableFrom: availableFrom, AvailableTo: availableTo, UpdatedAt: s.now().UTC()}
	return s.repo.UpdateAvailability(ctx, companyID, id, availability)
}

func (s *TechnicianService) UpdateLocation(ctx context.Context, actor AccessClaims, id uuid.UUID, req domain.UpdateTechnicianLocationRequest) (domain.Technician, error) {
	if !canManageTechnicians(actor) && actor.UserID != id {
		return domain.Technician{}, domain.ErrForbidden
	}
	companyID, err := technicianReadScope(actor)
	if err != nil {
		return domain.Technician{}, err
	}
	if req.Latitude < -90 || req.Latitude > 90 || req.Longitude < -180 || req.Longitude > 180 {
		return domain.Technician{}, &domain.ValidationError{Message: "invalid technician location", Fields: map[string]string{"latitude": "latitude or longitude is out of range"}}
	}
	now := s.now().UTC()
	return s.repo.UpdateLocation(ctx, companyID, id, &req.Latitude, &req.Longitude, now)
}

func (s *TechnicianService) GetPerformance(ctx context.Context, actor AccessClaims, id uuid.UUID) (domain.TechnicianPerformance, error) {
	if !canReadTechnicians(actor) {
		return domain.TechnicianPerformance{}, domain.ErrForbidden
	}
	companyID, err := technicianReadScope(actor)
	if err != nil {
		return domain.TechnicianPerformance{}, err
	}
	technician, err := s.repo.GetTechnician(ctx, companyID, id)
	if err != nil {
		return domain.TechnicianPerformance{}, err
	}
	if err := s.applyPerformance(ctx, &technician); err != nil {
		return domain.TechnicianPerformance{}, err
	}
	return domain.TechnicianPerformance{
		TechnicianID: id.String(), ActiveJobsCount: technician.ActiveJobsCount,
		CompletedMonthCount: technician.CompletedMonthCount, FirstTimeFixRate: technician.FirstTimeFixRate,
		AvgRating: technician.AvgRating, UtilizationPct: technician.UtilizationPct,
	}, nil
}

func (s *TechnicianService) GetTechnicianWorkOrders(ctx context.Context, actor AccessClaims, id uuid.UUID) (domain.WorkOrderListResponse, error) {
	if !canReadTechnicians(actor) {
		return domain.WorkOrderListResponse{}, domain.ErrForbidden
	}
	companyID, err := technicianReadScope(actor)
	if err != nil {
		return domain.WorkOrderListResponse{}, err
	}
	if _, err := s.repo.GetTechnician(ctx, companyID, id); err != nil {
		return domain.WorkOrderListResponse{}, err
	}
	filter := domain.WorkOrderFilter{CompanyID: companyID, AssignedTech: id.String(), Limit: 100}
	workOrders, total, err := s.workOrderRepo.ListWorkOrders(ctx, filter)
	if err != nil {
		return domain.WorkOrderListResponse{}, err
	}
	return domain.WorkOrderListResponse{WorkOrders: workOrders, Total: total}, nil
}

func (s *TechnicianService) applyPerformance(ctx context.Context, technician *domain.Technician) error {
	companyID := &technician.CompanyID
	workOrders, _, err := s.workOrderRepo.ListWorkOrders(ctx, domain.WorkOrderFilter{
		CompanyID: companyID, AssignedTech: technician.ID.String(), Limit: 1000,
	})
	if err != nil {
		return err
	}
	active, completedMonth := 0, 0
	now := s.now().UTC()
	for _, workOrder := range workOrders {
		switch workOrder.Status {
		case "Assigned", "Accepted", "In Progress", "On Hold", "Scheduled":
			active++
		case "Completed", "Approved", "Closed":
			if workOrder.CreatedAt.Year() == now.Year() && workOrder.CreatedAt.Month() == now.Month() {
				completedMonth++
			}
		}
	}
	technician.ActiveJobsCount = active
	technician.CompletedMonthCount = completedMonth
	if len(workOrders) > 0 {
		technician.UtilizationPct = float64(active) / float64(len(workOrders)) * 100
	}
	return nil
}

func canManageTechnicians(actor AccessClaims) bool {
	return actor.Role == domain.RoleSuperAdmin || actor.Role == domain.RoleAdmin || actor.Role == domain.RoleManager
}
func canReadTechnicians(actor AccessClaims) bool {
	return actor.Role == domain.RoleSuperAdmin || actor.Role == domain.RoleAdmin || actor.Role == domain.RoleManager || actor.Role == domain.RoleTechnician
}
func technicianReadScope(actor AccessClaims) (*uuid.UUID, error) {
	if actor.Role == domain.RoleSuperAdmin {
		return nil, nil
	}
	if actor.CompanyID == uuid.Nil {
		return nil, domain.ErrForbidden
	}
	return &actor.CompanyID, nil
}
func (s *TechnicianService) resolveCompany(actor AccessClaims, raw string) (uuid.UUID, error) {
	if actor.Role == domain.RoleSuperAdmin && strings.TrimSpace(raw) != "" {
		id, err := uuid.Parse(raw)
		if err != nil {
			return uuid.Nil, invalidTechnicianField("company_id", "company_id must be a valid UUID")
		}
		return id, nil
	}
	if actor.CompanyID == uuid.Nil {
		return uuid.Nil, domain.ErrForbidden
	}
	return actor.CompanyID, nil
}
func validAvailability(value string) bool {
	switch value {
	case "Available", "On Job", "Off Duty", "On Leave":
		return true
	}
	return false
}
func normalizeStrings(values []string) []string {
	result := make([]string, 0, len(values))
	seen := make(map[string]bool)
	for _, value := range values {
		value = strings.TrimSpace(value)
		key := strings.ToLower(value)
		if value != "" && !seen[key] {
			seen[key] = true
			result = append(result, value)
		}
	}
	return result
}
func initials(name string) string {
	parts := strings.Fields(name)
	result := ""
	for _, part := range parts {
		if part != "" {
			result += strings.ToUpper(part[:1])
		}
		if len(result) >= 2 {
			break
		}
	}
	return result
}
func invalidTechnicianField(field, message string) error {
	return &domain.ValidationError{Message: "invalid technician input", Fields: map[string]string{field: message}}
}
