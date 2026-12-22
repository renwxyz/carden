package user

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

// Handler translates HTTP requests into user service calls.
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

// GetMe handles GET /api/v1/users/me.
func (h *Handler) GetMe(w http.ResponseWriter, r *http.Request) {
	authUser, ok := middleware.UserFromContext(r.Context())
	if !ok {
		response.Unauthorized(w, "")
		return
	}

	res, err := h.service.GetMe(r.Context(), authUser.UserID)
	if err != nil {
		h.handleError(w, r, err)
		return
	}

	response.OK(w, res)
}

// UpdateMe handles PATCH /api/v1/users/me.
func (h *Handler) UpdateMe(w http.ResponseWriter, r *http.Request) {
	authUser, ok := middleware.UserFromContext(r.Context())
	if !ok {
		response.Unauthorized(w, "")
		return
	}

	var req UpdateProfileRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		handleDecodeError(w, err)
		return
	}

	if errs := h.validator.Struct(req); errs != nil {
		response.ValidationError(w, errs)
		return
	}

	updated, err := h.service.UpdateProfile(r.Context(), authUser.UserID, req)
	if err != nil {
		h.handleError(w, r, err)
		return
	}

	response.OK(w, updated)
}

// ChangePassword handles PATCH /api/v1/users/me/password.
func (h *Handler) ChangePassword(w http.ResponseWriter, r *http.Request) {
	authUser, ok := middleware.UserFromContext(r.Context())
	if !ok {
		response.Unauthorized(w, "")
		return
	}

	var req ChangePasswordRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		handleDecodeError(w, err)
		return
	}

	if errs := h.validator.Struct(req); errs != nil {
		response.ValidationError(w, errs)
		return
	}

	if err := h.service.ChangePassword(r.Context(), authUser.UserID, req); err != nil {
		h.handleError(w, r, err)
		return
	}

	response.OK(w, map[string]string{"message": "Password updated successfully"})
}

// AdminListUsers handles GET /api/v1/admin/users.
func (h *Handler) AdminListUsers(w http.ResponseWriter, r *http.Request) {
	pg := httpx.ParsePagination(r)
	q := r.URL.Query()

	filter := AdminListFilter{
		Query:    q.Get("q"),
		Role:     q.Get("role"),
		PlanTier: q.Get("plan_tier"),
		Status:   q.Get("status"),
		Limit:    pg.Limit,
		Offset:   pg.Offset,
	}

	users, total, err := h.service.AdminListUsers(r.Context(), filter)
	if err != nil {
		h.handleError(w, r, err)
		return
	}

	response.OKWithMeta(w, users, httpx.NewPaginationMeta(pg, total))
}

// AdminGetUser handles GET /api/v1/admin/users/{id}.
func (h *Handler) AdminGetUser(w http.ResponseWriter, r *http.Request) {
	targetID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		response.BadRequest(w, "Invalid user ID format", nil)
		return
	}

	u, err := h.service.GetByID(r.Context(), targetID)
	if err != nil {
		h.handleError(w, r, err)
		return
	}

	response.OK(w, u)
}

// AdminUpdateStatus handles PATCH /api/v1/admin/users/{id}/status.
func (h *Handler) AdminUpdateStatus(w http.ResponseWriter, r *http.Request) {
	adminUser, ok := middleware.UserFromContext(r.Context())
	if !ok {
		response.Unauthorized(w, "")
		return
	}

	targetID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		response.BadRequest(w, "Invalid user ID format", nil)
		return
	}

	var req AdminUpdateStatusRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		handleDecodeError(w, err)
		return
	}

	if errs := h.validator.Struct(req); errs != nil {
		response.ValidationError(w, errs)
		return
	}

	updated, err := h.service.AdminUpdateStatus(r.Context(), adminUser.UserID, targetID, req.Status)
	if err != nil {
		h.handleError(w, r, err)
		return
	}

	response.OK(w, updated)
}

func (h *Handler) handleError(w http.ResponseWriter, r *http.Request, err error) {
	switch {
	case errors.Is(err, ErrUserNotFound):
		response.NotFound(w, "User not found")
	case errors.Is(err, ErrEmailAlreadyUsed):
		response.Conflict(w, "Email address is already in use")
	case errors.Is(err, ErrInvalidCurrentPassword):
		response.Unauthorized(w, "Current password is incorrect")
	case errors.Is(err, ErrCannotSuspendSelf):
		response.BadRequest(w, err.Error(), nil)
	case errors.Is(err, ErrEmptyUpdate):
		response.BadRequest(w, err.Error(), nil)
	default:
		h.logger.Error("user handler internal error",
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
