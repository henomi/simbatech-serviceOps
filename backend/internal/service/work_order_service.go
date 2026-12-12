package service

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"math"
	"path/filepath"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
	"github.com/henomi/simbatech-serviceOps.git/internal/repository"
)

const MaxWorkOrderAttachmentBytes = 10 << 20

type WorkOrderService struct {
	repo         repository.WorkOrderRepository
	customerRepo repository.CustomerRepository
	locationRepo repository.LocationRepository
	assetRepo    repository.AssetRepository
	now          func() time.Time
}

func NewWorkOrderService(
	repo repository.WorkOrderRepository,
	customerRepo repository.CustomerRepository,
	locationRepo repository.LocationRepository,
	assetRepo repository.AssetRepository,
) *WorkOrderService {
	return &WorkOrderService{
		repo: repo, customerRepo: customerRepo, locationRepo: locationRepo, assetRepo: assetRepo, now: time.Now,
	}
}

func (s *WorkOrderService) CreateWorkOrder(
	ctx context.Context,
	actor AccessClaims,
	req domain.CreateWorkOrderRequest,
) (domain.WorkOrder, error) {
	if !canManageCustomers(actor) {
		return domain.WorkOrder{}, domain.ErrForbidden
	}
	companyID, err := s.resolveWorkOrderCompany(actor, req.CompanyID)
	if err != nil {
		return domain.WorkOrder{}, err
	}
	fields := make(map[string]string)
	customerID := parseServiceRequestUUID(req.CustomerID, "customer_id", fields)
	locationID := parseServiceRequestUUID(req.LocationID, "location_id", fields)
	var assetID *uuid.UUID
	if strings.TrimSpace(req.AssetID) != "" {
		id := parseServiceRequestUUID(req.AssetID, "asset_id", fields)
		assetID = &id
	}
	if strings.TrimSpace(req.SourceRequestID) != "" {
		fields["source_request_id"] = "work orders from service requests must use the convert endpoint"
	}
	title := strings.TrimSpace(req.Title)
	description := strings.TrimSpace(req.Description)
	category := strings.TrimSpace(req.Category)
	workOrderType := strings.TrimSpace(req.Type)
	priority := normalizeServiceRequestPriority(req.Priority)
	status := normalizeWorkOrderStatus(req.Status)
	if title == "" {
		fields["title"] = "title is required"
	}
	if category == "" {
		fields["category"] = "category is required"
	}
	if !validConvertedWorkOrderType(workOrderType) {
		fields["type"] = "type is invalid"
	}
	if !validServiceRequestPriority(priority) {
		fields["priority"] = "priority must be Critical, High, Medium, or Low"
	}
	if !validWorkOrderStatus(status) {
		fields["status"] = "status is invalid"
	}
	if req.EstimatedDurationHours <= 0 || req.EstimatedDurationHours > 1000 ||
		math.IsNaN(req.EstimatedDurationHours) || math.IsInf(req.EstimatedDurationHours, 0) {
		fields["estimated_duration_hours"] = "estimated_duration_hours must be greater than 0 and no more than 1000"
	}
	scheduledDate, dateErr := time.Parse("2006-01-02", strings.TrimSpace(req.ScheduledDate))
	if dateErr != nil {
		fields["scheduled_date"] = "scheduled_date must use YYYY-MM-DD format"
	}
	startTime, timeErr := time.Parse("15:04", strings.TrimSpace(req.ScheduledStart))
	if timeErr != nil {
		fields["scheduled_start"] = "scheduled_start must use HH:MM format"
	}
	if req.EstimatedCostETB < 0 {
		fields["estimated_cost_etb"] = "estimated_cost_etb cannot be negative"
	}
	if len(fields) > 0 {
		return domain.WorkOrder{}, &domain.ValidationError{Message: "invalid work order input", Fields: fields}
	}
	if _, err := s.customerRepo.GetCustomer(ctx, &companyID, customerID); err != nil {
		return domain.WorkOrder{}, err
	}
	location, err := s.locationRepo.GetLocation(ctx, &companyID, locationID)
	if err != nil {
		return domain.WorkOrder{}, err
	}
	if location.CustomerID != customerID {
		return domain.WorkOrder{}, &domain.ValidationError{Message: "invalid work order input", Fields: map[string]string{
			"location_id": "location must belong to the selected customer",
		}}
	}
	if assetID != nil {
		asset, err := s.assetRepo.GetAsset(ctx, &companyID, *assetID)
		if err != nil {
			return domain.WorkOrder{}, err
		}
		if asset.CustomerID != customerID || asset.LocationID != locationID {
			return domain.WorkOrder{}, &domain.ValidationError{Message: "invalid work order input", Fields: map[string]string{
				"asset_id": "asset must belong to the selected customer and location",
			}}
		}
	}
	if req.AssignedTechID != "" && !validAssignedTechID(req.AssignedTechID) {
		return domain.WorkOrder{}, &domain.ValidationError{Message: "invalid work order input", Fields: map[string]string{
			"assigned_tech_id": "assigned_tech_id is invalid",
		}}
	}
	now := s.now().UTC()
	end := startTime.Add(time.Duration(req.EstimatedDurationHours * float64(time.Hour)))
	workOrder := domain.WorkOrder{
		ID: uuid.New(), CompanyID: companyID, Title: title, Description: description,
		Type: workOrderType, Category: category, CustomerID: customerID, LocationID: locationID, AssetID: assetID,
		AssignedTeamID: strings.TrimSpace(req.AssignedTeamID), Priority: priority, Status: status,
		ScheduledDate: scheduledDate.Format("2006-01-02"), ScheduledStart: startTime.Format("15:04"),
		ScheduledEnd: end.Format("15:04"), EstimatedDurationHours: req.EstimatedDurationHours,
		SLATargetLabel: strings.TrimSpace(req.SLATargetLabel), SLARisk: normalizeSLARisk(req.SLARisk),
		EstimatedCostETB: req.EstimatedCostETB, WorkLogs: ensureJSONList(req.WorkLogs),
		Checklist: ensureJSONList(req.Checklist), PartsUsed: ensureJSONList(req.PartsUsed),
		Timeline: []domain.ServiceRequestEvent{}, CreatedAt: now, UpdatedAt: now,
	}
	if req.AssignedTechID != "" {
		workOrder.AssignedTechID = strings.TrimSpace(req.AssignedTechID)
		if workOrder.Status == "Open" {
			workOrder.Status = "Assigned"
		}
	}
	s.appendWorkOrderEvent(&workOrder, actor, "Created work order", "", "info")
	if err := s.repo.CreateWorkOrder(ctx, workOrder); err != nil {
		return domain.WorkOrder{}, err
	}
	return s.repo.GetWorkOrder(ctx, &companyID, workOrder.ID)
}

