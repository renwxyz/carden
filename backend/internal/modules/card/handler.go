package card

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"strconv"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"

	"github.com/renwxyz/carden-api/internal/middleware"
	"github.com/renwxyz/carden-api/internal/pkg/httpx"
	"github.com/renwxyz/carden-api/internal/pkg/response"
	"github.com/renwxyz/carden-api/internal/pkg/validator"
)

// Handler translates HTTP requests into card service calls.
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

func (h *Handler) ListMine(w http.ResponseWriter, r *http.Request) {
	authUser, ok := middleware.UserFromContext(r.Context())
	if !ok {
		response.Unauthorized(w, "")
		return
	}

	cardType := r.URL.Query().Get("card_type")
	if cardType != "" && cardType != CardTypePersonal && cardType != CardTypeBusiness {
		response.BadRequest(w, "card_type must be personal or business", nil)
		return
	}

	cards, meta, err := h.service.ListMyCards(r.Context(), authUser.UserID, cardType)
	if err != nil {
		h.handleError(w, r, err)
		return
	}
	response.OKWithMeta(w, cards, meta)
}

func (h *Handler) CheckSlugAvailability(w http.ResponseWriter, r *http.Request) {
	slug := r.URL.Query().Get("slug")
	if slug == "" {
		response.BadRequest(w, "slug query parameter is required", nil)
		return
	}

	var excludeID *uuid.UUID
	if rawExclude := r.URL.Query().Get("exclude_card_id"); rawExclude != "" {
		parsed, err := uuid.Parse(rawExclude)
		if err != nil {
			response.BadRequest(w, "exclude_card_id must be a valid UUID", nil)
			return
		}
		excludeID = &parsed
	}

	res, err := h.service.CheckSlugAvailability(r.Context(), slug, excludeID)
	if err != nil {
		h.handleError(w, r, err)
		return
	}
	response.OK(w, res)
}

func (h *Handler) Create(w http.ResponseWriter, r *http.Request) {
	authUser, ok := middleware.UserFromContext(r.Context())
	if !ok {
		response.Unauthorized(w, "")
		return
	}

	var req CreateCardRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		handleDecodeError(w, err)
		return
	}
	if errs := h.validator.Struct(req); errs != nil {
		response.ValidationError(w, errs)
		return
	}

	created, err := h.service.Create(r.Context(), authUser.UserID, req)
	if err != nil {
		h.handleError(w, r, err)
		return
	}
	response.Created(w, created)
}

func (h *Handler) GetMine(w http.ResponseWriter, r *http.Request) {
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

	c, err := h.service.GetMine(r.Context(), authUser.UserID, cardID)
	if err != nil {
		h.handleError(w, r, err)
		return
	}
	response.OK(w, c)
}

func (h *Handler) Update(w http.ResponseWriter, r *http.Request) {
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

	r.Body = http.MaxBytesReader(w, r.Body, httpx.DefaultMaxJSONBytes)
	rawBody, err := io.ReadAll(r.Body)
	if err != nil {
		var maxBytesErr *http.MaxBytesError
		if errors.As(err, &maxBytesErr) {
			response.PayloadTooLarge(w, "")
			return
		}
		response.BadRequest(w, "Invalid request body", nil)
		return
	}

	var req UpdateCardRequest
	if err := json.Unmarshal(rawBody, &req); err != nil {
		response.BadRequest(w, "Invalid JSON request body", nil)
		return
	}

	var keyPresence map[string]json.RawMessage
	if err := json.Unmarshal(rawBody, &keyPresence); err == nil {
		_, req.HasLinkedCardID = keyPresence["linked_card_id"]
	}

	if errs := h.validator.Struct(req); errs != nil {
		response.ValidationError(w, errs)
		return
	}

	updated, err := h.service.Update(r.Context(), authUser.UserID, cardID, req)
	if err != nil {
		h.handleError(w, r, err)
		return
	}
	response.OK(w, updated)
}

func (h *Handler) Publish(w http.ResponseWriter, r *http.Request) {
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

	var req PublishCardRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		handleDecodeError(w, err)
		return
	}

	updated, err := h.service.SetPublished(r.Context(), authUser.UserID, cardID, req.IsPublished)
	if err != nil {
		h.handleError(w, r, err)
		return
	}
	response.OK(w, updated)
}

func (h *Handler) Delete(w http.ResponseWriter, r *http.Request) {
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

	if err := h.service.Delete(r.Context(), authUser.UserID, cardID); err != nil {
		h.handleError(w, r, err)
		return
	}
	response.NoContent(w)
}

