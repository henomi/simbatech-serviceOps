package service

import (
	"context"
	"regexp"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
	"github.com/henomi/simbatech-serviceOps.git/internal/repository"
)

var hhmmPattern = regexp.MustCompile(`^([01]\d|2[0-3]):[0-5]\d$`)

type TenantService struct {
	repo repository.TenantRepository
	now  func() time.Time
}

func NewTenantService(repo repository.TenantRepository) *TenantService {
	return &TenantService{
		repo: repo,
		now:  time.Now,
	}
}

func (s *TenantService) CreateTenant(ctx context.Context, actor AccessClaims, req domain.CreateTenantRequest) (domain.Company, error) {
	if actor.Role != domain.RoleSuperAdmin {
		return domain.Company{}, domain.ErrForbidden
	}

	fields := make(map[string]string)
	name := strings.TrimSpace(req.Name)
	if name == "" {
		fields["name"] = "name is required"
	}

	slugSource := req.Slug
	if strings.TrimSpace(slugSource) == "" {
		slugSource = name
	}
	slug := slugify(slugSource)
	if slug == "" {
		fields["slug"] = "valid slug is required"
	}

	plan := strings.TrimSpace(req.Plan)
	if plan == "" {
		plan = domain.PlanStarter
	} else if !isValidPlan(plan) {
		fields["plan"] = "plan must be Starter, Growth, or Enterprise"
	}

	status := strings.ToLower(strings.TrimSpace(req.Status))
	if status == "" {
		status = domain.TenantStatusActive
	} else if !isValidTenantStatus(status) {
		fields["status"] = "status must be active, pending, suspended, or deactivated"
	}

	billingStatus := strings.ToLower(strings.TrimSpace(req.BillingStatus))
	if billingStatus == "" {
		billingStatus = domain.BillingStatusTrial
	} else if !isValidBillingStatus(billingStatus) {
		fields["billing_status"] = "billing_status must be paid, past_due, or trial"
	}

	if req.MonthlyFeeEtb < 0 {
		fields["monthly_fee_etb"] = "monthly_fee_etb cannot be negative"
	}
	seatsTotal := req.SeatsTotal
	if seatsTotal == 0 {
		seatsTotal = 10
	} else if seatsTotal < 1 {
		fields["seats_total"] = "seats_total must be at least 1"
	}

	ownerEmail := strings.TrimSpace(req.OwnerEmail)
	if ownerEmail != "" {
		normalized, err := normalizeAndValidateEmail(ownerEmail)
		if err != nil {
			fields["owner_email"] = "owner_email must be a valid email address"
		} else {
			ownerEmail = normalized
		}
	}

	if len(fields) > 0 {
		return domain.Company{}, &domain.ValidationError{
			Message: "invalid company input",
			Fields:  fields,
		}
	}

	now := s.now().UTC()
	company := domain.Company{
		ID:            uuid.New(),
		Name:          name,
		Slug:          slug,
		Domain:        strings.ToLower(strings.TrimSpace(req.Domain)),
		City:          strings.TrimSpace(req.City),
		Industry:      strings.TrimSpace(req.Industry),
		Plan:          plan,
		MonthlyFeeEtb: req.MonthlyFeeEtb,
		SeatsUsed:     0,
		SeatsTotal:    seatsTotal,
		Status:        status,
		BillingStatus: billingStatus,
		RenewalDate:   req.RenewalDate,
		OwnerName:     strings.TrimSpace(req.OwnerName),
		OwnerEmail:    ownerEmail,
		OwnerPhone:    strings.TrimSpace(req.OwnerPhone),
		Branches:      cleanStringSlice(req.Branches),
		CreatedAt:     now,
		UpdatedAt:     now,
	}
	settings := domain.DefaultTenantSettings(company, now)

	if err := s.repo.CreateTenant(ctx, company, settings); err != nil {
		return domain.Company{}, err
	}
	return company, nil
}

func (s *TenantService) ListTenants(ctx context.Context, actor AccessClaims, filter domain.TenantFilter) (domain.TenantListResponse, error) {
	if actor.Role != domain.RoleSuperAdmin {
		return domain.TenantListResponse{}, domain.ErrForbidden
	}

	status := strings.ToLower(strings.TrimSpace(filter.Status))
	if status != "" && !isValidTenantStatus(status) {
		return domain.TenantListResponse{}, &domain.ValidationError{
			Message: "invalid status filter",
			Fields:  map[string]string{"status": "status must be active, pending, suspended, or deactivated"},
		}
	}

	limit := filter.Limit
	if limit <= 0 {
		limit = 25
	} else if limit > 100 {
		limit = 100
	}
	offset := filter.Offset
	if offset < 0 {
		offset = 0
	}

	tenants, total, err := s.repo.ListTenants(ctx, domain.TenantFilter{
		Status: status,
		Search: strings.TrimSpace(filter.Search),
		Limit:  limit,
		Offset: offset,
	})
	if err != nil {
		return domain.TenantListResponse{}, err
	}
	return domain.TenantListResponse{
		Tenants: tenants,
		Total:   total,
	}, nil
}

