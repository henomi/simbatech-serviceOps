package postgres

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

type AssetPostgresRepository struct {
	pool *pgxpool.Pool
}

func NewAssetPostgresRepository(pool *pgxpool.Pool) *AssetPostgresRepository {
	return &AssetPostgresRepository{pool: pool}
}

const assetColumns = `
	id, company_id, customer_id, location_id, name, category, manufacturer, model, serial_number,
	status, warranty_status, installation_date, commissioning_date, warranty_expiration,
	documents, created_at, updated_at, archived_at`

func scanAsset(row pgx.Row) (domain.Asset, error) {
	var asset domain.Asset
	var documents []byte
	err := row.Scan(
		&asset.ID, &asset.CompanyID, &asset.CustomerID, &asset.LocationID, &asset.Name, &asset.Category,
		&asset.Manufacturer, &asset.Model, &asset.SerialNumber, &asset.Status, &asset.WarrantyStatus,
		&asset.InstallationDate, &asset.CommissioningDate, &asset.WarrantyExpiration, &documents,
		&asset.CreatedAt, &asset.UpdatedAt, &asset.ArchivedAt,
	)
	if err != nil {
		return domain.Asset{}, err
	}
	if err := json.Unmarshal(documents, &asset.Documents); err != nil {
		return domain.Asset{}, fmt.Errorf("decode asset documents: %w", err)
	}
	if asset.Documents == nil {
		asset.Documents = []domain.AssetDocument{}
	}
	return asset, nil
}

func (r *AssetPostgresRepository) CreateAsset(ctx context.Context, asset domain.Asset) error {
	const query = `
		INSERT INTO assets (
			id, company_id, customer_id, location_id, name, category, manufacturer, model, serial_number,
			status, warranty_status, installation_date, commissioning_date, warranty_expiration, documents,
			created_at, updated_at
		)
		SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'[]'::jsonb,$15,$16
		WHERE EXISTS (
			SELECT 1 FROM customers WHERE company_id=$2 AND id=$3 AND archived_at IS NULL
		) AND EXISTS (
			SELECT 1 FROM locations WHERE company_id=$2 AND customer_id=$3 AND id=$4 AND archived_at IS NULL
		)`
	tag, err := r.pool.Exec(ctx, query,
		asset.ID, asset.CompanyID, asset.CustomerID, asset.LocationID, asset.Name, asset.Category,
		asset.Manufacturer, asset.Model, asset.SerialNumber, asset.Status, asset.WarrantyStatus,
		asset.InstallationDate, asset.CommissioningDate, asset.WarrantyExpiration, asset.CreatedAt, asset.UpdatedAt,
	)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" && pgErr.ConstraintName == "idx_assets_company_serial_number_active" {
			return domain.ErrAssetSerialNumberExists
		}
		return fmt.Errorf("create asset: %w", err)
	}
	if tag.RowsAffected() == 0 {
		var customerExists bool
		if err := r.pool.QueryRow(ctx, `
			SELECT EXISTS(SELECT 1 FROM customers WHERE company_id=$1 AND id=$2 AND archived_at IS NULL)`,
			asset.CompanyID, asset.CustomerID).Scan(&customerExists); err != nil {
			return fmt.Errorf("verify asset customer: %w", err)
		}
		if !customerExists {
			return domain.ErrCustomerNotFound
		}
		return domain.ErrLocationNotFound
	}
	return nil
}

