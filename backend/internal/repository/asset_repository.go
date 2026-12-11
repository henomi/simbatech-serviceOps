package repository

import (
	"context"
	"encoding/json"
	"time"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
)

type AssetRepository interface {
	CreateAsset(ctx context.Context, asset domain.Asset) error
	ListAssets(ctx context.Context, filter domain.AssetFilter) ([]domain.Asset, int, error)
	GetAsset(ctx context.Context, companyID *uuid.UUID, assetID uuid.UUID) (domain.Asset, error)
	UpdateAsset(ctx context.Context, asset domain.Asset) (domain.Asset, error)
	UpdateAssetStatus(ctx context.Context, companyID *uuid.UUID, assetID uuid.UUID, status string, updatedAt time.Time) (domain.Asset, error)
	ArchiveAsset(ctx context.Context, companyID *uuid.UUID, assetID uuid.UUID, archivedAt time.Time) (domain.Asset, error)
	ListAssetRecords(ctx context.Context, companyID *uuid.UUID, assetID uuid.UUID, resourceType string) ([]json.RawMessage, error)
}
