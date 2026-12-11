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

type LocationHandler struct {
	locationSvc *service.LocationService
	logger      *slog.Logger
}

func NewLocationHandler(locationSvc *service.LocationService, logger *slog.Logger) *LocationHandler {
	return &LocationHandler{locationSvc: locationSvc, logger: logger}
}

func (h *LocationHandler) CreateLocation(w http.ResponseWriter, r *http.Request) {
	claims, ok := middleware.ClaimsFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required", nil)
		return
	}
	var req domain.CreateLocationRequest
	if err := decodeJSON(w, r, &req, false); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body", nil)
		return
	}
	location, err := h.locationSvc.CreateLocation(r.Context(), claims, req)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusCreated, location)
}

func (h *LocationHandler) ListLocations(w http.ResponseWriter, r *http.Request) {
	claims, ok := middleware.ClaimsFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required", nil)
		return
	}
	q := r.URL.Query()
	limit, err := parseOptionalInt(q.Get("limit"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "validation_error", "limit must be an integer", map[string]string{"limit": "limit must be an integer"})
		return
	}
	offset, err := parseOptionalInt(q.Get("offset"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "validation_error", "offset must be an integer", map[string]string{"offset": "offset must be an integer"})
		return
	}
	filter := domain.LocationFilter{Search: q.Get("search"), Limit: limit, Offset: offset}
	if raw := strings.TrimSpace(q.Get("customer_id")); raw != "" {
		customerID, err := uuid.Parse(raw)
		if err != nil {
			writeError(w, http.StatusBadRequest, "validation_error", "customer_id must be a valid UUID", map[string]string{"customer_id": "customer_id must be a valid UUID"})
			return
		}
		filter.CustomerID = &customerID
	}
	result, err := h.locationSvc.ListLocations(r.Context(), claims, filter)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, result)
}

func (h *LocationHandler) GetLocation(w http.ResponseWriter, r *http.Request) {
	claims, ok := middleware.ClaimsFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required", nil)
		return
	}
	id, ok := parseLocationID(w, r)
	if !ok {
		return
	}
	location, err := h.locationSvc.GetLocation(r.Context(), claims, id)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, location)
}

func (h *LocationHandler) UpdateLocation(w http.ResponseWriter, r *http.Request) {
	claims, ok := middleware.ClaimsFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required", nil)
		return
	}
	id, ok := parseLocationID(w, r)
	if !ok {
		return
	}
	var req domain.UpdateLocationRequest
	if err := decodeJSON(w, r, &req, false); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body", nil)
		return
	}
	location, err := h.locationSvc.UpdateLocation(r.Context(), claims, id, req)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, location)
}

func (h *LocationHandler) ArchiveLocation(w http.ResponseWriter, r *http.Request) {
	claims, ok := middleware.ClaimsFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required", nil)
		return
	}
	id, ok := parseLocationID(w, r)
	if !ok {
		return
	}
	location, err := h.locationSvc.ArchiveLocation(r.Context(), claims, id)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, location)
}

func (h *LocationHandler) ListLocationAssets(w http.ResponseWriter, r *http.Request) {
	claims, ok := middleware.ClaimsFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required", nil)
		return
	}
	id, ok := parseLocationID(w, r)
	if !ok {
		return
	}
	assets, err := h.locationSvc.ListLocationAssets(r.Context(), claims, id)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, assets)
}

func parseLocationID(w http.ResponseWriter, r *http.Request) (uuid.UUID, bool) {
	id, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_location_id", "id must be a valid UUID", nil)
		return uuid.Nil, false
	}
	return id, true
}
