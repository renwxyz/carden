package card

import (
	"context"
	"encoding/json"

	"github.com/google/uuid"
)

// ThemeInfo is card's view of a theme preset supplied by the theme module via port.
type ThemeInfo struct {
	ID            uuid.UUID       `json:"id"`
	PackID        uuid.UUID       `json:"pack_id"`
	PackSlug      string          `json:"pack_slug,omitempty"`
	TierRequired  string          `json:"tier_required,omitempty"`
	Slug          string          `json:"slug"`
	Name          string          `json:"name"`
	TierLabel     string          `json:"tier_label"`
	FontDisplay   string          `json:"font_display"`
	FontBody      string          `json:"font_body"`
	FontMeta      string          `json:"font_meta"`
	IconSet       string          `json:"icon_set"`
	CardRadiusPx  int             `json:"card_radius_px"`
	InnerRadiusPx int             `json:"inner_radius_px"`
	Tokens        json.RawMessage `json:"tokens"`
	SortOrder     int             `json:"sort_order"`
	IsActive      bool            `json:"is_active"`
}

// ThemeReader is a narrow consumer-defined port implemented by the theme module.
type ThemeReader interface {
	GetPresetByID(ctx context.Context, id uuid.UUID) (*ThemeInfo, error)
}

// Entitlement is card's view of dynamic user quotas & flags from subscription_plans.
type Entitlement struct {
	PlanCode            string
	PlanTier            string
	MaxPersonalCards    int
	MaxBusinessCards    int
	AllowPastelPack     bool
	AllowThemeOverrides bool
}

// EntitlementReader is a narrow consumer-defined port implemented by the subscription module.
type EntitlementReader interface {
	GetUserEntitlement(ctx context.Context, userID uuid.UUID) (Entitlement, error)
}
