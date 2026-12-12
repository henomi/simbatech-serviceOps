package service

import (
	"context"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
	"github.com/henomi/simbatech-serviceOps.git/internal/repository"
)

type ScheduleService struct {
	repo           repository.ScheduleRepository
	workOrderRepo  repository.WorkOrderRepository
	technicianRepo repository.TechnicianRepository
	now            func() time.Time
}

func NewScheduleService(repo repository.ScheduleRepository, workOrderRepo repository.WorkOrderRepository, technicianRepo repository.TechnicianRepository) *ScheduleService {
	return &ScheduleService{repo: repo, workOrderRepo: workOrderRepo, technicianRepo: technicianRepo, now: time.Now}
}

func (s *ScheduleService) CreateSchedule(ctx context.Context, actor AccessClaims, req domain.CreateScheduleRequest) (domain.Schedule, error) {
	if !canManageSchedules(actor) {
		return domain.Schedule{}, domain.ErrForbidden
	}
	companyID, err := scheduleCompany(actor, req.CompanyID)
	if err != nil {
		return domain.Schedule{}, err
	}
	workOrderID, err := uuid.Parse(strings.TrimSpace(req.WorkOrderID))
	if err != nil {
		return domain.Schedule{}, scheduleValidation(map[string]string{"work_order_id": "work_order_id must be a valid UUID"})
	}
	workOrder, err := s.workOrderRepo.GetWorkOrder(ctx, &companyID, workOrderID)
	if err != nil {
		return domain.Schedule{}, err
	}
	if workOrder.Status == "Closed" || workOrder.Status == "Cancelled" {
		return domain.Schedule{}, scheduleValidation(map[string]string{"work_order_id": "closed or cancelled work orders cannot be scheduled"})
	}
	date, start, end, fields := validateScheduleTimes(req.ScheduledDate, req.StartTime, req.EndTime)
	if len(fields) > 0 {
		return domain.Schedule{}, scheduleValidation(fields)
	}
	technicianID := strings.TrimSpace(req.TechnicianID)
	if technicianID != "" {
		techID, err := uuid.Parse(technicianID)
		if err != nil {
			return domain.Schedule{}, scheduleValidation(map[string]string{"technician_id": "technician_id must be a valid UUID"})
		}
		technician, err := s.technicianRepo.GetTechnician(ctx, &companyID, techID)
		if err != nil {
			return domain.Schedule{}, err
		}
		if !technician.IsActive {
			return domain.Schedule{}, scheduleValidation(map[string]string{"technician_id": "inactive technicians cannot be scheduled"})
		}
	}
	now := s.now().UTC()
	schedule := domain.Schedule{
		ID: uuid.New(), CompanyID: companyID, WorkOrderID: workOrderID,
		TechnicianID: technicianID, TeamID: strings.TrimSpace(req.TeamID),
		ScheduledDate: date, StartTime: start, EndTime: end, Status: "Scheduled", CreatedAt: now, UpdatedAt: now,
	}
	if conflict, err := s.hasConflict(ctx, &companyID, schedule, uuid.Nil); err != nil {
		return domain.Schedule{}, err
	} else if conflict {
		return domain.Schedule{}, domain.ErrScheduleConflict
	}
	if err := s.repo.CreateSchedule(ctx, schedule, actor.Email); err != nil {
		return domain.Schedule{}, err
	}
	return schedule, nil
}

func (s *ScheduleService) ListSchedules(ctx context.Context, actor AccessClaims, filter domain.ScheduleFilter) (domain.ScheduleListResponse, error) {
	if !canReadSchedules(actor) {
		return domain.ScheduleListResponse{}, domain.ErrForbidden
	}
	companyID, err := scheduleReadScope(actor)
	if err != nil {
		return domain.ScheduleListResponse{}, err
	}
	filter.CompanyID = companyID
	filter.Limit = normalizeLimit(filter.Limit)
	if filter.Offset < 0 {
		filter.Offset = 0
	}
	schedules, total, err := s.repo.ListSchedules(ctx, filter)
	return domain.ScheduleListResponse{Schedules: schedules, Total: total}, err
}

