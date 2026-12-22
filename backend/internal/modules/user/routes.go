package user

import "github.com/go-chi/chi/v5"

// RegisterProtectedRoutes mounts authenticated user endpoints under /api/v1.
func (h *Handler) RegisterProtectedRoutes(r chi.Router) {
	r.Route("/users", func(r chi.Router) {
		r.Get("/me", h.GetMe)
		r.Patch("/me", h.UpdateMe)
		r.Patch("/me/password", h.ChangePassword)
	})
}

// RegisterAdminRoutes mounts administrator user moderation endpoints under /api/v1/admin.
func (h *Handler) RegisterAdminRoutes(r chi.Router) {
	r.Route("/users", func(r chi.Router) {
		r.Get("/", h.AdminListUsers)
		r.Get("/{id}", h.AdminGetUser)
		r.Patch("/{id}/status", h.AdminUpdateStatus)
	})
}
