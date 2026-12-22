package analytics

import (
	"encoding/json"

	"github.com/google/uuid"
)

// TrackEventRequest validates POST /api/v1/public/cards/{slug}/events.
type TrackEventRequest struct {
	EventType    string          `json:"event_type" validate:"required,oneof=view flip link_click social_click qr_scan vcf_download switch_card"`
	TargetID     *uuid.UUID      `json:"target_id"`
	ReferrerHost string          `json:"referrer_host" validate:"omitempty,max=255"`
	DeviceType   string          `json:"device_type" validate:"omitempty,oneof=mobile desktop tablet unknown"`
	Metadata     json.RawMessage `json:"metadata"`
}
