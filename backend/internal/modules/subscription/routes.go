package subscription

import "github.com/go-chi/chi/v5"

// RegisterPublicRoutes mounts public pricing plans and payment gateway webhooks under /api/v1.
func (h *Handler) RegisterPublicRoutes(r chi.Router) {
	r.Get("/plans", h.ListPublicPlans)
	r.Post("/webhooks/payments/{provider}", h.PaymentWebhook)
}

// RegisterProtectedRoutes mounts authenticated user subscription endpoints under /api/v1.
func (h *Handler) RegisterProtectedRoutes(r chi.Router) {
	r.Route("/subscriptions", func(r chi.Router) {
		r.Get("/me", h.GetMe)
		r.Post("/checkout", h.Checkout)
		r.Get("/transactions/{orderId}", h.GetMyTransaction)
	})
}

// RegisterAdminRoutes mounts admin plan management & billing monitoring under /api/v1/admin.
func (h *Handler) RegisterAdminRoutes(r chi.Router) {
	r.Route("/plans", func(r chi.Router) {
		r.Get("/", h.AdminListPlans)
		r.Post("/", h.AdminCreatePlan)
		r.Patch("/{id}", h.AdminUpdatePlan)
	})
	r.Get("/subscriptions", h.AdminListSubscriptions)
	r.Get("/transactions", h.AdminListTransactions)
}
