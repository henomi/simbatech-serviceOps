package service

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/henomi/simbatech-serviceOps.git/internal/domain"
	"github.com/henomi/simbatech-serviceOps.git/internal/repository"
	"golang.org/x/crypto/bcrypt"
)

type UserService struct {
	repo repository.AuthRepository
	now  func() time.Time
}

func NewUserService(repo repository.AuthRepository) *UserService {
	return &UserService{repo: repo, now: time.Now}
}

func (s *UserService) CreateUser(ctx context.Context, actor AccessClaims, req domain.CreateUserRequest) (domain.User, error) {
	companyID, err := s.resolveManageCompany(actor, req.CompanyID)
	if err != nil {
		return domain.User{}, err
	}
	fields := make(map[string]string)
	firstName := strings.TrimSpace(req.FirstName)
	lastName := strings.TrimSpace(req.LastName)
	if firstName == "" {
		fields["first_name"] = "first_name is required"
	}
	if lastName == "" {
		fields["last_name"] = "last_name is required"
	}
	email, err := normalizeAndValidateEmail(req.Email)
	if err != nil {
		fields["email"] = "valid email is required"
	}
	role := strings.ToLower(strings.TrimSpace(req.Role))
	if role == "" {
		role = domain.RoleMember
	} else if !isValidUserRole(role) {
		fields["role"] = "role must be admin, manager, technician, or member"
	}
	passwordMessage := validatePassword(req.Password)
	if passwordMessage != "" {
		fields["password"] = passwordMessage
	}
	if len(fields) > 0 {
		return domain.User{}, &domain.ValidationError{Message: "invalid user input", Fields: fields}
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		return domain.User{}, err
	}
	now := s.now().UTC()
	isActive := true
	if req.IsActive != nil {
		isActive = *req.IsActive
	}
	user := domain.User{
		ID: uuid.New(), CompanyID: companyID, Email: email, PasswordHash: string(hash),
		FirstName: firstName, LastName: lastName, Role: role, IsActive: isActive,
		CreatedAt: now, UpdatedAt: now,
	}
	if err := s.repo.CreateUser(ctx, user); err != nil {
		return domain.User{}, err
	}
	return user, nil
}

func (s *UserService) ListUsers(ctx context.Context, actor AccessClaims, filter domain.UserFilter) (domain.UserListResponse, error) {
	if actor.Role != domain.RoleSuperAdmin {
		if actor.Role != domain.RoleAdmin && actor.Role != domain.RoleManager {
			return domain.UserListResponse{}, domain.ErrForbidden
		}
		companyID := actor.CompanyID
		filter.CompanyID = &companyID
	}
	limit := filter.Limit
	if limit <= 0 {
		limit = 25
	} else if limit > 100 {
		limit = 100
	}
	offset := filter.Offset
	if offset < 0 {
		offset = 0
	}
	filter.Limit = limit
	filter.Offset = offset
	users, total, err := s.repo.ListUsers(ctx, filter)
	if err != nil {
		return domain.UserListResponse{}, err
	}
	return domain.UserListResponse{Users: users, Total: total}, nil
}

func (s *UserService) GetUser(ctx context.Context, actor AccessClaims, userID uuid.UUID) (domain.User, error) {
	user, err := s.repo.GetUserByID(ctx, userID)
	if err != nil {
		return domain.User{}, err
	}
	if !canManageOrReadUser(actor, user) {
		return domain.User{}, domain.ErrForbidden
	}
	return user, nil
}

