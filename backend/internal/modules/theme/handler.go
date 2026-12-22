package theme

import (
	"errors"
	"log/slog"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"

	"github.com/renwxyz/carden-api/internal/pkg/httpx"
	"github.com/renwxyz/carden-api/internal/pkg/response"
	"github.com/renwxyz/carden-api/internal/pkg/validator"
)

// Handler translates HTTP requests into theme service calls.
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

func (h *Handler) ListPublic(w http.ResponseWriter, r *http.Request) {
	packs, err := h.service.ListPublicPacks(r.Context())
	if err != nil {
		h.handleError(w, r, err)
		return
	}
	response.OK(w, packs)
}

func (h *Handler) GetPublicBySlug(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	preset, err := h.service.GetPublicPresetBySlug(r.Context(), slug)
	if err != nil {
		h.handleError(w, r, err)
		return
	}
	response.OK(w, preset)
}

func (h *Handler) AdminList(w http.ResponseWriter, r *http.Request) {
	packs, err := h.service.ListAdminPacks(r.Context())
	if err != nil {
		h.handleError(w, r, err)
		return
	}
	response.OK(w, packs)
}

func (h *Handler) AdminCreatePreset(w http.ResponseWriter, r *http.Request) {
	var req CreatePresetRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		handleDecodeError(w, err)
		return
	}
	if errs := h.validator.Struct(req); errs != nil {
		response.ValidationError(w, errs)
		return
	}

	preset, err := h.service.AdminCreatePreset(r.Context(), req)
	if err != nil {
		h.handleError(w, r, err)
		return
	}
	response.Created(w, preset)
}

func (h *Handler) AdminUpdatePreset(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		response.BadRequest(w, "Invalid theme preset ID format", nil)
		return
	}

	var req UpdatePresetRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		handleDecodeError(w, err)
		return
	}
	if errs := h.validator.Struct(req); errs != nil {
		response.ValidationError(w, errs)
		return
	}

	preset, err := h.service.AdminUpdatePreset(r.Context(), id, req)
	if err != nil {
		h.handleError(w, r, err)
		return
	}
	response.OK(w, preset)
}

func (h *Handler) handleError(w http.ResponseWriter, r *http.Request, err error) {
	switch {
	case errors.Is(err, ErrPackNotFound):
		response.NotFound(w, "Theme pack not found")
	case errors.Is(err, ErrPresetNotFound):
		response.NotFound(w, "Theme preset not found")
	case errors.Is(err, ErrPresetSlugTaken):
		response.Conflict(w, "Theme preset slug is already in use")
	case errors.Is(err, ErrInvalidTokensJSON):
		response.ValidationError(w, map[string]string{"tokens": "must be a valid JSON object"})
	default:
		h.logger.Error("theme handler internal error",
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
