package card

import "errors"

var (
	ErrCardNotFound         = errors.New("card not found")
	ErrSlugTaken            = errors.New("slug is already taken")
	ErrQuotaExceeded        = errors.New("card quota exceeded for your current plan")
	ErrTierRequired         = errors.New("this feature requires an active Premium plan")
	ErrThemePresetNotFound  = errors.New("theme preset not found or inactive")
	ErrInvalidLinkedCard    = errors.New("linked_card_id must reference a business card owned by you")
	ErrCardSuspended        = errors.New("card has been suspended by moderation and cannot be published")
	ErrMultiplePrimaryLinks = errors.New("at most one featured link may be marked as primary")
	ErrDuplicateSocial      = errors.New("duplicate social platform on the same card")
	ErrInvalidCardData      = errors.New("invalid card_data payload")
	ErrInvalidThemeOverride = errors.New("invalid theme_overrides payload")
)

// FieldValidationError carries detailed per-field validation messages (mapped to HTTP 422).
type FieldValidationError struct {
	Details map[string]string
}

func (e *FieldValidationError) Error() string {
	return "validation failed"
}
