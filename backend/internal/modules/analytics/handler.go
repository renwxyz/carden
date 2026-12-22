package analytics

import (
	"errors"
	"log/slog"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"

	"github.com/renwxyz/carden-api/internal/middleware"
	"github.com/renwxyz/carden-api/internal/pkg/httpx"
	"github.com/renwxyz/carden-api/internal/pkg/response"
	"github.com/renwxyz/carden-api/internal/pkg/validator"
)

// Handler translates HTTP requests into analytics & admin overview service calls.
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

// TrackEvent handles POST /api/v1/public/cards/{slug}/events.
func (h *Handler) TrackEvent(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")

	var req TrackEventRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		handleDecodeError(w, err)
		return
	}
	if errs := h.validator.Struct(req); errs != nil {
		response.ValidationError(w, errs)
		return
	}

	if req.ReferrerHost == "" {
		req.ReferrerHost = r.Referer()
	}

	if err := h.service.TrackPublicEvent(r.Context(), slug, req, r.UserAgent()); err != nil {
		h.handleError(w, r, err)
		return
	}

	response.JSON(w, http.StatusAccepted, response.Envelope{
		Success: true,
		Data:    map[string]string{"status": "accepted"},
	})
}

// GetCardAnalytics handles GET /api/v1/cards/{id}/analytics.
func (h *Handler) GetCardAnalytics(w http.ResponseWriter, r *http.Request) {
	authUser, ok := middleware.UserFromContext(r.Context())
	if !ok {
		response.Unauthorized(w, "")
		return
	}

	cardID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		response.BadRequest(w, "Invalid card ID format", nil)
		return
	}

	summary, err := h.service.GetCardAnalytics(r.Context(), authUser.UserID, cardID, r.URL.Query().Get("range"))
	if err != nil {
		h.handleError(w, r, err)
		return
	}

	response.OK(w, summary)
}

// AdminOverview handles GET /api/v1/admin/overview (FR-AD-01).
func (h *Handler) AdminOverview(w http.ResponseWriter, r *http.Request) {
	overview, err := h.service.GetAdminOverview(r.Context())
	if err != nil {
		h.handleError(w, r, err)
		return
	}
	response.OK(w, overview)
}

func (h *Handler) handleError(w http.ResponseWriter, r *http.Request, err error) {
	switch {
	case errors.Is(err, ErrCardNotFound):
		response.NotFound(w, "Card not found")
	case errors.Is(err, ErrInvalidRange):
		response.BadRequest(w, err.Error(), nil)
	default:
		h.logger.Error("analytics handler internal error",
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
