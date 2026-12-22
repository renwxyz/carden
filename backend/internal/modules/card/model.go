package card

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"
)

const (
	CardTypePersonal = "personal"
	CardTypeBusiness = "business"

	LayoutBalancedBanner = "balanced-banner"
	LayoutLeftRailSplit  = "left-rail-split"

	ModerationActive    = "active"
	ModerationFlagged   = "flagged"
	ModerationSuspended = "suspended"

	MaxFeaturedLinks = 3
	MaxSocialLinks   = 5
)

// Card represents a row in the `cards` table along with hydrated relations.
type Card struct {
	ID               uuid.UUID       `json:"id"`
	UserID           uuid.UUID       `json:"user_id"`
	ThemePresetID    uuid.UUID       `json:"theme_preset_id"`
	LinkedCardID     *uuid.UUID      `json:"linked_card_id"`
	CardType         string          `json:"card_type"`
	LayoutPreset     string          `json:"layout_preset"`
	Slug             string          `json:"slug"`
	IsPublished      bool            `json:"is_published"`
	ModerationStatus string          `json:"moderation_status"`
	ModerationNote   *string         `json:"moderation_note"`
	CardData         json.RawMessage `json:"card_data"`
	ThemeOverrides   json.RawMessage `json:"theme_overrides"`
	ThemePreset      *ThemeInfo      `json:"theme_preset,omitempty"`
	Links            []CardLink      `json:"links"`
	Socials          []CardSocial    `json:"socials"`
	LinkedCard       *LinkedSummary  `json:"linked_card,omitempty"`
	CreatedAt        time.Time       `json:"created_at"`
	UpdatedAt        time.Time       `json:"updated_at"`
}

// CardLink represents a row in `card_links`.
type CardLink struct {
	ID        uuid.UUID `json:"id"`
	CardID    uuid.UUID `json:"card_id"`
	Kind      string    `json:"kind"`
	Title     string    `json:"title"`
	Subtitle  string    `json:"subtitle,omitempty"`
	URL       string    `json:"url"`
	IsPrimary bool      `json:"is_primary"`
	SortOrder int       `json:"sort_order"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

// CardSocial represents a row in `card_socials`.
type CardSocial struct {
	ID          uuid.UUID `json:"id"`
	CardID      uuid.UUID `json:"card_id"`
	Platform    string    `json:"platform"`
	HandleOrURL string    `json:"handle_or_url"`
	SortOrder   int       `json:"sort_order"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

// LinkedSummary is the minimal linked business card metadata returned on Personal cards.
type LinkedSummary struct {
	ID          uuid.UUID `json:"id,omitempty"`
	Slug        string    `json:"slug"`
	CardType    string    `json:"card_type"`
	DisplayName string    `json:"display_name"`
	Company     string    `json:"company,omitempty"`
}

// PublicCardView matches PublicCardEnvelope in docs/openapi.yaml (never leaks owner metadata).
type PublicCardView struct {
	ID             uuid.UUID       `json:"id"`
	CardType       string          `json:"card_type"`
	LayoutPreset   string          `json:"layout_preset"`
	Slug           string          `json:"slug"`
	CardData       json.RawMessage `json:"card_data"`
	ThemeOverrides json.RawMessage `json:"theme_overrides"`
	ThemePreset    *ThemeInfo      `json:"theme_preset,omitempty"`
	Links          []CardLink      `json:"links"`
	Socials        []CardSocial    `json:"socials"`
	LinkedCard     *LinkedSummary  `json:"linked_card"`
}

// PersonalCardData defines the locked v1.1 content contract for Personal cards.
type PersonalCardData struct {
	AvatarURL   string   `json:"avatar_url,omitempty"`
	DisplayName string   `json:"display_name,omitempty"`
	Handle      string   `json:"handle,omitempty"`
	Headline    string   `json:"headline,omitempty"`
	Affiliation string   `json:"affiliation,omitempty"`
	Status      string   `json:"status,omitempty"`
	Tags        []string `json:"tags,omitempty"`
	Bio         string   `json:"bio,omitempty"`
}

// DirectChannel defines a quick contact channel on Business cards (TEL, MAIL, WEB, WA).
type DirectChannel struct {
	Kind  string `json:"kind"`
	Label string `json:"label"`
	Value string `json:"value"`
	Href  string `json:"href"`
}

// BusinessCardData defines the locked v1.1 content contract for Business cards.
type BusinessCardData struct {
	AvatarURL      string          `json:"avatar_url,omitempty"`
	Monogram       string          `json:"monogram,omitempty"`
	DisplayName    string          `json:"display_name,omitempty"`
	Headline       string          `json:"headline,omitempty"`
	Company        string          `json:"company,omitempty"`
	MetaFooter     string          `json:"meta_footer,omitempty"`
	DirectChannels []DirectChannel `json:"direct_channels,omitempty"`
}

// ThemeOverrides defines the allowlisted Premium visual overrides validated against WCAG 2.2.
type ThemeOverrides struct {
	Accent    *string `json:"accent,omitempty"`
	CTABg     *string `json:"cta_bg,omitempty"`
	CTAInk    *string `json:"cta_ink,omitempty"`
	ChipBg    *string `json:"chip_bg,omitempty"`
	ShowCharm *bool   `json:"show_charm,omitempty"`
}

// AdminListFilter filters GET /api/v1/admin/cards.
type AdminListFilter struct {
	Query            string
	CardType         string
	ModerationStatus string
	IsPublished      *bool
	Limit            int
	Offset           int
}

// PlatformStats aggregates card counts owned by the card module.
type PlatformStats struct {
	TotalCards     int64
	PersonalCards  int64
	BusinessCards  int64
	PublishedCards int64
}
