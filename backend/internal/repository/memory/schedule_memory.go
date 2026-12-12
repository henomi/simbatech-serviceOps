package memory

import (
	"context"
	"errors"
	"fmt"
	"sort"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
	"github.com/henomi/simbatech-serviceOps.git/internal/repository"
)

type ScheduleMemoryRepository struct {
	mu            sync.RWMutex
	schedules     map[uuid.UUID]domain.Schedule
	workOrderRepo repository.WorkOrderRepository
}

func NewScheduleMemoryRepository(workOrderRepo repository.WorkOrderRepository) *ScheduleMemoryRepository {
	return &ScheduleMemoryRepository{
		schedules:     make(map[uuid.UUID]domain.Schedule),
		workOrderRepo: workOrderRepo,
	}
}

func (r *ScheduleMemoryRepository) CreateSchedule(ctx context.Context, schedule domain.Schedule, assignedBy string) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	for _, existing := range r.schedules {
		if existing.CompanyID == schedule.CompanyID && existing.WorkOrderID == schedule.WorkOrderID && existing.CancelledAt == nil {
			return domain.ErrScheduleWorkOrder
		}
		if schedulesOverlap(existing, schedule) {
			return domain.ErrScheduleConflict
		}
	}
	if err := r.applyScheduleToWorkOrder(ctx, schedule, assignedBy); err != nil {
		return err
	}
	r.schedules[schedule.ID] = schedule
	return nil
}

func (r *ScheduleMemoryRepository) ListSchedules(_ context.Context, filter domain.ScheduleFilter) ([]domain.Schedule, int, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	result := make([]domain.Schedule, 0)
	for _, schedule := range r.schedules {
		if filter.CompanyID != nil && schedule.CompanyID != *filter.CompanyID {
			continue
		}
		if filter.WorkOrderID != nil && schedule.WorkOrderID != *filter.WorkOrderID {
			continue
		}
		if filter.TechnicianID != "" && schedule.TechnicianID != filter.TechnicianID {
			continue
		}
		if filter.TeamID != "" && schedule.TeamID != filter.TeamID {
			continue
		}
		if filter.Status != "" && schedule.Status != filter.Status {
			continue
		}
		if filter.StartDate != "" && schedule.ScheduledDate < filter.StartDate {
			continue
		}
		if filter.EndDate != "" && schedule.ScheduledDate > filter.EndDate {
			continue
		}
		if schedule.CancelledAt != nil {
			continue
		}
		result = append(result, schedule)
	}
	sort.Slice(result, func(i, j int) bool {
		if result[i].ScheduledDate == result[j].ScheduledDate {
			return result[i].StartTime < result[j].StartTime
		}
		return result[i].ScheduledDate < result[j].ScheduledDate
	})
	total := len(result)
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
	return append([]domain.Schedule(nil), result[start:end]...), total, nil
}

func (r *ScheduleMemoryRepository) GetSchedule(_ context.Context, companyID *uuid.UUID, id uuid.UUID) (domain.Schedule, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	schedule, exists := r.schedules[id]
	if !exists || (companyID != nil && schedule.CompanyID != *companyID) || schedule.CancelledAt != nil {
		return domain.Schedule{}, domain.ErrScheduleNotFound
	}
	return schedule, nil
}

func (r *ScheduleMemoryRepository) UpdateSchedule(ctx context.Context, schedule domain.Schedule, assignedBy string) (domain.Schedule, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	current, exists := r.schedules[schedule.ID]
	if !exists || current.CancelledAt != nil || current.CompanyID != schedule.CompanyID {
		return domain.Schedule{}, domain.ErrScheduleNotFound
	}
	for _, existing := range r.schedules {
		if existing.ID != schedule.ID && schedulesOverlap(existing, schedule) {
			return domain.Schedule{}, domain.ErrScheduleConflict
		}
	}
	if err := r.applyScheduleToWorkOrder(ctx, schedule, assignedBy); err != nil {
		return domain.Schedule{}, err
	}
	r.schedules[schedule.ID] = schedule
	return schedule, nil
}

func (r *ScheduleMemoryRepository) CancelSchedule(ctx context.Context, companyID *uuid.UUID, id uuid.UUID, cancelledAt time.Time) (domain.Schedule, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	schedule, exists := r.schedules[id]
	if !exists || schedule.CancelledAt != nil || (companyID != nil && schedule.CompanyID != *companyID) {
		return domain.Schedule{}, domain.ErrScheduleNotFound
	}
	if err := r.cancelWorkOrderSchedule(ctx, schedule, cancelledAt); err != nil {
		return domain.Schedule{}, err
	}
	schedule.Status = "Cancelled"
	schedule.CancelledAt = &cancelledAt
	schedule.UpdatedAt = cancelledAt
	r.schedules[id] = schedule
	return schedule, nil
}

func schedulesOverlap(existing, candidate domain.Schedule) bool {
	return existing.CancelledAt == nil &&
		existing.CompanyID == candidate.CompanyID &&
		existing.TechnicianID != "" &&
		existing.TechnicianID == candidate.TechnicianID &&
		existing.ScheduledDate == candidate.ScheduledDate &&
		existing.ID != candidate.ID &&
		candidate.StartTime < existing.EndTime &&
		existing.StartTime < candidate.EndTime
}

