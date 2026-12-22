package media

import (
	"github.com/go-chi/chi/v5"

	"github.com/renwxyz/carden-api/internal/middleware"
)

// RegisterProtectedRoutes mounts authenticated media upload & asset management endpoints under /api/v1.
func (h *Handler) RegisterProtectedRoutes(r chi.Router) {
	uploadLimiter := middleware.NewRateLimiter(30, 10)

	r.Route("/media", func(r chi.Router) {
		r.With(uploadLimiter.Handler).Post("/upload", h.Upload)
		r.Get("/", h.ListMine)
		r.Delete("/{id}", h.DeleteMine)
	})
}
