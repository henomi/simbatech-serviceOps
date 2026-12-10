package middleware

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"

	"github.com/henomi/simbatech-serviceOps.git/internal/service"
)

type contextKey string

const authClaimsKey contextKey = "auth_claims"

// Authenticate validates the Bearer JWT access token and stores AccessClaims in the request context.
func Authenticate(authSvc *service.AuthService) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			header := strings.TrimSpace(r.Header.Get("Authorization"))
			if header == "" {
				writeUnauthorized(w, "missing authorization header")
				return
			}

			parts := strings.SplitN(header, " ", 2)
			if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") || strings.TrimSpace(parts[1]) == "" {
				writeUnauthorized(w, "invalid authorization header format")
				return
			}

			claims, err := authSvc.ParseAccessToken(strings.TrimSpace(parts[1]))
			if err != nil {
				writeUnauthorized(w, "invalid or expired access token")
				return
			}

			ctx := context.WithValue(r.Context(), authClaimsKey, claims)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

// ClaimsFromContext retrieves AccessClaims attached by Authenticate middleware.
func ClaimsFromContext(ctx context.Context) (service.AccessClaims, bool) {
	claims, ok := ctx.Value(authClaimsKey).(service.AccessClaims)
	return claims, ok
}

func writeUnauthorized(w http.ResponseWriter, msg string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusUnauthorized)
	_ = json.NewEncoder(w).Encode(map[string]any{
		"error": map[string]string{
			"code":    "unauthorized",
			"message": msg,
		},
	})
}