func (r *AssetPostgresRepository) ListAssets(ctx context.Context, filter domain.AssetFilter) ([]domain.Asset, int, error) {
	conditions := []string{"archived_at IS NULL"}
	args := make([]any, 0)
	if filter.CompanyID != nil {
		args = append(args, *filter.CompanyID)
		conditions = append(conditions, fmt.Sprintf("company_id = $%d", len(args)))
	}
	if filter.CustomerID != nil {
		args = append(args, *filter.CustomerID)
		conditions = append(conditions, fmt.Sprintf("customer_id = $%d", len(args)))
	}
	if filter.LocationID != nil {
		args = append(args, *filter.LocationID)
		conditions = append(conditions, fmt.Sprintf("location_id = $%d", len(args)))
	}
	if filter.Category != "" {
		args = append(args, filter.Category)
		conditions = append(conditions, fmt.Sprintf("category = $%d", len(args)))
	}
	if filter.Status != "" {
		args = append(args, filter.Status)
		conditions = append(conditions, fmt.Sprintf("status = $%d", len(args)))
	}
	if filter.Search != "" {
		args = append(args, "%"+strings.ToLower(filter.Search)+"%")
		index := len(args)
		conditions = append(conditions, fmt.Sprintf("(LOWER(name) LIKE $%d OR LOWER(serial_number) LIKE $%d OR LOWER(manufacturer) LIKE $%d OR LOWER(model) LIKE $%d)", index, index, index, index))
	}
	where := " WHERE " + strings.Join(conditions, " AND ")
	var total int
	if err := r.pool.QueryRow(ctx, "SELECT COUNT(*) FROM assets"+where, args...).Scan(&total); err != nil {
		return nil, 0, fmt.Errorf("count assets: %w", err)
	}
	args = append(args, filter.Limit, filter.Offset)
	query := fmt.Sprintf("SELECT %s FROM assets%s ORDER BY created_at DESC LIMIT $%d OFFSET $%d",
		assetColumns, where, len(args)-1, len(args))
	rows, err := r.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, 0, fmt.Errorf("list assets: %w", err)
	}
	defer rows.Close()
	assets := make([]domain.Asset, 0)
	for rows.Next() {
		asset, err := scanAsset(rows)
		if err != nil {
			return nil, 0, fmt.Errorf("scan asset: %w", err)
		}
		assets = append(assets, asset)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, fmt.Errorf("iterate assets: %w", err)
	}
	return assets, total, nil
}

func (r *AssetPostgresRepository) GetAsset(ctx context.Context, companyID *uuid.UUID, assetID uuid.UUID) (domain.Asset, error) {
	args := []any{assetID}
	where := "id=$1 AND archived_at IS NULL"
	if companyID != nil {
		args = append(args, *companyID)
		where += " AND company_id=$2"
	}
	asset, err := scanAsset(r.pool.QueryRow(ctx, fmt.Sprintf("SELECT %s FROM assets WHERE %s", assetColumns, where), args...))
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Asset{}, domain.ErrAssetNotFound
	}
	if err != nil {
		return domain.Asset{}, fmt.Errorf("get asset: %w", err)
	}
	return asset, nil
}

func (r *AssetPostgresRepository) UpdateAsset(ctx context.Context, asset domain.Asset) (domain.Asset, error) {
	var locationExists bool
	if err := r.pool.QueryRow(ctx, `
		SELECT EXISTS(
			SELECT 1 FROM locations
			WHERE company_id=$1 AND customer_id=$2 AND id=$3 AND archived_at IS NULL
		)`, asset.CompanyID, asset.CustomerID, asset.LocationID).Scan(&locationExists); err != nil {
		return domain.Asset{}, fmt.Errorf("verify asset location: %w", err)
	}
	if !locationExists {
		return domain.Asset{}, domain.ErrLocationNotFound
	}
	const query = `
		UPDATE assets SET location_id=$3, name=$4, category=$5, manufacturer=$6, model=$7,
			serial_number=$8, warranty_status=$9, installation_date=$10, commissioning_date=$11,
			warranty_expiration=$12, updated_at=$13
		WHERE id=$1 AND company_id=$2 AND archived_at IS NULL`
	tag, err := r.pool.Exec(ctx, query,
		asset.ID, asset.CompanyID, asset.LocationID, asset.Name, asset.Category, asset.Manufacturer,
		asset.Model, asset.SerialNumber, asset.WarrantyStatus, asset.InstallationDate,
		asset.CommissioningDate, asset.WarrantyExpiration, asset.UpdatedAt,
	)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" && pgErr.ConstraintName == "idx_assets_company_serial_number_active" {
			return domain.Asset{}, domain.ErrAssetSerialNumberExists
		}
		return domain.Asset{}, fmt.Errorf("update asset: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.Asset{}, domain.ErrAssetNotFound
	}
	return r.GetAsset(ctx, &asset.CompanyID, asset.ID)
}

