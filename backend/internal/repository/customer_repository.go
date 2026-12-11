package repository

import (
	"context"
	"encoding/json"
	"time"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
)

type CustomerRepository interface {
	CreateCustomer(ctx context.Context, customer domain.Customer) error
	ListCustomers(ctx context.Context, filter domain.CustomerFilter) ([]domain.Customer, int, error)
	GetCustomer(ctx context.Context, companyID *uuid.UUID, customerID uuid.UUID) (domain.Customer, error)
	UpdateCustomer(ctx context.Context, customer domain.Customer) (domain.Customer, error)
	ArchiveCustomer(ctx context.Context, companyID *uuid.UUID, customerID uuid.UUID, archivedAt time.Time) (domain.Customer, error)
	ListCustomerRecords(ctx context.Context, companyID *uuid.UUID, customerID uuid.UUID, resourceType string) ([]json.RawMessage, error)
}
