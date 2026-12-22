package media

import "errors"

var (
	ErrAssetNotFound    = errors.New("media asset not found")
	ErrInvalidPurpose   = errors.New("purpose must be one of: avatar, brand_logo, cover")
	ErrFileTooLarge     = errors.New("file exceeds maximum allowed size of 2 MB")
	ErrEmptyFile        = errors.New("uploaded file is empty")
	ErrUnsupportedMIME  = errors.New("only JPEG, PNG, and WebP images are allowed")
	ErrCardNotOwned     = errors.New("target card not found or not owned by user")
)
