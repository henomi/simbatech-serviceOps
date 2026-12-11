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

type ServiceRequestHandler struct {
	service *service.ServiceRequestService
	logger  *slog.Logger
}

func NewServiceRequestHandler(service *service.ServiceRequestService, logger *slog.Logger) *ServiceRequestHandler {
	return &ServiceRequestHandler{service: service, logger: logger}
}

func (h *ServiceRequestHandler) CreateServiceRequest(w http.ResponseWriter, r *http.Request) {
	claims, ok := serviceRequestClaims(w, r)
	if !ok {
		return
	}
	var req domain.CreateServiceRequestRequest
	if err := decodeJSON(w, r, &req, false); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body", nil)
		return
	}
	request, err := h.service.CreateServiceRequest(r.Context(), claims, req)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusCreated, request)
}

func (h *ServiceRequestHandler) ListServiceRequests(w http.ResponseWriter, r *http.Request) {
	claims, ok := serviceRequestClaims(w, r)
	if !ok {
		return
	}
	q := r.URL.Query()
	limit, err := parseOptionalInt(q.Get("limit"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "validation_error", "limit must be an integer", map[string]string{
			"limit": "limit must be an integer",
		})
		return
	}
	offset, err := parseOptionalInt(q.Get("offset"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "validation_error", "offset must be an integer", map[string]string{
			"offset": "offset must be an integer",
		})
		return
	}
	filter := domain.ServiceRequestFilter{
		Search: q.Get("search"), Status: q.Get("status"), Limit: limit, Offset: offset,
	}
	if raw := strings.TrimSpace(q.Get("customer_id")); raw != "" {
		customerID, err := uuid.Parse(raw)
		if err != nil {
			writeError(w, http.StatusBadRequest, "validation_error", "customer_id must be a valid UUID", map[string]string{
				"customer_id": "customer_id must be a valid UUID",
			})
			return
		}
		filter.CustomerID = &customerID
	}
	result, err := h.service.ListServiceRequests(r.Context(), claims, filter)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, result)
}

func (h *ServiceRequestHandler) GetServiceRequest(w http.ResponseWriter, r *http.Request) {
	claims, requestID, ok := parseServiceRequestRoute(w, r)
	if !ok {
		return
	}
	request, err := h.service.GetServiceRequest(r.Context(), claims, requestID)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, request)
}

func (h *ServiceRequestHandler) UpdateServiceRequest(w http.ResponseWriter, r *http.Request) {
	claims, requestID, ok := parseServiceRequestRoute(w, r)
	if !ok {
		return
	}
	var req domain.UpdateServiceRequestRequest
	if err := decodeJSON(w, r, &req, false); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body", nil)
		return
	}
	request, err := h.service.UpdateServiceRequest(r.Context(), claims, requestID, req)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, request)
}

func (h *ServiceRequestHandler) ArchiveServiceRequest(w http.ResponseWriter, r *http.Request) {
	claims, requestID, ok := parseServiceRequestRoute(w, r)
	if !ok {
		return
	}
	request, err := h.service.ArchiveServiceRequest(r.Context(), claims, requestID)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, request)
}

func (h *ServiceRequestHandler) UpdateServiceRequestStatus(w http.ResponseWriter, r *http.Request) {
	claims, requestID, ok := parseServiceRequestRoute(w, r)
	if !ok {
		return
	}
	var req domain.UpdateServiceRequestStatusRequest
	if err := decodeJSON(w, r, &req, false); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body", nil)
		return
	}
	request, err := h.service.UpdateServiceRequestStatus(r.Context(), claims, requestID, req)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, request)
}

func (h *ServiceRequestHandler) ApproveServiceRequest(w http.ResponseWriter, r *http.Request) {
	claims, requestID, ok := parseServiceRequestRoute(w, r)
	if !ok {
		return
	}
	var req domain.ApproveServiceRequestRequest
	if err := decodeJSON(w, r, &req, true); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body", nil)
		return
	}
	request, err := h.service.ApproveServiceRequest(r.Context(), claims, requestID, req.AssignedTeamID)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, request)
}

func (h *ServiceRequestHandler) RejectServiceRequest(w http.ResponseWriter, r *http.Request) {
	claims, requestID, ok := parseServiceRequestRoute(w, r)
	if !ok {
		return
	}
	var req domain.RejectServiceRequestRequest
	if err := decodeJSON(w, r, &req, false); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body", nil)
		return
	}
	request, err := h.service.RejectServiceRequest(r.Context(), claims, requestID, req.Reason)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, request)
}

func (h *ServiceRequestHandler) ConvertServiceRequest(w http.ResponseWriter, r *http.Request) {
	claims, requestID, ok := parseServiceRequestRoute(w, r)
	if !ok {
		return
	}
	var req domain.ConvertServiceRequestRequest
	if err := decodeJSON(w, r, &req, true); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body", nil)
		return
	}
	conversion, err := h.service.ConvertServiceRequest(r.Context(), claims, requestID, req)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusCreated, conversion)
}

func (h *ServiceRequestHandler) ListServiceRequestHistory(w http.ResponseWriter, r *http.Request) {
	claims, requestID, ok := parseServiceRequestRoute(w, r)
	if !ok {
		return
	}
	history, err := h.service.ListServiceRequestHistory(r.Context(), claims, requestID)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, history)
}

func serviceRequestClaims(w http.ResponseWriter, r *http.Request) (service.AccessClaims, bool) {
	claims, ok := middleware.ClaimsFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required", nil)
		return service.AccessClaims{}, false
	}
	return claims, true
}

func parseServiceRequestRoute(w http.ResponseWriter, r *http.Request) (service.AccessClaims, uuid.UUID, bool) {
	claims, ok := serviceRequestClaims(w, r)
	if !ok {
		return service.AccessClaims{}, uuid.Nil, false
	}
	requestID, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_service_request_id", "id must be a valid UUID", nil)
		return service.AccessClaims{}, uuid.Nil, false
	}
	return claims, requestID, true
}
