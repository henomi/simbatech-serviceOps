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

type ServiceRequestPostgresRepository struct {
	pool *pgxpool.Pool
}

func NewServiceRequestPostgresRepository(pool *pgxpool.Pool) *ServiceRequestPostgresRepository {
	return &ServiceRequestPostgresRepository{pool: pool}
}

const serviceRequestColumns = `
	id, company_id, customer_id, location_id, asset_id, title, description, category, priority, status,
	source, preferred_date, submitted_by, submitted_at, assigned_team_id, linked_work_order_id,
	rejection_reason, timeline, created_at, updated_at, archived_at`

func scanServiceRequest(row pgx.Row) (domain.ServiceRequest, error) {
	var request domain.ServiceRequest
	var timeline []byte
	err := row.Scan(
		&request.ID, &request.CompanyID, &request.CustomerID, &request.LocationID, &request.AssetID,
		&request.Title, &request.Description, &request.Category, &request.Priority, &request.Status,
		&request.Source, &request.PreferredDate, &request.SubmittedBy, &request.SubmittedAt,
		&request.AssignedTeamID, &request.LinkedWorkOrderID, &request.RejectionReason, &timeline,
		&request.CreatedAt, &request.UpdatedAt, &request.ArchivedAt,
	)
	if err != nil {
		return domain.ServiceRequest{}, err
	}
	if err := json.Unmarshal(timeline, &request.Timeline); err != nil {
		return domain.ServiceRequest{}, fmt.Errorf("decode service request history: %w", err)
	}
	if request.Timeline == nil {
		request.Timeline = []domain.ServiceRequestEvent{}
	}
	return request, nil
}

func (r *ServiceRequestPostgresRepository) CreateServiceRequest(ctx context.Context, request domain.ServiceRequest) error {
	const query = `
		INSERT INTO service_requests (
			id, company_id, customer_id, location_id, asset_id, title, description, category, priority,
			status, source, preferred_date, submitted_by, submitted_at, assigned_team_id,
			rejection_reason, timeline, created_at, updated_at
		) VALUES (
			$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19
		)`
	timeline, err := json.Marshal(request.Timeline)
	if err != nil {
		return fmt.Errorf("encode service request history: %w", err)
	}
	if _, err := r.pool.Exec(ctx, query,
		request.ID, request.CompanyID, request.CustomerID, request.LocationID, request.AssetID,
		request.Title, request.Description, request.Category, request.Priority, request.Status,
		request.Source, request.PreferredDate, request.SubmittedBy, request.SubmittedAt,
		request.AssignedTeamID, request.RejectionReason, timeline, request.CreatedAt, request.UpdatedAt,
	); err != nil {
		return fmt.Errorf("create service request: %w", err)
	}
	return nil
}

func (r *ServiceRequestPostgresRepository) ListServiceRequests(ctx context.Context, filter domain.ServiceRequestFilter) ([]domain.ServiceRequest, int, error) {
	conditions := []string{"archived_at IS NULL"}
	args := make([]any, 0)
	if filter.CompanyID != nil {
		args = append(args, *filter.CompanyID)
		conditions = append(conditions, fmt.Sprintf("company_id=$%d", len(args)))
	}
	if filter.CustomerID != nil {
		args = append(args, *filter.CustomerID)
		conditions = append(conditions, fmt.Sprintf("customer_id=$%d", len(args)))
	}
	if filter.AssetID != nil {
		args = append(args, *filter.AssetID)
		conditions = append(conditions, fmt.Sprintf("asset_id=$%d", len(args)))
	}
	if filter.Status != "" {
		args = append(args, filter.Status)
		conditions = append(conditions, fmt.Sprintf("status=$%d", len(args)))
	}
	if search := strings.TrimSpace(filter.Search); search != "" {
		args = append(args, "%"+strings.ToLower(search)+"%")
		index := len(args)
		conditions = append(conditions, fmt.Sprintf(
			"(LOWER(title) LIKE $%d OR LOWER(description) LIKE $%d OR LOWER(category) LIKE $%d)",
			index, index, index,
		))
	}
	where := " WHERE " + strings.Join(conditions, " AND ")
	var total int
	if err := r.pool.QueryRow(ctx, "SELECT COUNT(*) FROM service_requests"+where, args...).Scan(&total); err != nil {
		return nil, 0, fmt.Errorf("count service requests: %w", err)
	}
	args = append(args, filter.Limit, filter.Offset)
	query := fmt.Sprintf(
		"SELECT %s FROM service_requests%s ORDER BY created_at DESC LIMIT $%d OFFSET $%d",
		serviceRequestColumns, where, len(args)-1, len(args),
	)
	rows, err := r.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, 0, fmt.Errorf("list service requests: %w", err)
	}
	defer rows.Close()
	requests := make([]domain.ServiceRequest, 0)
	for rows.Next() {
		request, err := scanServiceRequest(rows)
		if err != nil {
			return nil, 0, fmt.Errorf("scan service request: %w", err)
		}
		requests = append(requests, request)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, fmt.Errorf("iterate service requests: %w", err)
	}
	return requests, total, nil
}