func (r *AssetPostgresRepository) UpdateAssetStatus(ctx context.Context, companyID *uuid.UUID, assetID uuid.UUID, status string, updatedAt time.Time) (domain.Asset, error) {
	args := []any{assetID, status, updatedAt}
	where := "id=$1 AND archived_at IS NULL"
	if companyID != nil {
		args = append(args, *companyID)
		where += " AND company_id=$4"
	}
	query := fmt.Sprintf("UPDATE assets SET status=$2, updated_at=$3 WHERE %s", where)
	tag, err := r.pool.Exec(ctx, query, args...)
	if err != nil {
		return domain.Asset{}, fmt.Errorf("update asset status: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.Asset{}, domain.ErrAssetNotFound
	}
	return r.GetAsset(ctx, companyID, assetID)
}

func (r *AssetPostgresRepository) ArchiveAsset(ctx context.Context, companyID *uuid.UUID, assetID uuid.UUID, archivedAt time.Time) (domain.Asset, error) {
	args := []any{assetID, archivedAt}
	where := "id=$1 AND archived_at IS NULL"
	if companyID != nil {
		args = append(args, *companyID)
		where += " AND company_id=$3"
	}
	query := fmt.Sprintf("UPDATE assets SET archived_at=$2, updated_at=$2 WHERE %s RETURNING %s", where, assetColumns)
	asset, err := scanAsset(r.pool.QueryRow(ctx, query, args...))
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Asset{}, domain.ErrAssetNotFound
	}
	if err != nil {
		return domain.Asset{}, fmt.Errorf("archive asset: %w", err)
	}
	return asset, nil
}

func (r *AssetPostgresRepository) ListAssetRecords(ctx context.Context, companyID *uuid.UUID, assetID uuid.UUID, resourceType string) ([]json.RawMessage, error) {
	asset, err := r.GetAsset(ctx, companyID, assetID)
	if err != nil {
		return nil, err
	}
	if resourceType == "work-orders" || resourceType == "service-requests" {
		return r.listCustomerAssetRecords(ctx, asset, resourceType)
	}
	rows, err := r.pool.Query(ctx, `
		SELECT data FROM asset_related_records
		WHERE company_id=$1 AND asset_id=$2 AND resource_type=$3
		ORDER BY created_at DESC`, asset.CompanyID, assetID, resourceType)
	if err != nil {
		return nil, fmt.Errorf("list asset %s: %w", resourceType, err)
	}
	defer rows.Close()
	records := make([]json.RawMessage, 0)
	for rows.Next() {
		var data []byte
		if err := rows.Scan(&data); err != nil {
			return nil, fmt.Errorf("scan asset related record: %w", err)
		}
		records = append(records, json.RawMessage(data))
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate asset related records: %w", err)
	}
	return records, nil
}

func (r *AssetPostgresRepository) listCustomerAssetRecords(ctx context.Context, asset domain.Asset, resourceType string) ([]json.RawMessage, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT data FROM customer_related_records
		WHERE company_id=$1 AND customer_id=$2 AND resource_type=$3
			AND (data->>'asset_id'=$4 OR data->>'assetId'=$4)
		ORDER BY created_at DESC`, asset.CompanyID, asset.CustomerID, resourceType, asset.ID.String())
	if err != nil {
		return nil, fmt.Errorf("list asset %s: %w", resourceType, err)
	}
	defer rows.Close()
	records := make([]json.RawMessage, 0)
	for rows.Next() {
		var data []byte
		if err := rows.Scan(&data); err != nil {
			return nil, fmt.Errorf("scan asset related record: %w", err)
		}
		records = append(records, json.RawMessage(data))
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate asset related records: %w", err)
	}
	return records, nil
}
