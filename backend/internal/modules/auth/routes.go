package auth

import (
	"github.com/go-chi/chi/v5"

	"github.com/renwxyz/carden-api/internal/middleware"
)

// RegisterPublicRoutes mounts public authentication endpoints under /api/v1
// with a dedicated stricter rate limiter to defend against brute-force attacks.
func (h *Handler) RegisterPublicRoutes(r chi.Router) {
	authLimiter := middleware.NewRateLimiter(20, 10)

	r.Route("/auth", func(r chi.Router) {
		r.Use(authLimiter.Handler)
		r.Post("/register", h.Register)
		r.Post("/login", h.Login)
		r.Post("/refresh", h.Refresh)
		r.Post("/logout", h.Logout)
		r.Post("/forgot-password", h.ForgotPassword)
		r.Post("/reset-password", h.ResetPassword)
	})
}
