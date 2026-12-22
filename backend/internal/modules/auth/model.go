package auth

import (
	"time"

	"github.com/google/uuid"
)

const (
	passwordResetTTL = 30 * time.Minute
)

// UserAccount is auth's view of a tenant account provided through UserStore port.
type UserAccount struct {
	ID           uuid.UUID `json:"id"`
	Email        string    `json:"email"`
	PasswordHash string    `json:"-"`
	FullName     string    `json:"full_name"`
	Role         string    `json:"role"`
	PlanTier     string    `json:"plan_tier"`
	Status       string    `json:"status"`
	CreatedAt    time.Time `json:"created_at"`
	UpdatedAt    time.Time `json:"updated_at"`
}

// RefreshTokenRecord represents a persisted row in `refresh_tokens`.
type RefreshTokenRecord struct {
	ID        uuid.UUID
	UserID    uuid.UUID
	TokenHash string
	UserAgent string
	IPAddress string
	ExpiresAt time.Time
	RevokedAt *time.Time
	CreatedAt time.Time
}

// PasswordResetRecord represents a persisted row in `password_reset_tokens`.
type PasswordResetRecord struct {
	ID        uuid.UUID
	UserID    uuid.UUID
	TokenHash string
	ExpiresAt time.Time
	UsedAt    *time.Time
	CreatedAt time.Time
}

// ClientMeta captures request origin metadata for session auditing.
type ClientMeta struct {
	UserAgent string
	IPAddress string
}
