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
	"github.com/jackc/pgx/v5/pgxpool"
)

type LocationPostgresRepository struct {
	pool *pgxpool.Pool
}

func NewLocationPostgresRepository(pool *pgxpool.Pool) *LocationPostgresRepository {
	return &LocationPostgresRepository{pool: pool}
}

const locationColumns = `
	id, company_id, customer_id, name, tag, address, city, gps, contact_person,
	contact_phone, access_instructions, created_at, updated_at, archived_at`

func scanLocation(row pgx.Row) (domain.Location, error) {
	var location domain.Location
	err := row.Scan(
		&location.ID, &location.CompanyID, &location.CustomerID, &location.Name, &location.Tag,
		&location.Address, &location.City, &location.GPS, &location.ContactPerson,
		&location.ContactPhone, &location.AccessInstructions, &location.CreatedAt,
		&location.UpdatedAt, &location.ArchivedAt,
	)
	return location, err
}

func (r *LocationPostgresRepository) CreateLocation(ctx context.Context, location domain.Location) error {
	const query = `
		INSERT INTO locations (
			id, company_id, customer_id, name, tag, address, city, gps, contact_person,
			contact_phone, access_instructions, created_at, updated_at
		)
		SELECT $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13
		WHERE EXISTS (
			SELECT 1 FROM customers WHERE company_id = $2 AND id = $3 AND archived_at IS NULL
		)`
	tag, err := r.pool.Exec(ctx, query,
		location.ID, location.CompanyID, location.CustomerID, location.Name, location.Tag,
		location.Address, location.City, location.GPS, location.ContactPerson,
		location.ContactPhone, location.AccessInstructions, location.CreatedAt, location.UpdatedAt,
	)
	if err != nil {
		return fmt.Errorf("create location: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrCustomerNotFound
	}
	return nil
}

func (r *LocationPostgresRepository) ListLocations(ctx context.Context, filter domain.LocationFilter) ([]domain.Location, int, error) {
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
	if filter.Search != "" {
		args = append(args, "%"+strings.ToLower(filter.Search)+"%")
		index := len(args)
		conditions = append(conditions, fmt.Sprintf("(LOWER(name) LIKE $%d OR LOWER(address) LIKE $%d OR LOWER(city) LIKE $%d)", index, index, index))
	}
	where := " WHERE " + strings.Join(conditions, " AND ")
	var total int
	if err := r.pool.QueryRow(ctx, "SELECT COUNT(*) FROM locations"+where, args...).Scan(&total); err != nil {
		return nil, 0, fmt.Errorf("count locations: %w", err)
	}
	args = append(args, filter.Limit, filter.Offset)
	query := fmt.Sprintf("SELECT %s FROM locations%s ORDER BY created_at DESC LIMIT $%d OFFSET $%d",
		locationColumns, where, len(args)-1, len(args))
	rows, err := r.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, 0, fmt.Errorf("list locations: %w", err)
	}
	defer rows.Close()
	locations := make([]domain.Location, 0)
	for rows.Next() {
		location, err := scanLocation(rows)
		if err != nil {
			return nil, 0, fmt.Errorf("scan location: %w", err)
		}
		locations = append(locations, location)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, fmt.Errorf("iterate locations: %w", err)
	}
	return locations, total, nil
}

func (r *LocationPostgresRepository) GetLocation(ctx context.Context, companyID *uuid.UUID, locationID uuid.UUID) (domain.Location, error) {
	args := []any{locationID}
	where := "id = $1 AND archived_at IS NULL"
	if companyID != nil {
		args = append(args, *companyID)
		where += " AND company_id = $2"
	}
	location, err := scanLocation(r.pool.QueryRow(ctx, fmt.Sprintf("SELECT %s FROM locations WHERE %s", locationColumns, where), args...))
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Location{}, domain.ErrLocationNotFound
	}
	if err != nil {
		return domain.Location{}, fmt.Errorf("get location: %w", err)
	}
	return location, nil
}

func (r *LocationPostgresRepository) UpdateLocation(ctx context.Context, location domain.Location) (domain.Location, error) {
	const query = `
		UPDATE locations SET name=$3, tag=$4, address=$5, city=$6, gps=$7,
			contact_person=$8, contact_phone=$9, access_instructions=$10, updated_at=$11
		WHERE id=$1 AND company_id=$2 AND archived_at IS NULL`
	tag, err := r.pool.Exec(ctx, query,
		location.ID, location.CompanyID, location.Name, location.Tag, location.Address,
		location.City, location.GPS, location.ContactPerson, location.ContactPhone,
		location.AccessInstructions, location.UpdatedAt,
	)
	if err != nil {
		return domain.Location{}, fmt.Errorf("update location: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.Location{}, domain.ErrLocationNotFound
	}
	return r.GetLocation(ctx, &location.CompanyID, location.ID)
}

func (r *LocationPostgresRepository) ArchiveLocation(ctx context.Context, companyID *uuid.UUID, locationID uuid.UUID, archivedAt time.Time) (domain.Location, error) {
	args := []any{locationID, archivedAt}
	where := "id=$1 AND archived_at IS NULL"
	if companyID != nil {
		args = append(args, *companyID)
		where += " AND company_id=$3"
	}
	query := fmt.Sprintf("UPDATE locations SET archived_at=$2, updated_at=$2 WHERE %s RETURNING %s", where, locationColumns)
	location, err := scanLocation(r.pool.QueryRow(ctx, query, args...))
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Location{}, domain.ErrLocationNotFound
	}
	if err != nil {
		return domain.Location{}, fmt.Errorf("archive location: %w", err)
	}
	return location, nil
}

func (r *LocationPostgresRepository) ListLocationAssets(ctx context.Context, companyID *uuid.UUID, locationID uuid.UUID) ([]json.RawMessage, error) {
	location, err := r.GetLocation(ctx, companyID, locationID)
	if err != nil {
		return nil, err
	}
	rows, err := r.pool.Query(ctx, `
		SELECT `+assetColumns+` FROM assets
		WHERE company_id=$1 AND customer_id=$2 AND location_id=$3 AND archived_at IS NULL
		ORDER BY created_at DESC`, location.CompanyID, location.CustomerID, locationID)
	if err != nil {
		return nil, fmt.Errorf("list location assets: %w", err)
	}
	defer rows.Close()
	assets := make([]json.RawMessage, 0)
	for rows.Next() {
		asset, err := scanAsset(rows)
		if err != nil {
			return nil, fmt.Errorf("scan location asset: %w", err)
		}
		data, err := json.Marshal(asset)
		if err != nil {
			return nil, fmt.Errorf("encode location asset: %w", err)
		}
		assets = append(assets, json.RawMessage(data))
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate location assets: %w", err)
	}
	return assets, nil
}
