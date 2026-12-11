package domain

import (
	"errors"
	"time"

	"github.com/google/uuid"
)

var (
	ErrTechnicianNotFound = errors.New("technician not found")
	ErrTechnicianExists   = errors.New("technician profile already exists")
)

type Technician struct {
	ID                  uuid.UUID  `json:"id"`
	CompanyID           uuid.UUID  `json:"company_id"`
	Name                string     `json:"name"`
	Initials            string     `json:"initials"`
	TeamID              string     `json:"team_id"`
	TeamName            string     `json:"team_name"`
	Phone               string     `json:"phone"`
	Email               string     `json:"email"`
	City                string     `json:"city"`
	Availability        string     `json:"availability"`
	Skills              []string   `json:"skills"`
	Certifications      []string   `json:"certifications"`
	ActiveJobsCount     int        `json:"active_jobs_count"`
	CompletedMonthCount int        `json:"completed_month_count"`
	FirstTimeFixRate    float64    `json:"first_time_fix_rate"`
	AvgRating           float64    `json:"avg_rating"`
	UtilizationPct      float64    `json:"utilization_pct"`
	Latitude            *float64   `json:"latitude,omitempty"`
	Longitude           *float64   `json:"longitude,omitempty"`
	LocationUpdatedAt   *time.Time `json:"location_updated_at,omitempty"`
	IsActive            bool       `json:"is_active"`
	CreatedAt           time.Time  `json:"created_at"`
	UpdatedAt           time.Time  `json:"updated_at"`
}

type CreateTechnicianRequest struct {
	CompanyID      string   `json:"company_id,omitempty"`
	UserID         string   `json:"user_id"`
	TeamID         string   `json:"team_id,omitempty"`
	TeamName       string   `json:"team_name,omitempty"`
	Phone          string   `json:"phone,omitempty"`
	City           string   `json:"city,omitempty"`
	Availability   string   `json:"availability,omitempty"`
	Skills         []string `json:"skills,omitempty"`
	Certifications []string `json:"certifications,omitempty"`
}

type UpdateTechnicianRequest struct {
	TeamID         *string  `json:"team_id,omitempty"`
	TeamName       *string  `json:"team_name,omitempty"`
	Phone          *string  `json:"phone,omitempty"`
	City           *string  `json:"city,omitempty"`
	Availability   *string  `json:"availability,omitempty"`
	Skills         []string `json:"skills,omitempty"`
	Certifications []string `json:"certifications,omitempty"`
	IsActive       *bool    `json:"is_active,omitempty"`
}

type TechnicianAvailability struct {
	TechnicianID  string     `json:"technician_id"`
	Status        string     `json:"status"`
	AvailableFrom *time.Time `json:"available_from,omitempty"`
	AvailableTo   *time.Time `json:"available_to,omitempty"`
	UpdatedAt     time.Time  `json:"updated_at"`
}

type UpdateTechnicianAvailabilityRequest struct {
	Status        string `json:"status"`
	AvailableFrom string `json:"available_from,omitempty"`
	AvailableTo   string `json:"available_to,omitempty"`
}

type UpdateTechnicianLocationRequest struct {
	Latitude  float64 `json:"latitude"`
	Longitude float64 `json:"longitude"`
}

type TechnicianPerformance struct {
	TechnicianID        string  `json:"technician_id"`
	ActiveJobsCount     int     `json:"active_jobs_count"`
	CompletedMonthCount int     `json:"completed_month_count"`
	FirstTimeFixRate    float64 `json:"first_time_fix_rate"`
	AvgRating           float64 `json:"avg_rating"`
	UtilizationPct      float64 `json:"utilization_pct"`
}

type TechnicianFilter struct {
	CompanyID *uuid.UUID
	Search    string
	TeamID    string
	Status    string
	Limit     int
	Offset    int
}

type TechnicianListResponse struct {
	Technicians []Technician `json:"technicians"`
	Total       int          `json:"total"`
}
