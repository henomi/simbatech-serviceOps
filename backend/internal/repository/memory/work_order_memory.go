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

type WorkOrderMemoryRepository struct {
	mu          sync.RWMutex
	workOrders  map[uuid.UUID]domain.WorkOrder
	assignments map[uuid.UUID][]domain.WorkOrderAssignment
	attachments map[uuid.UUID][]domain.WorkOrderAttachment
}

func NewWorkOrderMemoryRepository() *WorkOrderMemoryRepository {
	return &WorkOrderMemoryRepository{
		workOrders:  make(map[uuid.UUID]domain.WorkOrder),
		assignments: make(map[uuid.UUID][]domain.WorkOrderAssignment),
		attachments: make(map[uuid.UUID][]domain.WorkOrderAttachment),
	}
}

func (r *WorkOrderMemoryRepository) CreateWorkOrder(_ context.Context, workOrder domain.WorkOrder) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	if workOrder.SourceRequestID != nil {
		for _, existing := range r.workOrders {
			if existing.CompanyID == workOrder.CompanyID && existing.SourceRequestID != nil &&
				*existing.SourceRequestID == *workOrder.SourceRequestID && existing.ArchivedAt == nil {
				return domain.ErrServiceRequestAlreadyConverted
			}
		}
	}
	r.workOrders[workOrder.ID] = cloneWorkOrder(workOrder)
	if workOrder.AssignedTechID != "" {
		r.assignments[workOrder.ID] = []domain.WorkOrderAssignment{{
			ID: uuid.New(), CompanyID: workOrder.CompanyID, WorkOrderID: workOrder.ID,
			TechnicianID: workOrder.AssignedTechID, AssignedBy: "system", AssignedAt: workOrder.CreatedAt,
		}}
	}
	return nil
}

func (r *WorkOrderMemoryRepository) ListWorkOrders(_ context.Context, filter domain.WorkOrderFilter) ([]domain.WorkOrder, int, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	search := strings.ToLower(strings.TrimSpace(filter.Search))
	workOrders := make([]domain.WorkOrder, 0)
	for _, workOrder := range r.workOrders {
		if workOrder.ArchivedAt != nil ||
			(filter.CompanyID != nil && workOrder.CompanyID != *filter.CompanyID) ||
			(filter.CustomerID != nil && workOrder.CustomerID != *filter.CustomerID) ||
			(filter.AssetID != nil && (workOrder.AssetID == nil || *workOrder.AssetID != *filter.AssetID)) ||
			(filter.Status != "" && workOrder.Status != filter.Status) ||
			(filter.Priority != "" && workOrder.Priority != filter.Priority) ||
			(filter.Type != "" && workOrder.Type != filter.Type) ||
			(filter.ScheduledDate != "" && workOrder.ScheduledDate != filter.ScheduledDate) ||
			(filter.AssignedTech != "" && !hasTechnician(r.assignments[workOrder.ID], filter.AssignedTech)) {
			continue
		}
		if search != "" && !strings.Contains(strings.ToLower(workOrder.Title+" "+workOrder.Description+" "+workOrder.Category), search) {
			continue
		}
		workOrders = append(workOrders, cloneWorkOrder(workOrder))
	}
	sort.Slice(workOrders, func(i, j int) bool { return workOrders[i].CreatedAt.After(workOrders[j].CreatedAt) })
	total := len(workOrders)
	start := filter.Offset
	if start < 0 {
		start = 0
	}
	if start > total {
		start = total
	}
	end := start + filter.Limit
	if filter.Limit <= 0 || end > total {
		end = total
	}
	for i := start; i < end; i++ {
		workOrders[i].Assignments = cloneAssignments(r.assignments[workOrders[i].ID])
	}
	return workOrders[start:end], total, nil
}

func (r *WorkOrderMemoryRepository) GetWorkOrder(_ context.Context, companyID *uuid.UUID, workOrderID uuid.UUID) (domain.WorkOrder, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	workOrder, ok := r.workOrders[workOrderID]
	if !ok || workOrder.ArchivedAt != nil || (companyID != nil && workOrder.CompanyID != *companyID) {
		return domain.WorkOrder{}, domain.ErrWorkOrderNotFound
	}
	result := cloneWorkOrder(workOrder)
	result.Assignments = cloneAssignments(r.assignments[workOrderID])
	return result, nil
}

