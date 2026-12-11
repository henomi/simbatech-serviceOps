package service

import (
	"context"
	"errors"
	"testing"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
	"github.com/henomi/simbatech-serviceOps.git/internal/repository/memory"
)

func TestCustomerLifecycleAndTenantIsolation(t *testing.T) {
	repo := memory.NewCustomerMemoryRepository()
	locationRepo := memory.NewLocationMemoryRepository(repo)
	svc := NewCustomerService(
		repo,
		locationRepo,
		memory.NewAssetMemoryRepository(repo, locationRepo),
		memory.NewServiceRequestMemoryRepository(),
	)
	companyID := uuid.New()
	actor := AccessClaims{UserID: uuid.New(), CompanyID: companyID, Role: domain.RoleAdmin}

	customer, err := svc.CreateCustomer(context.Background(), actor, domain.CreateCustomerRequest{
		Name: "Aster Bank", Type: "business", PrimaryContact: "Selam Bekele", Phone: "+251911000000",
		Email: "CONTACT@ASTER.ET", City: "Addis Ababa",
	})
	if err != nil {
		t.Fatalf("create customer: %v", err)
	}
	if customer.Type != "Business" || customer.Email != "contact@aster.et" || customer.CompanyID != companyID {
		t.Fatalf("created customer not normalized or scoped: %+v", customer)
	}

	response, err := svc.ListCustomers(context.Background(), actor, domain.CustomerFilter{Search: "aster"})
	if err != nil || response.Total != 1 || len(response.Customers) != 1 {
		t.Fatalf("list customers = %+v, %v; want one result", response, err)
	}

	otherActor := AccessClaims{UserID: uuid.New(), CompanyID: uuid.New(), Role: domain.RoleAdmin}
	if _, err := svc.GetCustomer(context.Background(), otherActor, customer.ID); !errors.Is(err, domain.ErrCustomerNotFound) {
		t.Fatalf("cross-tenant get error = %v; want customer not found", err)
	}

	if _, err := svc.ArchiveCustomer(context.Background(), actor, customer.ID); err != nil {
		t.Fatalf("archive customer: %v", err)
	}
	response, err = svc.ListCustomers(context.Background(), actor, domain.CustomerFilter{})
	if err != nil || response.Total != 0 {
		t.Fatalf("archived customer remained in list: %+v, %v", response, err)
	}
}
