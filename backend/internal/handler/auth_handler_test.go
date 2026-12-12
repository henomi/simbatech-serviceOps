package handler_test

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
	"github.com/henomi/simbatech-serviceOps.git/internal/handler"
	"github.com/henomi/simbatech-serviceOps.git/internal/repository/memory"
	"github.com/henomi/simbatech-serviceOps.git/internal/server"
	"github.com/henomi/simbatech-serviceOps.git/internal/service"
	"golang.org/x/crypto/bcrypt"
)

type capturedReset struct {
	Email string
	Token string
}

type testNotifier struct {
	sent []capturedReset
}

func (n *testNotifier) SendPasswordReset(_ context.Context, user domain.User, rawToken string, _ time.Time) error {
	n.sent = append(n.sent, capturedReset{Email: user.Email, Token: rawToken})
	return nil
}

func setupTestServer() (http.Handler, *testNotifier) {
	repo := memory.NewAuthMemoryRepository()
	notifier := &testNotifier{}
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))

	authSvc := service.NewAuthService(repo, notifier, service.AuthConfig{
		JWTSecret:       "test-secret-key-32-bytes-minimum",
		AccessTokenTTL:  15 * time.Minute,
		RefreshTokenTTL: 24 * time.Hour,
		ResetTokenTTL:   time.Hour,
		BcryptCost:      bcrypt.MinCost,
	})

	tenantSvc := service.NewTenantService(repo)
	userSvc := service.NewUserService(repo)
	customerRepo := memory.NewCustomerMemoryRepository()
	locationRepo := memory.NewLocationMemoryRepository(customerRepo)
	assetRepo := memory.NewAssetMemoryRepository(customerRepo, locationRepo)
	workOrderRepo := memory.NewWorkOrderMemoryRepository()
	requestRepo := memory.NewServiceRequestMemoryRepository(workOrderRepo)
	locationRepo.SetAssetRepository(assetRepo)
	customerSvc := service.NewCustomerService(customerRepo, locationRepo, assetRepo, requestRepo, workOrderRepo)
	locationSvc := service.NewLocationService(locationRepo)
	assetSvc := service.NewAssetService(assetRepo, requestRepo, workOrderRepo)
	workOrderSvc := service.NewWorkOrderService(workOrderRepo, customerRepo, locationRepo, assetRepo)
	serviceRequestSvc := service.NewServiceRequestService(requestRepo, customerRepo, locationRepo, assetRepo)

	authHandler := handler.NewAuthHandler(authSvc, logger, 24*time.Hour, false)
	tenantHandler := handler.NewTenantHandler(tenantSvc, logger)
	userHandler := handler.NewUserHandler(userSvc, logger)
	customerHandler := handler.NewCustomerHandler(customerSvc, logger)
	locationHandler := handler.NewLocationHandler(locationSvc, logger)
	assetHandler := handler.NewAssetHandler(assetSvc, logger)
	serviceRequestHandler := handler.NewServiceRequestHandler(serviceRequestSvc, logger)
	workOrderHandler := handler.NewWorkOrderHandler(workOrderSvc, logger)
	healthHandler := handler.NewHealthHandler(nil)
	router := server.NewRouter(authSvc, authHandler, tenantHandler, userHandler, customerHandler, locationHandler, assetHandler, serviceRequestHandler, workOrderHandler, nil, nil, nil, healthHandler, []string{"http://localhost:5173"}, logger)
	return router, notifier
}

func doJSON(t *testing.T, h http.Handler, method, path string, body any, bearer string, cookies ...*http.Cookie) *httptest.ResponseRecorder {
	t.Helper()

	var buf bytes.Buffer
	if body != nil {
		if err := json.NewEncoder(&buf).Encode(body); err != nil {
			t.Fatalf("encode request body: %v", err)
		}
	}

	req := httptest.NewRequest(method, path, &buf)
	req.Header.Set("Content-Type", "application/json")
	if bearer != "" {
		req.Header.Set("Authorization", "Bearer "+bearer)
	}
	for _, c := range cookies {
		req.AddCookie(c)
	}

	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func decodeBody[T any](t *testing.T, rec *httptest.ResponseRecorder) T {
	t.Helper()
	var out T
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatalf("unmarshal response (%d %s): %v", rec.Code, rec.Body.String(), err)
	}
	return out
}

