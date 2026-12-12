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

type SchedulePostgresRepository struct{ pool *pgxpool.Pool }

func NewSchedulePostgresRepository(pool *pgxpool.Pool) *SchedulePostgresRepository {
	return &SchedulePostgresRepository{pool: pool}
}

const scheduleColumns = `id, company_id, work_order_id, technician_id, team_id, scheduled_date, start_time, end_time, status, created_at, updated_at, cancelled_at`

func scanSchedule(row pgx.Row) (domain.Schedule, error) {
	var schedule domain.Schedule
	err := row.Scan(&schedule.ID, &schedule.CompanyID, &schedule.WorkOrderID, &schedule.TechnicianID, &schedule.TeamID,
		&schedule.ScheduledDate, &schedule.StartTime, &schedule.EndTime, &schedule.Status,
		&schedule.CreatedAt, &schedule.UpdatedAt, &schedule.CancelledAt)
	return schedule, err
}

func lockCompanyScheduleWrites(ctx context.Context, tx pgx.Tx, companyID uuid.UUID) error {
	_, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`, "schedules:"+companyID.String())
	return err
}

func ensureNoScheduleConflict(ctx context.Context, tx pgx.Tx, schedule domain.Schedule, excludeID uuid.UUID) error {
	if schedule.TechnicianID == "" {
		return nil
	}
	var conflict bool
	err := tx.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM schedules
			WHERE company_id=$1 AND technician_id=$2 AND scheduled_date=$3
				AND cancelled_at IS NULL AND id<>$4
				AND start_time<$6 AND end_time>$5
		)`,
		schedule.CompanyID, schedule.TechnicianID, schedule.ScheduledDate, excludeID,
		schedule.StartTime, schedule.EndTime,
	).Scan(&conflict)
	if err != nil {
		return err
	}
	if conflict {
		return domain.ErrScheduleConflict
	}
	return nil
}

func syncWorkOrderSchedule(ctx context.Context, tx pgx.Tx, schedule domain.Schedule, assignedBy string) error {
	var status string
	err := tx.QueryRow(ctx, `
		SELECT status FROM work_orders
		WHERE company_id=$1 AND id=$2 AND archived_at IS NULL
		FOR UPDATE`,
		schedule.CompanyID, schedule.WorkOrderID,
	).Scan(&status)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.ErrWorkOrderNotFound
	}
	if err != nil {
		return err
	}
	if status != "Open" && status != "Scheduled" && status != "Assigned" {
		return domain.ErrScheduleWorkOrder
	}
	if schedule.TechnicianID != "" {
		technicianID, err := uuid.Parse(schedule.TechnicianID)
		if err != nil {
			return &domain.ValidationError{
				Message: "invalid schedule input",
				Fields:  map[string]string{"technician_id": "technician_id must be a valid UUID"},
			}
		}
		var active bool
		err = tx.QueryRow(ctx, `
			SELECT is_active FROM technician_profiles
			WHERE company_id=$1 AND id=$2 FOR UPDATE`,
			schedule.CompanyID, technicianID,
		).Scan(&active)
		if errors.Is(err, pgx.ErrNoRows) {
			return domain.ErrTechnicianNotFound
		}
		if err != nil {
			return err
		}
		if !active {
			return &domain.ValidationError{
				Message: "invalid schedule input",
				Fields:  map[string]string{"technician_id": "inactive technicians cannot be scheduled"},
			}
		}
	}
	if _, err := tx.Exec(ctx, `
		DELETE FROM work_order_assignments
		WHERE company_id=$1 AND work_order_id=$2
			AND ($3='' OR technician_id<>$3)`,
		schedule.CompanyID, schedule.WorkOrderID, schedule.TechnicianID,
	); err != nil {
		return err
	}
	if schedule.TechnicianID != "" {
		if _, err := tx.Exec(ctx, `
			INSERT INTO work_order_assignments (id, company_id, work_order_id, technician_id, assigned_by, assigned_at)
			VALUES ($1,$2,$3,$4,$5,$6)
			ON CONFLICT (company_id, work_order_id, technician_id)
			DO UPDATE SET assigned_by=EXCLUDED.assigned_by, assigned_at=EXCLUDED.assigned_at`,
			uuid.New(), schedule.CompanyID, schedule.WorkOrderID, schedule.TechnicianID, assignedBy, schedule.UpdatedAt,
		); err != nil {
			return err
		}
	}
	_, err = tx.Exec(ctx, `
		UPDATE work_orders SET assigned_tech_id=$3, assigned_team_id=$4,
			status='Scheduled', scheduled_date=$5, scheduled_start=$6, scheduled_end=$7, updated_at=$8
		WHERE company_id=$1 AND id=$2 AND archived_at IS NULL`,
		schedule.CompanyID, schedule.WorkOrderID, schedule.TechnicianID, schedule.TeamID,
		schedule.ScheduledDate, schedule.StartTime, schedule.EndTime, schedule.UpdatedAt,
	)
	return err
}

