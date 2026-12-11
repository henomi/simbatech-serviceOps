package service

import (
	"context"
	"errors"
	"testing"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
	"github.com/henomi/simbatech-serviceOps.git/internal/repository/memory"
)

func TestAssetLifecycleAndTenantIsolation(t *testing.T) {
	ctx := context.Background()
	customerRepo := memory.NewCustomerMemoryRepository()
	locationRepo := memory.NewLocationMemoryRepository(customerRepo)
	assetRepo := memory.NewAssetMemoryRepository(customerRepo, locationRepo)
	locationRepo.SetAssetRepository(assetRepo)
	companyID := uuid.New()
	customerID := uuid.New()
	locationID := uuid.New()
	if err := customerRepo.CreateCustomer(ctx, domain.Customer{ID: customerID, CompanyID: companyID, Name: "Asset Customer"}); err != nil {
		t.Fatalf("seed customer: %v", err)
	}
	if err := locationRepo.CreateLocation(ctx, domain.Location{
		ID: locationID, CompanyID: companyID, CustomerID: customerID, Name: "Site", Tag: "Site",
	}); err != nil {
		t.Fatalf("seed location: %v", err)
	}

	svc := NewAssetService(assetRepo, memory.NewServiceRequestMemoryRepository())
	actor := AccessClaims{UserID: uuid.New(), CompanyID: companyID, Role: domain.RoleAdmin}
	asset, err := svc.CreateAsset(ctx, actor, domain.CreateAssetRequest{
		CustomerID: customerID.String(), LocationID: locationID.String(), Name: "Generator",
		Category: "Power Generation", Manufacturer: "Acme", Model: "G100", SerialNumber: "SN-100",
	})
	if err != nil {
		t.Fatalf("create asset: %v", err)
	}
	if asset.Status != "Active" || asset.WarrantyStatus != "Under Warranty" || asset.CompanyID != companyID {
		t.Fatalf("asset defaults or tenant scope incorrect: %+v", asset)
	}
	if _, err := svc.CreateAsset(ctx, actor, domain.CreateAssetRequest{
		CustomerID: customerID.String(), LocationID: locationID.String(), Name: "Duplicate",
		Category: "Power Generation", Manufacturer: "Acme", Model: "G100", SerialNumber: "sn-100",
	}); !errors.Is(err, domain.ErrAssetSerialNumberExists) {
		t.Fatalf("duplicate serial create error = %v; want conflict", err)
	}
	list, err := svc.ListAssets(ctx, actor, domain.AssetFilter{Search: "sn-100"})
	if err != nil || list.Total != 1 || len(list.Assets) != 1 || list.Assets[0].ID != asset.ID {
		t.Fatalf("list assets = %+v, %v; want one asset", list, err)
	}
	otherActor := AccessClaims{UserID: uuid.New(), CompanyID: uuid.New(), Role: domain.RoleAdmin}
	if _, err := svc.GetAsset(ctx, otherActor, asset.ID); !errors.Is(err, domain.ErrAssetNotFound) {
		t.Fatalf("cross-tenant get error = %v; want asset not found", err)
	}

	updated, err := svc.UpdateAssetStatus(ctx, actor, asset.ID, "under maintenance")
	if err != nil || updated.Status != "Under Maintenance" {
		t.Fatalf("update status = %+v, %v; want Under Maintenance", updated, err)
	}
	if _, err := svc.ArchiveAsset(ctx, actor, asset.ID); err != nil {
		t.Fatalf("archive asset: %v", err)
	}
	list, err = svc.ListAssets(ctx, actor, domain.AssetFilter{})
	if err != nil || list.Total != 0 {
		t.Fatalf("archived asset remained in list: %+v, %v", list, err)
	}
}
