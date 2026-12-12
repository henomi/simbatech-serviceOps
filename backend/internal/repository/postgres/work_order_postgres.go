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

type WorkOrderPostgresRepository struct {
	pool *pgxpool.Pool
}

func NewWorkOrderPostgresRepository(pool *pgxpool.Pool) *WorkOrderPostgresRepository {
	return &WorkOrderPostgresRepository{pool: pool}
}

const workOrderColumns = `
	w.id, w.company_id, w.source_request_id, w.title, w.description, w.type, w.category, w.customer_id,
	w.location_id, w.asset_id, w.assigned_tech_id, w.assigned_team_id, w.priority, w.status,
	w.scheduled_date, w.scheduled_start, w.scheduled_end, w.estimated_duration_hours, w.sla_target_label,
	w.sla_risk, w.estimated_cost_etb, w.work_logs, w.checklist, w.parts_used, w.timeline,
	w.rejection_reason, w.created_at, w.updated_at, w.archived_at,
	(SELECT COALESCE(jsonb_agg(jsonb_build_object(
		'id', a.id, 'work_order_id', a.work_order_id, 'technician_id', a.technician_id,
		'assigned_by', a.assigned_by, 'assigned_at', a.assigned_at
	) ORDER BY a.assigned_at), '[]'::jsonb)
	FROM work_order_assignments a WHERE a.company_id=w.company_id AND a.work_order_id=w.id)`

func scanWorkOrder(row pgx.Row) (domain.WorkOrder, error) {
	var workOrder domain.WorkOrder
	var workLogs, checklist, partsUsed, timeline, assignments []byte
	err := row.Scan(
		&workOrder.ID, &workOrder.CompanyID, &workOrder.SourceRequestID, &workOrder.Title, &workOrder.Description,
		&workOrder.Type, &workOrder.Category, &workOrder.CustomerID, &workOrder.LocationID, &workOrder.AssetID,
		&workOrder.AssignedTechID, &workOrder.AssignedTeamID, &workOrder.Priority, &workOrder.Status,
		&workOrder.ScheduledDate, &workOrder.ScheduledStart, &workOrder.ScheduledEnd,
		&workOrder.EstimatedDurationHours, &workOrder.SLATargetLabel, &workOrder.SLARisk,
		&workOrder.EstimatedCostETB, &workLogs, &checklist, &partsUsed, &timeline, &workOrder.RejectionReason,
		&workOrder.CreatedAt, &workOrder.UpdatedAt, &workOrder.ArchivedAt, &assignments,
	)
	if err != nil {
		return domain.WorkOrder{}, err
	}
	for _, entry := range []struct {
		name string
		data []byte
		dst  any
	}{
		{"work logs", workLogs, &workOrder.WorkLogs},
		{"checklist", checklist, &workOrder.Checklist},
		{"parts used", partsUsed, &workOrder.PartsUsed},
		{"history", timeline, &workOrder.Timeline},
		{"assignments", assignments, &workOrder.Assignments},
	} {
		if err := json.Unmarshal(entry.data, entry.dst); err != nil {
			return domain.WorkOrder{}, fmt.Errorf("decode work order %s: %w", entry.name, err)
		}
	}
	if workOrder.WorkLogs == nil {
		workOrder.WorkLogs = []json.RawMessage{}
	}
	if workOrder.Checklist == nil {
		workOrder.Checklist = []json.RawMessage{}
	}
	if workOrder.PartsUsed == nil {
		workOrder.PartsUsed = []json.RawMessage{}
	}
	if workOrder.Timeline == nil {
		workOrder.Timeline = []domain.ServiceRequestEvent{}
	}
	if workOrder.Assignments == nil {
		workOrder.Assignments = []domain.WorkOrderAssignment{}
	}
	return workOrder, nil
}

