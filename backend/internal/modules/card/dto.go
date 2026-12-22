package card

import (
	"encoding/json"

	"github.com/google/uuid"
)

// CreateCardRequest validates POST /api/v1/cards.
type CreateCardRequest struct {
	CardType       string          `json:"card_type" validate:"required,oneof=personal business"`
	Slug           string          `json:"slug" validate:"required,slug"`
	ThemePresetID  uuid.UUID       `json:"theme_preset_id" validate:"required"`
	LinkedCardID   *uuid.UUID      `json:"linked_card_id"`
	CardData       json.RawMessage `json:"card_data"`
	ThemeOverrides json.RawMessage `json:"theme_overrides"`
}

// UpdateCardRequest validates PATCH /api/v1/cards/{id}.
type UpdateCardRequest struct {
	Slug              *string          `json:"slug" validate:"omitempty,slug"`
	ThemePresetID     *uuid.UUID       `json:"theme_preset_id"`
	LinkedCardID      *uuid.UUID       `json:"linked_card_id"`
	HasLinkedCardID   bool             `json:"-"`
	CardData          *json.RawMessage `json:"card_data"`
	ThemeOverrides    *json.RawMessage `json:"theme_overrides"`
}

// PublishCardRequest validates PATCH /api/v1/cards/{id}/publish.
type PublishCardRequest struct {
	IsPublished bool `json:"is_published"`
}

// CardLinkInput validates an item in PUT /api/v1/cards/{id}/links.
type CardLinkInput struct {
	Kind      string `json:"kind" validate:"omitempty,oneof=portfolio calendar book download custom"`
	Title     string `json:"title" validate:"required,min=1,max=100"`
	Subtitle  string `json:"subtitle" validate:"max=140"`
	URL       string `json:"url" validate:"required,safeurl"`
	IsPrimary bool   `json:"is_primary"`
	SortOrder int    `json:"sort_order"`
}

// ReplaceLinksRequest validates PUT /api/v1/cards/{id}/links.
type ReplaceLinksRequest struct {
	Links []CardLinkInput `json:"links" validate:"required,max=3,dive"`
}

// CardSocialInput validates an item in PUT /api/v1/cards/{id}/socials.
type CardSocialInput struct {
	Platform    string `json:"platform" validate:"required,oneof=instagram tiktok linkedin youtube email x github whatsapp"`
	HandleOrURL string `json:"handle_or_url" validate:"required,min=1,max=255"`
	SortOrder   int    `json:"sort_order"`
}

// ReplaceSocialsRequest validates PUT /api/v1/cards/{id}/socials.
type ReplaceSocialsRequest struct {
	Socials []CardSocialInput `json:"socials" validate:"required,max=5,dive"`
}

// AdminModerationRequest validates PATCH /api/v1/admin/cards/{id}/moderation.
type AdminModerationRequest struct {
	ModerationStatus string  `json:"moderation_status" validate:"required,oneof=active flagged suspended"`
	ModerationNote   *string `json:"moderation_note" validate:"omitempty,max=500"`
}

// CardQuotaMeta matches CardQuotaMeta in docs/openapi.yaml.
type CardQuotaMeta struct {
	PlanCode          string `json:"plan_code"`
	PlanTier          string `json:"plan_tier"`
	UsedPersonalCards int    `json:"used_personal_cards"`
	MaxPersonalCards  int    `json:"max_personal_cards"`
	UsedBusinessCards int    `json:"used_business_cards"`
	MaxBusinessCards  int    `json:"max_business_cards"`
}

// SlugAvailabilityResponse is returned by GET /api/v1/cards/slug-availability.
type SlugAvailabilityResponse struct {
	Slug      string `json:"slug"`
	Available bool   `json:"available"`
	Reason    string `json:"reason,omitempty"`
}