func (s *ScheduleService) GetSchedule(ctx context.Context, actor AccessClaims, id uuid.UUID) (domain.Schedule, error) {
	if !canReadSchedules(actor) {
		return domain.Schedule{}, domain.ErrForbidden
	}
	companyID, err := scheduleReadScope(actor)
	if err != nil {
		return domain.Schedule{}, err
	}
	return s.repo.GetSchedule(ctx, companyID, id)
}

func (s *ScheduleService) UpdateSchedule(ctx context.Context, actor AccessClaims, id uuid.UUID, req domain.UpdateScheduleRequest) (domain.Schedule, error) {
	if !canManageSchedules(actor) {
		return domain.Schedule{}, domain.ErrForbidden
	}
	companyID, err := scheduleReadScope(actor)
	if err != nil {
		return domain.Schedule{}, err
	}
	schedule, err := s.repo.GetSchedule(ctx, companyID, id)
	if err != nil {
		return domain.Schedule{}, err
	}
	scheduleCompanyID := &schedule.CompanyID
	fields := make(map[string]string)
	if req.TechnicianID != nil {
		schedule.TechnicianID = strings.TrimSpace(*req.TechnicianID)
	}
	if schedule.TechnicianID != "" {
		techID, err := uuid.Parse(schedule.TechnicianID)
		if err != nil {
			return domain.Schedule{}, scheduleValidation(map[string]string{"technician_id": "technician_id must be a valid UUID"})
		}
		technician, err := s.technicianRepo.GetTechnician(ctx, scheduleCompanyID, techID)
		if err != nil {
			return domain.Schedule{}, err
		}
		if !technician.IsActive {
			return domain.Schedule{}, scheduleValidation(map[string]string{"technician_id": "inactive technicians cannot be scheduled"})
		}
	}
	if req.TeamID != nil {
		schedule.TeamID = strings.TrimSpace(*req.TeamID)
	}
	date, start, end := schedule.ScheduledDate, schedule.StartTime, schedule.EndTime
	if req.ScheduledDate != nil {
		date = strings.TrimSpace(*req.ScheduledDate)
	}
	if req.StartTime != nil {
		start = strings.TrimSpace(*req.StartTime)
	}
	if req.EndTime != nil {
		end = strings.TrimSpace(*req.EndTime)
	}
	date, start, end, fields = validateScheduleTimes(date, start, end)
	if len(fields) > 0 {
		return domain.Schedule{}, scheduleValidation(fields)
	}
	schedule.ScheduledDate, schedule.StartTime, schedule.EndTime = date, start, end
	schedule.Status = "Rescheduled"
	schedule.UpdatedAt = s.now().UTC()
	if conflict, err := s.hasConflict(ctx, scheduleCompanyID, schedule, id); err != nil {
		return domain.Schedule{}, err
	} else if conflict {
		return domain.Schedule{}, domain.ErrScheduleConflict
	}
	return s.repo.UpdateSchedule(ctx, schedule, actor.Email)
}

func (s *ScheduleService) CancelSchedule(ctx context.Context, actor AccessClaims, id uuid.UUID) (domain.Schedule, error) {
	if !canManageSchedules(actor) {
		return domain.Schedule{}, domain.ErrForbidden
	}
	companyID, err := scheduleReadScope(actor)
	if err != nil {
		return domain.Schedule{}, err
	}
	return s.repo.CancelSchedule(ctx, companyID, id, s.now().UTC())
}