func (s *TenantService) GetTenant(ctx context.Context, actor AccessClaims, tenantID uuid.UUID) (domain.Company, error) {
	if !canReadTenant(actor, tenantID) {
		return domain.Company{}, domain.ErrForbidden
	}
	return s.repo.GetTenantByID(ctx, tenantID)
}

func (s *TenantService) UpdateTenant(ctx context.Context, actor AccessClaims, tenantID uuid.UUID, req domain.UpdateTenantRequest) (domain.Company, error) {
	if !canManageTenant(actor, tenantID) {
		return domain.Company{}, domain.ErrForbidden
	}

	// Only platform admins can modify subscription/billing/seat quotas.
	if actor.Role != domain.RoleSuperAdmin && (req.Plan != nil || req.MonthlyFeeEtb != nil || req.SeatsTotal != nil || req.BillingStatus != nil || req.RenewalDate != nil) {
		return domain.Company{}, domain.ErrForbidden
	}

	existing, err := s.repo.GetTenantByID(ctx, tenantID)
	if err != nil {
		return domain.Company{}, err
	}

	fields := make(map[string]string)

	if req.Name != nil {
		name := strings.TrimSpace(*req.Name)
		if name == "" {
			fields["name"] = "name cannot be empty"
		} else {
			existing.Name = name
		}
	}
	if req.Slug != nil {
		slug := slugify(*req.Slug)
		if slug == "" {
			fields["slug"] = "valid slug is required"
		} else {
			existing.Slug = slug
		}
	}
	if req.Domain != nil {
		existing.Domain = strings.ToLower(strings.TrimSpace(*req.Domain))
	}
	if req.City != nil {
		existing.City = strings.TrimSpace(*req.City)
	}
	if req.Industry != nil {
		existing.Industry = strings.TrimSpace(*req.Industry)
	}
	if req.Plan != nil {
		plan := strings.TrimSpace(*req.Plan)
		if !isValidPlan(plan) {
			fields["plan"] = "plan must be Starter, Growth, or Enterprise"
		} else {
			existing.Plan = plan
		}
	}
	if req.MonthlyFeeEtb != nil {
		if *req.MonthlyFeeEtb < 0 {
			fields["monthly_fee_etb"] = "monthly_fee_etb cannot be negative"
		} else {
			existing.MonthlyFeeEtb = *req.MonthlyFeeEtb
		}
	}
	if req.SeatsTotal != nil {
		if *req.SeatsTotal < 1 {
			fields["seats_total"] = "seats_total must be at least 1"
		} else {
			existing.SeatsTotal = *req.SeatsTotal
		}
	}
	if req.BillingStatus != nil {
		bs := strings.ToLower(strings.TrimSpace(*req.BillingStatus))
		if !isValidBillingStatus(bs) {
			fields["billing_status"] = "billing_status must be paid, past_due, or trial"
		} else {
			existing.BillingStatus = bs
		}
	}
	if req.RenewalDate != nil {
		existing.RenewalDate = req.RenewalDate
	}
	if req.OwnerName != nil {
		existing.OwnerName = strings.TrimSpace(*req.OwnerName)
	}
	if req.OwnerEmail != nil {
		trimmed := strings.TrimSpace(*req.OwnerEmail)
		if trimmed == "" {
			existing.OwnerEmail = ""
		} else {
			normalized, err := normalizeAndValidateEmail(trimmed)
			if err != nil {
				fields["owner_email"] = "owner_email must be a valid email address"
			} else {
				existing.OwnerEmail = normalized
			}
		}
	}
	if req.OwnerPhone != nil {
		existing.OwnerPhone = strings.TrimSpace(*req.OwnerPhone)
	}
	if req.Branches != nil {
		existing.Branches = cleanStringSlice(req.Branches)
	}

	if len(fields) > 0 {
		return domain.Company{}, &domain.ValidationError{
			Message: "invalid company update input",
			Fields:  fields,
		}
	}

	existing.UpdatedAt = s.now().UTC()
	return s.repo.UpdateTenant(ctx, existing)
}