func (s *WorkOrderService) ListWorkOrders(
	ctx context.Context,
	actor AccessClaims,
	filter domain.WorkOrderFilter,
) (domain.WorkOrderListResponse, error) {
	if !canReadCustomers(actor) {
		return domain.WorkOrderListResponse{}, domain.ErrForbidden
	}
	if actor.Role != domain.RoleSuperAdmin {
		if actor.CompanyID == uuid.Nil {
			return domain.WorkOrderListResponse{}, domain.ErrForbidden
		}
		companyID := actor.CompanyID
		filter.CompanyID = &companyID
	}
	if filter.Status != "" && !validWorkOrderStatus(filter.Status) {
		return domain.WorkOrderListResponse{}, invalidWorkOrderField("status", "status is invalid")
	}
	if filter.Priority != "" && !validServiceRequestPriority(normalizeServiceRequestPriority(filter.Priority)) {
		return domain.WorkOrderListResponse{}, invalidWorkOrderField("priority", "priority is invalid")
	}
	if filter.Type != "" && !validConvertedWorkOrderType(filter.Type) {
		return domain.WorkOrderListResponse{}, invalidWorkOrderField("type", "type is invalid")
	}
	filter.Limit = normalizeLimit(filter.Limit)
	if filter.Offset < 0 {
		filter.Offset = 0
	}
	workOrders, total, err := s.repo.ListWorkOrders(ctx, filter)
	if err != nil {
		return domain.WorkOrderListResponse{}, err
	}
	return domain.WorkOrderListResponse{WorkOrders: workOrders, Total: total}, nil
}