func (s *ScheduleService) Calendar(ctx context.Context, actor AccessClaims, filter domain.ScheduleFilter) ([]domain.CalendarEvent, error) {
	result, err := s.ListSchedules(ctx, actor, filter)
	if err != nil {
		return nil, err
	}
	events := make([]domain.CalendarEvent, 0, len(result.Schedules))
	for _, schedule := range result.Schedules {
		companyID, _ := scheduleReadScope(actor)
		workOrder, err := s.workOrderRepo.GetWorkOrder(ctx, companyID, schedule.WorkOrderID)
		if err != nil {
			return nil, err
		}
		events = append(events, domain.CalendarEvent{
			ID: schedule.ID.String(), WorkOrderID: schedule.WorkOrderID.String(), Title: workOrder.Title,
			TechnicianID: schedule.TechnicianID, TeamID: schedule.TeamID,
			ScheduledDate: schedule.ScheduledDate, StartTime: schedule.StartTime, EndTime: schedule.EndTime,
			Status: schedule.Status, Priority: workOrder.Priority,
		})
	}
	return events, nil
}

func (s *ScheduleService) DispatchBoard(ctx context.Context, actor AccessClaims, date string) ([]domain.DispatchBoardItem, error) {
	if !canReadSchedules(actor) {
		return nil, domain.ErrForbidden
	}
	companyID, err := scheduleReadScope(actor)
	if err != nil {
		return nil, err
	}
	if strings.TrimSpace(date) != "" {
		dateValue, parseErr := time.Parse("2006-01-02", strings.TrimSpace(date))
		if parseErr != nil {
			return nil, scheduleValidation(map[string]string{"date": "date must use YYYY-MM-DD format"})
		}
		date = dateValue.Format("2006-01-02")
	}
	technicians, _, err := s.technicianRepo.ListTechnicians(ctx, domain.TechnicianFilter{CompanyID: companyID, Limit: 100})
	if err != nil {
		return nil, err
	}
	result := make([]domain.DispatchBoardItem, 0, len(technicians))
	for _, technician := range technicians {
		schedules, _, err := s.repo.ListSchedules(ctx, domain.ScheduleFilter{CompanyID: companyID, TechnicianID: technician.ID.String(), StartDate: date, EndDate: date, Limit: 100})
		if err != nil {
			return nil, err
		}
		result = append(result, domain.DispatchBoardItem{Technician: technician, Schedules: schedules})
	}
	return result, nil
}

func (s *ScheduleService) AvailableTechnicians(ctx context.Context, actor AccessClaims, date, start, end string) (domain.AvailableTechniciansResponse, error) {
	if !canReadSchedules(actor) {
		return domain.AvailableTechniciansResponse{}, domain.ErrForbidden
	}
	companyID, err := scheduleReadScope(actor)
	if err != nil {
		return domain.AvailableTechniciansResponse{}, err
	}
	date, start, end, fields := validateScheduleTimes(date, start, end)
	if len(fields) > 0 {
		return domain.AvailableTechniciansResponse{}, scheduleValidation(fields)
	}
	technicians, _, err := s.technicianRepo.ListTechnicians(ctx, domain.TechnicianFilter{CompanyID: companyID, Limit: 100})
	if err != nil {
		return domain.AvailableTechniciansResponse{}, err
	}
	result := make([]domain.AvailableTechnician, 0, len(technicians))
	for _, technician := range technicians {
		available := technician.IsActive && technician.Availability == "Available"
		reason := ""
		if !available {
			reason = "technician is " + strings.ToLower(technician.Availability)
		}
		schedules, _, err := s.repo.ListSchedules(ctx, domain.ScheduleFilter{CompanyID: companyID, TechnicianID: technician.ID.String(), StartDate: date, EndDate: date, Limit: 100})
		if err != nil {
			return domain.AvailableTechniciansResponse{}, err
		}
		for _, schedule := range schedules {
			if timesOverlap(start, end, schedule.StartTime, schedule.EndTime) {
				available = false
				reason = "time conflict"
				break
			}
		}
		result = append(result, domain.AvailableTechnician{Technician: technician, Available: available, Reason: reason})
	}
	return domain.AvailableTechniciansResponse{Technicians: result, Total: len(result)}, nil
}

