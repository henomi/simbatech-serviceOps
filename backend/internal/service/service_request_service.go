package service

import (
	"context"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
	"github.com/henomi/simbatech-serviceOps.git/internal/repository"
)

type ServiceRequestService struct {
	repo         repository.ServiceRequestRepository
	customerRepo repository.CustomerRepository
	locationRepo repository.LocationRepository
	assetRepo    repository.AssetRepository
	now          func() time.Time
}

func NewServiceRequestService(
	repo repository.ServiceRequestRepository,
	customerRepo repository.CustomerRepository,
	locationRepo repository.LocationRepository,
	assetRepo repository.AssetRepository,
) *ServiceRequestService {
	return &ServiceRequestService{
		repo: repo, customerRepo: customerRepo, locationRepo: locationRepo, assetRepo: assetRepo, now: time.Now,
	}
}

func (s *ServiceRequestService) CreateServiceRequest(
	ctx context.Context,
	actor AccessClaims,
	req domain.CreateServiceRequestRequest,
) (domain.ServiceRequest, error) {
	if !canReadCustomers(actor) {
		return domain.ServiceRequest{}, domain.ErrForbidden
	}
	companyID, err := s.resolveCompany(actor, req.CompanyID)
	if err != nil {
		return domain.ServiceRequest{}, err
	}
	fields := make(map[string]string)
	customerID := parseServiceRequestUUID(req.CustomerID, "customer_id", fields)
	locationID := parseServiceRequestUUID(req.LocationID, "location_id", fields)
	var assetID *uuid.UUID
	if strings.TrimSpace(req.AssetID) != "" {
		id := parseServiceRequestUUID(req.AssetID, "asset_id", fields)
		assetID = &id
	}
	title := strings.TrimSpace(req.Title)
	description := strings.TrimSpace(req.Description)
	category := strings.TrimSpace(req.Category)
	priority := normalizeServiceRequestPriority(req.Priority)
	source := normalizeServiceRequestSource(req.Source)
	if title == "" {
		fields["title"] = "title is required"
	}
	if description == "" {
		fields["description"] = "description is required"
	}
	if category == "" {
		fields["category"] = "category is required"
	}
	if !validServiceRequestPriority(priority) {
		fields["priority"] = "priority must be Critical, High, Medium, or Low"
	}
	if !validServiceRequestSource(source) {
		fields["source"] = "source is invalid"
	}
	if len(fields) > 0 {
		return domain.ServiceRequest{}, &domain.ValidationError{Message: "invalid service request input", Fields: fields}
	}
	if _, err := s.customerRepo.GetCustomer(ctx, &companyID, customerID); err != nil {
		return domain.ServiceRequest{}, err
	}
	location, err := s.locationRepo.GetLocation(ctx, &companyID, locationID)
	if err != nil {
		return domain.ServiceRequest{}, err
	}
	if location.CustomerID != customerID {
		return domain.ServiceRequest{}, &domain.ValidationError{Message: "invalid service request input", Fields: map[string]string{
			"location_id": "location must belong to the selected customer",
		}}
	}
	if assetID != nil {
		asset, err := s.assetRepo.GetAsset(ctx, &companyID, *assetID)
		if err != nil {
			return domain.ServiceRequest{}, err
		}
		if asset.CustomerID != customerID || asset.LocationID != locationID {
			return domain.ServiceRequest{}, &domain.ValidationError{Message: "invalid service request input", Fields: map[string]string{
				"asset_id": "asset must belong to the selected customer and location",
			}}
		}
	}
	now := s.now().UTC()
	request := domain.ServiceRequest{
		ID: uuid.New(), CompanyID: companyID, CustomerID: customerID, LocationID: locationID, AssetID: assetID,
		Title: title, Description: description, Category: category, Priority: priority, Status: "New",
		Source: source, PreferredDate: strings.TrimSpace(req.PreferredDate), SubmittedBy: actor.Email,
		SubmittedAt: now, Timeline: []domain.ServiceRequestEvent{}, CreatedAt: now, UpdatedAt: now,
	}
	s.appendEvent(&request, actor, "Submitted "+priority+" service request", "", requestToneForPriority(priority))
	if err := s.repo.CreateServiceRequest(ctx, request); err != nil {
		return domain.ServiceRequest{}, err
	}
	return request, nil
}