func (s *UserService) UpdateUser(ctx context.Context, actor AccessClaims, userID uuid.UUID, req domain.UpdateUserRequest) (domain.User, error) {
	existing, err := s.repo.GetUserByID(ctx, userID)
	if err != nil {
		return domain.User{}, err
	}
	if actor.Role != domain.RoleSuperAdmin && (actor.Role != domain.RoleAdmin || actor.CompanyID != existing.CompanyID) {
		return domain.User{}, domain.ErrForbidden
	}
	fields := make(map[string]string)
	if req.FirstName != nil {
		existing.FirstName = strings.TrimSpace(*req.FirstName)
		if existing.FirstName == "" {
			fields["first_name"] = "first_name cannot be empty"
		}
	}
	if req.LastName != nil {
		existing.LastName = strings.TrimSpace(*req.LastName)
		if existing.LastName == "" {
			fields["last_name"] = "last_name cannot be empty"
		}
	}
	if req.Email != nil {
		email, emailErr := normalizeAndValidateEmail(*req.Email)
		if emailErr != nil {
			fields["email"] = "valid email is required"
		} else {
			existing.Email = email
		}
	}
	if req.Role != nil {
		role := strings.ToLower(strings.TrimSpace(*req.Role))
		if !isValidUserRole(role) {
			fields["role"] = "role must be admin, manager, technician, or member"
		} else {
			existing.Role = role
		}
	}
	if req.IsActive != nil {
		existing.IsActive = *req.IsActive
	}
	if len(fields) > 0 {
		return domain.User{}, &domain.ValidationError{Message: "invalid user update", Fields: fields}
	}
	existing.UpdatedAt = s.now().UTC()
	return s.repo.UpdateUser(ctx, existing)
}

func (s *UserService) DeactivateUser(ctx context.Context, actor AccessClaims, userID uuid.UUID) (domain.User, error) {
	existing, err := s.repo.GetUserByID(ctx, userID)
	if err != nil {
		return domain.User{}, err
	}
	if !canManageUser(actor, existing.CompanyID) {
		return domain.User{}, domain.ErrForbidden
	}
	user, err := s.repo.DeactivateUser(ctx, userID, s.now().UTC())
	if err == nil {
		_ = s.repo.RevokeAllUserRefreshTokens(ctx, userID, s.now().UTC())
	}
	return user, err
}

func (s *UserService) UpdateUserRole(ctx context.Context, actor AccessClaims, userID uuid.UUID, req domain.UpdateUserRoleRequest) (domain.User, error) {
	existing, err := s.repo.GetUserByID(ctx, userID)
	if err != nil {
		return domain.User{}, err
	}
	if !canManageUser(actor, existing.CompanyID) {
		return domain.User{}, domain.ErrForbidden
	}
	role := strings.ToLower(strings.TrimSpace(req.Role))
	if !isValidUserRole(role) {
		return domain.User{}, &domain.ValidationError{Message: "invalid user role", Fields: map[string]string{"role": "role must be admin, manager, technician, or member"}}
	}
	return s.repo.UpdateUserRole(ctx, userID, role, s.now().UTC())
}

func (s *UserService) UpdateUserStatus(ctx context.Context, actor AccessClaims, userID uuid.UUID, req domain.UpdateUserStatusRequest) (domain.User, error) {
	existing, err := s.repo.GetUserByID(ctx, userID)
	if err != nil {
		return domain.User{}, err
	}
	if !canManageUser(actor, existing.CompanyID) {
		return domain.User{}, domain.ErrForbidden
	}
	isActive := existing.IsActive
	status := strings.ToLower(strings.TrimSpace(req.Status))
	if status != "" {
		if status != "active" && status != "inactive" {
			return domain.User{}, &domain.ValidationError{Message: "invalid user status", Fields: map[string]string{"status": "status must be active or inactive"}}
		}
		isActive = status == "active"
	} else if req.IsActive != nil {
		isActive = *req.IsActive
	}
	user, err := s.repo.UpdateUserStatus(ctx, userID, isActive, s.now().UTC())
	if err == nil && !isActive {
		_ = s.repo.RevokeAllUserRefreshTokens(ctx, userID, s.now().UTC())
	}
	return user, err
}

