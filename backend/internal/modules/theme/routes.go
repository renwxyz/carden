package theme

import "github.com/go-chi/chi/v5"

// RegisterPublicRoutes mounts public theme catalog endpoints under /api/v1.
func (h *Handler) RegisterPublicRoutes(r chi.Router) {
	r.Route("/themes", func(r chi.Router) {
		r.Get("/", h.ListPublic)
		r.Get("/{slug}", h.GetPublicBySlug)
	})
}

// RegisterAdminRoutes mounts admin theme preset management endpoints under /api/v1/admin.
func (h *Handler) RegisterAdminRoutes(r chi.Router) {
	r.Route("/themes", func(r chi.Router) {
		r.Get("/", h.AdminList)
		r.Post("/presets", h.AdminCreatePreset)
		r.Patch("/presets/{id}", h.AdminUpdatePreset)
	})
}