func (s *WorkOrderService) GetWorkOrder(ctx context.Context, actor AccessClaims, workOrderID uuid.UUID) (domain.WorkOrder, error) {
	if !canReadCustomers(actor) {
		return domain.WorkOrder{}, domain.ErrForbidden
	}
	companyID, err := customerReadScope(actor)
	if err != nil {
		return domain.WorkOrder{}, err
	}
	return s.repo.GetWorkOrder(ctx, companyID, workOrderID)
}

func (s *WorkOrderService) UpdateWorkOrder(
	ctx context.Context,
	actor AccessClaims,
	workOrderID uuid.UUID,
	req domain.UpdateWorkOrderRequest,
) (domain.WorkOrder, error) {
	workOrder, err := s.getScoped(ctx, actor, workOrderID)
	if err != nil {
		return domain.WorkOrder{}, err
	}
	if !canManageCustomers(actor) && !canTechnicianEditWorkOrder(actor, workOrder) {
		return domain.WorkOrder{}, domain.ErrForbidden
	}
	if actor.Role == domain.RoleTechnician &&
		(req.Title != nil || req.Description != nil || req.Type != nil || req.Category != nil ||
			req.LocationID != nil || req.AssetID != nil || req.AssignedTeamID != nil ||
			req.ScheduledDate != nil || req.ScheduledStart != nil || req.EstimatedDurationHours != nil ||
			req.SLATargetLabel != nil || req.SLARisk != nil || req.EstimatedCostETB != nil) {
		return domain.WorkOrder{}, domain.ErrForbidden
	}
	if isFinalWorkOrderStatus(workOrder.Status) {
		return domain.WorkOrder{}, invalidWorkOrderField("status", "closed or cancelled work orders cannot be edited")
	}
	fields := make(map[string]string)
	if req.Title != nil {
		workOrder.Title = strings.TrimSpace(*req.Title)
		if workOrder.Title == "" {
			fields["title"] = "title cannot be empty"
		}
	}
	if req.Description != nil {
		workOrder.Description = strings.TrimSpace(*req.Description)
	}
	if req.Type != nil {
		workOrder.Type = strings.TrimSpace(*req.Type)
		if !validConvertedWorkOrderType(workOrder.Type) {
			fields["type"] = "type is invalid"
		}
	}
	if req.Category != nil {
		workOrder.Category = strings.TrimSpace(*req.Category)
		if workOrder.Category == "" {
			fields["category"] = "category cannot be empty"
		}
	}
	if req.LocationID != nil {
		workOrder.LocationID, err = uuid.Parse(strings.TrimSpace(*req.LocationID))
		if err != nil {
			fields["location_id"] = "location_id must be a valid UUID"
		}
	}
	if req.AssetID != nil {
		if strings.TrimSpace(*req.AssetID) == "" {
			workOrder.AssetID = nil
		} else {
			id, parseErr := uuid.Parse(strings.TrimSpace(*req.AssetID))
			if parseErr != nil {
				fields["asset_id"] = "asset_id must be a valid UUID"
			} else {
				workOrder.AssetID = &id
			}
		}
	}
	if req.AssignedTeamID != nil {
		workOrder.AssignedTeamID = strings.TrimSpace(*req.AssignedTeamID)
	}
	if req.ScheduledDate != nil {
		date, parseErr := time.Parse("2006-01-02", strings.TrimSpace(*req.ScheduledDate))
		if parseErr != nil {
			fields["scheduled_date"] = "scheduled_date must use YYYY-MM-DD format"
		} else {
			workOrder.ScheduledDate = date.Format("2006-01-02")
		}
	}
	if req.ScheduledStart != nil {
		start, parseErr := time.Parse("15:04", strings.TrimSpace(*req.ScheduledStart))
		if parseErr != nil {
			fields["scheduled_start"] = "scheduled_start must use HH:MM format"
		} else {
			workOrder.ScheduledStart = start.Format("15:04")
		}
	}
	if req.EstimatedDurationHours != nil {
		if *req.EstimatedDurationHours <= 0 || *req.EstimatedDurationHours > 1000 ||
			math.IsNaN(*req.EstimatedDurationHours) || math.IsInf(*req.EstimatedDurationHours, 0) {
			fields["estimated_duration_hours"] = "estimated_duration_hours must be greater than 0 and no more than 1000"
		} else {
			workOrder.EstimatedDurationHours = *req.EstimatedDurationHours
		}
	}
	if req.SLATargetLabel != nil {
		workOrder.SLATargetLabel = strings.TrimSpace(*req.SLATargetLabel)
	}
	if req.SLARisk != nil {
		workOrder.SLARisk = normalizeSLARisk(*req.SLARisk)
		if workOrder.SLARisk == "" {
			fields["sla_risk"] = "sla_risk must be On Track, At Risk, or Breached"
		}
	}
	if req.EstimatedCostETB != nil {
		if *req.EstimatedCostETB < 0 {
			fields["estimated_cost_etb"] = "estimated_cost_etb cannot be negative"
		} else {
			workOrder.EstimatedCostETB = *req.EstimatedCostETB
		}
	}
	if req.WorkLogs != nil {
		workOrder.WorkLogs = ensureJSONList(req.WorkLogs)
	}
	if req.Checklist != nil {
		workOrder.Checklist = ensureJSONList(req.Checklist)
	}
	if req.PartsUsed != nil {
		workOrder.PartsUsed = ensureJSONList(req.PartsUsed)
	}
	if len(fields) > 0 {
		return domain.WorkOrder{}, &domain.ValidationError{Message: "invalid work order update", Fields: fields}
	}
	if err := s.validateWorkOrderLinks(ctx, workOrder); err != nil {
		return domain.WorkOrder{}, err
	}
	s.recalculateEndTime(&workOrder)
	workOrder.UpdatedAt = s.now().UTC()
	s.appendWorkOrderEvent(&workOrder, actor, "Updated work order", "", "info")
	return s.repo.UpdateWorkOrder(ctx, workOrder)
}