func (r *ServiceRequestPostgresRepository) GetServiceRequest(ctx context.Context, companyID *uuid.UUID, requestID uuid.UUID) (domain.ServiceRequest, error) {
	args := []any{requestID}
	where := "id=$1 AND archived_at IS NULL"
	if companyID != nil {
		args = append(args, *companyID)
		where += " AND company_id=$2"
	}
	request, err := scanServiceRequest(r.pool.QueryRow(
		ctx, fmt.Sprintf("SELECT %s FROM service_requests WHERE %s", serviceRequestColumns, where), args...,
	))
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.ServiceRequest{}, domain.ErrServiceRequestNotFound
	}
	if err != nil {
		return domain.ServiceRequest{}, fmt.Errorf("get service request: %w", err)
	}
	return request, nil
}

func (r *ServiceRequestPostgresRepository) UpdateServiceRequest(ctx context.Context, request domain.ServiceRequest) (domain.ServiceRequest, error) {
	timeline, err := json.Marshal(request.Timeline)
	if err != nil {
		return domain.ServiceRequest{}, fmt.Errorf("encode service request history: %w", err)
	}
	const query = `
		UPDATE service_requests SET
			customer_id=$3, location_id=$4, asset_id=$5, title=$6, description=$7, category=$8, priority=$9,
			status=$10, source=$11, preferred_date=$12, submitted_by=$13, submitted_at=$14,
			assigned_team_id=$15, linked_work_order_id=$16, rejection_reason=$17, timeline=$18,
			updated_at=$19, archived_at=$20
		WHERE id=$1 AND company_id=$2 AND archived_at IS NULL`
	tag, err := r.pool.Exec(ctx, query,
		request.ID, request.CompanyID, request.CustomerID, request.LocationID, request.AssetID,
		request.Title, request.Description, request.Category, request.Priority, request.Status,
		request.Source, request.PreferredDate, request.SubmittedBy, request.SubmittedAt,
		request.AssignedTeamID, request.LinkedWorkOrderID, request.RejectionReason, timeline,
		request.UpdatedAt, request.ArchivedAt,
	)
	if err != nil {
		return domain.ServiceRequest{}, fmt.Errorf("update service request: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.ServiceRequest{}, domain.ErrServiceRequestNotFound
	}
	return request, nil
}

func (r *ServiceRequestPostgresRepository) ConvertServiceRequest(
	ctx context.Context,
	request domain.ServiceRequest,
	conversion domain.ServiceRequestConversion,
) (domain.ServiceRequestConversion, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return domain.ServiceRequestConversion{}, fmt.Errorf("begin service request conversion: %w", err)
	}
	defer tx.Rollback(ctx)

	timeline, err := json.Marshal(request.Timeline)
	if err != nil {
		return domain.ServiceRequestConversion{}, fmt.Errorf("encode service request history: %w", err)
	}
	tag, err := tx.Exec(ctx, `
		UPDATE service_requests SET status=$3, linked_work_order_id=$4, timeline=$5, updated_at=$6
		WHERE id=$1 AND company_id=$2 AND archived_at IS NULL AND linked_work_order_id IS NULL`,
		request.ID, request.CompanyID, request.Status, conversion.WorkOrderID, timeline, request.UpdatedAt,
	)
	if err != nil {
		return domain.ServiceRequestConversion{}, fmt.Errorf("update converted service request: %w", err)
	}
	if tag.RowsAffected() == 0 {
		existing, getErr := scanServiceRequest(tx.QueryRow(ctx,
			"SELECT "+serviceRequestColumns+" FROM service_requests WHERE id=$1 AND company_id=$2 AND archived_at IS NULL",
			request.ID, request.CompanyID,
		))
		if errors.Is(getErr, pgx.ErrNoRows) {
			return domain.ServiceRequestConversion{}, domain.ErrServiceRequestNotFound
		}
		if getErr != nil {
			return domain.ServiceRequestConversion{}, fmt.Errorf("check service request conversion: %w", getErr)
		}
		if existing.LinkedWorkOrderID != nil {
			return domain.ServiceRequestConversion{}, domain.ErrServiceRequestAlreadyConverted
		}
		return domain.ServiceRequestConversion{}, domain.ErrServiceRequestNotFound
	}
	start, err := time.Parse("15:04", conversion.ScheduledStart)
	if err != nil {
		return domain.ServiceRequestConversion{}, fmt.Errorf("parse converted work order start time: %w", err)
	}
	workOrderTimeline, err := json.Marshal(request.Timeline)
	if err != nil {
		return domain.ServiceRequestConversion{}, fmt.Errorf("encode converted work order history: %w", err)
	}
	workLogs, checklist, partsUsed := []byte("[]"), []byte("[]"), []byte("[]")
	slaTarget := "4h Response"
	if request.Priority == "Critical" {
		slaTarget = "15m Response"
	}
	_, err = tx.Exec(ctx, `
		INSERT INTO work_orders (
			id, company_id, source_request_id, title, description, type, category, customer_id, location_id,
			asset_id, assigned_team_id, priority, status, scheduled_date, scheduled_start, scheduled_end,
			estimated_duration_hours, sla_target_label, sla_risk, estimated_cost_etb,
			work_logs, checklist, parts_used, timeline, created_at, updated_at
		) VALUES (
			$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'Open',$13,$14,$15,2,$16,'On Track',0,
			$17,$18,$19,$20,$21,$21
		)`,
		conversion.WorkOrderID, request.CompanyID, request.ID, request.Title, request.Description,
		conversion.WorkOrderType, request.Category, request.CustomerID, request.LocationID, request.AssetID,
		request.AssignedTeamID, request.Priority, conversion.ScheduledDate, conversion.ScheduledStart,
		start.Add(2*time.Hour).Format("15:04"), slaTarget, workLogs, checklist, partsUsed,
		workOrderTimeline, request.UpdatedAt,
	)
	if err != nil {
		return domain.ServiceRequestConversion{}, fmt.Errorf("create converted work order: %w", err)
	}
	_, err = tx.Exec(ctx, `
		INSERT INTO service_request_work_orders (id, company_id, service_request_id, work_order_type, scheduled_date, scheduled_start)
		VALUES ($1,$2,$3,$4,$5,$6)`,
		conversion.WorkOrderID, request.CompanyID, request.ID, conversion.WorkOrderType,
		conversion.ScheduledDate, conversion.ScheduledStart,
	)
	if err != nil {
		return domain.ServiceRequestConversion{}, fmt.Errorf("create converted work order: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.ServiceRequestConversion{}, fmt.Errorf("commit service request conversion: %w", err)
	}
	conversion.ServiceRequest = request
	return conversion, nil
}
