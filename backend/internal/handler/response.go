package handler

import (
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"

	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
)

const maxRequestBodyBytes = 1 << 20 // 1 MB

type errorEnvelope struct {
	Error errorBody `json:"error"`
}

type errorBody struct {
	Code    string            `json:"code"`
	Message string            `json:"message"`
	Fields  map[string]string `json:"fields,omitempty"`
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func writeError(w http.ResponseWriter, status int, code, message string, fields map[string]string) {
	writeJSON(w, status, errorEnvelope{
		Error: errorBody{
			Code:    code,
			Message: message,
			Fields:  fields,
		},
	})
}

func decodeJSON(w http.ResponseWriter, r *http.Request, dst any, allowEmpty bool) error {
	r.Body = http.MaxBytesReader(w, r.Body, maxRequestBodyBytes)
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()

	err := dec.Decode(dst)
	if err != nil {
		if allowEmpty && errors.Is(err, io.EOF) {
			return nil
		}
		return err
	}

	// Ensure there is no trailing non-whitespace data after the JSON object.
	if err := dec.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		return errors.New("request body must contain a single JSON object")
	}
	return nil
}

func writeServiceError(w http.ResponseWriter, logger *slog.Logger, err error) {
	var valErr *domain.ValidationError
	if errors.As(err, &valErr) {
		writeError(w, http.StatusBadRequest, "validation_error", valErr.Message, valErr.Fields)
		return
	}

	switch {
	case errors.Is(err, domain.ErrEmailAlreadyExists):
		writeError(w, http.StatusConflict, "email_exists", "an account with this email already exists", nil)
	case errors.Is(err, domain.ErrCompanySlugExists):
		writeError(w, http.StatusConflict, "company_slug_exists", "a company with this slug already exists", nil)
	case errors.Is(err, domain.ErrInvalidCredentials):
		writeError(w, http.StatusUnauthorized, "invalid_credentials", "invalid email or password", nil)
	case errors.Is(err, domain.ErrUserInactive):
		writeError(w, http.StatusForbidden, "user_inactive", "user account is inactive", nil)
	case errors.Is(err, domain.ErrInvalidRefreshToken), errors.Is(err, domain.ErrRefreshTokenReused):
		writeError(w, http.StatusUnauthorized, "invalid_refresh_token", "invalid or expired refresh token", nil)
	case errors.Is(err, domain.ErrInvalidResetToken):
		writeError(w, http.StatusBadRequest, "invalid_reset_token", "invalid or expired password reset token", nil)
	case errors.Is(err, domain.ErrInvalidCurrentPass):
		writeError(w, http.StatusUnauthorized, "invalid_current_password", "current password is incorrect", nil)
	case errors.Is(err, domain.ErrSamePassword):
		writeError(w, http.StatusBadRequest, "same_password", "new password must differ from current password", nil)
	case errors.Is(err, domain.ErrUserNotFound):
		writeError(w, http.StatusNotFound, "user_not_found", "user not found", nil)
	case errors.Is(err, domain.ErrTenantNotFound):
		writeError(w, http.StatusNotFound, "tenant_not_found", "company not found", nil)
	case errors.Is(err, domain.ErrCustomerNotFound):
		writeError(w, http.StatusNotFound, "customer_not_found", "customer not found", nil)
	case errors.Is(err, domain.ErrLocationNotFound):
		writeError(w, http.StatusNotFound, "location_not_found", "location not found", nil)
	case errors.Is(err, domain.ErrTenantInactive):
		writeError(w, http.StatusForbidden, "tenant_inactive", "company account is suspended or deactivated", nil)
	case errors.Is(err, domain.ErrForbidden):
		writeError(w, http.StatusForbidden, "forbidden", "you do not have permission to perform this action", nil)
	default:
		if logger != nil {
			logger.Error("unhandled service error", "error", err)
		}
		writeError(w, http.StatusInternalServerError, "internal_error", "internal server error", nil)
	}
}