func (r *ScheduleMemoryRepository) workOrderState(ctx context.Context, schedule domain.Schedule) (domain.WorkOrder, []domain.WorkOrderAssignment, error) {
	if r.workOrderRepo == nil {
		return domain.WorkOrder{}, nil, errors.New("schedule memory repository requires a work order repository")
	}
	workOrder, err := r.workOrderRepo.GetWorkOrder(ctx, &schedule.CompanyID, schedule.WorkOrderID)
	if err != nil {
		return domain.WorkOrder{}, nil, err
	}
	assignments, err := r.workOrderRepo.ListWorkOrderAssignments(ctx, &schedule.CompanyID, schedule.WorkOrderID)
	if err != nil {
		return domain.WorkOrder{}, nil, err
	}
	return workOrder, assignments, nil
}

func (r *ScheduleMemoryRepository) restoreWorkOrder(
	ctx context.Context,
	workOrder domain.WorkOrder,
	assignments []domain.WorkOrderAssignment,
	cause error,
) error {
	current, err := r.workOrderRepo.ListWorkOrderAssignments(ctx, &workOrder.CompanyID, workOrder.ID)
	if err != nil {
		return fmt.Errorf("%w (rollback assignments: %v)", cause, err)
	}
	for _, assignment := range current {
		if err := r.workOrderRepo.RemoveWorkOrderAssignment(ctx, &workOrder.CompanyID, workOrder.ID, assignment.ID); err != nil {
			return fmt.Errorf("%w (rollback assignment removal: %v)", cause, err)
		}
	}
	for _, assignment := range assignments {
		if _, err := r.workOrderRepo.AddWorkOrderAssignment(ctx, assignment); err != nil &&
			!errors.Is(err, domain.ErrWorkOrderAssignmentExists) {
			return fmt.Errorf("%w (restore assignment: %v)", cause, err)
		}
	}
	if _, err := r.workOrderRepo.UpdateWorkOrder(ctx, workOrder); err != nil {
		return fmt.Errorf("%w (restore work order: %v)", cause, err)
	}
	return cause
}

func (r *ScheduleMemoryRepository) applyScheduleToWorkOrder(ctx context.Context, schedule domain.Schedule, assignedBy string) error {
	workOrder, assignments, err := r.workOrderState(ctx, schedule)
	if err != nil {
		return err
	}
	if workOrder.Status != "Open" && workOrder.Status != "Scheduled" && workOrder.Status != "Assigned" {
		return domain.ErrScheduleWorkOrder
	}
	originalWorkOrder := workOrder
	foundAssignment := false
	for _, assignment := range assignments {
		if assignment.TechnicianID == schedule.TechnicianID && schedule.TechnicianID != "" {
			foundAssignment = true
			continue
		}
		if err := r.workOrderRepo.RemoveWorkOrderAssignment(ctx, &schedule.CompanyID, schedule.WorkOrderID, assignment.ID); err != nil {
			return r.restoreWorkOrder(ctx, originalWorkOrder, assignments, err)
		}
	}
	if schedule.TechnicianID != "" && !foundAssignment {
		_, err := r.workOrderRepo.AddWorkOrderAssignment(ctx, domain.WorkOrderAssignment{
			ID: uuid.New(), CompanyID: schedule.CompanyID, WorkOrderID: schedule.WorkOrderID,
			TechnicianID: schedule.TechnicianID, AssignedBy: assignedBy, AssignedAt: schedule.UpdatedAt,
		})
		if err != nil && !errors.Is(err, domain.ErrWorkOrderAssignmentExists) {
			return r.restoreWorkOrder(ctx, originalWorkOrder, assignments, err)
		}
	}
	workOrder.AssignedTechID = schedule.TechnicianID
	workOrder.AssignedTeamID = schedule.TeamID
	workOrder.ScheduledDate = schedule.ScheduledDate
	workOrder.ScheduledStart = schedule.StartTime
	workOrder.ScheduledEnd = schedule.EndTime
	workOrder.Status = "Scheduled"
	workOrder.UpdatedAt = schedule.UpdatedAt
	if _, err := r.workOrderRepo.UpdateWorkOrder(ctx, workOrder); err != nil {
		return r.restoreWorkOrder(ctx, originalWorkOrder, assignments, err)
	}
	return nil
}

func (r *ScheduleMemoryRepository) cancelWorkOrderSchedule(ctx context.Context, schedule domain.Schedule, cancelledAt time.Time) error {
	workOrder, assignments, err := r.workOrderState(ctx, schedule)
	if err != nil {
		return err
	}
	if workOrder.Status != "Open" && workOrder.Status != "Scheduled" && workOrder.Status != "Assigned" {
		return nil
	}
	originalWorkOrder := workOrder
	assignedTechID := ""
	for _, assignment := range assignments {
		if assignment.TechnicianID == schedule.TechnicianID {
			if err := r.workOrderRepo.RemoveWorkOrderAssignment(ctx, &schedule.CompanyID, schedule.WorkOrderID, assignment.ID); err != nil {
				return r.restoreWorkOrder(ctx, originalWorkOrder, assignments, err)
			}
			continue
		}
		if assignedTechID == "" {
			assignedTechID = assignment.TechnicianID
		}
	}
	workOrder.AssignedTechID = assignedTechID
	if assignedTechID == "" {
		workOrder.AssignedTeamID = ""
	}
	workOrder.ScheduledDate = ""
	workOrder.ScheduledStart = ""
	workOrder.ScheduledEnd = ""
	workOrder.Status = "Open"
	if assignedTechID != "" {
		workOrder.Status = "Assigned"
	}
	workOrder.UpdatedAt = cancelledAt
	if _, err := r.workOrderRepo.UpdateWorkOrder(ctx, workOrder); err != nil {
		return r.restoreWorkOrder(ctx, originalWorkOrder, assignments, err)
	}
	return nil
}
