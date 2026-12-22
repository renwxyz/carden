package theme

import (
	"encoding/json"

	"github.com/google/uuid"
)

// CreatePresetRequest validates POST /api/v1/admin/themes/presets.
type CreatePresetRequest struct {
	PackID        uuid.UUID       `json:"pack_id" validate:"required"`
	Slug          string          `json:"slug" validate:"required,slug"`
	Name          string          `json:"name" validate:"required,min=2,max=100"`
	TierLabel     string          `json:"tier_label" validate:"max=80"`
	FontDisplay   string          `json:"font_display" validate:"required,max=60"`
	FontBody      string          `json:"font_body" validate:"required,max=60"`
	FontMeta      string          `json:"font_meta" validate:"required,max=60"`
	IconSet       string          `json:"icon_set" validate:"required,oneof=geo strawberry matcha lavender"`
	CardRadiusPx  int             `json:"card_radius_px" validate:"gte=0,lte=40"`
	InnerRadiusPx int             `json:"inner_radius_px" validate:"gte=0,lte=32"`
	Tokens        json.RawMessage `json:"tokens" validate:"required"`
	SortOrder     int             `json:"sort_order"`
	IsActive      *bool           `json:"is_active"`
}

// UpdatePresetRequest validates PATCH /api/v1/admin/themes/presets/{id}.
type UpdatePresetRequest struct {
	PackID        *uuid.UUID       `json:"pack_id"`
	Slug          *string          `json:"slug" validate:"omitempty,slug"`
	Name          *string          `json:"name" validate:"omitempty,min=2,max=100"`
	TierLabel     *string          `json:"tier_label" validate:"omitempty,max=80"`
	FontDisplay   *string          `json:"font_display" validate:"omitempty,max=60"`
	FontBody      *string          `json:"font_body" validate:"omitempty,max=60"`
	FontMeta      *string          `json:"font_meta" validate:"omitempty,max=60"`
	IconSet       *string          `json:"icon_set" validate:"omitempty,oneof=geo strawberry matcha lavender"`
	CardRadiusPx  *int             `json:"card_radius_px" validate:"omitempty,gte=0,lte=40"`
	InnerRadiusPx *int             `json:"inner_radius_px" validate:"omitempty,gte=0,lte=32"`
	Tokens        *json.RawMessage `json:"tokens"`
	SortOrder     *int             `json:"sort_order"`
	IsActive      *bool            `json:"is_active"`
}