func (r *WorkOrderMemoryRepository) UpdateWorkOrder(_ context.Context, workOrder domain.WorkOrder) (domain.WorkOrder, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	existing, ok := r.workOrders[workOrder.ID]
	if !ok || existing.ArchivedAt != nil || existing.CompanyID != workOrder.CompanyID {
		return domain.WorkOrder{}, domain.ErrWorkOrderNotFound
	}
	workOrder.AssignedTechID = firstTechnician(r.assignments[workOrder.ID])
	r.workOrders[workOrder.ID] = cloneWorkOrder(workOrder)
	result := cloneWorkOrder(workOrder)
	result.Assignments = cloneAssignments(r.assignments[workOrder.ID])
	return result, nil
}

func (r *WorkOrderMemoryRepository) UpdateWorkOrderPriority(
	_ context.Context,
	companyID *uuid.UUID,
	workOrderID uuid.UUID,
	priority string,
	updatedAt time.Time,
) (domain.WorkOrder, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	workOrder, ok := r.workOrders[workOrderID]
	if !ok || workOrder.ArchivedAt != nil || (companyID != nil && workOrder.CompanyID != *companyID) {
		return domain.WorkOrder{}, domain.ErrWorkOrderNotFound
	}
	workOrder.Priority = priority
	workOrder.UpdatedAt = updatedAt
	r.workOrders[workOrderID] = workOrder
	result := cloneWorkOrder(workOrder)
	result.Assignments = cloneAssignments(r.assignments[workOrderID])
	return result, nil
}

func (r *WorkOrderMemoryRepository) ArchiveWorkOrder(
	_ context.Context,
	companyID *uuid.UUID,
	workOrderID uuid.UUID,
	archivedAt time.Time,
) (domain.WorkOrder, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	workOrder, ok := r.workOrders[workOrderID]
	if !ok || workOrder.ArchivedAt != nil || (companyID != nil && workOrder.CompanyID != *companyID) {
		return domain.WorkOrder{}, domain.ErrWorkOrderNotFound
	}
	workOrder.Status = "Cancelled"
	workOrder.ArchivedAt = &archivedAt
	workOrder.UpdatedAt = archivedAt
	r.workOrders[workOrderID] = workOrder
	result := cloneWorkOrder(workOrder)
	result.Assignments = cloneAssignments(r.assignments[workOrderID])
	return result, nil
}

func (r *WorkOrderMemoryRepository) AddWorkOrderAssignment(
	_ context.Context,
	assignment domain.WorkOrderAssignment,
) (domain.WorkOrderAssignment, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	workOrder, ok := r.workOrders[assignment.WorkOrderID]
	if !ok || workOrder.ArchivedAt != nil || workOrder.CompanyID != assignment.CompanyID {
		return domain.WorkOrderAssignment{}, domain.ErrWorkOrderNotFound
	}
	for _, existing := range r.assignments[assignment.WorkOrderID] {
		if existing.TechnicianID == assignment.TechnicianID {
			return domain.WorkOrderAssignment{}, domain.ErrWorkOrderAssignmentExists
		}
	}
	r.assignments[assignment.WorkOrderID] = append(r.assignments[assignment.WorkOrderID], assignment)
	workOrder.AssignedTechID = firstTechnician(r.assignments[assignment.WorkOrderID])
	if workOrder.Status == "Open" {
		workOrder.Status = "Assigned"
	}
	workOrder.UpdatedAt = assignment.AssignedAt
	r.workOrders[workOrder.ID] = workOrder
	return assignment, nil
}

func (r *WorkOrderMemoryRepository) ListWorkOrderAssignments(
	ctx context.Context,
	companyID *uuid.UUID,
	workOrderID uuid.UUID,
) ([]domain.WorkOrderAssignment, error) {
	if _, err := r.GetWorkOrder(ctx, companyID, workOrderID); err != nil {
		return nil, err
	}
	r.mu.RLock()
	defer r.mu.RUnlock()
	return cloneAssignments(r.assignments[workOrderID]), nil
}

func (r *WorkOrderMemoryRepository) RemoveWorkOrderAssignment(
	_ context.Context,
	companyID *uuid.UUID,
	workOrderID uuid.UUID,
	assignmentID uuid.UUID,
) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	workOrder, ok := r.workOrders[workOrderID]
	if !ok || workOrder.ArchivedAt != nil || (companyID != nil && workOrder.CompanyID != *companyID) {
		return domain.ErrWorkOrderNotFound
	}
	assignments := r.assignments[workOrderID]
	for i, assignment := range assignments {
		if assignment.ID == assignmentID {
			r.assignments[workOrderID] = append(assignments[:i], assignments[i+1:]...)
			workOrder.AssignedTechID = firstTechnician(r.assignments[workOrderID])
			workOrder.UpdatedAt = time.Now().UTC()
			r.workOrders[workOrderID] = workOrder
			return nil
		}
	}
	return domain.ErrWorkOrderNotFound
}

