package service

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"path/filepath"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
	"github.com/henomi/simbatech-serviceOps.git/internal/repository"
)

type FieldOperationService struct {
	workOrders *WorkOrderService
	repo       repository.WorkOrderRepository
	now        func() time.Time
}

func NewFieldOperationService(workOrders *WorkOrderService, repo repository.WorkOrderRepository) *FieldOperationService {
	return &FieldOperationService{workOrders: workOrders, repo: repo, now: time.Now}
}

func (s *FieldOperationService) Start(ctx context.Context, actor AccessClaims, id uuid.UUID) (domain.WorkOrder, error) {
	return s.changeStatus(ctx, actor, id, []string{"Scheduled", "Assigned", "Accepted"}, "In Progress", "Started work")
}

func (s *FieldOperationService) Pause(ctx context.Context, actor AccessClaims, id uuid.UUID) (domain.WorkOrder, error) {
	return s.changeStatus(ctx, actor, id, []string{"In Progress"}, "On Hold", "Paused work")
}

func (s *FieldOperationService) Resume(ctx context.Context, actor AccessClaims, id uuid.UUID) (domain.WorkOrder, error) {
	return s.changeStatus(ctx, actor, id, []string{"On Hold"}, "In Progress", "Resumed work")
}

func (s *FieldOperationService) Complete(ctx context.Context, actor AccessClaims, id uuid.UUID) (domain.WorkOrder, error) {
	return s.changeStatus(ctx, actor, id, []string{"In Progress"}, "Completed", "Completed work")
}

func (s *FieldOperationService) changeStatus(
	ctx context.Context,
	actor AccessClaims,
	id uuid.UUID,
	allowedStatuses []string,
	newStatus, action string,
) (domain.WorkOrder, error) {
	workOrder, err := s.authorizedWorkOrder(ctx, actor, id)
	if err != nil {
		return domain.WorkOrder{}, err
	}
	allowed := false
	for _, status := range allowedStatuses {
		if workOrder.Status == status {
			allowed = true
			break
		}
	}
	if !allowed {
		return domain.WorkOrder{}, invalidWorkOrderField("status", fmt.Sprintf("cannot %s work when status is %s", strings.ToLower(action), workOrder.Status))
	}
	workOrder.Status = newStatus
	return s.save(ctx, actor, workOrder, action, "", workOrderTone(newStatus))
}

func (s *FieldOperationService) AddNote(
	ctx context.Context,
	actor AccessClaims,
	id uuid.UUID,
	req domain.AddFieldNoteRequest,
) (domain.WorkOrder, error) {
	note := strings.TrimSpace(req.Note)
	if note == "" || len(note) > 4000 {
		return domain.WorkOrder{}, invalidWorkOrderField("note", "note is required and must be at most 4000 characters")
	}
	workOrder, err := s.authorizedWorkOrder(ctx, actor, id)
	if err != nil {
		return domain.WorkOrder{}, err
	}
	entry, err := json.Marshal(map[string]any{
		"id": uuid.NewString(), "note": note, "author": actor.Email,
		"timestamp": s.now().UTC().Format(time.RFC3339), "type": "field_note",
	})
	if err != nil {
		return domain.WorkOrder{}, fmt.Errorf("encode field note: %w", err)
	}
	workOrder.WorkLogs = append(workOrder.WorkLogs, entry)
	return s.save(ctx, actor, workOrder, "Added field note", note, "info")
}

func (s *FieldOperationService) SubmitChecklist(
	ctx context.Context,
	actor AccessClaims,
	id uuid.UUID,
	req domain.SubmitFieldChecklistRequest,
) (domain.WorkOrder, error) {
	if len(req.Items) == 0 || len(req.Items) > 200 {
		return domain.WorkOrder{}, invalidWorkOrderField("items", "items must contain between 1 and 200 checklist entries")
	}
	workOrder, err := s.authorizedWorkOrder(ctx, actor, id)
	if err != nil {
		return domain.WorkOrder{}, err
	}
	items := make([]json.RawMessage, 0, len(req.Items))
	for i, item := range req.Items {
		var fields map[string]json.RawMessage
		if len(item) == 0 || json.Unmarshal(item, &fields) != nil || fields == nil {
			return domain.WorkOrder{}, invalidWorkOrderField("items", fmt.Sprintf("item %d must be a JSON object", i))
		}
		items = append(items, append(json.RawMessage(nil), item...))
	}
	workOrder.Checklist = items
	return s.save(ctx, actor, workOrder, "Submitted field checklist", "", "info")
}

