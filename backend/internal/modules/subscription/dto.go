package subscription

import "github.com/google/uuid"

// CheckoutRequest validates POST /api/v1/subscriptions/checkout.
type CheckoutRequest struct {
	PlanID        uuid.UUID `json:"plan_id" validate:"required"`
	PaymentMethod string    `json:"payment_method" validate:"omitempty,max=50"`
}

// UserOverviewResponse matches UserSubscriptionOverview in docs/openapi.yaml.
type UserOverviewResponse struct {
	ActiveSubscription *Subscription `json:"active_subscription"`
	Entitlement        Entitlement   `json:"entitlement"`
	RecentTransactions []Transaction `json:"recent_transactions"`
}

// CreatePlanRequest validates POST /api/v1/admin/plans.
type CreatePlanRequest struct {
	Code                string   `json:"code" validate:"required,min=2,max=50"`
	Name                string   `json:"name" validate:"required,min=2,max=100"`
	Description         string   `json:"description" validate:"max=500"`
	Tier                string   `json:"tier" validate:"required,oneof=free premium"`
	PriceIDR            int64    `json:"price_idr" validate:"gte=0"`
	DurationDays        int      `json:"duration_days" validate:"gte=0"`
	MaxPersonalCards    int      `json:"max_personal_cards" validate:"gte=0,lte=100"`
	MaxBusinessCards    int      `json:"max_business_cards" validate:"gte=0,lte=100"`
	AllowPastelPack     bool     `json:"allow_pastel_pack"`
	AllowThemeOverrides bool     `json:"allow_theme_overrides"`
	Features            []string `json:"features"`
	SortOrder           int      `json:"sort_order"`
	IsFeatured          bool     `json:"is_featured"`
	IsActive            *bool    `json:"is_active"`
}

// UpdatePlanRequest validates PATCH /api/v1/admin/plans/{id}.
type UpdatePlanRequest struct {
	Name                *string  `json:"name" validate:"omitempty,min=2,max=100"`
	Description         *string  `json:"description" validate:"omitempty,max=500"`
	PriceIDR            *int64   `json:"price_idr" validate:"omitempty,gte=0"`
	DurationDays        *int     `json:"duration_days" validate:"omitempty,gte=0"`
	MaxPersonalCards    *int     `json:"max_personal_cards" validate:"omitempty,gte=0,lte=100"`
	MaxBusinessCards    *int     `json:"max_business_cards" validate:"omitempty,gte=0,lte=100"`
	AllowPastelPack     *bool    `json:"allow_pastel_pack"`
	AllowThemeOverrides *bool    `json:"allow_theme_overrides"`
	Features            []string `json:"features"`
	HasFeatures         bool     `json:"-"`
	SortOrder           *int     `json:"sort_order"`
	IsFeatured          *bool    `json:"is_featured"`
	IsActive            *bool    `json:"is_active"`
}
