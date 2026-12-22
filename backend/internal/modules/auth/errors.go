package auth

import "errors"

var (
	ErrEmailTaken          = errors.New("email is already registered")
	ErrAccountNotFound     = errors.New("account not found")
	ErrInvalidCredentials  = errors.New("invalid email or password")
	ErrAccountSuspended    = errors.New("account is suspended")
	ErrInvalidRefreshToken = errors.New("invalid or expired refresh token")
	ErrInvalidResetToken   = errors.New("invalid or expired password reset token")
	ErrTokenNotFound       = errors.New("token not found")
)
