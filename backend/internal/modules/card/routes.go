package card

import "github.com/go-chi/chi/v5"

// RegisterPublicRoutes mounts public viewer & vCard export endpoints under /api/v1.
func (h *Handler) RegisterPublicRoutes(r chi.Router) {
	r.Route("/public/cards", func(r chi.Router) {
		r.Get("/{slug}", h.GetPublicBySlug)
		r.Get("/{slug}/vcard", h.DownloadPublicVCard)
	})
}

// RegisterProtectedRoutes mounts authenticated Studio/Dashboard card endpoints under /api/v1.
func (h *Handler) RegisterProtectedRoutes(r chi.Router) {
	r.Route("/cards", func(r chi.Router) {
		r.Get("/", h.ListMine)
		r.Post("/", h.Create)
		r.Get("/slug-availability", h.CheckSlugAvailability)
		r.Get("/{id}", h.GetMine)
		r.Patch("/{id}", h.Update)
		r.Patch("/{id}/publish", h.Publish)
		r.Delete("/{id}", h.Delete)
		r.Put("/{id}/links", h.ReplaceLinks)
		r.Put("/{id}/socials", h.ReplaceSocials)
	})
}

// RegisterAdminRoutes mounts administrator card moderation endpoints under /api/v1/admin.
func (h *Handler) RegisterAdminRoutes(r chi.Router) {
	r.Route("/cards", func(r chi.Router) {
		r.Get("/", h.AdminListCards)
		r.Patch("/{id}/moderation", h.AdminModerateCard)
	})
}
