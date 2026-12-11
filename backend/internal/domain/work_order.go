package domain

import (
	"encoding/json"
	"errors"
	"time"

	"github.com/google/uuid"
)

var (
	ErrWorkOrderNotFound         = errors.New("work order not found")
	ErrWorkOrderAssignmentExists = errors.New("technician is already assigned")
)

type WorkOrder struct {
	ID                     uuid.UUID             `json:"id"`
	CompanyID              uuid.UUID             `json:"company_id"`
	SourceRequestID        *uuid.UUID            `json:"source_request_id,omitempty"`
	Title                  string                `json:"title"`
	Description            string                `json:"description"`
	Type                   string                `json:"type"`
	Category               string                `json:"category"`
	CustomerID             uuid.UUID             `json:"customer_id"`
	LocationID             uuid.UUID             `json:"location_id"`
	AssetID                *uuid.UUID            `json:"asset_id,omitempty"`
	AssignedTechID         string                `json:"assigned_tech_id,omitempty"`
	AssignedTeamID         string                `json:"assigned_team_id,omitempty"`
	Priority               string                `json:"priority"`
	Status                 string                `json:"status"`
	ScheduledDate          string                `json:"scheduled_date"`
	ScheduledStart         string                `json:"scheduled_start"`
	ScheduledEnd           string                `json:"scheduled_end"`
	EstimatedDurationHours float64               `json:"estimated_duration_hours"`
	SLATargetLabel         string                `json:"sla_target_label"`
	SLARisk                string                `json:"sla_risk"`
	EstimatedCostETB       int64                 `json:"estimated_cost_etb"`
	WorkLogs               []json.RawMessage     `json:"work_logs"`
	Checklist              []json.RawMessage     `json:"checklist"`
	PartsUsed              []json.RawMessage     `json:"parts_used"`
	Timeline               []ServiceRequestEvent `json:"timeline"`
	RejectionReason        string                `json:"rejection_reason,omitempty"`
	Assignments            []WorkOrderAssignment `json:"assignments"`
	CreatedAt              time.Time             `json:"created_at"`
	UpdatedAt              time.Time             `json:"updated_at"`
	ArchivedAt             *time.Time            `json:"archived_at,omitempty"`
}

type WorkOrderAssignment struct {
	ID           uuid.UUID `json:"id"`
	CompanyID    uuid.UUID `json:"company_id"`
	WorkOrderID  uuid.UUID `json:"work_order_id"`
	TechnicianID string    `json:"technician_id"`
	AssignedBy   string    `json:"assigned_by"`
	AssignedAt   time.Time `json:"assigned_at"`
}

type WorkOrderAttachment struct {
	ID            uuid.UUID `json:"id"`
	CompanyID     uuid.UUID `json:"company_id"`
	WorkOrderID   uuid.UUID `json:"work_order_id"`
	FileName      string    `json:"file_name"`
	ContentType   string    `json:"content_type"`
	SizeBytes     int64     `json:"size_bytes"`
	UploadedBy    string    `json:"uploaded_by"`
	UploadedAt    time.Time `json:"uploaded_at"`
	Content       []byte    `json:"-"`
	ContentBase64 string    `json:"content_base64,omitempty"`
}

type CreateWorkOrderRequest struct {
	CompanyID              string            `json:"company_id,omitempty"`
	SourceRequestID        string            `json:"source_request_id,omitempty"`
	Title                  string            `json:"title"`
	Description            string            `json:"description"`
	Type                   string            `json:"type"`
	Category               string            `json:"category"`
	CustomerID             string            `json:"customer_id"`
	LocationID             string            `json:"location_id"`
	AssetID                string            `json:"asset_id,omitempty"`
	AssignedTechID         string            `json:"assigned_tech_id,omitempty"`
	AssignedTeamID         string            `json:"assigned_team_id,omitempty"`
	Priority               string            `json:"priority"`
	Status                 string            `json:"status,omitempty"`
	ScheduledDate          string            `json:"scheduled_date"`
	ScheduledStart         string            `json:"scheduled_start"`
	EstimatedDurationHours float64           `json:"estimated_duration_hours"`
	SLATargetLabel         string            `json:"sla_target_label,omitempty"`
	SLARisk                string            `json:"sla_risk,omitempty"`
	EstimatedCostETB       int64             `json:"estimated_cost_etb,omitempty"`
	WorkLogs               []json.RawMessage `json:"work_logs,omitempty"`
	Checklist              []json.RawMessage `json:"checklist,omitempty"`
	PartsUsed              []json.RawMessage `json:"parts_used,omitempty"`
}

type UpdateWorkOrderRequest struct {
	Title                  *string           `json:"title,omitempty"`
	Description            *string           `json:"description,omitempty"`
	Type                   *string           `json:"type,omitempty"`
	Category               *string           `json:"category,omitempty"`
	LocationID             *string           `json:"location_id,omitempty"`
	AssetID                *string           `json:"asset_id,omitempty"`
	AssignedTeamID         *string           `json:"assigned_team_id,omitempty"`
	ScheduledDate          *string           `json:"scheduled_date,omitempty"`
	ScheduledStart         *string           `json:"scheduled_start,omitempty"`
	EstimatedDurationHours *float64          `json:"estimated_duration_hours,omitempty"`
	SLATargetLabel         *string           `json:"sla_target_label,omitempty"`
	SLARisk                *string           `json:"sla_risk,omitempty"`
	EstimatedCostETB       *int64            `json:"estimated_cost_etb,omitempty"`
	WorkLogs               []json.RawMessage `json:"work_logs,omitempty"`
	Checklist              []json.RawMessage `json:"checklist,omitempty"`
	PartsUsed              []json.RawMessage `json:"parts_used,omitempty"`
}

type UpdateWorkOrderStatusRequest struct {
	Status          string `json:"status"`
	RejectionReason string `json:"rejection_reason,omitempty"`
}

type UpdateWorkOrderPriorityRequest struct {
	Priority string `json:"priority"`
}

type CreateWorkOrderAssignmentRequest struct {
	TechnicianID string `json:"technician_id"`
}

type WorkOrderFilter struct {
	CompanyID     *uuid.UUID
	CustomerID    *uuid.UUID
	AssetID       *uuid.UUID
	AssignedTech  string
	Status        string
	Priority      string
	Type          string
	ScheduledDate string
	Search        string
	Limit         int
	Offset        int
}

type WorkOrderListResponse struct {
	WorkOrders []WorkOrder `json:"work_orders"`
	Total      int         `json:"total"`
}
