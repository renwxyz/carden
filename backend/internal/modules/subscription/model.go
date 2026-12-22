package subscription

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"
)

const (
	TierFree    = "free"
	TierPremium = "premium"

	SubStatusActive   = "active"
	SubStatusPastDue  = "past_due"
	SubStatusExpired  = "expired"
	SubStatusCanceled = "canceled"

	TxStatusPending  = "pending"
	TxStatusPaid     = "paid"
	TxStatusFailed   = "failed"
	TxStatusExpired  = "expired"
	TxStatusRefunded = "refunded"
)

// Plan represents a customizable row in `subscription_plans` managed via Admin Dashboard.
type Plan struct {
	ID                  uuid.UUID `json:"id"`
	Code                string    `json:"code"`
	Name                string    `json:"name"`
	Description         string    `json:"description"`
	Tier                string    `json:"tier"`
	PriceIDR            int64     `json:"price_idr"`
	DurationDays        int       `json:"duration_days"`
	MaxPersonalCards    int       `json:"max_personal_cards"`
	MaxBusinessCards    int       `json:"max_business_cards"`
	AllowPastelPack     bool      `json:"allow_pastel_pack"`
	AllowThemeOverrides bool      `json:"allow_theme_overrides"`
	Features            []string  `json:"features"`
	SortOrder           int       `json:"sort_order"`
	IsFeatured          bool      `json:"is_featured"`
	IsActive            bool      `json:"is_active"`
	CreatedAt           time.Time `json:"created_at"`
	UpdatedAt           time.Time `json:"updated_at"`
}

// Subscription represents a user's active or historical subscription period.
type Subscription struct {
	ID                 uuid.UUID `json:"id"`
	UserID             uuid.UUID `json:"user_id"`
	PlanID             uuid.UUID `json:"plan_id"`
	PlanTier           string    `json:"plan_tier"`
	Status             string    `json:"status"`
	CurrentPeriodStart time.Time `json:"current_period_start"`
	CurrentPeriodEnd   time.Time `json:"current_period_end"`
	CreatedAt          time.Time `json:"created_at"`
	UpdatedAt          time.Time `json:"updated_at"`
}

// Transaction represents a checkout & payment gateway record with price/duration snapshots.
type Transaction struct {
	ID             uuid.UUID       `json:"id"`
	UserID         uuid.UUID       `json:"user_id"`
	PlanID         uuid.UUID       `json:"plan_id"`
	SubscriptionID *uuid.UUID      `json:"subscription_id"`
	OrderID        string          `json:"order_id"`
	Provider       string          `json:"provider"`
	ProviderRef    *string         `json:"provider_ref"`
	PaymentMethod  *string         `json:"payment_method"`
	PlanTier       string          `json:"plan_tier"`
	DurationDays   int             `json:"duration_days"`
	AmountIDR      int64           `json:"amount_idr"`
	Status         string          `json:"status"`
	CheckoutURL    *string         `json:"checkout_url"`
	SnapToken      *string         `json:"snap_token"`
	RawPayload     json.RawMessage `json:"-"`
	PaidAt         *time.Time      `json:"paid_at"`
	ExpiredAt      *time.Time      `json:"expired_at"`
	CreatedAt      time.Time       `json:"created_at"`
	UpdatedAt      time.Time       `json:"updated_at"`
}

// Entitlement describes effective dynamic quotas & feature flags resolved from subscription_plans.
type Entitlement struct {
	PlanCode            string `json:"plan_code"`
	PlanName            string `json:"plan_name"`
	PlanTier            string `json:"plan_tier"`
	MaxPersonalCards    int    `json:"max_personal_cards"`
	MaxBusinessCards    int    `json:"max_business_cards"`
	AllowPastelPack     bool   `json:"allow_pastel_pack"`
	AllowThemeOverrides bool   `json:"allow_theme_overrides"`
}

// AdminListSubscriptionsFilter filters GET /api/v1/admin/subscriptions.
type AdminListSubscriptionsFilter struct {
	Status   string
	PlanTier string
	Limit    int
	Offset   int
}

// AdminListTransactionsFilter filters GET /api/v1/admin/transactions.
type AdminListTransactionsFilter struct {
	Status   string
	Provider string
	Limit    int
	Offset   int
}