func (s *WorkOrderService) UpdateWorkOrderStatus(
	ctx context.Context,
	actor AccessClaims,
	workOrderID uuid.UUID,
	status, rejectionReason string,
) (domain.WorkOrder, error) {
	status = normalizeWorkOrderStatus(status)
	if !validWorkOrderStatus(status) {
		return domain.WorkOrder{}, invalidWorkOrderField("status", "status is invalid")
	}
	workOrder, err := s.getScoped(ctx, actor, workOrderID)
	if err != nil {
		return domain.WorkOrder{}, err
	}
	if !canManageCustomers(actor) && !canTechnicianEditWorkOrder(actor, workOrder) {
		return domain.WorkOrder{}, domain.ErrForbidden
	}
	if actor.Role == domain.RoleTechnician && status != "Open" && status != "Accepted" && status != "In Progress" &&
		status != "On Hold" && status != "Completed" {
		return domain.WorkOrder{}, domain.ErrForbidden
	}
	if actor.Role == domain.RoleTechnician && status == "Open" {
		if strings.TrimSpace(rejectionReason) == "" {
			return domain.WorkOrder{}, invalidWorkOrderField("rejection_reason", "a reason is required to decline an assignment")
		}
		var assignmentID uuid.UUID
		for _, assignment := range workOrder.Assignments {
			if assignment.TechnicianID == actor.UserID.String() {
				assignmentID = assignment.ID
				break
			}
		}
		if assignmentID == uuid.Nil {
			return domain.WorkOrder{}, domain.ErrForbidden
		}
		companyID, err := customerReadScope(actor)
		if err != nil {
			return domain.WorkOrder{}, err
		}
		if err := s.repo.RemoveWorkOrderAssignment(ctx, companyID, workOrderID, assignmentID); err != nil {
			return domain.WorkOrder{}, err
		}
		workOrder, err = s.getScoped(ctx, actor, workOrderID)
		if err != nil {
			return domain.WorkOrder{}, err
		}
	}
	if isFinalWorkOrderStatus(workOrder.Status) {
		return domain.WorkOrder{}, invalidWorkOrderField("status", "closed or cancelled work orders cannot change status")
	}
	if status == "Cancelled" {
		return domain.WorkOrder{}, invalidWorkOrderField("status", "use DELETE to cancel and archive a work order")
	}
	if status == "Closed" && workOrder.Status != "Approved" {
		return domain.WorkOrder{}, invalidWorkOrderField("status", "only approved work orders can be closed")
	}
	if status == "Approved" && workOrder.Status != "Under Review" && workOrder.Status != "Completed" {
		return domain.WorkOrder{}, invalidWorkOrderField("status", "only completed or under-review work orders can be approved")
	}
	oldStatus := workOrder.Status
	workOrder.Status = status
	if strings.TrimSpace(rejectionReason) != "" {
		workOrder.RejectionReason = strings.TrimSpace(rejectionReason)
	}
	workOrder.UpdatedAt = s.now().UTC()
	s.appendWorkOrderEvent(&workOrder, actor, "Changed status from "+oldStatus+" to "+status, workOrder.RejectionReason, workOrderTone(status))
	return s.repo.UpdateWorkOrder(ctx, workOrder)
}

