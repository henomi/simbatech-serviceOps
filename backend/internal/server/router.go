package server

import (
	"log/slog"
	"net/http"

	"github.com/henomi/simbatech-serviceOps.git/internal/handler"
	"github.com/henomi/simbatech-serviceOps.git/internal/middleware"
	"github.com/henomi/simbatech-serviceOps.git/internal/service"
)

// NewRouter wires health, auth, tenant, and user routes with middleware.
func NewRouter(
	authSvc *service.AuthService,
	authHandler *handler.AuthHandler,
	tenantHandler *handler.TenantHandler,
	userHandler *handler.UserHandler,
	customerHandler *handler.CustomerHandler,
	locationHandler *handler.LocationHandler,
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

	mux.Handle("POST /api/v1/tenants", authenticate(http.HandlerFunc(tenantHandler.CreateTenant)))
	mux.Handle("GET /api/v1/tenants", authenticate(http.HandlerFunc(tenantHandler.ListTenants)))
	mux.Handle("GET /api/v1/tenants/{tenantId}", authenticate(http.HandlerFunc(tenantHandler.GetTenant)))
	mux.Handle("PATCH /api/v1/tenants/{tenantId}", authenticate(http.HandlerFunc(tenantHandler.UpdateTenant)))
	mux.Handle("PATCH /api/v1/tenants/{tenantId}/status", authenticate(http.HandlerFunc(tenantHandler.UpdateTenantStatus)))
	mux.Handle("GET /api/v1/tenants/{tenantId}/settings", authenticate(http.HandlerFunc(tenantHandler.GetTenantSettings)))
	mux.Handle("PUT /api/v1/tenants/{tenantId}/settings", authenticate(http.HandlerFunc(tenantHandler.UpdateTenantSettings)))

	mux.Handle("GET /api/v1/users/me", authenticate(http.HandlerFunc(userHandler.GetOwnProfile)))
	mux.Handle("PATCH /api/v1/users/me", authenticate(http.HandlerFunc(userHandler.UpdateOwnProfile)))
	mux.Handle("POST /api/v1/users", authenticate(http.HandlerFunc(userHandler.CreateUser)))
	mux.Handle("GET /api/v1/users", authenticate(http.HandlerFunc(userHandler.ListUsers)))
	mux.Handle("GET /api/v1/users/{id}", authenticate(http.HandlerFunc(userHandler.GetUser)))
	mux.Handle("PATCH /api/v1/users/{id}", authenticate(http.HandlerFunc(userHandler.UpdateUser)))
	mux.Handle("DELETE /api/v1/users/{id}", authenticate(http.HandlerFunc(userHandler.DeleteUser)))
	mux.Handle("PATCH /api/v1/users/{id}/role", authenticate(http.HandlerFunc(userHandler.UpdateUserRole)))
	mux.Handle("PATCH /api/v1/users/{id}/status", authenticate(http.HandlerFunc(userHandler.UpdateUserStatus)))
	mux.Handle("POST /api/v1/users/{id}/invite", authenticate(http.HandlerFunc(userHandler.InviteUser)))

	mux.Handle("POST /api/v1/customers", authenticate(http.HandlerFunc(customerHandler.CreateCustomer)))
	mux.Handle("GET /api/v1/customers", authenticate(http.HandlerFunc(customerHandler.ListCustomers)))
	mux.Handle("GET /api/v1/customers/{id}", authenticate(http.HandlerFunc(customerHandler.GetCustomer)))
	mux.Handle("PATCH /api/v1/customers/{id}", authenticate(http.HandlerFunc(customerHandler.UpdateCustomer)))
	mux.Handle("DELETE /api/v1/customers/{id}", authenticate(http.HandlerFunc(customerHandler.ArchiveCustomer)))
	mux.Handle("GET /api/v1/customers/{id}/locations", authenticate(http.HandlerFunc(customerHandler.ListCustomerLocations)))
	mux.Handle("GET /api/v1/customers/{id}/assets", authenticate(http.HandlerFunc(customerHandler.ListCustomerAssets)))
	mux.Handle("GET /api/v1/customers/{id}/service-requests", authenticate(http.HandlerFunc(customerHandler.ListCustomerServiceRequests)))
	mux.Handle("GET /api/v1/customers/{id}/work-orders", authenticate(http.HandlerFunc(customerHandler.ListCustomerWorkOrders)))

	mux.Handle("POST /api/v1/locations", authenticate(http.HandlerFunc(locationHandler.CreateLocation)))
	mux.Handle("GET /api/v1/locations", authenticate(http.HandlerFunc(locationHandler.ListLocations)))
	mux.Handle("GET /api/v1/locations/{id}", authenticate(http.HandlerFunc(locationHandler.GetLocation)))
	mux.Handle("PATCH /api/v1/locations/{id}", authenticate(http.HandlerFunc(locationHandler.UpdateLocation)))
	mux.Handle("DELETE /api/v1/locations/{id}", authenticate(http.HandlerFunc(locationHandler.ArchiveLocation)))
	mux.Handle("GET /api/v1/locations/{id}/assets", authenticate(http.HandlerFunc(locationHandler.ListLocationAssets)))

	var root http.Handler = mux
	root = middleware.CORS(corsOrigins)(root)
	root = middleware.Logging(logger)(root)
	root = middleware.Recover(logger)(root)
	return root
}
