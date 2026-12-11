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

type CustomerPostgresRepository struct {
	pool *pgxpool.Pool
}

func NewCustomerPostgresRepository(pool *pgxpool.Pool) *CustomerPostgresRepository {
	return &CustomerPostgresRepository{pool: pool}
}

const customerColumns = `
	id, company_id, name, type, industry, primary_contact, phone, email,
	head_office_address, city, contract_tier, status, notes, created_at, updated_at, archived_at`

func scanCustomer(row pgx.Row) (domain.Customer, error) {
	var customer domain.Customer
	err := row.Scan(
		&customer.ID, &customer.CompanyID, &customer.Name, &customer.Type, &customer.Industry,
		&customer.PrimaryContact, &customer.Phone, &customer.Email, &customer.HeadOfficeAddress,
		&customer.City, &customer.ContractTier, &customer.Status, &customer.Notes,
		&customer.CreatedAt, &customer.UpdatedAt, &customer.ArchivedAt,
	)
	return customer, err
}

func (r *CustomerPostgresRepository) CreateCustomer(ctx context.Context, customer domain.Customer) error {
	const query = `
		INSERT INTO customers (
			id, company_id, name, type, industry, primary_contact, phone, email,
			head_office_address, city, contract_tier, status, notes, created_at, updated_at
		) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`
	_, err := r.pool.Exec(ctx, query,
		customer.ID, customer.CompanyID, customer.Name, customer.Type, customer.Industry,
		customer.PrimaryContact, customer.Phone, customer.Email, customer.HeadOfficeAddress,
		customer.City, customer.ContractTier, customer.Status, customer.Notes,
		customer.CreatedAt, customer.UpdatedAt,
	)
	if err != nil {
		return fmt.Errorf("create customer: %w", err)
	}
	return nil
}

func (r *CustomerPostgresRepository) ListCustomers(ctx context.Context, filter domain.CustomerFilter) ([]domain.Customer, int, error) {
	conditions := []string{"archived_at IS NULL"}
	args := make([]any, 0)
	if filter.CompanyID != nil {
		args = append(args, *filter.CompanyID)
		conditions = append(conditions, fmt.Sprintf("company_id = $%d", len(args)))
	}
	if filter.Type != "" {
		args = append(args, filter.Type)
		conditions = append(conditions, fmt.Sprintf("type = $%d", len(args)))
	}
	if filter.Status != "" {
		args = append(args, filter.Status)
		conditions = append(conditions, fmt.Sprintf("status = $%d", len(args)))
	}
	if filter.Search != "" {
		args = append(args, "%"+strings.ToLower(filter.Search)+"%")
		index := len(args)
		conditions = append(conditions, fmt.Sprintf(
			"(LOWER(name) LIKE $%d OR LOWER(primary_contact) LIKE $%d OR LOWER(email) LIKE $%d OR LOWER(city) LIKE $%d)",
			index, index, index, index,
		))
	}
	where := " WHERE " + strings.Join(conditions, " AND ")
	var total int
	if err := r.pool.QueryRow(ctx, "SELECT COUNT(*) FROM customers"+where, args...).Scan(&total); err != nil {
		return nil, 0, fmt.Errorf("count customers: %w", err)
	}
	args = append(args, filter.Limit, filter.Offset)
	query := fmt.Sprintf(
		"SELECT %s FROM customers%s ORDER BY created_at DESC LIMIT $%d OFFSET $%d",
		customerColumns, where, len(args)-1, len(args),
	)
	rows, err := r.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, 0, fmt.Errorf("list customers: %w", err)
	}
	defer rows.Close()
	customers := make([]domain.Customer, 0)
	for rows.Next() {
		customer, err := scanCustomer(rows)
		if err != nil {
			return nil, 0, fmt.Errorf("scan customer: %w", err)
		}
		customers = append(customers, customer)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, fmt.Errorf("iterate customers: %w", err)
	}
	return customers, total, nil
}

func (r *CustomerPostgresRepository) GetCustomer(ctx context.Context, companyID *uuid.UUID, customerID uuid.UUID) (domain.Customer, error) {
	args := []any{customerID}
	where := "id = $1 AND archived_at IS NULL"
	if companyID != nil {
		args = append(args, *companyID)
		where += " AND company_id = $2"
	}
	customer, err := scanCustomer(r.pool.QueryRow(ctx, fmt.Sprintf("SELECT %s FROM customers WHERE %s", customerColumns, where), args...))
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Customer{}, domain.ErrCustomerNotFound
	}
	if err != nil {
		return domain.Customer{}, fmt.Errorf("get customer: %w", err)
	}
	return customer, nil
}

func (r *CustomerPostgresRepository) UpdateCustomer(ctx context.Context, customer domain.Customer) (domain.Customer, error) {
	const query = `
		UPDATE customers SET name=$3, type=$4, industry=$5, primary_contact=$6, phone=$7, email=$8,
			head_office_address=$9, city=$10, contract_tier=$11, status=$12, notes=$13, updated_at=$14
		WHERE id=$1 AND company_id=$2 AND archived_at IS NULL`
	tag, err := r.pool.Exec(ctx, query,
		customer.ID, customer.CompanyID, customer.Name, customer.Type, customer.Industry,
		customer.PrimaryContact, customer.Phone, customer.Email, customer.HeadOfficeAddress,
		customer.City, customer.ContractTier, customer.Status, customer.Notes, customer.UpdatedAt,
	)
	if err != nil {
		return domain.Customer{}, fmt.Errorf("update customer: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.Customer{}, domain.ErrCustomerNotFound
	}
	return r.GetCustomer(ctx, &customer.CompanyID, customer.ID)
}

func (r *CustomerPostgresRepository) ArchiveCustomer(ctx context.Context, companyID *uuid.UUID, customerID uuid.UUID, archivedAt time.Time) (domain.Customer, error) {
	args := []any{customerID, archivedAt}
	where := "id=$1 AND archived_at IS NULL"
	if companyID != nil {
		args = append(args, *companyID)
		where += " AND company_id=$3"
	}
	query := fmt.Sprintf(`
		UPDATE customers SET status='Inactive', archived_at=$2, updated_at=$2
		WHERE %s RETURNING %s`, where, customerColumns)
	customer, err := scanCustomer(r.pool.QueryRow(ctx, query, args...))
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Customer{}, domain.ErrCustomerNotFound
	}
	if err != nil {
		return domain.Customer{}, fmt.Errorf("archive customer: %w", err)
	}
	return customer, nil
}

func (r *CustomerPostgresRepository) ListCustomerRecords(ctx context.Context, companyID *uuid.UUID, customerID uuid.UUID, resourceType string) ([]json.RawMessage, error) {
	if _, err := r.GetCustomer(ctx, companyID, customerID); err != nil {
		return nil, err
	}
	args := []any{customerID, resourceType}
	where := "customer_id=$1 AND resource_type=$2"
	if companyID != nil {
		args = append(args, *companyID)
		where += " AND company_id=$3"
	}
	rows, err := r.pool.Query(ctx,
		fmt.Sprintf("SELECT data FROM customer_related_records WHERE %s ORDER BY created_at DESC", where), args...)
	if err != nil {
		return nil, fmt.Errorf("list customer %s: %w", resourceType, err)
	}
	defer rows.Close()
	records := make([]json.RawMessage, 0)
	for rows.Next() {
		var data []byte
		if err := rows.Scan(&data); err != nil {
			return nil, fmt.Errorf("scan customer related record: %w", err)
		}
		records = append(records, json.RawMessage(data))
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate customer related records: %w", err)
	}
	return records, nil
}
