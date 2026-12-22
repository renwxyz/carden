package theme

import "errors"

var (
	ErrPackNotFound      = errors.New("theme pack not found")
	ErrPresetNotFound    = errors.New("theme preset not found")
	ErrPresetSlugTaken   = errors.New("theme preset slug is already in use")
	ErrInvalidTokensJSON = errors.New("tokens must be a valid JSON object")
)
