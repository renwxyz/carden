package analytics

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"
)

// Event represents a row in `card_events`.
type Event struct {
	ID           int64
	CardID       uuid.UUID
	EventType    string
	TargetID     *uuid.UUID
	ReferrerHost string
	DeviceType   string
	Metadata     json.RawMessage
	OccurredAt   time.Time
}

// DailyPoint holds per-day views & non-view interaction counts.
type DailyPoint struct {
	Date         string `json:"date"`
	Views        int64  `json:"views"`
	Interactions int64  `json:"interactions"`
}

// TargetStat ranks most-clicked card links or socials.
type TargetStat struct {
	TargetID  uuid.UUID `json:"target_id"`
	EventType string    `json:"event_type"`
	Clicks    int64     `json:"clicks"`
}

// ReferrerStat ranks top referring domains.
type ReferrerStat struct {
	Host  string `json:"host"`
	Count int64  `json:"count"`
}

// CardSummary matches CardAnalyticsSummary in docs/openapi.yaml.
type CardSummary struct {
	CardID       uuid.UUID        `json:"card_id"`
	Range        string           `json:"range"`
	Totals       map[string]int64 `json:"totals"`
	Daily        []DailyPoint     `json:"daily"`
	TopTargets   []TargetStat     `json:"top_targets"`
	Devices      map[string]int64 `json:"devices"`
	TopReferrers []ReferrerStat   `json:"top_referrers"`
}

// AdminOverview matches AdminOverview in docs/openapi.yaml (FR-AD-01).
type AdminOverview struct {
	TotalUsers      int64 `json:"total_users"`
	ActiveUsers     int64 `json:"active_users"`
	SuspendedUsers  int64 `json:"suspended_users"`
	FreeUsers       int64 `json:"free_users"`
	PremiumUsers    int64 `json:"premium_users"`
	TotalCards      int64 `json:"total_cards"`
	PersonalCards   int64 `json:"personal_cards"`
	BusinessCards   int64 `json:"business_cards"`
	PublishedCards  int64 `json:"published_cards"`
	EventsLast30d   int64 `json:"events_last_30d"`
	TotalRevenueIDR int64 `json:"total_revenue_idr"`
}
