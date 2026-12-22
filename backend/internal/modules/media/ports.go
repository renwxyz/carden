package media

import (
	"context"

	"github.com/google/uuid"
)

// CardOwnershipChecker is a narrow cross-module port implemented by the card module.
type CardOwnershipChecker interface {
	IsCardOwnedByUser(ctx context.Context, cardID, userID uuid.UUID) (bool, error)
}
