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

type AssetHandler struct {
	assetSvc *service.AssetService
	logger   *slog.Logger
}

func NewAssetHandler(assetSvc *service.AssetService, logger *slog.Logger) *AssetHandler {
	return &AssetHandler{assetSvc: assetSvc, logger: logger}
}

func (h *AssetHandler) CreateAsset(w http.ResponseWriter, r *http.Request) {
	claims, ok := middleware.ClaimsFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required", nil)
		return
	}
	var req domain.CreateAssetRequest
	if err := decodeJSON(w, r, &req, false); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body", nil)
		return
	}
	asset, err := h.assetSvc.CreateAsset(r.Context(), claims, req)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusCreated, asset)
}

func (h *AssetHandler) ListAssets(w http.ResponseWriter, r *http.Request) {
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
	filter := domain.AssetFilter{
		Search: q.Get("search"), Category: q.Get("category"), Status: q.Get("status"),
		Limit: limit, Offset: offset,
	}
	for key, target := range map[string]**uuid.UUID{
		"customer_id": &filter.CustomerID,
		"location_id": &filter.LocationID,
	} {
		if raw := strings.TrimSpace(q.Get(key)); raw != "" {
			id, err := uuid.Parse(raw)
			if err != nil {
				writeError(w, http.StatusBadRequest, "validation_error", key+" must be a valid UUID", map[string]string{key: key + " must be a valid UUID"})
				return
			}
			*target = &id
		}
	}
	result, err := h.assetSvc.ListAssets(r.Context(), claims, filter)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, result)
}

func (h *AssetHandler) GetAsset(w http.ResponseWriter, r *http.Request) {
	claims, ok := middleware.ClaimsFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required", nil)
		return
	}
	id, ok := parseAssetID(w, r)
	if !ok {
		return
	}
	asset, err := h.assetSvc.GetAsset(r.Context(), claims, id)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, asset)
}

func (h *AssetHandler) UpdateAsset(w http.ResponseWriter, r *http.Request) {
	claims, ok := middleware.ClaimsFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required", nil)
		return
	}
	id, ok := parseAssetID(w, r)
	if !ok {
		return
	}
	var req domain.UpdateAssetRequest
	if err := decodeJSON(w, r, &req, false); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body", nil)
		return
	}
	asset, err := h.assetSvc.UpdateAsset(r.Context(), claims, id, req)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, asset)
}

func (h *AssetHandler) UpdateAssetStatus(w http.ResponseWriter, r *http.Request) {
	claims, ok := middleware.ClaimsFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required", nil)
		return
	}
	id, ok := parseAssetID(w, r)
	if !ok {
		return
	}
	var req domain.UpdateAssetStatusRequest
	if err := decodeJSON(w, r, &req, false); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body", nil)
		return
	}
	asset, err := h.assetSvc.UpdateAssetStatus(r.Context(), claims, id, req.Status)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, asset)
}

func (h *AssetHandler) ArchiveAsset(w http.ResponseWriter, r *http.Request) {
	claims, ok := middleware.ClaimsFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required", nil)
		return
	}
	id, ok := parseAssetID(w, r)
	if !ok {
		return
	}
	asset, err := h.assetSvc.ArchiveAsset(r.Context(), claims, id)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, asset)
}

func (h *AssetHandler) ListAssetHistory(w http.ResponseWriter, r *http.Request) {
	h.listAssetRecords(w, r, "maintenance-history")
}

func (h *AssetHandler) ListAssetWorkOrders(w http.ResponseWriter, r *http.Request) {
	h.listAssetRecords(w, r, "work-orders")
}

func (h *AssetHandler) ListAssetServiceRequests(w http.ResponseWriter, r *http.Request) {
	h.listAssetRecords(w, r, "service-requests")
}

func (h *AssetHandler) listAssetRecords(w http.ResponseWriter, r *http.Request, resourceType string) {
	claims, ok := middleware.ClaimsFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required", nil)
		return
	}
	id, ok := parseAssetID(w, r)
	if !ok {
		return
	}
	records, err := h.assetSvc.ListAssetRecords(r.Context(), claims, id, resourceType)
	if err != nil {
		writeServiceError(w, h.logger, err)
		return
	}
	writeJSON(w, http.StatusOK, records)
}

func parseAssetID(w http.ResponseWriter, r *http.Request) (uuid.UUID, bool) {
	id, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_asset_id", "id must be a valid UUID", nil)
		return uuid.Nil, false
	}
	return id, true
}