func (s *FieldOperationService) RecordPart(
	ctx context.Context,
	actor AccessClaims,
	id uuid.UUID,
	req domain.RecordFieldPartRequest,
) (domain.WorkOrder, error) {
	req.SKU, req.Name = strings.TrimSpace(req.SKU), strings.TrimSpace(req.Name)
	if req.Name == "" || len(req.Name) > 255 {
		return domain.WorkOrder{}, invalidWorkOrderField("name", "part name is required and must be at most 255 characters")
	}
	if math.IsNaN(req.Quantity) || math.IsInf(req.Quantity, 0) || req.Quantity <= 0 || req.Quantity > 100000 {
		return domain.WorkOrder{}, invalidWorkOrderField("quantity", "quantity must be greater than 0 and no more than 100000")
	}
	if req.UnitCostETB < 0 {
		return domain.WorkOrder{}, invalidWorkOrderField("unit_cost_etb", "unit_cost_etb cannot be negative")
	}
	workOrder, err := s.authorizedWorkOrder(ctx, actor, id)
	if err != nil {
		return domain.WorkOrder{}, err
	}
	entry, err := json.Marshal(map[string]any{
		"id": uuid.NewString(), "sku": req.SKU, "name": req.Name,
		"quantity": req.Quantity, "unitCostEtb": req.UnitCostETB,
		"recorded_by": actor.Email, "recorded_at": s.now().UTC(),
	})
	if err != nil {
		return domain.WorkOrder{}, fmt.Errorf("encode used part: %w", err)
	}
	workOrder.PartsUsed = append(workOrder.PartsUsed, entry)
	return s.save(ctx, actor, workOrder, "Recorded used part: "+req.Name, "", "info")
}

func (s *FieldOperationService) UploadPhoto(
	ctx context.Context,
	actor AccessClaims,
	id uuid.UUID,
	fileName, contentType string,
	content []byte,
) (domain.WorkOrderAttachment, error) {
	if _, err := s.authorizedWorkOrder(ctx, actor, id); err != nil {
		return domain.WorkOrderAttachment{}, err
	}
	if !strings.HasPrefix(detectWorkOrderContentType(content), "image/") {
		return domain.WorkOrderAttachment{}, invalidWorkOrderField("file", "job photos must be a valid PNG, JPEG, or WEBP image")
	}
	return s.workOrders.AddAttachmentWithEvent(
		ctx, actor, id, filepath.Base(fileName), contentType, content,
		"Uploaded job photo", filepath.Base(fileName), "info",
	)
}

func (s *FieldOperationService) SubmitSignature(
	ctx context.Context,
	actor AccessClaims,
	id uuid.UUID,
	req domain.SubmitFieldSignatureRequest,
) (domain.WorkOrder, error) {
	req.CustomerName = strings.TrimSpace(req.CustomerName)
	req.Signature = strings.TrimSpace(req.Signature)
	if req.CustomerName == "" || len(req.CustomerName) > 255 {
		return domain.WorkOrder{}, invalidWorkOrderField("customer_name", "customer_name is required and must be at most 255 characters")
	}
	if req.Signature == "" || len(req.Signature) > 700000 {
		return domain.WorkOrder{}, invalidWorkOrderField("signature", "signature is required and must be at most 700000 characters")
	}
	workOrder, err := s.authorizedWorkOrder(ctx, actor, id)
	if err != nil {
		return domain.WorkOrder{}, err
	}
	submittedAt := s.now().UTC()
	entry, err := json.Marshal(map[string]any{
		"id": uuid.NewString(), "type": "customer_signature", "customer_name": req.CustomerName,
		"note": "Customer signature submitted", "signature": req.Signature, "acknowledged": req.Acknowledged,
		"author": actor.Email, "timestamp": submittedAt.Format(time.RFC3339),
		"submitted_by": actor.Email, "submitted_at": submittedAt,
	})
	if err != nil {
		return domain.WorkOrder{}, fmt.Errorf("encode customer signature: %w", err)
	}
	workOrder.WorkLogs = append(workOrder.WorkLogs, entry)
	return s.save(ctx, actor, workOrder, "Submitted customer signature", req.CustomerName, "success")
}

func (s *FieldOperationService) authorizedWorkOrder(ctx context.Context, actor AccessClaims, id uuid.UUID) (domain.WorkOrder, error) {
	workOrder, err := s.workOrders.getScoped(ctx, actor, id)
	if err != nil {
		return domain.WorkOrder{}, err
	}
	if !canManageCustomers(actor) && !canTechnicianEditWorkOrder(actor, workOrder) {
		return domain.WorkOrder{}, domain.ErrForbidden
	}
	if isFinalWorkOrderStatus(workOrder.Status) {
		return domain.WorkOrder{}, invalidWorkOrderField("status", "closed or cancelled work orders cannot receive field updates")
	}
	return workOrder, nil
}

func (s *FieldOperationService) save(
	ctx context.Context,
	actor AccessClaims,
	workOrder domain.WorkOrder,
	action, note, tone string,
) (domain.WorkOrder, error) {
	workOrder.UpdatedAt = s.now().UTC()
	s.workOrders.appendWorkOrderEvent(&workOrder, actor, action, note, tone)
	return s.repo.UpdateWorkOrder(ctx, workOrder)
}