func (r *WorkOrderMemoryRepository) AddWorkOrderAttachment(
	_ context.Context,
	attachment domain.WorkOrderAttachment,
) (domain.WorkOrderAttachment, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	workOrder, ok := r.workOrders[attachment.WorkOrderID]
	if !ok || workOrder.ArchivedAt != nil || workOrder.CompanyID != attachment.CompanyID {
		return domain.WorkOrderAttachment{}, domain.ErrWorkOrderNotFound
	}
	attachment.Content = append([]byte(nil), attachment.Content...)
	r.attachments[attachment.WorkOrderID] = append(r.attachments[attachment.WorkOrderID], attachment)
	return cloneAttachment(attachment), nil
}

func (r *WorkOrderMemoryRepository) AddWorkOrderAttachmentWithEvent(
	_ context.Context,
	attachment domain.WorkOrderAttachment,
	event domain.ServiceRequestEvent,
) (domain.WorkOrderAttachment, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	workOrder, ok := r.workOrders[attachment.WorkOrderID]
	if !ok || workOrder.ArchivedAt != nil || workOrder.CompanyID != attachment.CompanyID {
		return domain.WorkOrderAttachment{}, domain.ErrWorkOrderNotFound
	}
	attachment.Content = append([]byte(nil), attachment.Content...)
	r.attachments[attachment.WorkOrderID] = append(r.attachments[attachment.WorkOrderID], attachment)
	workOrder.Timeline = append(workOrder.Timeline, event)
	workOrder.UpdatedAt = event.Timestamp
	r.workOrders[attachment.WorkOrderID] = workOrder
	return cloneAttachment(attachment), nil
}

func (r *WorkOrderMemoryRepository) ListWorkOrderAttachments(
	_ context.Context,
	companyID *uuid.UUID,
	workOrderID uuid.UUID,
) ([]domain.WorkOrderAttachment, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	workOrder, ok := r.workOrders[workOrderID]
	if !ok || workOrder.ArchivedAt != nil || (companyID != nil && workOrder.CompanyID != *companyID) {
		return nil, domain.ErrWorkOrderNotFound
	}
	attachments := make([]domain.WorkOrderAttachment, len(r.attachments[workOrderID]))
	for i, attachment := range r.attachments[workOrderID] {
		attachments[i] = cloneAttachment(attachment)
	}
	sort.Slice(attachments, func(i, j int) bool { return attachments[i].UploadedAt.After(attachments[j].UploadedAt) })
	return attachments, nil
}

func hasTechnician(assignments []domain.WorkOrderAssignment, technicianID string) bool {
	for _, assignment := range assignments {
		if assignment.TechnicianID == technicianID {
			return true
		}
	}
	return false
}

func firstTechnician(assignments []domain.WorkOrderAssignment) string {
	if len(assignments) == 0 {
		return ""
	}
	return assignments[0].TechnicianID
}

func cloneAssignments(assignments []domain.WorkOrderAssignment) []domain.WorkOrderAssignment {
	return append([]domain.WorkOrderAssignment(nil), assignments...)
}

func cloneAttachment(attachment domain.WorkOrderAttachment) domain.WorkOrderAttachment {
	attachment.Content = append([]byte(nil), attachment.Content...)
	return attachment
}

func cloneWorkOrder(workOrder domain.WorkOrder) domain.WorkOrder {
	workOrder.WorkLogs = append([]json.RawMessage(nil), workOrder.WorkLogs...)
	workOrder.Checklist = append([]json.RawMessage(nil), workOrder.Checklist...)
	workOrder.PartsUsed = append([]json.RawMessage(nil), workOrder.PartsUsed...)
	workOrder.Timeline = append([]domain.ServiceRequestEvent(nil), workOrder.Timeline...)
	workOrder.Assignments = append([]domain.WorkOrderAssignment(nil), workOrder.Assignments...)
	if workOrder.SourceRequestID != nil {
		id := *workOrder.SourceRequestID
		workOrder.SourceRequestID = &id
	}
	if workOrder.AssetID != nil {
		id := *workOrder.AssetID
		workOrder.AssetID = &id
	}
	if workOrder.ArchivedAt != nil {
		date := *workOrder.ArchivedAt
		workOrder.ArchivedAt = &date
	}
	return workOrder
}
