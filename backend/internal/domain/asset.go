package domain

import (
	"encoding/json"
	"errors"
	"time"

	"github.com/google/uuid"
)

var (
	ErrAssetNotFound           = errors.New("asset not found")
	ErrAssetSerialNumberExists = errors.New("asset serial number already exists")
)

type AssetDocument struct {
	Name string `json:"name"`
	Meta string `json:"meta"`
}

type Asset struct {
	ID                 uuid.UUID       `json:"id"`
	CompanyID          uuid.UUID       `json:"company_id"`
	CustomerID         uuid.UUID       `json:"customer_id"`
	LocationID         uuid.UUID       `json:"location_id"`
	Name               string          `json:"name"`
	Category           string          `json:"category"`
	Manufacturer       string          `json:"manufacturer"`
	Model              string          `json:"model"`
	SerialNumber       string          `json:"serial_number"`
	Status             string          `json:"status"`
	WarrantyStatus     string          `json:"warranty_status"`
	InstallationDate   string          `json:"installation_date"`
	CommissioningDate  string          `json:"commissioning_date"`
	WarrantyExpiration string          `json:"warranty_expiration"`
	Documents          []AssetDocument `json:"documents"`
	CreatedAt          time.Time       `json:"created_at"`
	UpdatedAt          time.Time       `json:"updated_at"`
	ArchivedAt         *time.Time      `json:"archived_at,omitempty"`
}

type AssetMaintenanceRecord struct {
	ID              string `json:"id"`
	WorkOrderID     string `json:"work_order_id"`
	Date            string `json:"date"`
	Type            string `json:"type"`
	TechnicianName  string `json:"technician_name"`
	ReportedProblem string `json:"reported_problem"`
	WorkPerformed   string `json:"work_performed"`
	PartsUsed       string `json:"parts_used"`
	Result          string `json:"result"`
	CostETB         int64  `json:"cost_etb"`
	NextDue         string `json:"next_due"`
}

type CreateAssetRequest struct {
	CompanyID          string `json:"company_id,omitempty"`
	CustomerID         string `json:"customer_id"`
	LocationID         string `json:"location_id"`
	Name               string `json:"name"`
	Category           string `json:"category"`
	Manufacturer       string `json:"manufacturer"`
	Model              string `json:"model"`
	SerialNumber       string `json:"serial_number"`
	Status             string `json:"status,omitempty"`
	WarrantyStatus     string `json:"warranty_status,omitempty"`
	InstallationDate   string `json:"installation_date,omitempty"`
	CommissioningDate  string `json:"commissioning_date,omitempty"`
	WarrantyExpiration string `json:"warranty_expiration,omitempty"`
}

type UpdateAssetRequest struct {
	LocationID         *string `json:"location_id,omitempty"`
	Name               *string `json:"name,omitempty"`
	Category           *string `json:"category,omitempty"`
	Manufacturer       *string `json:"manufacturer,omitempty"`
	Model              *string `json:"model,omitempty"`
	SerialNumber       *string `json:"serial_number,omitempty"`
	WarrantyStatus     *string `json:"warranty_status,omitempty"`
	InstallationDate   *string `json:"installation_date,omitempty"`
	CommissioningDate  *string `json:"commissioning_date,omitempty"`
	WarrantyExpiration *string `json:"warranty_expiration,omitempty"`
}

type AssetFilter struct {
	CompanyID  *uuid.UUID
	CustomerID *uuid.UUID
	LocationID *uuid.UUID
	Category   string
	Status     string
	Search     string
	Limit      int
	Offset     int
}

type AssetListResponse struct {
	Assets []Asset `json:"assets"`
	Total  int     `json:"total"`
}

type UpdateAssetStatusRequest struct {
	Status string `json:"status"`
}

type AssetRelatedRecords struct {
	Records []json.RawMessage `json:"records"`
}
