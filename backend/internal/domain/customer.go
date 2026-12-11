package domain

import (
	"encoding/json"
	"errors"
	"time"

	"github.com/google/uuid"
)

var ErrCustomerNotFound = errors.New("customer not found")

type Customer struct {
	ID                uuid.UUID  `json:"id"`
	CompanyID         uuid.UUID  `json:"company_id"`
	Name              string     `json:"name"`
	Type              string     `json:"type"`
	Industry          string     `json:"industry"`
	PrimaryContact    string     `json:"primary_contact"`
	Phone             string     `json:"phone"`
	Email             string     `json:"email"`
	HeadOfficeAddress string     `json:"head_office_address"`
	City              string     `json:"city"`
	ContractTier      string     `json:"contract_tier"`
	Status            string     `json:"status"`
	Notes             string     `json:"notes"`
	CreatedAt         time.Time  `json:"created_at"`
	UpdatedAt         time.Time  `json:"updated_at"`
	ArchivedAt        *time.Time `json:"archived_at,omitempty"`
}

type CreateCustomerRequest struct {
	CompanyID         string `json:"company_id,omitempty"`
	Name              string `json:"name"`
	Type              string `json:"type"`
	Industry          string `json:"industry"`
	PrimaryContact    string `json:"primary_contact"`
	Phone             string `json:"phone"`
	Email             string `json:"email"`
	HeadOfficeAddress string `json:"head_office_address"`
	City              string `json:"city"`
	ContractTier      string `json:"contract_tier"`
	Notes             string `json:"notes"`
}

type UpdateCustomerRequest struct {
	Name              *string `json:"name,omitempty"`
	Type              *string `json:"type,omitempty"`
	Industry          *string `json:"industry,omitempty"`
	PrimaryContact    *string `json:"primary_contact,omitempty"`
	Phone             *string `json:"phone,omitempty"`
	Email             *string `json:"email,omitempty"`
	HeadOfficeAddress *string `json:"head_office_address,omitempty"`
	City              *string `json:"city,omitempty"`
	ContractTier      *string `json:"contract_tier,omitempty"`
	Status            *string `json:"status,omitempty"`
	Notes             *string `json:"notes,omitempty"`
}

type CustomerFilter struct {
	CompanyID *uuid.UUID
	Search    string
	Type      string
	Status    string
	Limit     int
	Offset    int
}

type CustomerListResponse struct {
	Customers []Customer `json:"customers"`
	Total     int        `json:"total"`
}

type CustomerRelatedRecords struct {
	Records []json.RawMessage `json:"records"`
}
