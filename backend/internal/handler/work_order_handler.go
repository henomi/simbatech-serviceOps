package handler

import (
	"io"
	"log/slog"
	"net/http"
	"strings"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
	"github.com/henomi/simbatech-serviceOps.git/internal/service"
)

type WorkOrderHandler struct {
	service *service.WorkOrderService
	logger  *slog.Logger
}

func NewWorkOrderHandler(service *service.WorkOrderService, logger *slog.Logger) *WorkOrderHandler {
	return &WorkOrderHandler{service: service, logger: logger}
}

func (h *WorkOrderHandler) CreateWorkOrder(w http.ResponseWriter, r *http.Request) {
	claims, ok := serviceRequestClaims(w, r)
	if !ok {
		return
	}
	var req domain.CreateWorkOrderRequest
	if err := decodeJSON(w, r, &req, false); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body", nil)
		return
	}
	workOrder, err := h.service.CreateWorkOrder(r.Context(), claims, req)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusCreated, workOrder)
}

func (h *WorkOrderHandler) ListWorkOrders(w http.ResponseWriter, r *http.Request) {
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
	filter := domain.WorkOrderFilter{
		Search: q.Get("search"), Status: q.Get("status"), Priority: q.Get("priority"),
		Type: q.Get("type"), ScheduledDate: q.Get("scheduled_date"), AssignedTech: q.Get("assigned_tech_id"),
		Limit: limit, Offset: offset,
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
	if raw := strings.TrimSpace(q.Get("asset_id")); raw != "" {
		assetID, err := uuid.Parse(raw)
		if err != nil {
			writeError(w, http.StatusBadRequest, "validation_error", "asset_id must be a valid UUID", map[string]string{
				"asset_id": "asset_id must be a valid UUID",
			})
			return
		}
		filter.AssetID = &assetID
	}
	response, err := h.service.ListWorkOrders(r.Context(), claims, filter)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, response)
}

func (h *WorkOrderHandler) GetWorkOrder(w http.ResponseWriter, r *http.Request) {
	claims, id, ok := parseWorkOrderRoute(w, r)
	if !ok {
		return
	}
	workOrder, err := h.service.GetWorkOrder(r.Context(), claims, id)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, workOrder)
}

func (h *WorkOrderHandler) UpdateWorkOrder(w http.ResponseWriter, r *http.Request) {
	claims, id, ok := parseWorkOrderRoute(w, r)
	if !ok {
		return
	}
	var req domain.UpdateWorkOrderRequest
	if err := decodeJSON(w, r, &req, false); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body", nil)
		return
	}
	workOrder, err := h.service.UpdateWorkOrder(r.Context(), claims, id, req)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, workOrder)
}

func (h *WorkOrderHandler) ArchiveWorkOrder(w http.ResponseWriter, r *http.Request) {
	claims, id, ok := parseWorkOrderRoute(w, r)
	if !ok {
		return
	}
	workOrder, err := h.service.ArchiveWorkOrder(r.Context(), claims, id)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, workOrder)
}

func (h *WorkOrderHandler) UpdateWorkOrderStatus(w http.ResponseWriter, r *http.Request) {
	claims, id, ok := parseWorkOrderRoute(w, r)
	if !ok {
		return
	}
	var req domain.UpdateWorkOrderStatusRequest
	if err := decodeJSON(w, r, &req, false); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body", nil)
		return
	}
	workOrder, err := h.service.UpdateWorkOrderStatus(r.Context(), claims, id, req.Status, req.RejectionReason)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, workOrder)
}

func (h *WorkOrderHandler) UpdateWorkOrderPriority(w http.ResponseWriter, r *http.Request) {
	claims, id, ok := parseWorkOrderRoute(w, r)
	if !ok {
		return
	}
	var req domain.UpdateWorkOrderPriorityRequest
	if err := decodeJSON(w, r, &req, false); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body", nil)
		return
	}
	workOrder, err := h.service.UpdateWorkOrderPriority(r.Context(), claims, id, req.Priority)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, workOrder)
}

func (h *WorkOrderHandler) AddAssignment(w http.ResponseWriter, r *http.Request) {
	claims, id, ok := parseWorkOrderRoute(w, r)
	if !ok {
		return
	}
	var req domain.CreateWorkOrderAssignmentRequest
	if err := decodeJSON(w, r, &req, false); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body", nil)
		return
	}
	assignment, err := h.service.AddAssignment(r.Context(), claims, id, req.TechnicianID)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusCreated, assignment)
}

func (h *WorkOrderHandler) ListAssignments(w http.ResponseWriter, r *http.Request) {
	claims, id, ok := parseWorkOrderRoute(w, r)
	if !ok {
		return
	}
	assignments, err := h.service.ListAssignments(r.Context(), claims, id)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, assignments)
}

func (h *WorkOrderHandler) RemoveAssignment(w http.ResponseWriter, r *http.Request) {
	claims, id, ok := parseWorkOrderRoute(w, r)
	if !ok {
		return
	}
	assignmentID, err := uuid.Parse(r.PathValue("assignmentId"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_assignment_id", "assignmentId must be a valid UUID", nil)
		return
	}
	if err := h.service.RemoveAssignment(r.Context(), claims, id, assignmentID); err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *WorkOrderHandler) ListHistory(w http.ResponseWriter, r *http.Request) {
	claims, id, ok := parseWorkOrderRoute(w, r)
	if !ok {
		return
	}
	history, err := h.service.ListHistory(r.Context(), claims, id)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, history)
}

func (h *WorkOrderHandler) AddAttachment(w http.ResponseWriter, r *http.Request) {
	claims, id, ok := parseWorkOrderRoute(w, r)
	if !ok {
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, service.MaxWorkOrderAttachmentBytes+1<<20)
	if err := r.ParseMultipartForm(service.MaxWorkOrderAttachmentBytes); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_attachment", "multipart attachment is invalid or too large", nil)
		return
	}
	if r.MultipartForm != nil {
		defer r.MultipartForm.RemoveAll()
	}
	file, header, err := r.FormFile("file")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_attachment", "file field is required", nil)
		return
	}
	defer file.Close()
	content, err := io.ReadAll(io.LimitReader(file, service.MaxWorkOrderAttachmentBytes+1))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_attachment", "unable to read uploaded file", nil)
		return
	}
	if len(content) > service.MaxWorkOrderAttachmentBytes {
		writeError(w, http.StatusRequestEntityTooLarge, "attachment_too_large", "attachments must be no larger than 10 MB", nil)
		return
	}
	attachment, err := h.service.AddAttachment(r.Context(), claims, id, header.Filename, header.Header.Get("Content-Type"), content)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusCreated, attachment)
}

func (h *WorkOrderHandler) ListAttachments(w http.ResponseWriter, r *http.Request) {
	claims, id, ok := parseWorkOrderRoute(w, r)
	if !ok {
		return
	}
	attachments, err := h.service.ListAttachments(r.Context(), claims, id)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, attachments)
}

func parseWorkOrderRoute(w http.ResponseWriter, r *http.Request) (service.AccessClaims, uuid.UUID, bool) {
	claims, ok := serviceRequestClaims(w, r)
	if !ok {
		return service.AccessClaims{}, uuid.Nil, false
	}
	id, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_work_order_id", "id must be a valid UUID", nil)
		return service.AccessClaims{}, uuid.Nil, false
	}
	return claims, id, true
}