func (s *ServiceRequestService) ListServiceRequests(
	ctx context.Context,
	actor AccessClaims,
	filter domain.ServiceRequestFilter,
) (domain.ServiceRequestListResponse, error) {
	if !canReadCustomers(actor) {
		return domain.ServiceRequestListResponse{}, domain.ErrForbidden
	}
	if actor.Role != domain.RoleSuperAdmin {
		if actor.CompanyID == uuid.Nil {
			return domain.ServiceRequestListResponse{}, domain.ErrForbidden
		}
		companyID := actor.CompanyID
		filter.CompanyID = &companyID
	}
	if filter.CustomerID != nil {
		if _, err := s.customerRepo.GetCustomer(ctx, filter.CompanyID, *filter.CustomerID); err != nil {
			return domain.ServiceRequestListResponse{}, err
		}
	}
	if filter.Status != "" && !validServiceRequestStatus(filter.Status) {
		return domain.ServiceRequestListResponse{}, &domain.ValidationError{Message: "invalid service request status", Fields: map[string]string{
			"status": "status is invalid",
		}}
	}
	filter.Limit = normalizeLimit(filter.Limit)
	if filter.Offset < 0 {
		filter.Offset = 0
	}
	requests, total, err := s.repo.ListServiceRequests(ctx, filter)
	if err != nil {
		return domain.ServiceRequestListResponse{}, err
	}
	return domain.ServiceRequestListResponse{ServiceRequests: requests, Total: total}, nil
}

func (s *ServiceRequestService) GetServiceRequest(
	ctx context.Context,
	actor AccessClaims,
	requestID uuid.UUID,
) (domain.ServiceRequest, error) {
	if !canReadCustomers(actor) {
		return domain.ServiceRequest{}, domain.ErrForbidden
	}
	companyID, err := customerReadScope(actor)
	if err != nil {
		return domain.ServiceRequest{}, err
	}
	return s.repo.GetServiceRequest(ctx, companyID, requestID)
}

func (s *ServiceRequestService) UpdateServiceRequest(
	ctx context.Context,
	actor AccessClaims,
	requestID uuid.UUID,
	req domain.UpdateServiceRequestRequest,
) (domain.ServiceRequest, error) {
	if !canManageCustomers(actor) {
		return domain.ServiceRequest{}, domain.ErrForbidden
	}
	request, err := s.getScoped(ctx, actor, requestID)
	if err != nil {
		return domain.ServiceRequest{}, err
	}
	if request.Status == "Converted to WO" || request.Status == "Rejected" || request.Status == "Closed" {
		return domain.ServiceRequest{}, &domain.ValidationError{Message: "request is no longer editable", Fields: map[string]string{
			"status": "converted, rejected, or closed requests cannot be edited",
		}}
	}
	fields := make(map[string]string)
	if req.Title != nil {
		request.Title = strings.TrimSpace(*req.Title)
		if request.Title == "" {
			fields["title"] = "title cannot be empty"
		}
	}
	if req.Description != nil {
		request.Description = strings.TrimSpace(*req.Description)
		if request.Description == "" {
			fields["description"] = "description cannot be empty"
		}
	}
	if req.Category != nil {
		request.Category = strings.TrimSpace(*req.Category)
		if request.Category == "" {
			fields["category"] = "category cannot be empty"
		}
	}
	if req.Priority != nil {
		request.Priority = normalizeServiceRequestPriority(*req.Priority)
		if !validServiceRequestPriority(request.Priority) {
			fields["priority"] = "priority must be Critical, High, Medium, or Low"
		}
	}
	if req.PreferredDate != nil {
		request.PreferredDate = strings.TrimSpace(*req.PreferredDate)
	}
	if len(fields) > 0 {
		return domain.ServiceRequest{}, &domain.ValidationError{Message: "invalid service request update", Fields: fields}
	}
	request.UpdatedAt = s.now().UTC()
	s.appendEvent(&request, actor, "Updated service request details", "", "info")
	return s.repo.UpdateServiceRequest(ctx, request)
}

func (s *ServiceRequestService) UpdateServiceRequestStatus(
	ctx context.Context,
	actor AccessClaims,
	requestID uuid.UUID,
	req domain.UpdateServiceRequestStatusRequest,
) (domain.ServiceRequest, error) {
	if !canManageCustomers(actor) {
		return domain.ServiceRequest{}, domain.ErrForbidden
	}
	status := normalizeServiceRequestStatus(req.Status)
	if !validServiceRequestStatus(status) {
		return domain.ServiceRequest{}, &domain.ValidationError{Message: "invalid service request status", Fields: map[string]string{
			"status": "status is invalid",
		}}
	}
	if status == "Converted to WO" {
		return domain.ServiceRequest{}, &domain.ValidationError{Message: "use the convert action to create a work order", Fields: map[string]string{
			"status": "status cannot be changed directly to Converted to WO",
		}}
	}
	if status == "Rejected" && strings.TrimSpace(req.Note) == "" {
		return domain.ServiceRequest{}, &domain.ValidationError{Message: "rejection reason is required", Fields: map[string]string{
			"note": "note is required when rejecting a request",
		}}
	}
	return s.changeStatus(ctx, actor, requestID, status, strings.TrimSpace(req.Note), strings.TrimSpace(req.AssignedTeamID))
}

