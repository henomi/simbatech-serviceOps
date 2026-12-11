package domain

import (
	"errors"
	"time"

	"github.com/google/uuid"
)

var ErrLocationNotFound = errors.New("location not found")

type Location struct {
	ID                 uuid.UUID  `json:"id"`
	CompanyID          uuid.UUID  `json:"company_id"`
	CustomerID         uuid.UUID  `json:"customer_id"`
	Name               string     `json:"name"`
	Tag                string     `json:"tag"`
	Address            string     `json:"address"`
	City               string     `json:"city"`
	GPS                string     `json:"gps"`
	ContactPerson      string     `json:"contact_person"`
	ContactPhone       string     `json:"contact_phone"`
	AccessInstructions string     `json:"access_instructions"`
	CreatedAt          time.Time  `json:"created_at"`
	UpdatedAt          time.Time  `json:"updated_at"`
	ArchivedAt         *time.Time `json:"archived_at,omitempty"`
}

type CreateLocationRequest struct {
	CompanyID          string `json:"company_id,omitempty"`
	CustomerID         string `json:"customer_id"`
	Name               string `json:"name"`
	Tag                string `json:"tag"`
	Address            string `json:"address"`
	City               string `json:"city"`
	GPS                string `json:"gps"`
	ContactPerson      string `json:"contact_person"`
	ContactPhone       string `json:"contact_phone"`
	AccessInstructions string `json:"access_instructions"`
}

type UpdateLocationRequest struct {
	Name               *string `json:"name,omitempty"`
	Tag                *string `json:"tag,omitempty"`
	Address            *string `json:"address,omitempty"`
	City               *string `json:"city,omitempty"`
	GPS                *string `json:"gps,omitempty"`
	ContactPerson      *string `json:"contact_person,omitempty"`
	ContactPhone       *string `json:"contact_phone,omitempty"`
	AccessInstructions *string `json:"access_instructions,omitempty"`
}

type LocationFilter struct {
	CompanyID  *uuid.UUID
	CustomerID *uuid.UUID
	Search     string
	Limit      int
	Offset     int
}

type LocationListResponse struct {
	Locations []Location `json:"locations"`
	Total     int        `json:"total"`
}
