package user

import (
	"context"
	"fmt"
	"strings"

	"github.com/google/uuid"

	"github.com/renwxyz/carden-api/internal/pkg/password"
)

// Service encapsulates all user domain business rules.
type Service struct {
	repo         Repository
	entitlements EntitlementReader
	cardUsage    CardUsageReader
}

func NewService(repo Repository, entitlements EntitlementReader, cardUsage CardUsageReader) *Service {
	return &Service{
		repo:         repo,
		entitlements: entitlements,
		cardUsage:    cardUsage,
	}
}

// SetEntitlementReader attaches the live subscription entitlement port during composition root wiring.
func (s *Service) SetEntitlementReader(reader EntitlementReader) {
	s.entitlements = reader
}

// SetCardUsageReader attaches the live card usage port during composition root wiring.
func (s *Service) SetCardUsageReader(reader CardUsageReader) {
	s.cardUsage = reader
}

// CreateAccount creates a standard active free-tier user (used by the auth module via port).
func (s *Service) CreateAccount(ctx context.Context, email, passwordHash, fullName string) (*User, error) {
	u := &User{
		Email:        normalizeEmail(email),
		PasswordHash: passwordHash,
		FullName:     strings.TrimSpace(fullName),
		Role:         RoleUser,
		PlanTier:     PlanFree,
		Status:       StatusActive,
	}
	return s.repo.Create(ctx, u)
}

func (s *Service) GetByID(ctx context.Context, id uuid.UUID) (*User, error) {
	return s.repo.GetByID(ctx, id)
}

func (s *Service) GetByEmail(ctx context.Context, email string) (*User, error) {
	return s.repo.GetByEmail(ctx, normalizeEmail(email))
}

func (s *Service) SetPasswordHash(ctx context.Context, id uuid.UUID, passwordHash string) error {
	return s.repo.UpdatePasswordHash(ctx, id, passwordHash)
}

func (s *Service) SetPlanTier(ctx context.Context, id uuid.UUID, planTier string) error {
	return s.repo.UpdatePlanTier(ctx, id, planTier)
}

// GetMe returns the authenticated user along with effective entitlement & card usage.
func (s *Service) GetMe(ctx context.Context, userID uuid.UUID) (*UserMeResponse, error) {
	u, err := s.repo.GetByID(ctx, userID)
	if err != nil {
		return nil, err
	}

	ent := defaultEntitlementForTier(u.PlanTier)
	if s.entitlements != nil {
		if resolved, err := s.entitlements.GetUserEntitlement(ctx, userID); err == nil {
			ent = resolved
		}
	}

	var usage CardUsage
	if s.cardUsage != nil {
		personal, business, err := s.cardUsage.CountUserCardsByType(ctx, userID)
		if err != nil {
			return nil, fmt.Errorf("count user cards: %w", err)
		}
		usage = CardUsage{
			PersonalCards: personal,
			BusinessCards: business,
		}
	}

	return &UserMeResponse{
		User:        *u,
		Entitlement: ent,
		Usage:       usage,
	}, nil
}

// UpdateProfile updates full_name and/or email for the authenticated user.
func (s *Service) UpdateProfile(ctx context.Context, userID uuid.UUID, req UpdateProfileRequest) (*User, error) {
	if req.FullName == nil && req.Email == nil {
		return nil, ErrEmptyUpdate
	}

	current, err := s.repo.GetByID(ctx, userID)
	if err != nil {
		return nil, err
	}

	newName := current.FullName
	if req.FullName != nil {
		newName = strings.TrimSpace(*req.FullName)
	}

	newEmail := current.Email
	if req.Email != nil {
		newEmail = normalizeEmail(*req.Email)
	}

	return s.repo.UpdateProfile(ctx, userID, newName, newEmail)
}

// ChangePassword verifies current_password and stores a new bcrypt hash.
func (s *Service) ChangePassword(ctx context.Context, userID uuid.UUID, req ChangePasswordRequest) error {
	u, err := s.repo.GetByID(ctx, userID)
	if err != nil {
		return err
	}

	if !password.Verify(u.PasswordHash, req.CurrentPassword) {
		return ErrInvalidCurrentPassword
	}

	hashed, err := password.Hash(req.NewPassword)
	if err != nil {
		return fmt.Errorf("hash new password: %w", err)
	}

	return s.repo.UpdatePasswordHash(ctx, userID, hashed)
}

// AdminListUsers returns paginated users for Admin moderation.
func (s *Service) AdminListUsers(ctx context.Context, filter AdminListFilter) ([]User, int64, error) {
	return s.repo.ListAdmin(ctx, filter)
}

// AdminUpdateStatus suspends or reactivates a target user account.
func (s *Service) AdminUpdateStatus(ctx context.Context, actorAdminID, targetUserID uuid.UUID, status string) (*User, error) {
	if actorAdminID == targetUserID && status == StatusSuspended {
		return nil, ErrCannotSuspendSelf
	}
	return s.repo.UpdateStatus(ctx, targetUserID, status)
}

// GetPlatformStats returns aggregated user counts for admin overview.
func (s *Service) GetPlatformStats(ctx context.Context) (PlatformStats, error) {
	return s.repo.GetPlatformStats(ctx)
}

func normalizeEmail(email string) string {
	return strings.ToLower(strings.TrimSpace(email))
}

func defaultEntitlementForTier(tier string) Entitlement {
	if tier == PlanPremium {
		return Entitlement{
			PlanCode:            "premium-monthly",
			PlanName:            "Premium",
			PlanTier:            PlanPremium,
			MaxPersonalCards:    2,
			MaxBusinessCards:    3,
			AllowPastelPack:     true,
			AllowThemeOverrides: true,
		}
	}
	return Entitlement{
		PlanCode:            "free",
		PlanName:            "Free",
		PlanTier:            PlanFree,
		MaxPersonalCards:    1,
		MaxBusinessCards:    2,
		AllowPastelPack:     false,
		AllowThemeOverrides: false,
	}
}
