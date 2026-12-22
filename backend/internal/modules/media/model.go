package media

import (
	"time"

	"github.com/google/uuid"
)

const (
	PurposeAvatar    = "avatar"
	PurposeBrandLogo = "brand_logo"
	PurposeCover     = "cover"

	MaxUploadBytes int64 = 2 << 20 // 2 MiB
)

// Asset represents a row in `media_assets`.
type Asset struct {
	ID         uuid.UUID  `json:"id"`
	UserID     uuid.UUID  `json:"user_id"`
	CardID     *uuid.UUID `json:"card_id"`
	Purpose    string     `json:"purpose"`
	StorageKey string     `json:"-"`
	PublicURL  string     `json:"public_url"`
	MimeType   string     `json:"mime_type"`
	SizeBytes  int64      `json:"size_bytes"`
	CreatedAt  time.Time  `json:"created_at"`
}
