package theme

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"
)

// ThemePack represents a collection of presets (e.g. default-pack, pastel-pack).
type ThemePack struct {
	ID           uuid.UUID     `json:"id"`
	Slug         string        `json:"slug"`
	Name         string        `json:"name"`
	TierRequired string        `json:"tier_required"`
	SortOrder    int           `json:"sort_order"`
	IsActive     bool          `json:"is_active"`
	Presets      []ThemePreset `json:"presets"`
	CreatedAt    time.Time     `json:"created_at"`
	UpdatedAt    time.Time     `json:"updated_at"`
}

// ThemePreset represents a single Cardén v1.1 theme configuration.
type ThemePreset struct {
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
	CreatedAt     time.Time       `json:"created_at"`
	UpdatedAt     time.Time       `json:"updated_at"`
}
