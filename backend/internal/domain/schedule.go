package domain

import (
	"errors"
	"time"

	"github.com/google/uuid"
)

var (
	ErrScheduleNotFound  = errors.New("schedule not found")
	ErrScheduleConflict  = errors.New("schedule conflicts with another booking")
	ErrScheduleWorkOrder = errors.New("work order cannot be scheduled")
)

type Schedule struct {
	ID            uuid.UUID  `json:"id"`
	CompanyID     uuid.UUID  `json:"company_id"`
	WorkOrderID   uuid.UUID  `json:"work_order_id"`
	TechnicianID  string     `json:"technician_id,omitempty"`
	TeamID        string     `json:"team_id,omitempty"`
	ScheduledDate string     `json:"scheduled_date"`
	StartTime     string     `json:"start_time"`
	EndTime       string     `json:"end_time"`
	Status        string     `json:"status"`
	CreatedAt     time.Time  `json:"created_at"`
	UpdatedAt     time.Time  `json:"updated_at"`
	CancelledAt   *time.Time `json:"cancelled_at,omitempty"`
}

type CreateScheduleRequest struct {
	CompanyID     string `json:"company_id,omitempty"`
	WorkOrderID   string `json:"work_order_id"`
	TechnicianID  string `json:"technician_id,omitempty"`
	TeamID        string `json:"team_id,omitempty"`
	ScheduledDate string `json:"scheduled_date"`
	StartTime     string `json:"start_time"`
	EndTime       string `json:"end_time,omitempty"`
}

type UpdateScheduleRequest struct {
	TechnicianID  *string `json:"technician_id,omitempty"`
	TeamID        *string `json:"team_id,omitempty"`
	ScheduledDate *string `json:"scheduled_date,omitempty"`
	StartTime     *string `json:"start_time,omitempty"`
	EndTime       *string `json:"end_time,omitempty"`
}

type ScheduleFilter struct {
	CompanyID    *uuid.UUID
	WorkOrderID  *uuid.UUID
	TechnicianID string
	TeamID       string
	Status       string
	StartDate    string
	EndDate      string
	Limit        int
	Offset       int
}

type ScheduleListResponse struct {
	Schedules []Schedule `json:"schedules"`
	Total     int        `json:"total"`
}

type CalendarEvent struct {
	ID            string `json:"id"`
	WorkOrderID   string `json:"work_order_id"`
	Title         string `json:"title"`
	TechnicianID  string `json:"technician_id,omitempty"`
	TeamID        string `json:"team_id,omitempty"`
	ScheduledDate string `json:"scheduled_date"`
	StartTime     string `json:"start_time"`
	EndTime       string `json:"end_time"`
	Status        string `json:"status"`
	Priority      string `json:"priority"`
}

type DispatchBoardItem struct {
	Technician Technician `json:"technician"`
	Schedules  []Schedule `json:"schedules"`
}

type AvailableTechnician struct {
	Technician Technician `json:"technician"`
	Available  bool       `json:"available"`
	Reason     string     `json:"reason,omitempty"`
}

type AvailableTechniciansResponse struct {
	Technicians []AvailableTechnician `json:"technicians"`
	Total       int                   `json:"total"`
}