func (s *TenantService) UpdateTenantStatus(ctx context.Context, actor AccessClaims, tenantID uuid.UUID, req domain.UpdateTenantStatusRequest) (domain.Company, error) {
	if actor.Role != domain.RoleSuperAdmin {
		return domain.Company{}, domain.ErrForbidden
	}

	status := strings.ToLower(strings.TrimSpace(req.Status))
	if status == "" && req.IsActive != nil {
		if *req.IsActive {
			status = domain.TenantStatusActive
		} else {
			status = domain.TenantStatusDeactivated
		}
	}

	if !isValidTenantStatus(status) {
		return domain.Company{}, &domain.ValidationError{
			Message: "invalid company status",
			Fields:  map[string]string{"status": "status must be active, pending, suspended, or deactivated"},
		}
	}

	return s.repo.UpdateTenantStatus(ctx, tenantID, status, s.now().UTC())
}

func (s *TenantService) GetTenantSettings(ctx context.Context, actor AccessClaims, tenantID uuid.UUID) (domain.TenantSettings, error) {
	if !canReadTenant(actor, tenantID) {
		return domain.TenantSettings{}, domain.ErrForbidden
	}
	return s.repo.GetTenantSettings(ctx, tenantID)
}

func (s *TenantService) UpdateTenantSettings(ctx context.Context, actor AccessClaims, tenantID uuid.UUID, req domain.UpdateTenantSettingsRequest) (domain.TenantSettings, error) {
	if !canManageTenant(actor, tenantID) {
		return domain.TenantSettings{}, domain.ErrForbidden
	}

	fields := make(map[string]string)

	var companyName string
	if req.CompanyName != nil {
		companyName = strings.TrimSpace(*req.CompanyName)
		if companyName == "" {
			fields["company_name"] = "company_name cannot be empty"
		}
	}

	currency := strings.ToUpper(strings.TrimSpace(req.DefaultCurrency))
	if currency == "" {
		currency = domain.CurrencyETB
	} else if currency != domain.CurrencyETB && currency != domain.CurrencyUSD {
		fields["default_currency"] = "default_currency must be ETB or USD"
	}

	timezone := strings.TrimSpace(req.Timezone)
	if timezone == "" {
		fields["timezone"] = "timezone is required"
	}

	start := strings.TrimSpace(req.WorkingHoursStart)
	if !hhmmPattern.MatchString(start) {
		fields["working_hours_start"] = "working_hours_start must be HH:MM (24h)"
	}

	end := strings.TrimSpace(req.WorkingHoursEnd)
	if !hhmmPattern.MatchString(end) {
		fields["working_hours_end"] = "working_hours_end must be HH:MM (24h)"
	}

	if req.NotifyOnSlaWarningMinutes < 0 {
		fields["notify_on_sla_warning_minutes"] = "notify_on_sla_warning_minutes cannot be negative"
	}

	if len(fields) > 0 {
		return domain.TenantSettings{}, &domain.ValidationError{
			Message: "invalid company settings input",
			Fields:  fields,
		}
	}

	settings := domain.TenantSettings{
		CompanyID:                 tenantID,
		CompanyName:               companyName,
		TaxID:                     strings.TrimSpace(req.TaxID),
		PrimaryCity:               strings.TrimSpace(req.PrimaryCity),
		DefaultCurrency:           currency,
		Timezone:                  timezone,
		WorkingHoursStart:         start,
		WorkingHoursEnd:           end,
		AutoAssignBySkill:         req.AutoAssignBySkill,
		RequireCustomerSignOff:    req.RequireCustomerSignOff,
		NotifyOnSlaWarningMinutes: req.NotifyOnSlaWarningMinutes,
		TwoFactorRequired:         req.TwoFactorRequired,
		UpdatedAt:                 s.now().UTC(),
	}

	return s.repo.UpdateTenantSettings(ctx, settings)
}

func canReadTenant(actor AccessClaims, tenantID uuid.UUID) bool {
	return actor.Role == domain.RoleSuperAdmin || actor.CompanyID == tenantID
}

func canManageTenant(actor AccessClaims, tenantID uuid.UUID) bool {
	if actor.Role == domain.RoleSuperAdmin {
		return true
	}
	return actor.CompanyID == tenantID && actor.Role == domain.RoleAdmin
}

func isValidTenantStatus(status string) bool {
	switch status {
	case domain.TenantStatusActive, domain.TenantStatusPending, domain.TenantStatusSuspended, domain.TenantStatusDeactivated:
		return true
	default:
		return false
	}
}

func isValidBillingStatus(status string) bool {
	switch status {
	case domain.BillingStatusPaid, domain.BillingStatusPastDue, domain.BillingStatusTrial:
		return true
	default:
		return false
	}
}

func isValidPlan(plan string) bool {
	switch plan {
	case domain.PlanStarter, domain.PlanGrowth, domain.PlanEnterprise:
		return true
	default:
		return false
	}
}

func cleanStringSlice(items []string) []string {
	out := make([]string, 0, len(items))
	for _, item := range items {
		if trimmed := strings.TrimSpace(item); trimmed != "" {
			out = append(out, trimmed)
		}
	}
	return out
}
