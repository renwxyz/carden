package main

import (
	"context"
	"errors"

	"github.com/google/uuid"

	"github.com/renwxyz/carden-api/internal/modules/analytics"
	"github.com/renwxyz/carden-api/internal/modules/auth"
	"github.com/renwxyz/carden-api/internal/modules/card"
	"github.com/renwxyz/carden-api/internal/modules/subscription"
	"github.com/renwxyz/carden-api/internal/modules/theme"
	"github.com/renwxyz/carden-api/internal/modules/user"
)

// authUserStoreAdapter bridges auth.UserStore port to user.Service without
// coupling auth directly to user's repository or SQL tables.
type authUserStoreAdapter struct {
	users *user.Service
}

func (a *authUserStoreAdapter) CreateAccount(ctx context.Context, email, passwordHash, fullName string) (*auth.UserAccount, error) {
	u, err := a.users.CreateAccount(ctx, email, passwordHash, fullName)
	if err != nil {
		if errors.Is(err, user.ErrEmailAlreadyUsed) {
			return nil, auth.ErrEmailTaken
		}
		return nil, err
	}
	return mapUserToAuthAccount(u), nil
}

func (a *authUserStoreAdapter) GetByEmail(ctx context.Context, email string) (*auth.UserAccount, error) {
	u, err := a.users.GetByEmail(ctx, email)
	if err != nil {
		if errors.Is(err, user.ErrUserNotFound) {
			return nil, auth.ErrAccountNotFound
		}
		return nil, err
	}
	return mapUserToAuthAccount(u), nil
}

func (a *authUserStoreAdapter) GetByID(ctx context.Context, id uuid.UUID) (*auth.UserAccount, error) {
	u, err := a.users.GetByID(ctx, id)
	if err != nil {
		if errors.Is(err, user.ErrUserNotFound) {
			return nil, auth.ErrAccountNotFound
		}
		return nil, err
	}
	return mapUserToAuthAccount(u), nil
}

func (a *authUserStoreAdapter) SetPasswordHash(ctx context.Context, id uuid.UUID, passwordHash string) error {
	if err := a.users.SetPasswordHash(ctx, id, passwordHash); err != nil {
		if errors.Is(err, user.ErrUserNotFound) {
			return auth.ErrAccountNotFound
		}
		return err
	}
	return nil
}

func mapUserToAuthAccount(u *user.User) *auth.UserAccount {
	return &auth.UserAccount{
		ID:           u.ID,
		Email:        u.Email,
		PasswordHash: u.PasswordHash,
		FullName:     u.FullName,
		Role:         u.Role,
		PlanTier:     u.PlanTier,
		Status:       u.Status,
		CreatedAt:    u.CreatedAt,
		UpdatedAt:    u.UpdatedAt,
	}
}

// subscriptionUserPortAdapter bridges subscription.UserPort to user.Service.
type subscriptionUserPortAdapter struct {
	users *user.Service
}

func (a *subscriptionUserPortAdapter) GetContact(ctx context.Context, userID uuid.UUID) (string, string, error) {
	u, err := a.users.GetByID(ctx, userID)
	if err != nil {
		return "", "", err
	}
	return u.Email, u.FullName, nil
}

func (a *subscriptionUserPortAdapter) SetPlanTier(ctx context.Context, userID uuid.UUID, planTier string) error {
	return a.users.SetPlanTier(ctx, userID, planTier)
}

// userEntitlementAdapter bridges user.EntitlementReader to subscription.Service.
type userEntitlementAdapter struct {
	subs *subscription.Service
}

func (a *userEntitlementAdapter) GetUserEntitlement(ctx context.Context, userID uuid.UUID) (user.Entitlement, error) {
	ent, err := a.subs.GetUserEntitlement(ctx, userID)
	if err != nil {
		return user.Entitlement{}, err
	}
	return user.Entitlement{
		PlanCode:            ent.PlanCode,
		PlanName:            ent.PlanName,
		PlanTier:            ent.PlanTier,
		MaxPersonalCards:    ent.MaxPersonalCards,
		MaxBusinessCards:    ent.MaxBusinessCards,
		AllowPastelPack:     ent.AllowPastelPack,
		AllowThemeOverrides: ent.AllowThemeOverrides,
	}, nil
}

// cardThemeReaderAdapter bridges card.ThemeReader to theme.Service.
type cardThemeReaderAdapter struct {
	themes *theme.Service
}