func (r *SchedulePostgresRepository) CreateSchedule(ctx context.Context, schedule domain.Schedule, assignedBy string) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin create schedule: %w", err)
	}
	defer tx.Rollback(ctx)
	if err := lockCompanyScheduleWrites(ctx, tx, schedule.CompanyID); err != nil {
		return fmt.Errorf("lock schedule writes: %w", err)
	}
	var duplicate bool
	if err := tx.QueryRow(ctx, `
		SELECT EXISTS (SELECT 1 FROM schedules
			WHERE company_id=$1 AND work_order_id=$2 AND cancelled_at IS NULL)`,
		schedule.CompanyID, schedule.WorkOrderID,
	).Scan(&duplicate); err != nil {
		return fmt.Errorf("check existing work order schedule: %w", err)
	}
	if duplicate {
		return domain.ErrScheduleWorkOrder
	}
	if err := ensureNoScheduleConflict(ctx, tx, schedule, uuid.Nil); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO schedules (id, company_id, work_order_id, technician_id, team_id, scheduled_date, start_time, end_time, status, created_at, updated_at)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
		schedule.ID, schedule.CompanyID, schedule.WorkOrderID, schedule.TechnicianID, schedule.TeamID,
		schedule.ScheduledDate, schedule.StartTime, schedule.EndTime, schedule.Status, schedule.CreatedAt, schedule.UpdatedAt,
	); err != nil {
		return fmt.Errorf("insert schedule: %w", err)
	}
	if err := syncWorkOrderSchedule(ctx, tx, schedule, assignedBy); err != nil {
		return fmt.Errorf("update scheduled work order: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit schedule creation: %w", err)
	}
	return nil
}

func (r *SchedulePostgresRepository) ListSchedules(ctx context.Context, filter domain.ScheduleFilter) ([]domain.Schedule, int, error) {
	conditions := []string{"cancelled_at IS NULL"}
	args := make([]any, 0)
	add := func(column string, value any) {
		args = append(args, value)
		conditions = append(conditions, fmt.Sprintf("%s=$%d", column, len(args)))
	}
	if filter.CompanyID != nil {
		add("company_id", *filter.CompanyID)
	}
	if filter.WorkOrderID != nil {
		add("work_order_id", *filter.WorkOrderID)
	}
	if filter.TechnicianID != "" {
		add("technician_id", filter.TechnicianID)
	}
	if filter.TeamID != "" {
		add("team_id", filter.TeamID)
	}
	if filter.Status != "" {
		add("status", filter.Status)
	}
	if filter.StartDate != "" {
		args = append(args, filter.StartDate)
		conditions = append(conditions, fmt.Sprintf("scheduled_date >= $%d", len(args)))
	}
	if filter.EndDate != "" {
		args = append(args, filter.EndDate)
		conditions = append(conditions, fmt.Sprintf("scheduled_date <= $%d", len(args)))
	}
	where := " WHERE " + strings.Join(conditions, " AND ")
	var total int
	if err := r.pool.QueryRow(ctx, "SELECT COUNT(*) FROM schedules"+where, args...).Scan(&total); err != nil {
		return nil, 0, err
	}
	args = append(args, filter.Limit, filter.Offset)
	query := fmt.Sprintf("SELECT %s FROM schedules%s ORDER BY scheduled_date, start_time LIMIT $%d OFFSET $%d",
		scheduleColumns, where, len(args)-1, len(args))
	rows, err := r.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	result := make([]domain.Schedule, 0)
	for rows.Next() {
		schedule, err := scanSchedule(rows)
		if err != nil {
			return nil, 0, err
		}
		result = append(result, schedule)
	}
	return result, total, rows.Err()
}