func (s *WorkOrderService) UpdateWorkOrderPriority(
	ctx context.Context,
	actor AccessClaims,
	workOrderID uuid.UUID,
	priority string,
) (domain.WorkOrder, error) {
	if !canManageCustomers(actor) {
		return domain.WorkOrder{}, domain.ErrForbidden
	}
	priority = normalizeServiceRequestPriority(priority)
	if !validServiceRequestPriority(priority) {
		return domain.WorkOrder{}, invalidWorkOrderField("priority", "priority must be Critical, High, Medium, or Low")
	}
	workOrder, err := s.getScoped(ctx, actor, workOrderID)
	if err != nil {
		return domain.WorkOrder{}, err
	}
	if isFinalWorkOrderStatus(workOrder.Status) {
		return domain.WorkOrder{}, invalidWorkOrderField("status", "closed or cancelled work orders cannot change priority")
	}
	oldPriority := workOrder.Priority
	workOrder.Priority = priority
	workOrder.UpdatedAt = s.now().UTC()
	s.appendWorkOrderEvent(&workOrder, actor, "Changed priority from "+oldPriority+" to "+priority, "", "warning")
	return s.repo.UpdateWorkOrder(ctx, workOrder)
}

func (s *WorkOrderService) ArchiveWorkOrder(ctx context.Context, actor AccessClaims, workOrderID uuid.UUID) (domain.WorkOrder, error) {
	if !canManageCustomers(actor) {
		return domain.WorkOrder{}, domain.ErrForbidden
	}
	workOrder, err := s.getScoped(ctx, actor, workOrderID)
	if err != nil {
		return domain.WorkOrder{}, err
	}
	companyID, err := customerReadScope(actor)
	if err != nil {
		return domain.WorkOrder{}, err
	}
	if workOrder.Status == "Closed" || workOrder.Status == "Cancelled" {
		return domain.WorkOrder{}, invalidWorkOrderField("status", "work order is already closed or cancelled")
	}
	now := s.now().UTC()
	workOrder.Status = "Cancelled"
	workOrder.UpdatedAt = now
	s.appendWorkOrderEvent(&workOrder, actor, "Cancelled and archived work order", "", "danger")
	if _, err := s.repo.UpdateWorkOrder(ctx, workOrder); err != nil {
		return domain.WorkOrder{}, err
	}
	return s.repo.ArchiveWorkOrder(ctx, companyID, workOrderID, now)
}

