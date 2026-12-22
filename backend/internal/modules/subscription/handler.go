package subscription

import (
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"

	"github.com/renwxyz/carden-api/internal/middleware"
	"github.com/renwxyz/carden-api/internal/pkg/httpx"
	"github.com/renwxyz/carden-api/internal/pkg/response"
	"github.com/renwxyz/carden-api/internal/pkg/validator"
)

// Handler translates HTTP requests into subscription service calls.
type Handler struct {
	service   *Service
	validator *validator.Validator
	logger    *slog.Logger
}

func NewHandler(service *Service, val *validator.Validator, logger *slog.Logger) *Handler {
	return &Handler{
		service:   service,
		validator: val,
		logger:    logger,
	}
}

// ListPublicPlans handles GET /api/v1/plans.
func (h *Handler) ListPublicPlans(w http.ResponseWriter, r *http.Request) {
	plans, err := h.service.ListPublicPlans(r.Context())
	if err != nil {
		h.handleError(w, r, err)
		return
	}
	response.OK(w, plans)
}

// GetMe handles GET /api/v1/subscriptions/me.
func (h *Handler) GetMe(w http.ResponseWriter, r *http.Request) {
	authUser, ok := middleware.UserFromContext(r.Context())
	if !ok {
		response.Unauthorized(w, "")
		return
	}
	overview, err := h.service.GetMyOverview(r.Context(), authUser.UserID)
	if err != nil {
		h.handleError(w, r, err)
		return
	}
	response.OK(w, overview)
}

// Checkout handles POST /api/v1/subscriptions/checkout.
func (h *Handler) Checkout(w http.ResponseWriter, r *http.Request) {
	authUser, ok := middleware.UserFromContext(r.Context())
	if !ok {
		response.Unauthorized(w, "")
		return
	}

	var req CheckoutRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		handleDecodeError(w, err)
		return
	}
	if errs := h.validator.Struct(req); errs != nil {
		response.ValidationError(w, errs)
		return
	}

	txRec, err := h.service.CreateCheckout(r.Context(), authUser.UserID, req)
	if err != nil {
		h.handleError(w, r, err)
		return
	}
	response.Created(w, txRec)
}

// GetMyTransaction handles GET /api/v1/subscriptions/transactions/{orderId}.
func (h *Handler) GetMyTransaction(w http.ResponseWriter, r *http.Request) {
	authUser, ok := middleware.UserFromContext(r.Context())
	if !ok {
		response.Unauthorized(w, "")
		return
	}

	orderID := chi.URLParam(r, "orderId")
	txRec, err := h.service.GetMyTransaction(r.Context(), authUser.UserID, orderID)
	if err != nil {
		h.handleError(w, r, err)
		return
	}
	response.OK(w, txRec)
}

// PaymentWebhook handles POST /api/v1/webhooks/payments/{provider}.
func (h *Handler) PaymentWebhook(w http.ResponseWriter, r *http.Request) {
	provider := chi.URLParam(r, "provider")
	r.Body = http.MaxBytesReader(w, r.Body, httpx.DefaultMaxJSONBytes)

	body, err := io.ReadAll(r.Body)
	if err != nil {
		response.BadRequest(w, "Unable to read webhook body", nil)
		return
	}

	if err := h.service.ProcessWebhook(r.Context(), provider, r.Header, body); err != nil {
		h.handleError(w, r, err)
		return
	}

	response.OK(w, map[string]string{"status": "processed"})
}

// AdminListPlans handles GET /api/v1/admin/plans.
func (h *Handler) AdminListPlans(w http.ResponseWriter, r *http.Request) {
	plans, err := h.service.ListAdminPlans(r.Context())
	if err != nil {
		h.handleError(w, r, err)
		return
	}
	response.OK(w, plans)
}

// AdminCreatePlan handles POST /api/v1/admin/plans.
func (h *Handler) AdminCreatePlan(w http.ResponseWriter, r *http.Request) {
	var req CreatePlanRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		handleDecodeError(w, err)
		return
	}
	if errs := h.validator.Struct(req); errs != nil {
		response.ValidationError(w, errs)
		return
	}

	plan, err := h.service.AdminCreatePlan(r.Context(), req)
	if err != nil {
		h.handleError(w, r, err)
		return
	}
	response.Created(w, plan)
}

