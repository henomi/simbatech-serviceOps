package service

import (
	"context"
	"errors"
	"testing"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
	"github.com/henomi/simbatech-serviceOps.git/internal/repository/memory"
)

func TestLocationLifecycleAndTenantIsolation(t *testing.T) {
	customerRepo := memory.NewCustomerMemoryRepository()
	repo := memory.NewLocationMemoryRepository(customerRepo)
	svc := NewLocationService(repo)
	companyID := uuid.New()
	customerID := uuid.New()
	actor := AccessClaims{UserID: uuid.New(), CompanyID: companyID, Role: domain.RoleAdmin}
	if err := customerRepo.CreateCustomer(context.Background(), domain.Customer{
		ID: customerID, CompanyID: companyID, Name: "Location Customer",
	}); err != nil {
		t.Fatalf("seed location customer: %v", err)
	}

	location, err := svc.CreateLocation(context.Background(), actor, domain.CreateLocationRequest{
		CustomerID: customerID.String(), Name: "Addis Ababa HQ", Tag: "primary", City: "Addis Ababa",
	})
	if err != nil {
		t.Fatalf("create location: %v", err)
	}
	if location.Tag != "Primary" || location.CompanyID != companyID || location.CustomerID != customerID {
		t.Fatalf("created location not normalized or scoped: %+v", location)
	}

	list, err := svc.ListLocations(context.Background(), actor, domain.LocationFilter{})
	if err != nil || list.Total != 1 || len(list.Locations) != 1 || list.Locations[0].ID != location.ID {
		t.Fatalf("list locations = %+v, %v; want one result", list, err)
	}
	otherActor := AccessClaims{UserID: uuid.New(), CompanyID: uuid.New(), Role: domain.RoleAdmin}
	if _, err := svc.GetLocation(context.Background(), otherActor, location.ID); !errors.Is(err, domain.ErrLocationNotFound) {
		t.Fatalf("cross-tenant get error = %v; want location not found", err)
	}

	newCity := "Hawassa"
	updated, err := svc.UpdateLocation(context.Background(), actor, location.ID, domain.UpdateLocationRequest{City: &newCity})
	if err != nil || updated.City != newCity {
		t.Fatalf("update location = %+v, %v; want city %q", updated, err, newCity)
	}
	if _, err := svc.ArchiveLocation(context.Background(), actor, location.ID); err != nil {
		t.Fatalf("archive location: %v", err)
	}
	list, err = svc.ListLocations(context.Background(), actor, domain.LocationFilter{})
	if err != nil || list.Total != 0 {
		t.Fatalf("archived location remained in list: %+v, %v", list, err)
	}
}

func TestCreateLocationRejectsInvalidInput(t *testing.T) {
	svc := NewLocationService(memory.NewLocationMemoryRepository(memory.NewCustomerMemoryRepository()))
	actor := AccessClaims{UserID: uuid.New(), CompanyID: uuid.New(), Role: domain.RoleAdmin}
	_, err := svc.CreateLocation(context.Background(), actor, domain.CreateLocationRequest{
		CustomerID: "not-a-uuid", Name: "   ", Tag: "unknown",
	})
	var validationErr *domain.ValidationError
	if !errors.As(err, &validationErr) {
		t.Fatalf("create invalid location error = %v; want validation error", err)
	}
	for _, field := range []string{"customer_id", "name", "tag"} {
		if _, ok := validationErr.Fields[field]; !ok {
			t.Errorf("validation error missing %q: %+v", field, validationErr.Fields)
		}
	}
}
