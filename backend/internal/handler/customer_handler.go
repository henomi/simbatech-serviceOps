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

type CustomerHandler struct {
	customerSvc *service.CustomerService
	logger      *slog.Logger
}

func NewCustomerHandler(customerSvc *service.CustomerService, logger *slog.Logger) *CustomerHandler {
	return &CustomerHandler{customerSvc: customerSvc, logger: logger}
}

func (h *CustomerHandler) CreateCustomer(w http.ResponseWriter, r *http.Request) {
	claims, ok := middleware.ClaimsFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required", nil)
		return
	}
	var req domain.CreateCustomerRequest
	if err := decodeJSON(w, r, &req, false); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body", nil)
		return
	}
	customer, err := h.customerSvc.CreateCustomer(r.Context(), claims, req)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusCreated, customer)
}

func (h *CustomerHandler) ListCustomers(w http.ResponseWriter, r *http.Request) {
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
	filter := domain.CustomerFilter{Search: q.Get("search"), Type: q.Get("type"), Status: q.Get("status"), Limit: limit, Offset: offset}
	if companyRaw := strings.TrimSpace(q.Get("company_id")); companyRaw != "" {
		companyID, err := uuid.Parse(companyRaw)
		if err != nil {
			writeError(w, http.StatusBadRequest, "validation_error", "company_id must be a valid UUID", map[string]string{"company_id": "company_id must be a valid UUID"})
			return
		}
		filter.CompanyID = &companyID
	}
	res, err := h.customerSvc.ListCustomers(r.Context(), claims, filter)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, res)
}

func (h *CustomerHandler) GetCustomer(w http.ResponseWriter, r *http.Request) {
	claims, ok := middleware.ClaimsFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required", nil)
		return
	}
	id, ok := parseCustomerID(w, r)
	if !ok {
		return
	}
	customer, err := h.customerSvc.GetCustomer(r.Context(), claims, id)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, customer)
}

func (h *CustomerHandler) UpdateCustomer(w http.ResponseWriter, r *http.Request) {
	claims, ok := middleware.ClaimsFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required", nil)
		return
	}
	id, ok := parseCustomerID(w, r)
	if !ok {
		return
	}
	var req domain.UpdateCustomerRequest
	if err := decodeJSON(w, r, &req, false); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body", nil)
		return
	}
	customer, err := h.customerSvc.UpdateCustomer(r.Context(), claims, id, req)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, customer)
}

func (h *CustomerHandler) ArchiveCustomer(w http.ResponseWriter, r *http.Request) {
	claims, ok := middleware.ClaimsFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required", nil)
		return
	}
	id, ok := parseCustomerID(w, r)
	if !ok {
		return
	}
	customer, err := h.customerSvc.ArchiveCustomer(r.Context(), claims, id)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, customer)
}

func (h *CustomerHandler) ListCustomerLocations(w http.ResponseWriter, r *http.Request) {
	h.listRelated(w, r, "locations")
}

func (h *CustomerHandler) ListCustomerAssets(w http.ResponseWriter, r *http.Request) {
	h.listRelated(w, r, "assets")
}

func (h *CustomerHandler) ListCustomerServiceRequests(w http.ResponseWriter, r *http.Request) {
	h.listRelated(w, r, "service-requests")
}

func (h *CustomerHandler) ListCustomerWorkOrders(w http.ResponseWriter, r *http.Request) {
	h.listRelated(w, r, "work-orders")
}

func (h *CustomerHandler) listRelated(w http.ResponseWriter, r *http.Request, resourceType string) {
	claims, ok := middleware.ClaimsFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required", nil)
		return
	}
	id, ok := parseCustomerID(w, r)
	if !ok {
		return
	}
	records, err := h.customerSvc.ListRelatedRecords(r.Context(), claims, id, resourceType)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, records)
}

func parseCustomerID(w http.ResponseWriter, r *http.Request) (uuid.UUID, bool) {
	id, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_customer_id", "id must be a valid UUID", nil)
		return uuid.Nil, false
	}
	return id, true
}