func (r *WorkOrderPostgresRepository) CreateWorkOrder(ctx context.Context, workOrder domain.WorkOrder) error {
	workLogs, checklist, partsUsed, timeline, err := marshalWorkOrderDetails(workOrder)
	if err != nil {
		return err
	}
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin create work order: %w", err)
	}
	defer tx.Rollback(ctx)
	_, err = tx.Exec(ctx, `
		INSERT INTO work_orders (
			id, company_id, source_request_id, title, description, type, category, customer_id, location_id,
			asset_id, assigned_tech_id, assigned_team_id, priority, status, scheduled_date, scheduled_start,
			scheduled_end, estimated_duration_hours, sla_target_label, sla_risk, estimated_cost_etb,
			work_logs, checklist, parts_used, timeline, rejection_reason, created_at, updated_at
		) VALUES (
			$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,
			$22,$23,$24,$25,$26,$27,$28
		)`,
		workOrder.ID, workOrder.CompanyID, workOrder.SourceRequestID, workOrder.Title, workOrder.Description,
		workOrder.Type, workOrder.Category, workOrder.CustomerID, workOrder.LocationID, workOrder.AssetID,
		workOrder.AssignedTechID, workOrder.AssignedTeamID, workOrder.Priority, workOrder.Status,
		workOrder.ScheduledDate, workOrder.ScheduledStart, workOrder.ScheduledEnd,
		workOrder.EstimatedDurationHours, workOrder.SLATargetLabel, workOrder.SLARisk,
		workOrder.EstimatedCostETB, workLogs, checklist, partsUsed, timeline, workOrder.RejectionReason,
		workOrder.CreatedAt, workOrder.UpdatedAt,
	)
	if err != nil {
		return fmt.Errorf("insert work order: %w", err)
	}
	if workOrder.AssignedTechID != "" {
		if _, err := tx.Exec(ctx, `
			INSERT INTO work_order_assignments (id, company_id, work_order_id, technician_id, assigned_by, assigned_at)
			VALUES ($1,$2,$3,$4,$5,$6)`,
			uuid.New(), workOrder.CompanyID, workOrder.ID, workOrder.AssignedTechID, "system", workOrder.CreatedAt,
		); err != nil {
			return fmt.Errorf("insert initial work order assignment: %w", err)
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit create work order: %w", err)
	}
	return nil
}

func marshalWorkOrderDetails(workOrder domain.WorkOrder) ([]byte, []byte, []byte, []byte, error) {
	workLogs, err := marshalJSONList(workOrder.WorkLogs)
	if err != nil {
		return nil, nil, nil, nil, fmt.Errorf("encode work order logs: %w", err)
	}
	checklist, err := marshalJSONList(workOrder.Checklist)
	if err != nil {
		return nil, nil, nil, nil, fmt.Errorf("encode work order checklist: %w", err)
	}
	partsUsed, err := marshalJSONList(workOrder.PartsUsed)
	if err != nil {
		return nil, nil, nil, nil, fmt.Errorf("encode work order parts: %w", err)
	}
	timeline, err := json.Marshal(workOrder.Timeline)
	if err != nil {
		return nil, nil, nil, nil, fmt.Errorf("encode work order history: %w", err)
	}
	return workLogs, checklist, partsUsed, timeline, nil
}

func marshalJSONList(entries []json.RawMessage) ([]byte, error) {
	if entries == nil {
		entries = []json.RawMessage{}
	}
	return json.Marshal(entries)
}

