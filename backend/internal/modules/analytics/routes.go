package analytics

import (
	"github.com/go-chi/chi/v5"

	"github.com/renwxyz/carden-api/internal/middleware"
)

// RegisterPublicRoutes mounts rate-limited public interaction tracking under /api/v1.
func (h *Handler) RegisterPublicRoutes(r chi.Router) {
	eventLimiter := middleware.NewRateLimiter(60, 20)
	r.With(eventLimiter.Handler).Post("/public/cards/{slug}/events", h.TrackEvent)
}

// RegisterProtectedRoutes mounts owner card analytics under /api/v1.
func (h *Handler) RegisterProtectedRoutes(r chi.Router) {
	r.Get("/cards/{id}/analytics", h.GetCardAnalytics)
}

// RegisterAdminRoutes mounts global platform overview under /api/v1/admin.
func (h *Handler) RegisterAdminRoutes(r chi.Router) {
	r.Get("/overview", h.AdminOverview)
}
