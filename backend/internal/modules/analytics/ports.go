package analytics

import (
	"context"

	"github.com/google/uuid"
)

// CardPort is a narrow consumer-defined port implemented by the card module.
type CardPort interface {
	GetPublicCardIDBySlug(ctx context.Context, slug string) (uuid.UUID, error)
	IsCardOwnedByUser(ctx context.Context, cardID, userID uuid.UUID) (bool, error)
}

// UserCounts holds aggregate user counts supplied by the user module.
type UserCounts struct {
	Total     int64
	Active    int64
	Suspended int64
	Free      int64
	Premium   int64
}

// CardCounts holds aggregate card counts supplied by the card module.
type CardCounts struct {
	Total     int64
	Personal  int64
	Business  int64
	Published int64
}

// PlatformStatsPort aggregates cross-module overview metrics without breaking Single-Writer boundaries.
type PlatformStatsPort interface {
	GetUserCounts(ctx context.Context) (UserCounts, error)
	GetCardCounts(ctx context.Context) (CardCounts, error)
	GetTotalPaidRevenueIDR(ctx context.Context) (int64, error)
}