func (r *SchedulePostgresRepository) GetSchedule(ctx context.Context, companyID *uuid.UUID, id uuid.UUID) (domain.Schedule, error) {
	args := []any{id}
	where := " WHERE id=$1 AND cancelled_at IS NULL"
	if companyID != nil {
		args = append(args, *companyID)
		where += " AND company_id=$2"
	}
	schedule, err := scanSchedule(r.pool.QueryRow(ctx, "SELECT "+scheduleColumns+" FROM schedules"+where, args...))
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Schedule{}, domain.ErrScheduleNotFound
	}
	return schedule, err
}

func (r *SchedulePostgresRepository) UpdateSchedule(ctx context.Context, schedule domain.Schedule, assignedBy string) (domain.Schedule, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return domain.Schedule{}, fmt.Errorf("begin update schedule: %w", err)
	}
	defer tx.Rollback(ctx)
	if err := lockCompanyScheduleWrites(ctx, tx, schedule.CompanyID); err != nil {
		return domain.Schedule{}, fmt.Errorf("lock schedule writes: %w", err)
	}
	_, err = scanSchedule(tx.QueryRow(ctx, `SELECT `+scheduleColumns+`
		FROM schedules WHERE id=$1 AND company_id=$2 AND cancelled_at IS NULL FOR UPDATE`,
		schedule.ID, schedule.CompanyID,
	))
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Schedule{}, domain.ErrScheduleNotFound
	}
	if err != nil {
		return domain.Schedule{}, err
	}
	if err := ensureNoScheduleConflict(ctx, tx, schedule, schedule.ID); err != nil {
		return domain.Schedule{}, err
	}
	if _, err := tx.Exec(ctx, `
		UPDATE schedules SET technician_id=$2, team_id=$3, scheduled_date=$4, start_time=$5,
			end_time=$6, status=$7, updated_at=$8
		WHERE id=$1 AND company_id=$9 AND cancelled_at IS NULL`,
		schedule.ID, schedule.TechnicianID, schedule.TeamID, schedule.ScheduledDate, schedule.StartTime,
		schedule.EndTime, schedule.Status, schedule.UpdatedAt, schedule.CompanyID,
	); err != nil {
		return domain.Schedule{}, fmt.Errorf("update schedule: %w", err)
	}
	if err := syncWorkOrderSchedule(ctx, tx, schedule, assignedBy); err != nil {
		return domain.Schedule{}, fmt.Errorf("update rescheduled work order: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.Schedule{}, fmt.Errorf("commit schedule update: %w", err)
	}
	return schedule, nil
}