func (s *WorkOrderService) AddAssignment(
	ctx context.Context,
	actor AccessClaims,
	workOrderID uuid.UUID,
	technicianID string,
) (domain.WorkOrderAssignment, error) {
	if !canManageCustomers(actor) {
		return domain.WorkOrderAssignment{}, domain.ErrForbidden
	}
	workOrder, err := s.getScoped(ctx, actor, workOrderID)
	if err != nil {
		return domain.WorkOrderAssignment{}, err
	}
	if isFinalWorkOrderStatus(workOrder.Status) {
		return domain.WorkOrderAssignment{}, invalidWorkOrderField("status", "closed or cancelled work orders cannot be assigned")
	}
	technicianID = strings.TrimSpace(technicianID)
	if !validAssignedTechID(technicianID) {
		return domain.WorkOrderAssignment{}, invalidWorkOrderField("technician_id", "technician_id is required and must be valid")
	}
	now := s.now().UTC()
	assignment, err := s.repo.AddWorkOrderAssignment(ctx, domain.WorkOrderAssignment{
		ID: uuid.New(), CompanyID: workOrder.CompanyID, WorkOrderID: workOrder.ID,
		TechnicianID: technicianID, AssignedBy: actor.Email, AssignedAt: now,
	})
	if err != nil {
		return domain.WorkOrderAssignment{}, err
	}
	updated, err := s.getScoped(ctx, actor, workOrderID)
	if err != nil {
		return domain.WorkOrderAssignment{}, err
	}
	updated.UpdatedAt = now
	s.appendWorkOrderEvent(&updated, actor, "Assigned technician "+technicianID, "", "info")
	if _, err := s.repo.UpdateWorkOrder(ctx, updated); err != nil {
		return domain.WorkOrderAssignment{}, err
	}
	return assignment, nil
}

func (s *WorkOrderService) ListAssignments(
	ctx context.Context,
	actor AccessClaims,
	workOrderID uuid.UUID,
) ([]domain.WorkOrderAssignment, error) {
	if !canReadCustomers(actor) {
		return nil, domain.ErrForbidden
	}
	companyID, err := customerReadScope(actor)
	if err != nil {
		return nil, err
	}
	if _, err := s.repo.GetWorkOrder(ctx, companyID, workOrderID); err != nil {
		return nil, err
	}
	return s.repo.ListWorkOrderAssignments(ctx, companyID, workOrderID)
}

func (s *WorkOrderService) RemoveAssignment(
	ctx context.Context,
	actor AccessClaims,
	workOrderID, assignmentID uuid.UUID,
) error {
	if !canManageCustomers(actor) {
		return domain.ErrForbidden
	}
	workOrder, err := s.getScoped(ctx, actor, workOrderID)
	if err != nil {
		return err
	}
	if isFinalWorkOrderStatus(workOrder.Status) {
		return invalidWorkOrderField("status", "closed or cancelled work orders cannot change assignments")
	}
	companyID, err := customerReadScope(actor)
	if err != nil {
		return err
	}
	if err := s.repo.RemoveWorkOrderAssignment(ctx, companyID, workOrderID, assignmentID); err != nil {
		return err
	}
	updated, err := s.getScoped(ctx, actor, workOrderID)
	if err != nil {
		return err
	}
	updated.UpdatedAt = s.now().UTC()
	s.appendWorkOrderEvent(&updated, actor, "Removed technician assignment", assignmentID.String(), "warning")
	_, err = s.repo.UpdateWorkOrder(ctx, updated)
	return err
}

func (s *WorkOrderService) ListHistory(ctx context.Context, actor AccessClaims, workOrderID uuid.UUID) ([]domain.ServiceRequestEvent, error) {
	workOrder, err := s.GetWorkOrder(ctx, actor, workOrderID)
	if err != nil {
		return nil, err
	}
	if workOrder.Timeline == nil {
		return []domain.ServiceRequestEvent{}, nil
	}
	return workOrder.Timeline, nil
}

func (s *WorkOrderService) AddAttachment(
	ctx context.Context,
	actor AccessClaims,
	workOrderID uuid.UUID,
	fileName, declaredContentType string,
	content []byte,
) (domain.WorkOrderAttachment, error) {
	return s.addAttachment(ctx, actor, workOrderID, fileName, declaredContentType, content, nil)
}

func (s *WorkOrderService) AddAttachmentWithEvent(
	ctx context.Context,
	actor AccessClaims,
	workOrderID uuid.UUID,
	fileName, declaredContentType string,
	content []byte,
	action, note, tone string,
) (domain.WorkOrderAttachment, error) {
	event := &domain.ServiceRequestEvent{
		ID: uuid.New(), Timestamp: s.now().UTC(), ActorName: actor.Email, ActorRole: actor.Role,
		Action: action, Note: note, Tone: tone,
	}
	return s.addAttachment(ctx, actor, workOrderID, fileName, declaredContentType, content, event)
}

