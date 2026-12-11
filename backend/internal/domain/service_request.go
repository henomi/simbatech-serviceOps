package domain

import (
	"errors"
	"time"

	"github.com/google/uuid"
)

var (
	ErrServiceRequestNotFound         = errors.New("service request not found")
	ErrServiceRequestAlreadyConverted = errors.New("service request already converted")
)

type ServiceRequest struct {
	ID                uuid.UUID             `json:"id"`
	CompanyID         uuid.UUID             `json:"company_id"`
	CustomerID        uuid.UUID             `json:"customer_id"`
	LocationID        uuid.UUID             `json:"location_id"`
	AssetID           *uuid.UUID            `json:"asset_id,omitempty"`
	Title             string                `json:"title"`
	Description       string                `json:"description"`
	Category          string                `json:"category"`
	Priority          string                `json:"priority"`
	Status            string                `json:"status"`
	Source            string                `json:"source"`
	PreferredDate     string                `json:"preferred_date"`
	SubmittedBy       string                `json:"submitted_by"`
	SubmittedAt       time.Time             `json:"submitted_at"`
	AssignedTeamID    string                `json:"assigned_team_id,omitempty"`
	LinkedWorkOrderID *uuid.UUID            `json:"linked_work_order_id,omitempty"`
	RejectionReason   string                `json:"rejection_reason,omitempty"`
	Timeline          []ServiceRequestEvent `json:"timeline"`
	CreatedAt         time.Time             `json:"created_at"`
	UpdatedAt         time.Time             `json:"updated_at"`
	ArchivedAt        *time.Time            `json:"archived_at,omitempty"`
}

type ServiceRequestEvent struct {
	ID        uuid.UUID `json:"id"`
	Timestamp time.Time `json:"timestamp"`
	ActorName string    `json:"actor_name"`
	ActorRole string    `json:"actor_role"`
	Action    string    `json:"action"`
	Note      string    `json:"note,omitempty"`
	Tone      string    `json:"tone,omitempty"`
}

type CreateServiceRequestRequest struct {
	CompanyID     string `json:"company_id,omitempty"`
	CustomerID    string `json:"customer_id"`
	LocationID    string `json:"location_id"`
	AssetID       string `json:"asset_id,omitempty"`
	Title         string `json:"title"`
	Description   string `json:"description"`
	Category      string `json:"category"`
	Priority      string `json:"priority"`
	Source        string `json:"source,omitempty"`
	PreferredDate string `json:"preferred_date,omitempty"`
}

type UpdateServiceRequestRequest struct {
	Title         *string `json:"title,omitempty"`
	Description   *string `json:"description,omitempty"`
	Category      *string `json:"category,omitempty"`
	Priority      *string `json:"priority,omitempty"`
	PreferredDate *string `json:"preferred_date,omitempty"`
}

type UpdateServiceRequestStatusRequest struct {
	Status         string `json:"status"`
	Note           string `json:"note,omitempty"`
	AssignedTeamID string `json:"assigned_team_id,omitempty"`
}

type RejectServiceRequestRequest struct {
	Reason string `json:"reason"`
}

type ApproveServiceRequestRequest struct {
	AssignedTeamID string `json:"assigned_team_id,omitempty"`
}

type ConvertServiceRequestRequest struct {
	WorkOrderType  string `json:"work_order_type,omitempty"`
	ScheduledDate  string `json:"scheduled_date,omitempty"`
	ScheduledStart string `json:"scheduled_start,omitempty"`
}

type ServiceRequestFilter struct {
	CompanyID  *uuid.UUID
	CustomerID *uuid.UUID
	AssetID    *uuid.UUID
	Status     string
	Search     string
	Limit      int
	Offset     int
}

type ServiceRequestListResponse struct {
	ServiceRequests []ServiceRequest `json:"service_requests"`
	Total           int              `json:"total"`
}

type ServiceRequestConversion struct {
	ServiceRequest ServiceRequest `json:"service_request"`
	WorkOrderID    uuid.UUID      `json:"work_order_id"`
	WorkOrderType  string         `json:"work_order_type"`
	ScheduledDate  string         `json:"scheduled_date"`
	ScheduledStart string         `json:"scheduled_start"`
}
