package auth

import (
	"context"

	"github.com/google/uuid"
)

// UserStore is a narrow consumer-defined port implemented in cmd/api/main.go
// wrapping the user module service.
type UserStore interface {
	CreateAccount(ctx context.Context, email, passwordHash, fullName string) (*UserAccount, error)
	GetByEmail(ctx context.Context, email string) (*UserAccount, error)
	GetByID(ctx context.Context, id uuid.UUID) (*UserAccount, error)
	SetPasswordHash(ctx context.Context, id uuid.UUID, passwordHash string) error
}
