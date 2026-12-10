package postgres

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type TenantPostgresRepository struct {
	pool *pgxpool.Pool
}

func NewTenantPostgresRepository(pool *pgxpool.Pool) *TenantPostgresRepository {
	return &TenantPostgresRepository{pool: pool}
}

const companySelectColumns = `
	c.id, c.name, c.slug, c.domain, c.city, c.industry, c.plan, c.monthly_fee_etb,
	(SELECT COUNT(*)::int FROM users u WHERE u.company_id = c.id AND u.is_active = TRUE) AS seats_used,
	c.seats_total, c.status, c.billing_status, c.renewal_date,
	c.owner_name, c.owner_email, c.owner_phone, c.branches, c.created_at, c.updated_at`

func scanCompany(row pgx.Row) (domain.Company, error) {
	var c domain.Company
	err := row.Scan(
		&c.ID, &c.Name, &c.Slug, &c.Domain, &c.City, &c.Industry, &c.Plan, &c.MonthlyFeeEtb,
		&c.SeatsUsed, &c.SeatsTotal, &c.Status, &c.BillingStatus, &c.RenewalDate,
		&c.OwnerName, &c.OwnerEmail, &c.OwnerPhone, &c.Branches, &c.CreatedAt, &c.UpdatedAt,
	)
	if c.Branches == nil {
		c.Branches = []string{}
	}
	return c, err
}

func (r *TenantPostgresRepository) CreateTenant(ctx context.Context, company domain.Company, settings domain.TenantSettings) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin create tenant tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	branches := company.Branches
	if branches == nil {
		branches = []string{}
	}

	const insertCompany = `
		INSERT INTO companies (
			id, name, slug, domain, city, industry, plan, monthly_fee_etb,
			seats_total, status, billing_status, renewal_date,
			owner_name, owner_email, owner_phone, branches, created_at, updated_at
		) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`
	if _, err := tx.Exec(
		ctx, insertCompany,
		company.ID, company.Name, company.Slug, company.Domain, company.City, company.Industry,
		company.Plan, company.MonthlyFeeEtb, company.SeatsTotal, company.Status,
		company.BillingStatus, company.RenewalDate, company.OwnerName, company.OwnerEmail,
		company.OwnerPhone, branches, company.CreatedAt, company.UpdatedAt,
	); err != nil {
		return mapUniqueViolation(err)
	}

	const insertSettings = `
		INSERT INTO company_settings (
			company_id, tax_id, primary_city, default_currency, timezone,
			working_hours_start, working_hours_end, auto_assign_by_skill,
			require_customer_sign_off, notify_on_sla_warning_minutes, two_factor_required, updated_at
		) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`
	if _, err := tx.Exec(
		ctx, insertSettings,
		settings.CompanyID, settings.TaxID, settings.PrimaryCity, settings.DefaultCurrency, settings.Timezone,
		settings.WorkingHoursStart, settings.WorkingHoursEnd, settings.AutoAssignBySkill,
		settings.RequireCustomerSignOff, settings.NotifyOnSlaWarningMinutes, settings.TwoFactorRequired, settings.UpdatedAt,
	); err != nil {
		return fmt.Errorf("insert company settings: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit create tenant tx: %w", err)
	}
	return nil
}

func (r *TenantPostgresRepository) ListTenants(ctx context.Context, filter domain.TenantFilter) ([]domain.Company, int, error) {
	var conditions []string
	var args []any

	if filter.Status != "" {
		args = append(args, filter.Status)
		conditions = append(conditions, fmt.Sprintf("c.status = $%d", len(args)))
	}
	if filter.Search != "" {
		args = append(args, "%"+strings.ToLower(filter.Search)+"%")
		idx := len(args)
		conditions = append(conditions, fmt.Sprintf("(LOWER(c.name) LIKE $%d OR LOWER(c.slug) LIKE $%d OR LOWER(c.city) LIKE $%d OR LOWER(c.domain) LIKE $%d)", idx, idx, idx, idx))
	}

	whereClause := ""
	if len(conditions) > 0 {
		whereClause = " WHERE " + strings.Join(conditions, " AND ")
	}

	countQuery := "SELECT COUNT(*) FROM companies c" + whereClause
	var total int
	if err := r.pool.QueryRow(ctx, countQuery, args...).Scan(&total); err != nil {
		return nil, 0, fmt.Errorf("count tenants: %w", err)
	}

	args = append(args, filter.Limit, filter.Offset)
	listQuery := fmt.Sprintf(
		"SELECT %s FROM companies c%s ORDER BY c.created_at DESC LIMIT $%d OFFSET $%d",
		companySelectColumns, whereClause, len(args)-1, len(args),
	)

	rows, err := r.pool.Query(ctx, listQuery, args...)
	if err != nil {
		return nil, 0, fmt.Errorf("list tenants: %w", err)
	}
	defer rows.Close()

	tenants := make([]domain.Company, 0)
	for rows.Next() {
		c, err := scanCompany(rows)
		if err != nil {
			return nil, 0, fmt.Errorf("scan tenant row: %w", err)
		}
		tenants = append(tenants, c)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, fmt.Errorf("iterate tenant rows: %w", err)
	}
	return tenants, total, nil
}

func (r *TenantPostgresRepository) GetTenantByID(ctx context.Context, tenantID uuid.UUID) (domain.Company, error) {
	query := fmt.Sprintf("SELECT %s FROM companies c WHERE c.id = $1", companySelectColumns)
	c, err := scanCompany(r.pool.QueryRow(ctx, query, tenantID))
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Company{}, domain.ErrTenantNotFound
	}
	if err != nil {
		return domain.Company{}, fmt.Errorf("get tenant by id: %w", err)
	}
	return c, nil
}

