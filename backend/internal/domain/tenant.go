package domain

import (
	"errors"
	"time"

	"github.com/google/uuid"
)

const (
	TenantStatusActive      = "active"
	TenantStatusPending     = "pending"
	TenantStatusSuspended   = "suspended"
	TenantStatusDeactivated = "deactivated"

	BillingStatusPaid    = "paid"
	BillingStatusPastDue = "past_due"
	BillingStatusTrial   = "trial"

	PlanStarter    = "Starter"
	PlanGrowth     = "Growth"
	PlanEnterprise = "Enterprise"

	CurrencyETB = "ETB"
	CurrencyUSD = "USD"
)

var (
	ErrTenantNotFound = errors.New("company not found")
	ErrTenantInactive = errors.New("company account is suspended or deactivated")
	ErrForbidden      = errors.New("forbidden")
)

type TenantSettings struct {
	CompanyID                 uuid.UUID `json:"company_id"`
	CompanyName               string    `json:"company_name"`
	TaxID                     string    `json:"tax_id"`
	PrimaryCity               string    `json:"primary_city"`
	DefaultCurrency           string    `json:"default_currency"`
	Timezone                  string    `json:"timezone"`
	WorkingHoursStart         string    `json:"working_hours_start"`
	WorkingHoursEnd           string    `json:"working_hours_end"`
	AutoAssignBySkill         bool      `json:"auto_assign_by_skill"`
	RequireCustomerSignOff    bool      `json:"require_customer_sign_off"`
	NotifyOnSlaWarningMinutes int       `json:"notify_on_sla_warning_minutes"`
	TwoFactorRequired         bool      `json:"two_factor_required"`
	UpdatedAt                 time.Time `json:"updated_at"`
}

func DefaultTenantSettings(company Company, now time.Time) TenantSettings {
	return TenantSettings{
		CompanyID:                 company.ID,
		CompanyName:               company.Name,
		PrimaryCity:               company.City,
		DefaultCurrency:           CurrencyETB,
		Timezone:                  "Africa/Addis_Ababa",
		WorkingHoursStart:         "08:00",
		WorkingHoursEnd:           "17:30",
		AutoAssignBySkill:         true,
		RequireCustomerSignOff:    true,
		NotifyOnSlaWarningMinutes: 30,
		TwoFactorRequired:         false,
		UpdatedAt:                 now,
	}
}

type TenantFilter struct {
	Status string
	Search string
	Limit  int
	Offset int
}

type CreateTenantRequest struct {
	Name          string     `json:"name"`
	Slug          string     `json:"slug,omitempty"`
	Domain        string     `json:"domain,omitempty"`
	City          string     `json:"city,omitempty"`
	Industry      string     `json:"industry,omitempty"`
	Plan          string     `json:"plan,omitempty"`
	MonthlyFeeEtb int64      `json:"monthly_fee_etb,omitempty"`
	SeatsTotal    int        `json:"seats_total,omitempty"`
	Status        string     `json:"status,omitempty"`
	BillingStatus string     `json:"billing_status,omitempty"`
	RenewalDate   *time.Time `json:"renewal_date,omitempty"`
	OwnerName     string     `json:"owner_name,omitempty"`
	OwnerEmail    string     `json:"owner_email,omitempty"`
	OwnerPhone    string     `json:"owner_phone,omitempty"`
	Branches      []string   `json:"branches,omitempty"`
}

type UpdateTenantRequest struct {
	Name          *string    `json:"name,omitempty"`
	Slug          *string    `json:"slug,omitempty"`
	Domain        *string    `json:"domain,omitempty"`
	City          *string    `json:"city,omitempty"`
	Industry      *string    `json:"industry,omitempty"`
	Plan          *string    `json:"plan,omitempty"`
	MonthlyFeeEtb *int64     `json:"monthly_fee_etb,omitempty"`
	SeatsTotal    *int       `json:"seats_total,omitempty"`
	BillingStatus *string    `json:"billing_status,omitempty"`
	RenewalDate   *time.Time `json:"renewal_date,omitempty"`
	OwnerName     *string    `json:"owner_name,omitempty"`
	OwnerEmail    *string    `json:"owner_email,omitempty"`
	OwnerPhone    *string    `json:"owner_phone,omitempty"`
	Branches      []string   `json:"branches,omitempty"`
}

type UpdateTenantStatusRequest struct {
	Status   string `json:"status,omitempty"`
	IsActive *bool  `json:"is_active,omitempty"`
}

type UpdateTenantSettingsRequest struct {
	CompanyName               *string `json:"company_name,omitempty"`
	TaxID                     string  `json:"tax_id"`
	PrimaryCity               string  `json:"primary_city"`
	DefaultCurrency           string  `json:"default_currency"`
	Timezone                  string  `json:"timezone"`
	WorkingHoursStart         string  `json:"working_hours_start"`
	WorkingHoursEnd           string  `json:"working_hours_end"`
	AutoAssignBySkill         bool    `json:"auto_assign_by_skill"`
	RequireCustomerSignOff    bool    `json:"require_customer_sign_off"`
	NotifyOnSlaWarningMinutes int     `json:"notify_on_sla_warning_minutes"`
	TwoFactorRequired         bool    `json:"two_factor_required"`
}

type TenantListResponse struct {
	Tenants []Company `json:"tenants"`
	Total   int       `json:"total"`
}
