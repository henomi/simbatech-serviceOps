package service

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
	"github.com/henomi/simbatech-serviceOps.git/internal/repository/memory"
)

func TestTechnicianServiceAuthorizationValidationAndDeactivation(t *testing.T) {
	ctx := context.Background()
	companyID := uuid.New()
	technicianID := uuid.New()
	userRepo := memory.NewAuthMemoryRepository()
	if err := userRepo.CreateUser(ctx, domain.User{
		ID: technicianID, CompanyID: companyID, Email: "tech@example.com",
		FirstName: "Taylor", LastName: "Tech", Role: domain.RoleTechnician, IsActive: true,
	}); err != nil {
		t.Fatalf("seed technician user: %v", err)
	}

	technicianRepo := memory.NewTechnicianMemoryRepository()
	workOrderRepo := memory.NewWorkOrderMemoryRepository()
	svc := NewTechnicianService(technicianRepo, userRepo, workOrderRepo)
	admin := AccessClaims{UserID: uuid.New(), CompanyID: companyID, Role: domain.RoleAdmin}
	member := AccessClaims{UserID: uuid.New(), CompanyID: companyID, Role: domain.RoleMember}

	if _, err := svc.CreateTechnician(ctx, admin, domain.CreateTechnicianRequest{
		UserID: technicianID.String(), Availability: "Vacation",
	}); !errors.Is(err, domain.ErrValidation) {
		t.Fatalf("create with invalid availability error = %v; want validation error", err)
	}
	if _, err := svc.CreateTechnician(ctx, admin, domain.CreateTechnicianRequest{UserID: technicianID.String()}); err != nil {
		t.Fatalf("create technician with default availability: %v", err)
	}
	technician, err := technicianRepo.GetTechnician(ctx, &companyID, technicianID)
	if err != nil || technician.Availability != "Available" {
		t.Fatalf("created technician availability = %q, %v; want Available", technician.Availability, err)
	}

	if _, err := svc.GetTechnician(ctx, member, technicianID); !errors.Is(err, domain.ErrForbidden) {
		t.Fatalf("member get technician error = %v; want forbidden", err)
	}
	if _, err := svc.GetPerformance(ctx, member, technicianID); !errors.Is(err, domain.ErrForbidden) {
		t.Fatalf("member get performance error = %v; want forbidden", err)
	}
	if _, err := svc.GetTechnicianWorkOrders(ctx, member, technicianID); !errors.Is(err, domain.ErrForbidden) {
		t.Fatalf("member get work orders error = %v; want forbidden", err)
	}

	invalidStatus := "Vacation"
	if _, err := svc.UpdateTechnician(ctx, admin, technicianID, domain.UpdateTechnicianRequest{
		Availability: &invalidStatus,
	}); !errors.Is(err, domain.ErrValidation) {
		t.Fatalf("update technician with invalid availability error = %v; want validation error", err)
	}
	if _, err := svc.UpdateAvailability(ctx, admin, technicianID, domain.UpdateTechnicianAvailabilityRequest{
		Status: "Vacation",
	}); !errors.Is(err, domain.ErrValidation) {
		t.Fatalf("update availability with invalid status error = %v; want validation error", err)
	}

	if _, err := svc.DeactivateTechnician(ctx, admin, technicianID); err != nil {
		t.Fatalf("deactivate technician: %v", err)
	}
	list, err := svc.ListTechnicians(ctx, admin, domain.TechnicianFilter{})
	if err != nil || list.Total != 0 || len(list.Technicians) != 0 {
		t.Fatalf("list after deactivate = %+v, %v; want no active technicians", list, err)
	}
}

func TestTechnicianAvailabilitySelfUpdateAndTimeValidation(t *testing.T) {
	ctx := context.Background()
	companyID := uuid.New()
	technicianID := uuid.New()
	repo := memory.NewTechnicianMemoryRepository()
	now := time.Now().UTC()
	if err := repo.CreateTechnician(ctx, domain.Technician{
		ID: technicianID, CompanyID: companyID, Availability: "Available", IsActive: true,
		CreatedAt: now, UpdatedAt: now,
	}); err != nil {
		t.Fatalf("seed technician: %v", err)
	}
	svc := NewTechnicianService(repo, memory.NewAuthMemoryRepository(), memory.NewWorkOrderMemoryRepository())
	actor := AccessClaims{UserID: technicianID, CompanyID: companyID, Role: domain.RoleTechnician}

	availability, err := svc.UpdateAvailability(ctx, actor, technicianID, domain.UpdateTechnicianAvailabilityRequest{
		Status: "On Leave", AvailableFrom: "not-a-time",
	})
	if !errors.Is(err, domain.ErrValidation) {
		t.Fatalf("update availability with invalid time = %+v, %v; want validation error", availability, err)
	}
	availability, err = svc.UpdateAvailability(ctx, actor, technicianID, domain.UpdateTechnicianAvailabilityRequest{
		Status: "On Leave", AvailableFrom: "2026-12-11T08:00:00Z", AvailableTo: "2026-12-11T17:00:00Z",
	})
	if err != nil || availability.Status != "On Leave" || availability.AvailableFrom == nil || availability.AvailableTo == nil {
		t.Fatalf("technician self-update availability = %+v, %v; want saved leave availability", availability, err)
	}
}