func (s *WorkOrderService) addAttachment(
	ctx context.Context,
	actor AccessClaims,
	workOrderID uuid.UUID,
	fileName, declaredContentType string,
	content []byte,
	event *domain.ServiceRequestEvent,
) (domain.WorkOrderAttachment, error) {
	workOrder, err := s.getScoped(ctx, actor, workOrderID)
	if err != nil {
		return domain.WorkOrderAttachment{}, err
	}
	if !canManageCustomers(actor) && !canTechnicianEditWorkOrder(actor, workOrder) {
		return domain.WorkOrderAttachment{}, domain.ErrForbidden
	}
	fileName = filepath.Base(strings.TrimSpace(fileName))
	if fileName == "" || fileName == "." || len(fileName) > 255 {
		return domain.WorkOrderAttachment{}, invalidWorkOrderField("file", "file name is required and must be at most 255 characters")
	}
	if len(content) == 0 || len(content) > MaxWorkOrderAttachmentBytes {
		return domain.WorkOrderAttachment{}, invalidWorkOrderField("file", "file must be between 1 byte and 10 MB")
	}
	detected := detectWorkOrderContentType(content)
	if detected == "" || (declaredContentType != "" && !strings.HasPrefix(declaredContentType, detected)) {
		return domain.WorkOrderAttachment{}, invalidWorkOrderField("file", "file type is not supported or does not match its content")
	}
	now := s.now().UTC()
	attachment := domain.WorkOrderAttachment{
		ID: uuid.New(), CompanyID: workOrder.CompanyID, WorkOrderID: workOrderID,
		FileName: fileName, ContentType: detected, SizeBytes: int64(len(content)),
		UploadedBy: actor.Email, UploadedAt: now, Content: append([]byte(nil), content...),
	}
	if event != nil {
		attachment, err = s.repo.AddWorkOrderAttachmentWithEvent(ctx, attachment, *event)
	} else {
		attachment, err = s.repo.AddWorkOrderAttachment(ctx, attachment)
	}
	if err != nil {
		return domain.WorkOrderAttachment{}, err
	}
	attachment.ContentBase64 = base64.StdEncoding.EncodeToString(attachment.Content)
	return attachment, nil
}

func (s *WorkOrderService) ListAttachments(
	ctx context.Context,
	actor AccessClaims,
	workOrderID uuid.UUID,
) ([]domain.WorkOrderAttachment, error) {
	if !canReadCustomers(actor) {
		return nil, domain.ErrForbidden
	}
	companyID, err := customerReadScope(actor)
	if err != nil {
		return nil, err
	}
	if _, err := s.repo.GetWorkOrder(ctx, companyID, workOrderID); err != nil {
		return nil, err
	}
	attachments, err := s.repo.ListWorkOrderAttachments(ctx, companyID, workOrderID)
	if err != nil {
		return nil, err
	}
	for i := range attachments {
		attachments[i].ContentBase64 = base64.StdEncoding.EncodeToString(attachments[i].Content)
		attachments[i].Content = nil
	}
	return attachments, nil
}

func (s *WorkOrderService) getScoped(ctx context.Context, actor AccessClaims, id uuid.UUID) (domain.WorkOrder, error) {
	companyID, err := customerReadScope(actor)
	if err != nil {
		return domain.WorkOrder{}, err
	}
	return s.repo.GetWorkOrder(ctx, companyID, id)
}

func canTechnicianEditWorkOrder(actor AccessClaims, workOrder domain.WorkOrder) bool {
	if actor.Role != domain.RoleTechnician {
		return false
	}
	userID := actor.UserID.String()
	if workOrder.AssignedTechID == userID {
		return true
	}
	for _, assignment := range workOrder.Assignments {
		if assignment.TechnicianID == userID {
			return true
		}
	}
	return false
}

