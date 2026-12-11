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

type TechnicianPostgresRepository struct{ pool *pgxpool.Pool }

func NewTechnicianPostgresRepository(pool *pgxpool.Pool) *TechnicianPostgresRepository {
	return &TechnicianPostgresRepository{pool: pool}
}

const technicianColumns = `
	u.id, tp.company_id, u.first_name || ' ' || u.last_name, '', tp.team_id, tp.team_name,
	tp.phone, u.email, tp.city, tp.availability, tp.skills, tp.certifications,
	tp.latitude, tp.longitude, tp.location_updated_at, tp.is_active, tp.created_at, tp.updated_at`

func scanTechnician(row pgx.Row) (domain.Technician, error) {
	var technician domain.Technician
	var skills, certifications []byte
	err := row.Scan(
		&technician.ID, &technician.CompanyID, &technician.Name, &technician.Initials,
		&technician.TeamID, &technician.TeamName, &technician.Phone, &technician.Email,
		&technician.City, &technician.Availability, &skills, &certifications,
		&technician.Latitude, &technician.Longitude, &technician.LocationUpdatedAt,
		&technician.IsActive, &technician.CreatedAt, &technician.UpdatedAt,
	)
	if err != nil {
		return domain.Technician{}, err
	}
	if err := json.Unmarshal(skills, &technician.Skills); err != nil {
		return domain.Technician{}, err
	}
	if err := json.Unmarshal(certifications, &technician.Certifications); err != nil {
		return domain.Technician{}, err
	}
	if technician.Skills == nil {
		technician.Skills = []string{}
	}
	if technician.Certifications == nil {
		technician.Certifications = []string{}
	}
	if len(technician.Name) > 0 {
		parts := strings.Fields(technician.Name)
		initials := ""
		for _, part := range parts {
			initials += strings.ToUpper(part[:1])
			if len(initials) >= 2 {
				break
			}
		}
		technician.Initials = initials
	}
	return technician, nil
}