func (s *UserService) InviteUser(ctx context.Context, actor AccessClaims, req domain.InviteUserRequest) (domain.User, error) {
	companyID, err := s.resolveManageCompany(actor, req.CompanyID)
	if err != nil {
		return domain.User{}, err
	}
	fields := make(map[string]string)
	firstName := strings.TrimSpace(req.FirstName)
	lastName := strings.TrimSpace(req.LastName)
	email, emailErr := normalizeAndValidateEmail(req.Email)
	if firstName == "" {
		fields["first_name"] = "first_name is required"
	}
	if lastName == "" {
		fields["last_name"] = "last_name is required"
	}
	if emailErr != nil {
		fields["email"] = "valid email is required"
	}
	role := strings.ToLower(strings.TrimSpace(req.Role))
	if role == "" {
		role = domain.RoleMember
	} else if !isValidUserRole(role) {
		fields["role"] = "role must be admin, manager, technician, or member"
	}
	if len(fields) > 0 {
		return domain.User{}, &domain.ValidationError{Message: "invalid invitation", Fields: fields}
	}
	random := make([]byte, 32)
	if _, err := rand.Read(random); err != nil {
		return domain.User{}, err
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(hex.EncodeToString(random)), bcrypt.DefaultCost)
	if err != nil {
		return domain.User{}, err
	}
	now := s.now().UTC()
	user := domain.User{
		ID: uuid.New(), CompanyID: companyID, Email: email, PasswordHash: string(hash),
		FirstName: firstName, LastName: lastName, Role: role, IsActive: false,
		CreatedAt: now, UpdatedAt: now,
	}
	if err := s.repo.CreateUser(ctx, user); err != nil {
		return domain.User{}, err
	}
	return user, nil
}

func (s *UserService) GetOwnProfile(ctx context.Context, actor AccessClaims) (domain.User, error) {
	return s.repo.GetUserByID(ctx, actor.UserID)
}

func (s *UserService) UpdateOwnProfile(ctx context.Context, actor AccessClaims, req domain.UpdateOwnProfileRequest) (domain.User, error) {
	user, err := s.repo.GetUserByID(ctx, actor.UserID)
	if err != nil {
		return domain.User{}, err
	}
	fields := make(map[string]string)
	if req.FirstName != nil {
		user.FirstName = strings.TrimSpace(*req.FirstName)
		if user.FirstName == "" {
			fields["first_name"] = "first_name cannot be empty"
		}
	}
	if req.LastName != nil {
		user.LastName = strings.TrimSpace(*req.LastName)
		if user.LastName == "" {
			fields["last_name"] = "last_name cannot be empty"
		}
	}
	if req.Email != nil {
		email, emailErr := normalizeAndValidateEmail(*req.Email)
		if emailErr != nil {
			fields["email"] = "valid email is required"
		} else {
			user.Email = email
		}
	}
	if len(fields) > 0 {
		return domain.User{}, &domain.ValidationError{Message: "invalid profile update", Fields: fields}
	}
	user.UpdatedAt = s.now().UTC()
	return s.repo.UpdateUser(ctx, user)
}

func (s *UserService) resolveManageCompany(actor AccessClaims, companyID string) (uuid.UUID, error) {
	if actor.Role != domain.RoleSuperAdmin {
		if actor.Role != domain.RoleAdmin {
			return uuid.Nil, domain.ErrForbidden
		}
		return actor.CompanyID, nil
	}
	if strings.TrimSpace(companyID) == "" {
		return actor.CompanyID, nil
	}
	id, err := uuid.Parse(companyID)
	if err != nil {
		return uuid.Nil, &domain.ValidationError{Message: "invalid company_id", Fields: map[string]string{"company_id": "company_id must be a valid UUID"}}
	}
	return id, nil
}

func canManageOrReadUser(actor AccessClaims, user domain.User) bool {
	if actor.Role == domain.RoleSuperAdmin {
		return true
	}
	if actor.CompanyID != user.CompanyID {
		return false
	}
	return actor.Role == domain.RoleAdmin || actor.Role == domain.RoleManager || actor.UserID == user.ID
}

func canManageUser(actor AccessClaims, companyID uuid.UUID) bool {
	return actor.Role == domain.RoleSuperAdmin || (actor.Role == domain.RoleAdmin && actor.CompanyID == companyID)
}

func isValidUserRole(role string) bool {
	switch role {
	case domain.RoleAdmin, domain.RoleManager, domain.RoleTechnician, domain.RoleMember:
		return true
	default:
		return false
	}
}
