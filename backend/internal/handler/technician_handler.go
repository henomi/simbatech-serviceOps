package handler

import (
	"log/slog"
	"net/http"
	"strings"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
	"github.com/henomi/simbatech-serviceOps.git/internal/middleware"
	"github.com/henomi/simbatech-serviceOps.git/internal/service"
)

type TechnicianHandler struct {
	service *service.TechnicianService
	logger  *slog.Logger
}

func NewTechnicianHandler(service *service.TechnicianService, logger *slog.Logger) *TechnicianHandler {
	return &TechnicianHandler{service: service, logger: logger}
}

func (h *TechnicianHandler) claims(w http.ResponseWriter, r *http.Request) (service.AccessClaims, bool) {
	claims, ok := middleware.ClaimsFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required", nil)
		return service.AccessClaims{}, false
	}
	return claims, true
}

func (h *TechnicianHandler) CreateTechnician(w http.ResponseWriter, r *http.Request) {
	claims, ok := h.claims(w, r)
	if !ok {
		return
	}
	var req domain.CreateTechnicianRequest
	if err := decodeJSON(w, r, &req, false); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body", nil)
		return
	}
	technician, err := h.service.CreateTechnician(r.Context(), claims, req)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusCreated, technician)
}

func (h *TechnicianHandler) ListTechnicians(w http.ResponseWriter, r *http.Request) {
	claims, ok := h.claims(w, r)
	if !ok {
		return
	}
	limit, err := parseOptionalInt(r.URL.Query().Get("limit"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "validation_error", "limit must be an integer", map[string]string{"limit": "limit must be an integer"})
		return
	}
	offset, err := parseOptionalInt(r.URL.Query().Get("offset"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "validation_error", "offset must be an integer", map[string]string{"offset": "offset must be an integer"})
		return
	}
	response, err := h.service.ListTechnicians(r.Context(), claims, domain.TechnicianFilter{
		Search: r.URL.Query().Get("search"), TeamID: r.URL.Query().Get("team_id"),
		Status: r.URL.Query().Get("status"), Limit: limit, Offset: offset,
	})
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, response)
}

func (h *TechnicianHandler) technicianRoute(w http.ResponseWriter, r *http.Request) (service.AccessClaims, uuid.UUID, bool) {
	claims, ok := h.claims(w, r)
	if !ok {
		return service.AccessClaims{}, uuid.Nil, false
	}
	id, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_technician_id", "id must be a valid UUID", nil)
		return claims, uuid.Nil, false
	}
	return claims, id, true
}

func (h *TechnicianHandler) GetTechnician(w http.ResponseWriter, r *http.Request) {
	claims, id, ok := h.technicianRoute(w, r)
	if !ok {
		return
	}
	technician, err := h.service.GetTechnician(r.Context(), claims, id)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, technician)
}

func (h *TechnicianHandler) UpdateTechnician(w http.ResponseWriter, r *http.Request) {
	claims, id, ok := h.technicianRoute(w, r)
	if !ok {
		return
	}
	var req domain.UpdateTechnicianRequest
	if err := decodeJSON(w, r, &req, false); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body", nil)
		return
	}
	technician, err := h.service.UpdateTechnician(r.Context(), claims, id, req)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, technician)
}

func (h *TechnicianHandler) DeactivateTechnician(w http.ResponseWriter, r *http.Request) {
	claims, id, ok := h.technicianRoute(w, r)
	if !ok {
		return
	}
	technician, err := h.service.DeactivateTechnician(r.Context(), claims, id)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, technician)
}

func (h *TechnicianHandler) GetTechnicianWorkOrders(w http.ResponseWriter, r *http.Request) {
	claims, id, ok := h.technicianRoute(w, r)
	if !ok {
		return
	}
	response, err := h.service.GetTechnicianWorkOrders(r.Context(), claims, id)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, response)
}

func (h *TechnicianHandler) GetAvailability(w http.ResponseWriter, r *http.Request) {
	claims, id, ok := h.technicianRoute(w, r)
	if !ok {
		return
	}
	availability, err := h.service.GetAvailability(r.Context(), claims, id)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, availability)
}

func (h *TechnicianHandler) UpdateAvailability(w http.ResponseWriter, r *http.Request) {
	claims, id, ok := h.technicianRoute(w, r)
	if !ok {
		return
	}
	var req domain.UpdateTechnicianAvailabilityRequest
	if err := decodeJSON(w, r, &req, false); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body", nil)
		return
	}
	req.Status = strings.TrimSpace(req.Status)
	availability, err := h.service.UpdateAvailability(r.Context(), claims, id, req)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, availability)
}

func (h *TechnicianHandler) GetPerformance(w http.ResponseWriter, r *http.Request) {
	claims, id, ok := h.technicianRoute(w, r)
	if !ok {
		return
	}
	performance, err := h.service.GetPerformance(r.Context(), claims, id)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, performance)
}

func (h *TechnicianHandler) UpdateLocation(w http.ResponseWriter, r *http.Request) {
	claims, id, ok := h.technicianRoute(w, r)
	if !ok {
		return
	}
	var req domain.UpdateTechnicianLocationRequest
	if err := decodeJSON(w, r, &req, false); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body", nil)
		return
	}
	technician, err := h.service.UpdateLocation(r.Context(), claims, id, req)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, technician)
}