func (r *SchedulePostgresRepository) CancelSchedule(ctx context.Context, companyID *uuid.UUID, id uuid.UUID, cancelledAt time.Time) (domain.Schedule, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return domain.Schedule{}, fmt.Errorf("begin cancel schedule: %w", err)
	}
	defer tx.Rollback(ctx)
	mutationCompanyID := uuid.Nil
	if companyID != nil {
		mutationCompanyID = *companyID
	} else if err := tx.QueryRow(ctx, `
		SELECT company_id FROM schedules WHERE id=$1 AND cancelled_at IS NULL`, id,
	).Scan(&mutationCompanyID); errors.Is(err, pgx.ErrNoRows) {
		return domain.Schedule{}, domain.ErrScheduleNotFound
	} else if err != nil {
		return domain.Schedule{}, err
	}
	if err := lockCompanyScheduleWrites(ctx, tx, mutationCompanyID); err != nil {
		return domain.Schedule{}, fmt.Errorf("lock schedule writes: %w", err)
	}
	args := []any{id}
	where := "id=$1 AND cancelled_at IS NULL"
	if companyID != nil {
		args = append(args, *companyID)
		where += " AND company_id=$2"
	}
	schedule, err := scanSchedule(tx.QueryRow(ctx, "SELECT "+scheduleColumns+" FROM schedules WHERE "+where+" FOR UPDATE", args...))
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Schedule{}, domain.ErrScheduleNotFound
	}
	if err != nil {
		return domain.Schedule{}, err
	}
	if _, err := tx.Exec(ctx, `
		UPDATE schedules SET status='Cancelled', cancelled_at=$3, updated_at=$3
		WHERE id=$1 AND company_id=$2`,
		schedule.ID, schedule.CompanyID, cancelledAt,
	); err != nil {
		return domain.Schedule{}, fmt.Errorf("cancel schedule: %w", err)
	}

	var workOrderStatus string
	err = tx.QueryRow(ctx, `
		SELECT status FROM work_orders
		WHERE company_id=$1 AND id=$2 AND archived_at IS NULL FOR UPDATE`,
		schedule.CompanyID, schedule.WorkOrderID,
	).Scan(&workOrderStatus)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Schedule{}, domain.ErrWorkOrderNotFound
	}
	if err != nil {
		return domain.Schedule{}, err
	}
	if workOrderStatus == "Open" || workOrderStatus == "Scheduled" || workOrderStatus == "Assigned" {
		if schedule.TechnicianID != "" {
			if _, err := tx.Exec(ctx, `
				DELETE FROM work_order_assignments
				WHERE company_id=$1 AND work_order_id=$2 AND technician_id=$3`,
				schedule.CompanyID, schedule.WorkOrderID, schedule.TechnicianID,
			); err != nil {
				return domain.Schedule{}, fmt.Errorf("remove cancelled schedule assignment: %w", err)
			}
		}
		_, err = tx.Exec(ctx, `
			UPDATE work_orders SET
				assigned_tech_id=COALESCE((
					SELECT technician_id FROM work_order_assignments
					WHERE company_id=$1 AND work_order_id=$2 ORDER BY assigned_at LIMIT 1
				), ''),
				assigned_team_id=CASE WHEN EXISTS (
					SELECT 1 FROM work_order_assignments WHERE company_id=$1 AND work_order_id=$2
				) THEN assigned_team_id ELSE '' END,
				status=CASE WHEN EXISTS (
					SELECT 1 FROM work_order_assignments WHERE company_id=$1 AND work_order_id=$2
				) THEN 'Assigned' ELSE 'Open' END,
				scheduled_date='', scheduled_start='', scheduled_end='', updated_at=$3
			WHERE company_id=$1 AND id=$2 AND archived_at IS NULL`,
			schedule.CompanyID, schedule.WorkOrderID, cancelledAt,
		)
		if err != nil {
			return domain.Schedule{}, fmt.Errorf("reopen work order after schedule cancellation: %w", err)
		}
	}
	schedule.Status = "Cancelled"
	schedule.CancelledAt = &cancelledAt
	schedule.UpdatedAt = cancelledAt
	if err := tx.Commit(ctx); err != nil {
		return domain.Schedule{}, fmt.Errorf("commit schedule cancellation: %w", err)
	}
	return schedule, nil
}