func TestRegisterLoginMeRefreshLogoutFlow(t *testing.T) {
	router, _ := setupTestServer()

	// 1. Register company and first admin
	regRec := doJSON(t, router, http.MethodPost, "/api/v1/auth/register", domain.RegisterRequest{
		CompanyName: "Simba Tech",
		FirstName:   "Abebe",
		LastName:    "Kebede",
		Email:       "Admin@SimbaTech.io",
		Password:    "StrongPass123!",
	}, "")
	if regRec.Code != http.StatusCreated {
		t.Fatalf("expected 201 on register, got %d: %s", regRec.Code, regRec.Body.String())
	}

	regRes := decodeBody[domain.AuthResponse](t, regRec)
	if regRes.User.Role != domain.RoleAdmin {
		t.Fatalf("expected role %q, got %q", domain.RoleAdmin, regRes.User.Role)
	}
	if regRes.User.Email != "admin@simbatech.io" {
		t.Fatalf("expected lowercased email, got %q", regRes.User.Email)
	}
	if regRes.Company.Slug != "simba-tech" {
		t.Fatalf("expected slug simba-tech, got %q", regRes.Company.Slug)
	}
	if regRes.Tokens.AccessToken == "" || regRes.Tokens.RefreshToken == "" {
		t.Fatal("expected non-empty access and refresh tokens")
	}

	// Duplicate email returns 409
	dupRec := doJSON(t, router, http.MethodPost, "/api/v1/auth/register", domain.RegisterRequest{
		CompanyName: "Other Co",
		FirstName:   "A",
		LastName:    "B",
		Email:       "admin@simbatech.io",
		Password:    "StrongPass123!",
	}, "")
	if dupRec.Code != http.StatusConflict {
		t.Fatalf("expected 409 on duplicate email, got %d", dupRec.Code)
	}

	// 2. Get /me with access token
	meRec := doJSON(t, router, http.MethodGet, "/api/v1/auth/me", nil, regRes.Tokens.AccessToken)
	if meRec.Code != http.StatusOK {
		t.Fatalf("expected 200 on /me, got %d: %s", meRec.Code, meRec.Body.String())
	}
	meRes := decodeBody[domain.MeResponse](t, meRec)
	if meRes.User.ID != regRes.User.ID || meRes.Company.ID != regRes.Company.ID {
		t.Fatalf("unexpected /me payload: %+v", meRes)
	}

	// /me without token returns 401
	unauthRec := doJSON(t, router, http.MethodGet, "/api/v1/auth/me", nil, "")
	if unauthRec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 on unauthenticated /me, got %d", unauthRec.Code)
	}

	// 3. Login with wrong password returns 401
	badLogin := doJSON(t, router, http.MethodPost, "/api/v1/auth/login", domain.LoginRequest{
		Email:    "admin@simbatech.io",
		Password: "WrongPassword",
	}, "")
	if badLogin.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 on bad login, got %d", badLogin.Code)
	}

	// 4. Login with valid credentials
	loginRec := doJSON(t, router, http.MethodPost, "/api/v1/auth/login", domain.LoginRequest{
		Email:    "admin@simbatech.io",
		Password: "StrongPass123!",
	}, "")
	if loginRec.Code != http.StatusOK {
		t.Fatalf("expected 200 on login, got %d: %s", loginRec.Code, loginRec.Body.String())
	}
	loginRes := decodeBody[domain.AuthResponse](t, loginRec)

	// 5. Refresh rotates refresh token
	refreshRec := doJSON(t, router, http.MethodPost, "/api/v1/auth/refresh", domain.RefreshRequest{
		RefreshToken: loginRes.Tokens.RefreshToken,
	}, "")
	if refreshRec.Code != http.StatusOK {
		t.Fatalf("expected 200 on refresh, got %d: %s", refreshRec.Code, refreshRec.Body.String())
	}
	refreshRes := decodeBody[domain.AuthResponse](t, refreshRec)
	if refreshRes.Tokens.RefreshToken == loginRes.Tokens.RefreshToken {
		t.Fatal("expected refresh token rotation to produce a new token")
	}

	// Replaying the old rotated refresh token triggers reuse detection and revokes all user sessions
	replayRec := doJSON(t, router, http.MethodPost, "/api/v1/auth/refresh", domain.RefreshRequest{
		RefreshToken: loginRes.Tokens.RefreshToken,
	}, "")
	if replayRec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 on replayed refresh token, got %d", replayRec.Code)
	}
	afterReplayRec := doJSON(t, router, http.MethodPost, "/api/v1/auth/refresh", domain.RefreshRequest{
		RefreshToken: refreshRes.Tokens.RefreshToken,
	}, "")
	if afterReplayRec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 on rotated token after reuse detection, got %d", afterReplayRec.Code)
	}

	// 6. Logout via cookie revokes the register refresh token
	var refreshCookie *http.Cookie
	for _, c := range regRec.Result().Cookies() {
		if c.Name == "refresh_token" {
			refreshCookie = c
		}
	}
	if refreshCookie == nil {
		t.Fatal("expected refresh_token cookie from register")
	}

	logoutRec := doJSON(t, router, http.MethodPost, "/api/v1/auth/logout", nil, "", refreshCookie)
	if logoutRec.Code != http.StatusOK {
		t.Fatalf("expected 200 on logout, got %d: %s", logoutRec.Code, logoutRec.Body.String())
	}

	afterLogoutRefresh := doJSON(t, router, http.MethodPost, "/api/v1/auth/refresh", domain.RefreshRequest{
		RefreshToken: regRes.Tokens.RefreshToken,
	}, "")
	if afterLogoutRefresh.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 refreshing logged-out token, got %d", afterLogoutRefresh.Code)
	}
}