func (s *ScheduleService) hasConflict(ctx context.Context, companyID *uuid.UUID, candidate domain.Schedule, excludeID uuid.UUID) (bool, error) {
	if candidate.TechnicianID == "" {
		return false, nil
	}
	schedules, _, err := s.repo.ListSchedules(ctx, domain.ScheduleFilter{CompanyID: companyID, TechnicianID: candidate.TechnicianID, StartDate: candidate.ScheduledDate, EndDate: candidate.ScheduledDate, Limit: 100})
	if err != nil {
		return false, err
	}
	for _, schedule := range schedules {
		if schedule.ID != excludeID && timesOverlap(candidate.StartTime, candidate.EndTime, schedule.StartTime, schedule.EndTime) {
			return true, nil
		}
	}
	return false, nil
}

func validateScheduleTimes(date, start, end string) (string, string, string, map[string]string) {
	fields := make(map[string]string)
	dateValue, err := time.Parse("2006-01-02", strings.TrimSpace(date))
	if err != nil {
		fields["scheduled_date"] = "scheduled_date must use YYYY-MM-DD format"
	} else {
		date = dateValue.Format("2006-01-02")
	}
	startValue, err := time.Parse("15:04", strings.TrimSpace(start))
	if err != nil {
		fields["start_time"] = "start_time must use HH:MM format"
	} else {
		start = startValue.Format("15:04")
	}
	if strings.TrimSpace(end) == "" && err == nil {
		end = startValue.Add(time.Hour).Format("15:04")
	} else {
		endValue, endErr := time.Parse("15:04", strings.TrimSpace(end))
		if endErr != nil {
			fields["end_time"] = "end_time must use HH:MM format"
		} else {
			end = endValue.Format("15:04")
		}
	}
	if len(fields) == 0 {
		startValue, _ := time.Parse("15:04", start)
		endValue, _ := time.Parse("15:04", end)
		if !endValue.After(startValue) {
			fields["end_time"] = "end_time must be after start_time"
		}
	}
	return date, start, end, fields
}

func timesOverlap(aStart, aEnd, bStart, bEnd string) bool {
	as, ae := timeMinutes(aStart), timeMinutes(aEnd)
	bs, be := timeMinutes(bStart), timeMinutes(bEnd)
	return as < be && bs < ae
}
func timeMinutes(value string) int {
	parts := strings.Split(value, ":")
	if len(parts) != 2 {
		return 0
	}
	hour, _ := time.ParseDuration(parts[0] + "h")
	minute, _ := time.ParseDuration(parts[1] + "m")
	return int((hour + minute) / time.Minute)
}
func scheduleValidation(fields map[string]string) error {
	return &domain.ValidationError{Message: "invalid schedule input", Fields: fields}
}
func canManageSchedules(actor AccessClaims) bool {
	return actor.Role == domain.RoleSuperAdmin || actor.Role == domain.RoleAdmin || actor.Role == domain.RoleManager
}
func canReadSchedules(actor AccessClaims) bool {
	return canManageSchedules(actor) || actor.Role == domain.RoleTechnician
}
func scheduleReadScope(actor AccessClaims) (*uuid.UUID, error) {
	if actor.Role == domain.RoleSuperAdmin {
		return nil, nil
	}
	if actor.CompanyID == uuid.Nil {
		return nil, domain.ErrForbidden
	}
	return &actor.CompanyID, nil
}
func scheduleCompany(actor AccessClaims, raw string) (uuid.UUID, error) {
	if actor.Role == domain.RoleSuperAdmin && strings.TrimSpace(raw) != "" {
		id, err := uuid.Parse(raw)
		if err != nil {
			return uuid.Nil, scheduleValidation(map[string]string{"company_id": "company_id must be a valid UUID"})
		}
		return id, nil
	}
	if actor.CompanyID == uuid.Nil {
		return uuid.Nil, domain.ErrForbidden
	}
	return actor.CompanyID, nil
}