func (s *WorkOrderService) resolveWorkOrderCompany(actor AccessClaims, rawCompanyID string) (uuid.UUID, error) {
	if actor.Role != domain.RoleSuperAdmin {
		if actor.CompanyID == uuid.Nil {
			return uuid.Nil, domain.ErrForbidden
		}
		return actor.CompanyID, nil
	}
	id, err := uuid.Parse(strings.TrimSpace(rawCompanyID))
	if err != nil {
		return uuid.Nil, invalidWorkOrderField("company_id", "company_id is required and must be a valid UUID for platform admin")
	}
	return id, nil
}

func (s *WorkOrderService) validateWorkOrderLinks(ctx context.Context, workOrder domain.WorkOrder) error {
	location, err := s.locationRepo.GetLocation(ctx, &workOrder.CompanyID, workOrder.LocationID)
	if err != nil {
		return err
	}
	if location.CustomerID != workOrder.CustomerID {
		return invalidWorkOrderField("location_id", "location must belong to the selected customer")
	}
	if workOrder.AssetID != nil {
		asset, err := s.assetRepo.GetAsset(ctx, &workOrder.CompanyID, *workOrder.AssetID)
		if err != nil {
			return err
		}
		if asset.CustomerID != workOrder.CustomerID || asset.LocationID != workOrder.LocationID {
			return invalidWorkOrderField("asset_id", "asset must belong to the selected customer and location")
		}
	}
	return nil
}

func (s *WorkOrderService) recalculateEndTime(workOrder *domain.WorkOrder) {
	start, err := time.Parse("15:04", workOrder.ScheduledStart)
	if err != nil {
		return
	}
	end := start.Add(time.Duration(workOrder.EstimatedDurationHours * float64(time.Hour)))
	workOrder.ScheduledEnd = end.Format("15:04")
}

func (s *WorkOrderService) appendWorkOrderEvent(
	workOrder *domain.WorkOrder,
	actor AccessClaims,
	action, note, tone string,
) {
	workOrder.Timeline = append(workOrder.Timeline, domain.ServiceRequestEvent{
		ID: uuid.New(), Timestamp: s.now().UTC(), ActorName: actor.Email, ActorRole: actor.Role,
		Action: action, Note: note, Tone: tone,
	})
}

func normalizeWorkOrderStatus(value string) string {
	value = strings.TrimSpace(value)
	if value == "" {
		return "Open"
	}
	return value
}

func validWorkOrderStatus(value string) bool {
	switch value {
	case "Draft", "Open", "Scheduled", "Assigned", "Accepted", "In Progress", "On Hold",
		"Completed", "Under Review", "Approved", "Closed", "Cancelled":
		return true
	default:
		return false
	}
}

func isFinalWorkOrderStatus(value string) bool {
	return value == "Closed" || value == "Cancelled"
}

func normalizeSLARisk(value string) string {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case "", "on track":
		return "On Track"
	case "at risk":
		return "At Risk"
	case "breached":
		return "Breached"
	default:
		return ""
	}
}

func validAssignedTechID(value string) bool {
	value = strings.TrimSpace(value)
	return value != "" && len(value) <= 128
}

func ensureJSONList(items []json.RawMessage) []json.RawMessage {
	if items == nil {
		return []json.RawMessage{}
	}
	return items
}

func invalidWorkOrderField(field, message string) error {
	return &domain.ValidationError{Message: "invalid work order input", Fields: map[string]string{field: message}}
}

func workOrderTone(status string) string {
	switch status {
	case "Approved", "Completed", "Closed":
		return "success"
	case "Cancelled", "Rejected":
		return "danger"
	case "On Hold":
		return "warning"
	default:
		return "info"
	}
}

func detectWorkOrderContentType(content []byte) string {
	switch {
	case len(content) >= 5 && string(content[:5]) == "%PDF-":
		return "application/pdf"
	case len(content) >= 8 && string(content[:8]) == "\x89PNG\r\n\x1a\n":
		return "image/png"
	case len(content) >= 3 && content[0] == 0xff && content[1] == 0xd8 && content[2] == 0xff:
		return "image/jpeg"
	case len(content) >= 12 && string(content[0:4]) == "RIFF" && string(content[8:12]) == "WEBP":
		return "image/webp"
	default:
		return ""
	}
}