func (a *cardThemeReaderAdapter) GetPresetByID(ctx context.Context, id uuid.UUID) (*card.ThemeInfo, error) {
	p, err := a.themes.GetPresetByID(ctx, id)
	if err != nil {
		if errors.Is(err, theme.ErrPresetNotFound) {
			return nil, card.ErrThemePresetNotFound
		}
		return nil, err
	}
	return &card.ThemeInfo{
		ID:            p.ID,
		PackID:        p.PackID,
		PackSlug:      p.PackSlug,
		TierRequired:  p.TierRequired,
		Slug:          p.Slug,
		Name:          p.Name,
		TierLabel:     p.TierLabel,
		FontDisplay:   p.FontDisplay,
		FontBody:      p.FontBody,
		FontMeta:      p.FontMeta,
		IconSet:       p.IconSet,
		CardRadiusPx:  p.CardRadiusPx,
		InnerRadiusPx: p.InnerRadiusPx,
		Tokens:        p.Tokens,
		SortOrder:     p.SortOrder,
		IsActive:      p.IsActive,
	}, nil
}

// cardEntitlementAdapter bridges card.EntitlementReader to subscription.Service.
type cardEntitlementAdapter struct {
	subs *subscription.Service
}

func (a *cardEntitlementAdapter) GetUserEntitlement(ctx context.Context, userID uuid.UUID) (card.Entitlement, error) {
	ent, err := a.subs.GetUserEntitlement(ctx, userID)
	if err != nil {
		return card.Entitlement{}, err
	}
	return card.Entitlement{
		PlanCode:            ent.PlanCode,
		PlanTier:            ent.PlanTier,
		MaxPersonalCards:    ent.MaxPersonalCards,
		MaxBusinessCards:    ent.MaxBusinessCards,
		AllowPastelPack:     ent.AllowPastelPack,
		AllowThemeOverrides: ent.AllowThemeOverrides,
	}, nil
}

// userCardUsageAdapter bridges user.CardUsageReader to card.Service.
type userCardUsageAdapter struct {
	cards *card.Service
}

func (a *userCardUsageAdapter) CountUserCardsByType(ctx context.Context, userID uuid.UUID) (int, int, error) {
	return a.cards.CountUserCardsByType(ctx, userID)
}

// cardOwnershipAdapter bridges media.CardOwnershipChecker and analytics.CardPort to card.Service.
type cardLookupAdapter struct {
	cards *card.Service
}

func (a *cardLookupAdapter) GetPublicCardIDBySlug(ctx context.Context, slug string) (uuid.UUID, error) {
	id, err := a.cards.GetPublicCardIDBySlug(ctx, slug)
	if err != nil {
		if errors.Is(err, card.ErrCardNotFound) {
			return uuid.Nil, analytics.ErrCardNotFound
		}
		return uuid.Nil, err
	}
	return id, nil
}

func (a *cardLookupAdapter) IsCardOwnedByUser(ctx context.Context, cardID, userID uuid.UUID) (bool, error) {
	return a.cards.IsCardOwnedByUser(ctx, cardID, userID)
}

// platformStatsAdapter composes Single-Writer stats from user, card, and subscription
// for analytics.PlatformStatsPort (GET /api/v1/admin/overview).
type platformStatsAdapter struct {
	users *user.Service
	cards *card.Service
	subs  *subscription.Service
}

func (a *platformStatsAdapter) GetUserCounts(ctx context.Context) (analytics.UserCounts, error) {
	st, err := a.users.GetPlatformStats(ctx)
	if err != nil {
		return analytics.UserCounts{}, err
	}
	return analytics.UserCounts{
		Total:     st.TotalUsers,
		Active:    st.ActiveUsers,
		Suspended: st.SuspendedUsers,
		Free:      st.FreeUsers,
		Premium:   st.PremiumUsers,
	}, nil
}

func (a *platformStatsAdapter) GetCardCounts(ctx context.Context) (analytics.CardCounts, error) {
	st, err := a.cards.GetPlatformStats(ctx)
	if err != nil {
		return analytics.CardCounts{}, err
	}
	return analytics.CardCounts{
		Total:     st.TotalCards,
		Personal:  st.PersonalCards,
		Business:  st.BusinessCards,
		Published: st.PublishedCards,
	}, nil
}

func (a *platformStatsAdapter) GetTotalPaidRevenueIDR(ctx context.Context) (int64, error) {
	return a.subs.GetTotalPaidRevenueIDR(ctx)
}
