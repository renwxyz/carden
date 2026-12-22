package analytics

import "errors"

var (
	ErrCardNotFound = errors.New("card not found")
	ErrInvalidRange = errors.New("range must be one of: 7d, 30d, 90d")
)
