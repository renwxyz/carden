package user

import (
	"time"

	"github.com/google/uuid"
)

const (
	RoleUser  = "user"
	RoleAdmin = "admin"

	PlanFree    = "free"
	PlanPremium = "premium"

	StatusActive    = "active"
	StatusSuspended = "suspended"
)

// User represents a tenant account stored in the `users` table.
type User struct {
	ID           uuid.UUID `json:"id"`
	Email        string    `json:"email"`
	PasswordHash string    `json:"-"`
	FullName     string    `json:"full_name"`
	Role         string    `json:"role"`
	PlanTier     string    `json:"plan_tier"`
	Status       string    `json:"status"`
	CreatedAt    time.Time `json:"created_at"`
	UpdatedAt    time.Time `json:"updated_at"`
}

// Entitlement describes effective card quotas and feature flags for a user.
type Entitlement struct {
	PlanCode            string `json:"plan_code"`
	PlanName            string `json:"plan_name"`
	PlanTier            string `json:"plan_tier"`
	MaxPersonalCards    int    `json:"max_personal_cards"`
	MaxBusinessCards    int    `json:"max_business_cards"`
	AllowPastelPack     bool   `json:"allow_pastel_pack"`
	AllowThemeOverrides bool   `json:"allow_theme_overrides"`
}

// CardUsage summarizes how many cards the user currently owns per type.
type CardUsage struct {
	PersonalCards int `json:"personal_cards"`
	BusinessCards int `json:"business_cards"`
}

// AdminListFilter holds search & pagination filters for Admin user management.
type AdminListFilter struct {
	Query    string
	Role     string
	PlanTier string
	Status   string
	Limit    int
	Offset   int
}

// PlatformStats aggregates user counts owned by the user module.
type PlatformStats struct {
	TotalUsers     int64
	ActiveUsers    int64
	SuspendedUsers int64
	FreeUsers      int64
	PremiumUsers   int64
}