func (r *WorkOrderPostgresRepository) ListWorkOrders(ctx context.Context, filter domain.WorkOrderFilter) ([]domain.WorkOrder, int, error) {
	conditions := []string{"w.archived_at IS NULL"}
	args := make([]any, 0)
	addCondition := func(column string, value any) {
		args = append(args, value)
		conditions = append(conditions, fmt.Sprintf("%s=$%d", column, len(args)))
	}
	if filter.CompanyID != nil {
		addCondition("w.company_id", *filter.CompanyID)
	}
	if filter.CustomerID != nil {
		addCondition("w.customer_id", *filter.CustomerID)
	}
	if filter.AssetID != nil {
		addCondition("w.asset_id", *filter.AssetID)
	}
	if filter.AssignedTech != "" {
		args = append(args, filter.AssignedTech)
		conditions = append(conditions, fmt.Sprintf(`EXISTS (
			SELECT 1 FROM work_order_assignments a WHERE a.company_id=w.company_id
			AND a.work_order_id=w.id AND a.technician_id=$%d
		)`, len(args)))
	}
	if filter.Status != "" {
		addCondition("w.status", filter.Status)
	}
	if filter.Priority != "" {
		addCondition("w.priority", filter.Priority)
	}
	if filter.Type != "" {
		addCondition("w.type", filter.Type)
	}
	if filter.ScheduledDate != "" {
		addCondition("w.scheduled_date", filter.ScheduledDate)
	}
	if search := strings.TrimSpace(filter.Search); search != "" {
		args = append(args, "%"+strings.ToLower(search)+"%")
		index := len(args)
		conditions = append(conditions, fmt.Sprintf(
			"(LOWER(w.title) LIKE $%d OR LOWER(w.description) LIKE $%d OR LOWER(w.category) LIKE $%d)",
			index, index, index,
		))
	}
	where := " WHERE " + strings.Join(conditions, " AND ")
	var total int
	if err := r.pool.QueryRow(ctx, "SELECT COUNT(*) FROM work_orders w"+where, args...).Scan(&total); err != nil {
		return nil, 0, fmt.Errorf("count work orders: %w", err)
	}
	args = append(args, filter.Limit, filter.Offset)
	query := fmt.Sprintf(
		"SELECT %s FROM work_orders w%s ORDER BY w.created_at DESC LIMIT $%d OFFSET $%d",
		workOrderColumns, where, len(args)-1, len(args),
	)
	rows, err := r.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, 0, fmt.Errorf("list work orders: %w", err)
	}
	defer rows.Close()
	workOrders := make([]domain.WorkOrder, 0)
	for rows.Next() {
		workOrder, err := scanWorkOrder(rows)
		if err != nil {
			return nil, 0, fmt.Errorf("scan work order: %w", err)
		}
		workOrders = append(workOrders, workOrder)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, fmt.Errorf("iterate work orders: %w", err)
	}
	return workOrders, total, nil
}

func (r *WorkOrderPostgresRepository) GetWorkOrder(ctx context.Context, companyID *uuid.UUID, workOrderID uuid.UUID) (domain.WorkOrder, error) {
	args := []any{workOrderID}
	where := "w.id=$1 AND w.archived_at IS NULL"
	if companyID != nil {
		args = append(args, *companyID)
		where += " AND w.company_id=$2"
	}
	workOrder, err := scanWorkOrder(r.pool.QueryRow(
		ctx, fmt.Sprintf("SELECT %s FROM work_orders w WHERE %s", workOrderColumns, where), args...,
	))
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.WorkOrder{}, domain.ErrWorkOrderNotFound
	}
	if err != nil {
		return domain.WorkOrder{}, fmt.Errorf("get work order: %w", err)
	}
	return workOrder, nil
}

