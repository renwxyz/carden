package user

// UserMeResponse matches UserMeEnvelope in docs/openapi.yaml.
type UserMeResponse struct {
	User        User        `json:"user"`
	Entitlement Entitlement `json:"entitlement"`
	Usage       CardUsage   `json:"usage"`
}

// UpdateProfileRequest validates PATCH /api/v1/users/me.
type UpdateProfileRequest struct {
	FullName *string `json:"full_name" validate:"omitempty,min=2,max=120"`
	Email    *string `json:"email" validate:"omitempty,email,max=255"`
}

// ChangePasswordRequest validates PATCH /api/v1/users/me/password.
type ChangePasswordRequest struct {
	CurrentPassword string `json:"current_password" validate:"required"`
	NewPassword     string `json:"new_password" validate:"required,min=8,max=72"`
}

// AdminUpdateStatusRequest validates PATCH /api/v1/admin/users/{id}/status.
type AdminUpdateStatusRequest struct {
	Status string `json:"status" validate:"required,oneof=active suspended"`
}
