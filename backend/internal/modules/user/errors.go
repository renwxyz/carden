package user

import "errors"

var (
	ErrUserNotFound           = errors.New("user not found")
	ErrEmailAlreadyUsed       = errors.New("email is already registered")
	ErrInvalidCurrentPassword = errors.New("current password is incorrect")
	ErrCannotSuspendSelf      = errors.New("administrators cannot suspend their own account")
	ErrEmptyUpdate            = errors.New("at least one field must be provided")
)