func (r *TenantPostgresRepository) UpdateTenant(ctx context.Context, company domain.Company) (domain.Company, error) {
	branches := company.Branches
	if branches == nil {
		branches = []string{}
	}

	const query = `
		UPDATE companies
		SET name = $2, slug = $3, domain = $4, city = $5, industry = $6,
		    plan = $7, monthly_fee_etb = $8, seats_total = $9,
		    billing_status = $10, renewal_date = $11,
		    owner_name = $12, owner_email = $13, owner_phone = $14,
		    branches = $15, updated_at = $16
		WHERE id = $1`
	tag, err := r.pool.Exec(
		ctx, query,
		company.ID, company.Name, company.Slug, company.Domain, company.City, company.Industry,
		company.Plan, company.MonthlyFeeEtb, company.SeatsTotal,
		company.BillingStatus, company.RenewalDate,
		company.OwnerName, company.OwnerEmail, company.OwnerPhone,
		branches, company.UpdatedAt,
	)
	if err != nil {
		return domain.Company{}, mapUniqueViolation(err)
	}
	if tag.RowsAffected() == 0 {
		return domain.Company{}, domain.ErrTenantNotFound
	}
	return r.GetTenantByID(ctx, company.ID)
}

func (r *TenantPostgresRepository) UpdateTenantStatus(ctx context.Context, tenantID uuid.UUID, status string, updatedAt time.Time) (domain.Company, error) {
	const query = `UPDATE companies SET status = $2, updated_at = $3 WHERE id = $1`
	tag, err := r.pool.Exec(ctx, query, tenantID, status, updatedAt)
	if err != nil {
		return domain.Company{}, fmt.Errorf("update tenant status: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.Company{}, domain.ErrTenantNotFound
	}
	return r.GetTenantByID(ctx, tenantID)
}

func (r *TenantPostgresRepository) GetTenantSettings(ctx context.Context, tenantID uuid.UUID) (domain.TenantSettings, error) {
	const query = `
		SELECT
			s.company_id, c.name, s.tax_id, s.primary_city, s.default_currency, s.timezone,
			s.working_hours_start, s.working_hours_end, s.auto_assign_by_skill,
			s.require_customer_sign_off, s.notify_on_sla_warning_minutes, s.two_factor_required, s.updated_at
		FROM company_settings s
		JOIN companies c ON c.id = s.company_id
		WHERE s.company_id = $1`
	var s domain.TenantSettings
	err := r.pool.QueryRow(ctx, query, tenantID).Scan(
		&s.CompanyID, &s.CompanyName, &s.TaxID, &s.PrimaryCity, &s.DefaultCurrency, &s.Timezone,
		&s.WorkingHoursStart, &s.WorkingHoursEnd, &s.AutoAssignBySkill,
		&s.RequireCustomerSignOff, &s.NotifyOnSlaWarningMinutes, &s.TwoFactorRequired, &s.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.TenantSettings{}, domain.ErrTenantNotFound
	}
	if err != nil {
		return domain.TenantSettings{}, fmt.Errorf("get tenant settings: %w", err)
	}
	return s, nil
}

func (r *TenantPostgresRepository) UpdateTenantSettings(ctx context.Context, settings domain.TenantSettings) (domain.TenantSettings, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return domain.TenantSettings{}, fmt.Errorf("begin update settings tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if settings.CompanyName != "" {
		tag, err := tx.Exec(ctx, `UPDATE companies SET name = $2, updated_at = $3 WHERE id = $1`, settings.CompanyID, settings.CompanyName, settings.UpdatedAt)
		if err != nil {
			return domain.TenantSettings{}, fmt.Errorf("update company name from settings: %w", err)
		}
		if tag.RowsAffected() == 0 {
			return domain.TenantSettings{}, domain.ErrTenantNotFound
		}
	}

	const upsert = `
		INSERT INTO company_settings (
			company_id, tax_id, primary_city, default_currency, timezone,
			working_hours_start, working_hours_end, auto_assign_by_skill,
			require_customer_sign_off, notify_on_sla_warning_minutes, two_factor_required, updated_at
		) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
		ON CONFLICT (company_id) DO UPDATE SET
			tax_id = EXCLUDED.tax_id,
			primary_city = EXCLUDED.primary_city,
			default_currency = EXCLUDED.default_currency,
			timezone = EXCLUDED.timezone,
			working_hours_start = EXCLUDED.working_hours_start,
			working_hours_end = EXCLUDED.working_hours_end,
			auto_assign_by_skill = EXCLUDED.auto_assign_by_skill,
			require_customer_sign_off = EXCLUDED.require_customer_sign_off,
			notify_on_sla_warning_minutes = EXCLUDED.notify_on_sla_warning_minutes,
			two_factor_required = EXCLUDED.two_factor_required,
			updated_at = EXCLUDED.updated_at`
	if _, err := tx.Exec(
		ctx, upsert,
		settings.CompanyID, settings.TaxID, settings.PrimaryCity, settings.DefaultCurrency, settings.Timezone,
		settings.WorkingHoursStart, settings.WorkingHoursEnd, settings.AutoAssignBySkill,
		settings.RequireCustomerSignOff, settings.NotifyOnSlaWarningMinutes, settings.TwoFactorRequired, settings.UpdatedAt,
	); err != nil {
		return domain.TenantSettings{}, fmt.Errorf("upsert company settings: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return domain.TenantSettings{}, fmt.Errorf("commit update settings tx: %w", err)
	}
	return r.GetTenantSettings(ctx, settings.CompanyID)
}
