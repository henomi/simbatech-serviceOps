package server

import (
	"log/slog"
	"net/http"

	"github.com/henomi/simbatech-serviceOps.git/internal/handler"
	"github.com/henomi/simbatech-serviceOps.git/internal/middleware"
	"github.com/henomi/simbatech-serviceOps.git/internal/service"
)

// NewRouter wires health and /api/v1/auth routes with middleware.
func NewRouter(
	authSvc *service.AuthService,
	authHandler *handler.AuthHandler,
	healthHandler *handler.HealthHandler,
	corsOrigins []string,
	logger *slog.Logger,
) http.Handler {
	mux := http.NewServeMux()

	mux.HandleFunc("GET /health", healthHandler.Health)
	mux.HandleFunc("GET /ready", healthHandler.Ready)

	authenticate := middleware.Authenticate(authSvc)

	mux.HandleFunc("POST /api/v1/auth/register", authHandler.Register)
	mux.HandleFunc("POST /api/v1/auth/login", authHandler.Login)
	mux.HandleFunc("POST /api/v1/auth/logout", authHandler.Logout)
	mux.HandleFunc("POST /api/v1/auth/refresh", authHandler.Refresh)
	mux.Handle("GET /api/v1/auth/me", authenticate(http.HandlerFunc(authHandler.Me)))
	mux.HandleFunc("POST /api/v1/auth/forgot-password", authHandler.ForgotPassword)
	mux.HandleFunc("POST /api/v1/auth/reset-password", authHandler.ResetPassword)
	mux.Handle("POST /api/v1/auth/change-password", authenticate(http.HandlerFunc(authHandler.ChangePassword)))

	var root http.Handler = mux
	root = middleware.CORS(corsOrigins)(root)
	root = middleware.Logging(logger)(root)
	root = middleware.Recover(logger)(root)
	return root
}