func TestForgotResetAndChangePasswordFlow(t *testing.T) {
	router, notifier := setupTestServer()

	regRec := doJSON(t, router, http.MethodPost, "/api/v1/auth/register", domain.RegisterRequest{
		CompanyName: "Ops Corp",
		FirstName:   "Sara",
		LastName:    "Tadesse",
		Email:       "sara@opscorp.com",
		Password:    "InitialPass123!",
	}, "")
	if regRec.Code != http.StatusCreated {
		t.Fatalf("expected 201, got %d: %s", regRec.Code, regRec.Body.String())
	}
	regRes := decodeBody[domain.AuthResponse](t, regRec)

	// Unknown email still returns 200 without generating a reset notification
	unknownForgot := doJSON(t, router, http.MethodPost, "/api/v1/auth/forgot-password", domain.ForgotPasswordRequest{
		Email: "nobody@opscorp.com",
	}, "")
	if unknownForgot.Code != http.StatusOK {
		t.Fatalf("expected 200 on unknown forgot-password, got %d", unknownForgot.Code)
	}
	if len(notifier.sent) != 0 {
		t.Fatalf("expected 0 sent reset tokens, got %d", len(notifier.sent))
	}

	// Known email generates reset token
	forgotRec := doJSON(t, router, http.MethodPost, "/api/v1/auth/forgot-password", domain.ForgotPasswordRequest{
		Email: "sara@opscorp.com",
	}, "")
	if forgotRec.Code != http.StatusOK {
		t.Fatalf("expected 200 on forgot-password, got %d", forgotRec.Code)
	}
	if len(notifier.sent) != 1 {
		t.Fatalf("expected 1 sent reset token, got %d", len(notifier.sent))
	}
	resetToken := notifier.sent[0].Token

	// Reset password
	resetRec := doJSON(t, router, http.MethodPost, "/api/v1/auth/reset-password", domain.ResetPasswordRequest{
		Token:       resetToken,
		NewPassword: "ResetPass456!",
	}, "")
	if resetRec.Code != http.StatusOK {
		t.Fatalf("expected 200 on reset-password, got %d: %s", resetRec.Code, resetRec.Body.String())
	}

	// Reusing reset token fails
	reuseReset := doJSON(t, router, http.MethodPost, "/api/v1/auth/reset-password", domain.ResetPasswordRequest{
		Token:       resetToken,
		NewPassword: "AnotherPass789!",
	}, "")
	if reuseReset.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 reusing reset token, got %d", reuseReset.Code)
	}

	// Prior refresh token was revoked on password reset
	oldRefresh := doJSON(t, router, http.MethodPost, "/api/v1/auth/refresh", domain.RefreshRequest{
		RefreshToken: regRes.Tokens.RefreshToken,
	}, "")
	if oldRefresh.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for refresh token after password reset, got %d", oldRefresh.Code)
	}

	// Login with reset password works
	loginRec := doJSON(t, router, http.MethodPost, "/api/v1/auth/login", domain.LoginRequest{
		Email:    "sara@opscorp.com",
		Password: "ResetPass456!",
	}, "")
	if loginRec.Code != http.StatusOK {
		t.Fatalf("expected 200 logging in with reset password, got %d", loginRec.Code)
	}
	loginRes := decodeBody[domain.AuthResponse](t, loginRec)

	// Change password: wrong current password rejected
	badChange := doJSON(t, router, http.MethodPost, "/api/v1/auth/change-password", domain.ChangePasswordRequest{
		CurrentPassword: "WrongCurrentPass",
		NewPassword:     "FinalPass789!",
	}, loginRes.Tokens.AccessToken)
	if badChange.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 on wrong current password, got %d", badChange.Code)
	}

	// Change password: same password rejected
	sameChange := doJSON(t, router, http.MethodPost, "/api/v1/auth/change-password", domain.ChangePasswordRequest{
		CurrentPassword: "ResetPass456!",
		NewPassword:     "ResetPass456!",
	}, loginRes.Tokens.AccessToken)
	if sameChange.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 on same password, got %d", sameChange.Code)
	}

	// Change password: valid
	changeRec := doJSON(t, router, http.MethodPost, "/api/v1/auth/change-password", domain.ChangePasswordRequest{
		CurrentPassword: "ResetPass456!",
		NewPassword:     "FinalPass789!",
	}, loginRes.Tokens.AccessToken)
	if changeRec.Code != http.StatusOK {
		t.Fatalf("expected 200 on change-password, got %d: %s", changeRec.Code, changeRec.Body.String())
	}

	// Login with final password succeeds
	finalLogin := doJSON(t, router, http.MethodPost, "/api/v1/auth/login", domain.LoginRequest{
		Email:    "sara@opscorp.com",
		Password: "FinalPass789!",
	}, "")
	if finalLogin.Code != http.StatusOK {
		t.Fatalf("expected 200 logging in with final password, got %d", finalLogin.Code)
	}
}