func (r *TechnicianPostgresRepository) CreateTechnician(ctx context.Context, technician domain.Technician) error {
	skills, _ := json.Marshal(technician.Skills)
	certifications, _ := json.Marshal(technician.Certifications)
	_, err := r.pool.Exec(ctx, `
		INSERT INTO technician_profiles (
			id, company_id, team_id, team_name, phone, city, availability,
			skills, certifications, is_active, created_at, updated_at
		) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
		technician.ID, technician.CompanyID, technician.TeamID, technician.TeamName, technician.Phone,
		technician.City, technician.Availability, skills, certifications, technician.IsActive,
		technician.CreatedAt, technician.UpdatedAt,
	)
	if err != nil {
		if strings.Contains(err.Error(), "unique") || strings.Contains(err.Error(), "duplicate") {
			return domain.ErrTechnicianExists
		}
		return err
	}
	return nil
}

func (r *TechnicianPostgresRepository) ListTechnicians(ctx context.Context, filter domain.TechnicianFilter) ([]domain.Technician, int, error) {
	conditions := []string{"tp.is_active = TRUE"}
	args := make([]any, 0)
	add := func(column string, value any) {
		args = append(args, value)
		conditions = append(conditions, fmt.Sprintf("%s=$%d", column, len(args)))
	}
	if filter.CompanyID != nil {
		add("tp.company_id", *filter.CompanyID)
	}
	if filter.TeamID != "" {
		add("tp.team_id", filter.TeamID)
	}
	if filter.Status != "" {
		add("tp.availability", filter.Status)
	}
	if search := strings.TrimSpace(filter.Search); search != "" {
		args = append(args, "%"+strings.ToLower(search)+"%")
		index := len(args)
		conditions = append(conditions, fmt.Sprintf(
			"(LOWER(u.first_name || ' ' || u.last_name) LIKE $%d OR LOWER(u.email) LIKE $%d OR LOWER(tp.team_name) LIKE $%d OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(tp.skills) s WHERE LOWER(s) LIKE $%d))",
			index, index, index, index,
		))
	}
	where := " WHERE " + strings.Join(conditions, " AND ")
	from := " FROM technician_profiles tp JOIN users u ON u.id=tp.id"
	var total int
	if err := r.pool.QueryRow(ctx, "SELECT COUNT(*)"+from+where, args...).Scan(&total); err != nil {
		return nil, 0, err
	}
	args = append(args, filter.Limit, filter.Offset)
	query := fmt.Sprintf("SELECT %s%s%s ORDER BY u.first_name, u.last_name LIMIT $%d OFFSET $%d",
		technicianColumns, from, where, len(args)-1, len(args))
	rows, err := r.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	result := make([]domain.Technician, 0)
	for rows.Next() {
		technician, err := scanTechnician(rows)
		if err != nil {
			return nil, 0, err
		}
		result = append(result, technician)
	}
	return result, total, rows.Err()
}

func (r *TechnicianPostgresRepository) GetTechnician(ctx context.Context, companyID *uuid.UUID, id uuid.UUID) (domain.Technician, error) {
	args := []any{id}
	where := " WHERE u.id=$1"
	if companyID != nil {
		args = append(args, *companyID)
		where += " AND tp.company_id=$2"
	}
	row := r.pool.QueryRow(ctx, "SELECT "+technicianColumns+" FROM technician_profiles tp JOIN users u ON u.id=tp.id"+where, args...)
	technician, err := scanTechnician(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Technician{}, domain.ErrTechnicianNotFound
	}
	return technician, err
}

func (r *TechnicianPostgresRepository) UpdateTechnician(ctx context.Context, technician domain.Technician) (domain.Technician, error) {
	skills, _ := json.Marshal(technician.Skills)
	certifications, _ := json.Marshal(technician.Certifications)
	_, err := r.pool.Exec(ctx, `
		UPDATE technician_profiles SET team_id=$2, team_name=$3, phone=$4, city=$5,
			availability=$6, skills=$7, certifications=$8, is_active=$9, updated_at=$10
		WHERE id=$1 AND company_id=$11`,
		technician.ID, technician.TeamID, technician.TeamName, technician.Phone, technician.City,
		technician.Availability, skills, certifications, technician.IsActive, technician.UpdatedAt, technician.CompanyID,
	)
	if err != nil {
		return domain.Technician{}, err
	}
	return r.GetTechnician(ctx, &technician.CompanyID, technician.ID)
}

func (r *TechnicianPostgresRepository) DeactivateTechnician(ctx context.Context, companyID *uuid.UUID, id uuid.UUID, updatedAt time.Time) (domain.Technician, error) {
	command := "UPDATE technician_profiles SET is_active=FALSE, availability='Off Duty', updated_at=$2 WHERE id=$1"
	args := []any{id, updatedAt}
	if companyID != nil {
		command += " AND company_id=$3"
		args = append(args, *companyID)
	}
	tag, err := r.pool.Exec(ctx, command, args...)
	if err != nil {
		return domain.Technician{}, err
	}
	if tag.RowsAffected() == 0 {
		return domain.Technician{}, domain.ErrTechnicianNotFound
	}
	return r.GetTechnician(ctx, companyID, id)
}

func (r *TechnicianPostgresRepository) GetAvailability(ctx context.Context, companyID *uuid.UUID, id uuid.UUID) (domain.TechnicianAvailability, error) {
	technician, err := r.GetTechnician(ctx, companyID, id)
	if err != nil {
		return domain.TechnicianAvailability{}, err
	}
	var availableFrom, availableTo *time.Time
	err = r.pool.QueryRow(ctx,
		"SELECT availability, available_from, available_to, updated_at FROM technician_profiles WHERE id=$1",
		id,
	).Scan(&technician.Availability, &availableFrom, &availableTo, &technician.UpdatedAt)
	if err != nil {
		return domain.TechnicianAvailability{}, err
	}
	return domain.TechnicianAvailability{TechnicianID: id.String(), Status: technician.Availability,
		AvailableFrom: availableFrom, AvailableTo: availableTo, UpdatedAt: technician.UpdatedAt}, nil
}

func (r *TechnicianPostgresRepository) UpdateAvailability(ctx context.Context, companyID *uuid.UUID, id uuid.UUID, availability domain.TechnicianAvailability) (domain.TechnicianAvailability, error) {
	command := "UPDATE technician_profiles SET availability=$2, available_from=$3, available_to=$4, updated_at=$5 WHERE id=$1"
	args := []any{id, availability.Status, availability.AvailableFrom, availability.AvailableTo, availability.UpdatedAt}
	if companyID != nil {
		command += " AND company_id=$6"
		args = append(args, *companyID)
	}
	tag, err := r.pool.Exec(ctx, command, args...)
	if err != nil {
		return domain.TechnicianAvailability{}, err
	}
	if tag.RowsAffected() == 0 {
		return domain.TechnicianAvailability{}, domain.ErrTechnicianNotFound
	}
	return availability, nil
}

func (r *TechnicianPostgresRepository) UpdateLocation(ctx context.Context, companyID *uuid.UUID, id uuid.UUID, latitude, longitude *float64, updatedAt time.Time) (domain.Technician, error) {
	command := "UPDATE technician_profiles SET latitude=$2, longitude=$3, location_updated_at=$4, updated_at=$4 WHERE id=$1"
	args := []any{id, latitude, longitude, updatedAt}
	if companyID != nil {
		command += " AND company_id=$5"
		args = append(args, *companyID)
	}
	tag, err := r.pool.Exec(ctx, command, args...)
	if err != nil {
		return domain.Technician{}, err
	}
	if tag.RowsAffected() == 0 {
		return domain.Technician{}, domain.ErrTechnicianNotFound
	}
	return r.GetTechnician(ctx, companyID, id)
}
