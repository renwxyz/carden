package user

import (
	"context"

	"github.com/google/uuid"
)

// EntitlementReader is a narrow cross-module port implemented by the subscription module.
type EntitlementReader interface {
	GetUserEntitlement(ctx context.Context, userID uuid.UUID) (Entitlement, error)
}

// CardUsageReader is a narrow cross-module port implemented by the card module.
type CardUsageReader interface {
	CountUserCardsByType(ctx context.Context, userID uuid.UUID) (personal int, business int, err error)
}