// AdminUpdatePlan handles PATCH /api/v1/admin/plans/{id}.
func (h *Handler) AdminUpdatePlan(w http.ResponseWriter, r *http.Request) {
	planID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		response.BadRequest(w, "Invalid plan ID format", nil)
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, httpx.DefaultMaxJSONBytes)
	rawBody, err := io.ReadAll(r.Body)
	if err != nil {
		response.BadRequest(w, "Invalid request body", nil)
		return
	}

	var req UpdatePlanRequest
	if err := json.Unmarshal(rawBody, &req); err != nil {
		response.BadRequest(w, "Invalid JSON request body", nil)
		return
	}

	var keyPresence map[string]json.RawMessage
	if err := json.Unmarshal(rawBody, &keyPresence); err == nil {
		_, req.HasFeatures = keyPresence["features"]
	}

	if errs := h.validator.Struct(req); errs != nil {
		response.ValidationError(w, errs)
		return
	}

	plan, err := h.service.AdminUpdatePlan(r.Context(), planID, req)
	if err != nil {
		h.handleError(w, r, err)
		return
	}
	response.OK(w, plan)
}

// AdminListSubscriptions handles GET /api/v1/admin/subscriptions.
func (h *Handler) AdminListSubscriptions(w http.ResponseWriter, r *http.Request) {
	pg := httpx.ParsePagination(r)
	q := r.URL.Query()
	subs, total, err := h.service.AdminListSubscriptions(r.Context(), AdminListSubscriptionsFilter{
		Status:   q.Get("status"),
		PlanTier: q.Get("plan_tier"),
		Limit:    pg.Limit,
		Offset:   pg.Offset,
	})
	if err != nil {
		h.handleError(w, r, err)
		return
	}
	response.OKWithMeta(w, subs, httpx.NewPaginationMeta(pg, total))
}

// AdminListTransactions handles GET /api/v1/admin/transactions.
func (h *Handler) AdminListTransactions(w http.ResponseWriter, r *http.Request) {
	pg := httpx.ParsePagination(r)
	q := r.URL.Query()
	txs, total, err := h.service.AdminListTransactions(r.Context(), AdminListTransactionsFilter{
		Status:   q.Get("status"),
		Provider: q.Get("provider"),
		Limit:    pg.Limit,
		Offset:   pg.Offset,
	})
	if err != nil {
		h.handleError(w, r, err)
		return
	}
	response.OKWithMeta(w, txs, httpx.NewPaginationMeta(pg, total))
}

func (h *Handler) handleError(w http.ResponseWriter, r *http.Request, err error) {
	switch {
	case errors.Is(err, ErrPlanNotFound):
		response.NotFound(w, "Subscription plan not found")
	case errors.Is(err, ErrTransactionNotFound):
		response.NotFound(w, "Transaction not found")
	case errors.Is(err, ErrPlanCodeTaken):
		response.Conflict(w, "Subscription plan code already exists")
	case errors.Is(err, ErrPlanCodeInvalid), errors.Is(err, ErrInvalidPlanRule), errors.Is(err, ErrPlanNotPurchasable),
		errors.Is(err, ErrUnsupportedProvider), errors.Is(err, ErrInvalidWebhookPayload), errors.Is(err, ErrAmountMismatch):
		response.BadRequest(w, err.Error(), nil)
	case errors.Is(err, ErrInvalidWebhookSignature):
		response.Unauthorized(w, "Invalid webhook signature")
	default:
		h.logger.Error("subscription handler internal error",
			slog.String("path", r.URL.Path),
			slog.String("error", err.Error()),
		)
		response.InternalError(w)
	}
}

func handleDecodeError(w http.ResponseWriter, err error) {
	if errors.Is(err, httpx.ErrPayloadTooLarge) {
		response.PayloadTooLarge(w, "")
		return
	}
	response.BadRequest(w, "Invalid JSON request body", nil)
}
