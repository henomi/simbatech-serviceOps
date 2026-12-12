package service

import (
	"context"
	"errors"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
	"github.com/henomi/simbatech-serviceOps.git/internal/repository/memory"
)

func TestConcurrentScheduleCreationRejectsOverlappingTechnicianBookings(t *testing.T) {
	ctx := context.Background()
	companyID, technicianID := uuid.New(), uuid.New()
	workOrderRepo := memory.NewWorkOrderMemoryRepository()
	scheduleRepo := memory.NewScheduleMemoryRepository(workOrderRepo)
	technicianRepo := memory.NewTechnicianMemoryRepository()
	now := time.Now().UTC()
	if err := technicianRepo.CreateTechnician(ctx, domain.Technician{
		ID: technicianID, CompanyID: companyID, Availability: "Available", IsActive: true,
		CreatedAt: now, UpdatedAt: now,
	}); err != nil {
		t.Fatalf("seed technician: %v", err)
	}

	workOrderIDs := []uuid.UUID{uuid.New(), uuid.New()}
	for _, id := range workOrderIDs {
		if err := workOrderRepo.CreateWorkOrder(ctx, domain.WorkOrder{
			ID: id, CompanyID: companyID, Status: "Open", EstimatedDurationHours: 1,
			CreatedAt: now, UpdatedAt: now,
		}); err != nil {
			t.Fatalf("seed work order: %v", err)
		}
	}

	svc := NewScheduleService(scheduleRepo, workOrderRepo, technicianRepo)
	actor := AccessClaims{UserID: uuid.New(), CompanyID: companyID, Role: domain.RoleAdmin}
	errs := make(chan error, len(workOrderIDs))
	var wg sync.WaitGroup
	for _, workOrderID := range workOrderIDs {
		wg.Add(1)
		go func(id uuid.UUID) {
			defer wg.Done()
			_, err := svc.CreateSchedule(ctx, actor, domain.CreateScheduleRequest{
				WorkOrderID: id.String(), TechnicianID: technicianID.String(),
				ScheduledDate: "2026-12-20", StartTime: "09:00", EndTime: "10:00",
			})
			errs <- err
		}(workOrderID)
	}
	wg.Wait()
	close(errs)

	created, conflicts := 0, 0
	for err := range errs {
		switch {
		case err == nil:
			created++
		case errors.Is(err, domain.ErrScheduleConflict):
			conflicts++
		default:
			t.Fatalf("concurrent schedule create returned unexpected error: %v", err)
		}
	}
	if created != 1 || conflicts != 1 {
		t.Fatalf("concurrent creates = %d success, %d conflicts; want one of each", created, conflicts)
	}

	schedules, total, err := scheduleRepo.ListSchedules(ctx, domain.ScheduleFilter{
		CompanyID: &companyID, TechnicianID: technicianID.String(),
	})
	if err != nil || total != 1 || len(schedules) != 1 {
		t.Fatalf("schedules after concurrent creates = %d, %+v, %v; want exactly one", total, schedules, err)
	}
	workOrder, err := workOrderRepo.GetWorkOrder(ctx, &companyID, schedules[0].WorkOrderID)
	if err != nil || workOrder.Status != "Scheduled" || workOrder.AssignedTechID != technicianID.String() {
		t.Fatalf("scheduled work order = %+v, %v; expected schedule and assignment to stay consistent", workOrder, err)
	}
}