func (r *WorkOrderPostgresRepository) UpdateWorkOrder(ctx context.Context, workOrder domain.WorkOrder) (domain.WorkOrder, error) {
	workLogs, checklist, partsUsed, timeline, err := marshalWorkOrderDetails(workOrder)
	if err != nil {
		return domain.WorkOrder{}, err
	}
	const query = `
		UPDATE work_orders SET title=$3, description=$4, type=$5, category=$6, location_id=$7, asset_id=$8,
			assigned_team_id=$9, priority=$10, status=$11, scheduled_date=$12, scheduled_start=$13,
			scheduled_end=$14, estimated_duration_hours=$15, sla_target_label=$16, sla_risk=$17,
			estimated_cost_etb=$18, work_logs=$19, checklist=$20, parts_used=$21, timeline=$22,
			rejection_reason=$23, updated_at=$24, archived_at=$25
		WHERE id=$1 AND company_id=$2 AND archived_at IS NULL`
	tag, err := r.pool.Exec(ctx, query,
		workOrder.ID, workOrder.CompanyID, workOrder.Title, workOrder.Description, workOrder.Type, workOrder.Category,
		workOrder.LocationID, workOrder.AssetID, workOrder.AssignedTeamID, workOrder.Priority, workOrder.Status,
		workOrder.ScheduledDate, workOrder.ScheduledStart, workOrder.ScheduledEnd,
		workOrder.EstimatedDurationHours, workOrder.SLATargetLabel, workOrder.SLARisk,
		workOrder.EstimatedCostETB, workLogs, checklist, partsUsed, timeline, workOrder.RejectionReason,
		workOrder.UpdatedAt, workOrder.ArchivedAt,
	)
	if err != nil {
		return domain.WorkOrder{}, fmt.Errorf("update work order: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.WorkOrder{}, domain.ErrWorkOrderNotFound
	}
	return r.GetWorkOrder(ctx, &workOrder.CompanyID, workOrder.ID)
}

func (r *WorkOrderPostgresRepository) UpdateWorkOrderPriority(
	ctx context.Context,
	companyID *uuid.UUID,
	workOrderID uuid.UUID,
	priority string,
	updatedAt time.Time,
) (domain.WorkOrder, error) {
	args := []any{workOrderID, priority, updatedAt}
	where := "id=$1 AND archived_at IS NULL"
	if companyID != nil {
		args = append(args, *companyID)
		where += " AND company_id=$4"
	}
	tag, err := r.pool.Exec(ctx, fmt.Sprintf(
		"UPDATE work_orders SET priority=$2, updated_at=$3 WHERE %s", where,
	), args...)
	if err != nil {
		return domain.WorkOrder{}, fmt.Errorf("update work order priority: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.WorkOrder{}, domain.ErrWorkOrderNotFound
	}
	return r.GetWorkOrder(ctx, companyID, workOrderID)
}

func (r *WorkOrderPostgresRepository) ArchiveWorkOrder(
	ctx context.Context,
	companyID *uuid.UUID,
	workOrderID uuid.UUID,
	archivedAt time.Time,
) (domain.WorkOrder, error) {
	args := []any{workOrderID, archivedAt}
	where := "w.id=$1 AND w.archived_at IS NULL"
	if companyID != nil {
		args = append(args, *companyID)
		where += " AND w.company_id=$3"
	}
	result, err := scanWorkOrder(r.pool.QueryRow(ctx,
		"UPDATE work_orders AS w SET status='Cancelled', archived_at=$2, updated_at=$2 WHERE "+where+" RETURNING "+workOrderColumns,
		args...,
	))
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.WorkOrder{}, domain.ErrWorkOrderNotFound
	}
	if err != nil {
		return domain.WorkOrder{}, fmt.Errorf("archive work order: %w", err)
	}
	return result, nil
}

func (r *WorkOrderPostgresRepository) AddWorkOrderAssignment(ctx context.Context, assignment domain.WorkOrderAssignment) (domain.WorkOrderAssignment, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return domain.WorkOrderAssignment{}, fmt.Errorf("begin work order assignment: %w", err)
	}
	defer tx.Rollback(ctx)
	_, err = tx.Exec(ctx, `
		INSERT INTO work_order_assignments (id, company_id, work_order_id, technician_id, assigned_by, assigned_at)
		VALUES ($1,$2,$3,$4,$5,$6)`,
		assignment.ID, assignment.CompanyID, assignment.WorkOrderID, assignment.TechnicianID,
		assignment.AssignedBy, assignment.AssignedAt)
	if err != nil {
		var postgresError *pgconn.PgError
		if errors.As(err, &postgresError) && postgresError.Code == "23505" {
			return domain.WorkOrderAssignment{}, domain.ErrWorkOrderAssignmentExists
		}
		return domain.WorkOrderAssignment{}, fmt.Errorf("insert work order assignment: %w", err)
	}
	if _, err := tx.Exec(ctx, `
		UPDATE work_orders SET assigned_tech_id=$3, status=CASE WHEN status='Open' THEN 'Assigned' ELSE status END,
			updated_at=$4 WHERE company_id=$1 AND id=$2 AND archived_at IS NULL`,
		assignment.CompanyID, assignment.WorkOrderID, assignment.TechnicianID, assignment.AssignedAt,
	); err != nil {
		return domain.WorkOrderAssignment{}, fmt.Errorf("update assigned work order: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.WorkOrderAssignment{}, fmt.Errorf("commit work order assignment: %w", err)
	}
	return assignment, nil
}

func (r *WorkOrderPostgresRepository) ListWorkOrderAssignments(
	ctx context.Context,
	companyID *uuid.UUID,
	workOrderID uuid.UUID,
) ([]domain.WorkOrderAssignment, error) {
	args := []any{workOrderID}
	where := "a.work_order_id=$1"
	if companyID != nil {
		args = append(args, *companyID)
		where += " AND a.company_id=$2"
	}
	rows, err := r.pool.Query(ctx, fmt.Sprintf(`
		SELECT a.id, a.company_id, a.work_order_id, a.technician_id, a.assigned_by, a.assigned_at
		FROM work_order_assignments a JOIN work_orders w
		ON w.company_id=a.company_id AND w.id=a.work_order_id
		WHERE %s AND w.archived_at IS NULL ORDER BY a.assigned_at`, where), args...)
	if err != nil {
		return nil, fmt.Errorf("list work order assignments: %w", err)
	}
	defer rows.Close()
	assignments := make([]domain.WorkOrderAssignment, 0)
	for rows.Next() {
		var assignment domain.WorkOrderAssignment
		if err := rows.Scan(
			&assignment.ID, &assignment.CompanyID, &assignment.WorkOrderID,
			&assignment.TechnicianID, &assignment.AssignedBy, &assignment.AssignedAt,
		); err != nil {
			return nil, fmt.Errorf("scan work order assignment: %w", err)
		}
		assignments = append(assignments, assignment)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate work order assignments: %w", err)
	}
	return assignments, nil
}

func (r *WorkOrderPostgresRepository) RemoveWorkOrderAssignment(
	ctx context.Context,
	companyID *uuid.UUID,
	workOrderID uuid.UUID,
	assignmentID uuid.UUID,
) error {
	args := []any{workOrderID, assignmentID}
	where := "work_order_id=$1 AND id=$2"
	if companyID != nil {
		args = append(args, *companyID)
		where += " AND company_id=$3"
	}
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin remove work order assignment: %w", err)
	}
	defer tx.Rollback(ctx)
	tag, err := tx.Exec(ctx, "DELETE FROM work_order_assignments WHERE "+where, args...)
	if err != nil {
		return fmt.Errorf("remove work order assignment: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrWorkOrderNotFound
	}
	updateArgs := []any{workOrderID}
	updateWhere := "id=$1"
	subqueryWhere := "work_order_id=$1"
	if companyID != nil {
		updateArgs = append(updateArgs, *companyID)
		updateWhere += " AND company_id=$2"
		subqueryWhere += " AND company_id=$2"
	}
	if _, err := tx.Exec(ctx, fmt.Sprintf(`
			UPDATE work_orders SET assigned_tech_id=COALESCE((
				SELECT technician_id FROM work_order_assignments WHERE %s ORDER BY assigned_at LIMIT 1
			), ''), updated_at=NOW() WHERE %s`, subqueryWhere, updateWhere), updateArgs...); err != nil {
		return fmt.Errorf("refresh work order assignment: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit remove work order assignment: %w", err)
	}
	return nil
}

func (r *WorkOrderPostgresRepository) AddWorkOrderAttachment(ctx context.Context, attachment domain.WorkOrderAttachment) (domain.WorkOrderAttachment, error) {
	_, err := r.pool.Exec(ctx, `
		INSERT INTO work_order_attachments (
			id, company_id, work_order_id, file_name, content_type, size_bytes, uploaded_by, uploaded_at, content
		) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
		attachment.ID, attachment.CompanyID, attachment.WorkOrderID, attachment.FileName, attachment.ContentType,
		attachment.SizeBytes, attachment.UploadedBy, attachment.UploadedAt, attachment.Content,
	)
	if err != nil {
		return domain.WorkOrderAttachment{}, fmt.Errorf("add work order attachment: %w", err)
	}
	return attachment, nil
}

func (r *WorkOrderPostgresRepository) AddWorkOrderAttachmentWithEvent(
	ctx context.Context,
	attachment domain.WorkOrderAttachment,
	event domain.ServiceRequestEvent,
) (domain.WorkOrderAttachment, error) {
	eventJSON, err := json.Marshal([]domain.ServiceRequestEvent{event})
	if err != nil {
		return domain.WorkOrderAttachment{}, fmt.Errorf("encode work order attachment event: %w", err)
	}
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return domain.WorkOrderAttachment{}, fmt.Errorf("begin add work order attachment: %w", err)
	}
	defer tx.Rollback(ctx)
	_, err = tx.Exec(ctx, `
		INSERT INTO work_order_attachments (
			id, company_id, work_order_id, file_name, content_type, size_bytes, uploaded_by, uploaded_at, content
		) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
		attachment.ID, attachment.CompanyID, attachment.WorkOrderID, attachment.FileName, attachment.ContentType,
		attachment.SizeBytes, attachment.UploadedBy, attachment.UploadedAt, attachment.Content,
	)
	if err != nil {
		return domain.WorkOrderAttachment{}, fmt.Errorf("add work order attachment: %w", err)
	}
	tag, err := tx.Exec(ctx, `
		UPDATE work_orders
		SET timeline=COALESCE(timeline, '[]'::jsonb) || $3::jsonb, updated_at=$4
		WHERE id=$1 AND company_id=$2 AND archived_at IS NULL`,
		attachment.WorkOrderID, attachment.CompanyID, eventJSON, event.Timestamp,
	)
	if err != nil {
		return domain.WorkOrderAttachment{}, fmt.Errorf("append work order attachment event: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.WorkOrderAttachment{}, domain.ErrWorkOrderNotFound
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.WorkOrderAttachment{}, fmt.Errorf("commit work order attachment: %w", err)
	}
	return attachment, nil
}

func (r *WorkOrderPostgresRepository) ListWorkOrderAttachments(
	ctx context.Context,
	companyID *uuid.UUID,
	workOrderID uuid.UUID,
) ([]domain.WorkOrderAttachment, error) {
	args := []any{workOrderID}
	where := "a.work_order_id=$1"
	if companyID != nil {
		args = append(args, *companyID)
		where += " AND a.company_id=$2"
	}
	rows, err := r.pool.Query(ctx, fmt.Sprintf(`
		SELECT a.id, a.work_order_id, a.file_name, a.content_type, a.size_bytes, a.uploaded_by, a.uploaded_at, a.content
		FROM work_order_attachments a JOIN work_orders w
		ON w.company_id=a.company_id AND w.id=a.work_order_id
		WHERE %s AND w.archived_at IS NULL ORDER BY a.uploaded_at DESC`, where), args...)
	if err != nil {
		return nil, fmt.Errorf("list work order attachments: %w", err)
	}
	defer rows.Close()
	attachments := make([]domain.WorkOrderAttachment, 0)
	for rows.Next() {
		var attachment domain.WorkOrderAttachment
		if err := rows.Scan(
			&attachment.ID, &attachment.WorkOrderID, &attachment.FileName, &attachment.ContentType,
			&attachment.SizeBytes, &attachment.UploadedBy, &attachment.UploadedAt, &attachment.Content,
		); err != nil {
			return nil, fmt.Errorf("scan work order attachment: %w", err)
		}
		attachments = append(attachments, attachment)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate work order attachments: %w", err)
	}
	return attachments, nil
}
