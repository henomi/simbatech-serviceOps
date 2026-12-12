package handler

import (
	"context"
	"io"
	"log/slog"
	"net/http"
	"strings"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
	"github.com/henomi/simbatech-serviceOps.git/internal/service"
)

type FieldOperationHandler struct {
	service *service.FieldOperationService
	logger  *slog.Logger
}

func NewFieldOperationHandler(service *service.FieldOperationService, logger *slog.Logger) *FieldOperationHandler {
	return &FieldOperationHandler{service: service, logger: logger}
}

func (h *FieldOperationHandler) workOrderRoute(w http.ResponseWriter, r *http.Request) (service.AccessClaims, uuid.UUID, bool) {
	claims, ok := serviceRequestClaims(w, r)
	if !ok {
		return service.AccessClaims{}, uuid.Nil, false
	}
	id, err := uuid.Parse(r.PathValue("workOrderId"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_work_order_id", "workOrderId must be a valid UUID", nil)
		return service.AccessClaims{}, uuid.Nil, false
	}
	return claims, id, true
}

func (h *FieldOperationHandler) Start(w http.ResponseWriter, r *http.Request) {
	h.changeStatus(w, r, h.service.Start)
}

func (h *FieldOperationHandler) Pause(w http.ResponseWriter, r *http.Request) {
	h.changeStatus(w, r, h.service.Pause)
}

func (h *FieldOperationHandler) Resume(w http.ResponseWriter, r *http.Request) {
	h.changeStatus(w, r, h.service.Resume)
}

func (h *FieldOperationHandler) Complete(w http.ResponseWriter, r *http.Request) {
	h.changeStatus(w, r, h.service.Complete)
}

func (h *FieldOperationHandler) changeStatus(
	w http.ResponseWriter,
	r *http.Request,
	change func(context.Context, service.AccessClaims, uuid.UUID) (domain.WorkOrder, error),
) {
	claims, id, ok := h.workOrderRoute(w, r)
	if !ok {
		return
	}
	workOrder, err := change(r.Context(), claims, id)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, workOrder)
}

func (h *FieldOperationHandler) AddNote(w http.ResponseWriter, r *http.Request) {
	claims, id, ok := h.workOrderRoute(w, r)
	if !ok {
		return
	}
	var req domain.AddFieldNoteRequest
	if err := decodeJSON(w, r, &req, false); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body", nil)
		return
	}
	workOrder, err := h.service.AddNote(r.Context(), claims, id, req)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusCreated, workOrder)
}

func (h *FieldOperationHandler) SubmitChecklist(w http.ResponseWriter, r *http.Request) {
	claims, id, ok := h.workOrderRoute(w, r)
	if !ok {
		return
	}
	var req domain.SubmitFieldChecklistRequest
	if err := decodeJSON(w, r, &req, false); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body", nil)
		return
	}
	workOrder, err := h.service.SubmitChecklist(r.Context(), claims, id, req)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusCreated, workOrder)
}

func (h *FieldOperationHandler) UploadPhoto(w http.ResponseWriter, r *http.Request) {
	claims, id, ok := h.workOrderRoute(w, r)
	if !ok {
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, service.MaxWorkOrderAttachmentBytes+1<<20)
	if err := r.ParseMultipartForm(service.MaxWorkOrderAttachmentBytes); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_photo", "multipart photo is invalid or too large", nil)
		return
	}
	if r.MultipartForm != nil {
		defer r.MultipartForm.RemoveAll()
	}
	file, header, err := r.FormFile("file")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_photo", "file field is required", nil)
		return
	}
	defer file.Close()
	content, err := io.ReadAll(io.LimitReader(file, service.MaxWorkOrderAttachmentBytes+1))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_photo", "unable to read uploaded photo", nil)
		return
	}
	if len(content) > service.MaxWorkOrderAttachmentBytes {
		writeError(w, http.StatusRequestEntityTooLarge, "photo_too_large", "photos must be no larger than 10 MB", nil)
		return
	}
	attachment, err := h.service.UploadPhoto(r.Context(), claims, id, header.Filename, header.Header.Get("Content-Type"), content)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusCreated, attachment)
}

func (h *FieldOperationHandler) RecordPart(w http.ResponseWriter, r *http.Request) {
	claims, id, ok := h.workOrderRoute(w, r)
	if !ok {
		return
	}
	var req domain.RecordFieldPartRequest
	if err := decodeJSON(w, r, &req, false); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body", nil)
		return
	}
	workOrder, err := h.service.RecordPart(r.Context(), claims, id, req)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusCreated, workOrder)
}

func (h *FieldOperationHandler) SubmitSignature(w http.ResponseWriter, r *http.Request) {
	claims, id, ok := h.workOrderRoute(w, r)
	if !ok {
		return
	}
	var req domain.SubmitFieldSignatureRequest
	if err := decodeJSON(w, r, &req, false); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body", nil)
		return
	}
	req.CustomerName = strings.TrimSpace(req.CustomerName)
	workOrder, err := h.service.SubmitSignature(r.Context(), claims, id, req)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusCreated, workOrder)
}