func (h *Handler) ReplaceLinks(w http.ResponseWriter, r *http.Request) {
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

	var req ReplaceLinksRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		handleDecodeError(w, err)
		return
	}
	if errs := h.validator.Struct(req); errs != nil {
		response.ValidationError(w, errs)
		return
	}

	links, err := h.service.ReplaceLinks(r.Context(), authUser.UserID, cardID, req)
	if err != nil {
		h.handleError(w, r, err)
		return
	}
	response.OK(w, links)
}

func (h *Handler) ReplaceSocials(w http.ResponseWriter, r *http.Request) {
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

	var req ReplaceSocialsRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		handleDecodeError(w, err)
		return
	}
	if errs := h.validator.Struct(req); errs != nil {
		response.ValidationError(w, errs)
		return
	}

	socials, err := h.service.ReplaceSocials(r.Context(), authUser.UserID, cardID, req)
	if err != nil {
		h.handleError(w, r, err)
		return
	}
	response.OK(w, socials)
}

func (h *Handler) GetPublicBySlug(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	view, err := h.service.GetPublicView(r.Context(), slug)
	if err != nil {
		h.handleError(w, r, err)
		return
	}

	// Short public cache header safe for Cloudflare CDN & fast updates.
	w.Header().Set("Cache-Control", "public, max-age=30, stale-while-revalidate=60")
	response.OK(w, view)
}

func (h *Handler) DownloadPublicVCard(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	filename, content, err := h.service.BuildPublicVCard(r.Context(), slug)
	if err != nil {
		h.handleError(w, r, err)
		return
	}

	w.Header().Set("Content-Type", "text/vcard; charset=utf-8")
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, filename))
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte(content))
}

func (h *Handler) AdminListCards(w http.ResponseWriter, r *http.Request) {
	pg := httpx.ParsePagination(r)
	q := r.URL.Query()

	var isPub *bool
	if rawPub := q.Get("is_published"); rawPub != "" {
		if parsed, err := strconv.ParseBool(rawPub); err == nil {
			isPub = &parsed
		}
	}

	cards, total, err := h.service.AdminListCards(r.Context(), AdminListFilter{
		Query:            q.Get("q"),
		CardType:         q.Get("card_type"),
		ModerationStatus: q.Get("moderation_status"),
		IsPublished:      isPub,
		Limit:            pg.Limit,
		Offset:           pg.Offset,
	})
	if err != nil {
		h.handleError(w, r, err)
		return
	}
	response.OKWithMeta(w, cards, httpx.NewPaginationMeta(pg, total))
}

func (h *Handler) AdminModerateCard(w http.ResponseWriter, r *http.Request) {
	cardID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		response.BadRequest(w, "Invalid card ID format", nil)
		return
	}

	var req AdminModerationRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		handleDecodeError(w, err)
		return
	}
	if errs := h.validator.Struct(req); errs != nil {
		response.ValidationError(w, errs)
		return
	}

	updated, err := h.service.AdminModerateCard(r.Context(), cardID, req)
	if err != nil {
		h.handleError(w, r, err)
		return
	}
	response.OK(w, updated)
}

func (h *Handler) handleError(w http.ResponseWriter, r *http.Request, err error) {
	var fve *FieldValidationError
	if errors.As(err, &fve) {
		response.ValidationError(w, fve.Details)
		return
	}

	switch {
	case errors.Is(err, ErrCardNotFound):
		response.NotFound(w, "Card not found")
	case errors.Is(err, ErrThemePresetNotFound):
		response.NotFound(w, "Theme preset not found or inactive")
	case errors.Is(err, ErrSlugTaken):
		response.Error(w, http.StatusConflict, "SLUG_TAKEN", "This slug is already in use", nil)
	case errors.Is(err, ErrQuotaExceeded):
		response.Error(w, http.StatusForbidden, "QUOTA_EXCEEDED", err.Error(), nil)
	case errors.Is(err, ErrTierRequired):
		response.Error(w, http.StatusForbidden, "TIER_REQUIRED", err.Error(), nil)
	case errors.Is(err, ErrCardSuspended):
		response.Forbidden(w, err.Error())
	case errors.Is(err, ErrInvalidLinkedCard), errors.Is(err, ErrMultiplePrimaryLinks),
		errors.Is(err, ErrDuplicateSocial), errors.Is(err, ErrInvalidCardData), errors.Is(err, ErrInvalidThemeOverride):
		response.BadRequest(w, err.Error(), nil)
	default:
		h.logger.Error("card handler internal error",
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
