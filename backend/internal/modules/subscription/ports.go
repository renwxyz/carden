package subscription

import (
	"context"

	"github.com/google/uuid"
)

// UserPort is a narrow consumer-defined port implemented in cmd/api/main.go
// wrapping user.Service for checkout customer info and plan_tier synchronization.
type UserPort interface {
	GetContact(ctx context.Context, userID uuid.UUID) (email, fullName string, err error)
	SetPlanTier(ctx context.Context, userID uuid.UUID, planTier string) error
}