func (s *ServiceRequestService) ApproveServiceRequest(
	ctx context.Context,
	actor AccessClaims,
	requestID uuid.UUID,
	assignedTeamID string,
) (domain.ServiceRequest, error) {
	if !canManageCustomers(actor) {
		return domain.ServiceRequest{}, domain.ErrForbidden
	}
	return s.changeStatus(ctx, actor, requestID, "Accepted", "Approved for field service", strings.TrimSpace(assignedTeamID))
}

func (s *ServiceRequestService) RejectServiceRequest(
	ctx context.Context,
	actor AccessClaims,
	requestID uuid.UUID,
	reason string,
) (domain.ServiceRequest, error) {
	if !canManageCustomers(actor) {
		return domain.ServiceRequest{}, domain.ErrForbidden
	}
	reason = strings.TrimSpace(reason)
	if reason == "" {
		return domain.ServiceRequest{}, &domain.ValidationError{Message: "rejection reason is required", Fields: map[string]string{
			"reason": "reason is required",
		}}
	}
	return s.changeStatus(ctx, actor, requestID, "Rejected", reason, "")
}

func (s *ServiceRequestService) ArchiveServiceRequest(
	ctx context.Context,
	actor AccessClaims,
	requestID uuid.UUID,
) (domain.ServiceRequest, error) {
	if !canManageCustomers(actor) {
		return domain.ServiceRequest{}, domain.ErrForbidden
	}
	request, err := s.getScoped(ctx, actor, requestID)
	if err != nil {
		return domain.ServiceRequest{}, err
	}
	if request.Status == "Converted to WO" || request.Status == "Rejected" || request.Status == "Closed" {
		return domain.ServiceRequest{}, &domain.ValidationError{Message: "request cannot be cancelled", Fields: map[string]string{
			"status": "converted, rejected, or closed requests cannot be cancelled",
		}}
	}
	now := s.now().UTC()
	request.Status = "Closed"
	request.ArchivedAt = &now
	request.UpdatedAt = now
	s.appendEvent(&request, actor, "Cancelled and archived service request", "", "warning")
	return s.repo.UpdateServiceRequest(ctx, request)
}

func (s *ServiceRequestService) ConvertServiceRequest(
	ctx context.Context,
	actor AccessClaims,
	requestID uuid.UUID,
	req domain.ConvertServiceRequestRequest,
) (domain.ServiceRequestConversion, error) {
	if !canManageCustomers(actor) {
		return domain.ServiceRequestConversion{}, domain.ErrForbidden
	}
	request, err := s.getScoped(ctx, actor, requestID)
	if err != nil {
		return domain.ServiceRequestConversion{}, err
	}
	if request.LinkedWorkOrderID != nil {
		return domain.ServiceRequestConversion{}, domain.ErrServiceRequestAlreadyConverted
	}
	if request.Status == "Rejected" || request.Status == "Closed" {
		return domain.ServiceRequestConversion{}, &domain.ValidationError{Message: "request cannot be converted", Fields: map[string]string{
			"status": "rejected or closed requests cannot be converted",
		}}
	}
	workOrderType := strings.TrimSpace(req.WorkOrderType)
	if workOrderType == "" {
		if request.Priority == "Critical" {
			workOrderType = "Emergency"
		} else {
			workOrderType = "Corrective"
		}
	}
	if !validConvertedWorkOrderType(workOrderType) {
		return domain.ServiceRequestConversion{}, &domain.ValidationError{Message: "invalid work order type", Fields: map[string]string{
			"work_order_type": "work_order_type is invalid",
		}}
	}
	scheduledDate := strings.TrimSpace(req.ScheduledDate)
	if scheduledDate == "" {
		scheduledDate = request.PreferredDate
	}
	scheduledStart := strings.TrimSpace(req.ScheduledStart)
	if scheduledStart == "" {
		scheduledStart = "10:00"
	}
	now := s.now().UTC()
	workOrderID := uuid.New()
	request.Status = "Converted to WO"
	request.LinkedWorkOrderID = &workOrderID
	request.UpdatedAt = now
	s.appendEvent(&request, actor, "Converted to Work Order "+workOrderID.String(), "", "success")
	conversion := domain.ServiceRequestConversion{
		ServiceRequest: request, WorkOrderID: workOrderID, WorkOrderType: workOrderType,
		ScheduledDate: scheduledDate, ScheduledStart: scheduledStart,
	}
	return s.repo.ConvertServiceRequest(ctx, request, conversion)
}

func (s *ServiceRequestService) ListServiceRequestHistory(
	ctx context.Context,
	actor AccessClaims,
	requestID uuid.UUID,
) ([]domain.ServiceRequestEvent, error) {
	request, err := s.GetServiceRequest(ctx, actor, requestID)
	if err != nil {
		return nil, err
	}
	if request.Timeline == nil {
		return []domain.ServiceRequestEvent{}, nil
	}
	return request.Timeline, nil
}

