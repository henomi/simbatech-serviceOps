package repository

import (
	"context"
	"encoding/json"
	"time"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
)

type LocationRepository interface {
	CreateLocation(ctx context.Context, location domain.Location) error
	ListLocations(ctx context.Context, filter domain.LocationFilter) ([]domain.Location, int, error)
	GetLocation(ctx context.Context, companyID *uuid.UUID, locationID uuid.UUID) (domain.Location, error)
	UpdateLocation(ctx context.Context, location domain.Location) (domain.Location, error)
	ArchiveLocation(ctx context.Context, companyID *uuid.UUID, locationID uuid.UUID, archivedAt time.Time) (domain.Location, error)
	ListLocationAssets(ctx context.Context, companyID *uuid.UUID, locationID uuid.UUID) ([]json.RawMessage, error)
}
