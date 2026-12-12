package handler

import (
	"log/slog"
	"net/http"
	"time"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
	"github.com/henomi/simbatech-serviceOps.git/internal/middleware"
	"github.com/henomi/simbatech-serviceOps.git/internal/service"
)

type ScheduleHandler struct {
	service *service.ScheduleService
	logger  *slog.Logger
}

func NewScheduleHandler(service *service.ScheduleService, logger *slog.Logger) *ScheduleHandler {
	return &ScheduleHandler{service: service, logger: logger}
}

func (h *ScheduleHandler) claims(w http.ResponseWriter, r *http.Request) (service.AccessClaims, bool) {
	claims, ok := middleware.ClaimsFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required", nil)
		return service.AccessClaims{}, false
	}
	return claims, true
}

func (h *ScheduleHandler) CreateSchedule(w http.ResponseWriter, r *http.Request) {
	claims, ok := h.claims(w, r)
	if !ok {
		return
	}
	var req domain.CreateScheduleRequest
	if err := decodeJSON(w, r, &req, false); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body", nil)
		return
	}
	schedule, err := h.service.CreateSchedule(r.Context(), claims, req)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusCreated, schedule)
}

func scheduleFilter(r *http.Request) (domain.ScheduleFilter, error) {
	limit, err := parseOptionalInt(r.URL.Query().Get("limit"))
	if err != nil {
		return domain.ScheduleFilter{}, err
	}
	offset, err := parseOptionalInt(r.URL.Query().Get("offset"))
	if err != nil {
		return domain.ScheduleFilter{}, err
	}
	filter := domain.ScheduleFilter{
		TechnicianID: r.URL.Query().Get("technician_id"), TeamID: r.URL.Query().Get("team_id"),
		Status: r.URL.Query().Get("status"), StartDate: r.URL.Query().Get("start_date"),
		EndDate: r.URL.Query().Get("end_date"), Limit: limit, Offset: offset,
	}
	for queryKey, value := range map[string]string{
		"start_date": filter.StartDate,
		"end_date":   filter.EndDate,
	} {
		if value == "" {
			continue
		}
		date, err := time.Parse("2006-01-02", value)
		if err != nil || date.Format("2006-01-02") != value {
			return domain.ScheduleFilter{}, &domain.ValidationError{
				Message: "invalid schedule filter",
				Fields:  map[string]string{queryKey: queryKey + " must use YYYY-MM-DD format"},
			}
		}
	}
	if filter.StartDate != "" && filter.EndDate != "" && filter.StartDate > filter.EndDate {
		return domain.ScheduleFilter{}, &domain.ValidationError{
			Message: "invalid schedule filter",
			Fields:  map[string]string{"end_date": "end_date must be on or after start_date"},
		}
	}
	if raw := r.URL.Query().Get("work_order_id"); raw != "" {
		id, err := uuid.Parse(raw)
		if err != nil {
			return domain.ScheduleFilter{}, err
		}
		filter.WorkOrderID = &id
	}
	return filter, nil
}

func (h *ScheduleHandler) ListSchedules(w http.ResponseWriter, r *http.Request) {
	claims, ok := h.claims(w, r)
	if !ok {
		return
	}
	filter, err := scheduleFilter(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, "validation_error", "invalid schedule filter", nil)
		return
	}
	response, err := h.service.ListSchedules(r.Context(), claims, filter)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, response)
}

func (h *ScheduleHandler) scheduleRoute(w http.ResponseWriter, r *http.Request) (service.AccessClaims, uuid.UUID, bool) {
	claims, ok := h.claims(w, r)
	if !ok {
		return service.AccessClaims{}, uuid.Nil, false
	}
	id, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_schedule_id", "id must be a valid UUID", nil)
		return claims, uuid.Nil, false
	}
	return claims, id, true
}

func (h *ScheduleHandler) GetSchedule(w http.ResponseWriter, r *http.Request) {
	claims, id, ok := h.scheduleRoute(w, r)
	if !ok {
		return
	}
	schedule, err := h.service.GetSchedule(r.Context(), claims, id)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, schedule)
}

func (h *ScheduleHandler) UpdateSchedule(w http.ResponseWriter, r *http.Request) {
	claims, id, ok := h.scheduleRoute(w, r)
	if !ok {
		return
	}
	var req domain.UpdateScheduleRequest
	if err := decodeJSON(w, r, &req, false); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body", nil)
		return
	}
	schedule, err := h.service.UpdateSchedule(r.Context(), claims, id, req)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, schedule)
}

func (h *ScheduleHandler) CancelSchedule(w http.ResponseWriter, r *http.Request) {
	claims, id, ok := h.scheduleRoute(w, r)
	if !ok {
		return
	}
	schedule, err := h.service.CancelSchedule(r.Context(), claims, id)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, schedule)
}

func (h *ScheduleHandler) Calendar(w http.ResponseWriter, r *http.Request) {
	claims, ok := h.claims(w, r)
	if !ok {
		return
	}
	filter, err := scheduleFilter(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, "validation_error", "invalid calendar filter", nil)
		return
	}
	events, err := h.service.Calendar(r.Context(), claims, filter)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"events": events, "total": len(events)})
}

func (h *ScheduleHandler) DispatchBoard(w http.ResponseWriter, r *http.Request) {
	claims, ok := h.claims(w, r)
	if !ok {
		return
	}
	board, err := h.service.DispatchBoard(r.Context(), claims, r.URL.Query().Get("date"))
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"dispatch_board": board, "total": len(board)})
}

func (h *ScheduleHandler) AvailableTechnicians(w http.ResponseWriter, r *http.Request) {
	claims, ok := h.claims(w, r)
	if !ok {
		return
	}
	response, err := h.service.AvailableTechnicians(r.Context(), claims,
		r.URL.Query().Get("date"), r.URL.Query().Get("start_time"), r.URL.Query().Get("end_time"))
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, response)
}