func (s *ServiceRequestService) changeStatus(
	ctx context.Context,
	actor AccessClaims,
	requestID uuid.UUID,
	status string,
	note string,
	assignedTeamID string,
) (domain.ServiceRequest, error) {
	request, err := s.getScoped(ctx, actor, requestID)
	if err != nil {
		return domain.ServiceRequest{}, err
	}
	if request.Status == "Converted to WO" || request.Status == "Rejected" || request.Status == "Closed" {
		return domain.ServiceRequest{}, &domain.ValidationError{Message: "request status is final", Fields: map[string]string{
			"status": "converted or closed requests cannot be changed",
		}}
	}
	oldStatus := request.Status
	request.Status = status
	if assignedTeamID != "" {
		request.AssignedTeamID = assignedTeamID
	}
	if status == "Rejected" {
		request.RejectionReason = note
	}
	request.UpdatedAt = s.now().UTC()
	tone := "info"
	if status == "Rejected" {
		tone = "danger"
	} else if status == "Accepted" {
		tone = "success"
	}
	s.appendEvent(&request, actor, "Changed status from "+oldStatus+" to "+status, note, tone)
	return s.repo.UpdateServiceRequest(ctx, request)
}

func (s *ServiceRequestService) getScoped(ctx context.Context, actor AccessClaims, requestID uuid.UUID) (domain.ServiceRequest, error) {
	companyID, err := customerReadScope(actor)
	if err != nil {
		return domain.ServiceRequest{}, err
	}
	return s.repo.GetServiceRequest(ctx, companyID, requestID)
}

func (s *ServiceRequestService) resolveCompany(actor AccessClaims, rawCompanyID string) (uuid.UUID, error) {
	if actor.Role != domain.RoleSuperAdmin {
		if actor.CompanyID == uuid.Nil {
			return uuid.Nil, domain.ErrForbidden
		}
		return actor.CompanyID, nil
	}
	companyID, err := uuid.Parse(strings.TrimSpace(rawCompanyID))
	if err != nil {
		return uuid.Nil, &domain.ValidationError{Message: "invalid company_id", Fields: map[string]string{
			"company_id": "company_id is required and must be a valid UUID for platform admin",
		}}
	}
	return companyID, nil
}

func (s *ServiceRequestService) appendEvent(request *domain.ServiceRequest, actor AccessClaims, action, note, tone string) {
	request.Timeline = append(request.Timeline, domain.ServiceRequestEvent{
		ID: uuid.New(), Timestamp: s.now().UTC(), ActorName: actor.Email, ActorRole: actor.Role,
		Action: action, Note: note, Tone: tone,
	})
}

func parseServiceRequestUUID(raw, field string, fields map[string]string) uuid.UUID {
	id, err := uuid.Parse(strings.TrimSpace(raw))
	if err != nil {
		fields[field] = field + " must be a valid UUID"
	}
	return id
}

func normalizeServiceRequestPriority(value string) string {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case "critical":
		return "Critical"
	case "high":
		return "High"
	case "medium":
		return "Medium"
	case "low":
		return "Low"
	default:
		return strings.TrimSpace(value)
	}
}

func validServiceRequestPriority(value string) bool {
	return value == "Critical" || value == "High" || value == "Medium" || value == "Low"
}

func normalizeServiceRequestSource(value string) string {
	if strings.TrimSpace(value) == "" {
		return "Dispatcher Intake"
	}
	return strings.TrimSpace(value)
}

func validServiceRequestSource(value string) bool {
	switch value {
	case "Customer Portal", "Dispatcher Intake", "Phone / Email", "Preventive Trigger":
		return true
	default:
		return false
	}
}

func normalizeServiceRequestStatus(value string) string {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case "new":
		return "New"
	case "under review":
		return "Under Review"
	case "accepted":
		return "Accepted"
	case "rejected":
		return "Rejected"
	case "needs info":
		return "Needs Info"
	case "converted to wo":
		return "Converted to WO"
	case "closed":
		return "Closed"
	default:
		return strings.TrimSpace(value)
	}
}

func validServiceRequestStatus(value string) bool {
	switch value {
	case "New", "Under Review", "Accepted", "Rejected", "Needs Info", "Converted to WO", "Closed":
		return true
	default:
		return false
	}
}

func validConvertedWorkOrderType(value string) bool {
	switch value {
	case "Corrective", "Preventive", "Installation", "Inspection", "Emergency", "General", "Warranty":
		return true
	default:
		return false
	}
}

func requestToneForPriority(priority string) string {
	if priority == "Critical" {
		return "danger"
	}
	return "info"
}
