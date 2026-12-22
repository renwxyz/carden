package media

import (
	"errors"
	"io"
	"log/slog"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"

	"github.com/renwxyz/carden-api/internal/middleware"
	"github.com/renwxyz/carden-api/internal/pkg/response"
)

const maxMultipartBodyBytes int64 = MaxUploadBytes + (512 << 10) // 2 MiB file + 512 KiB multipart overhead

// Handler translates HTTP multipart uploads & asset queries into media service calls.
type Handler struct {
	service *Service
	logger  *slog.Logger
}

func NewHandler(service *Service, logger *slog.Logger) *Handler {
	return &Handler{
		service: service,
		logger:  logger,
	}
}

func (h *Handler) Upload(w http.ResponseWriter, r *http.Request) {
	authUser, ok := middleware.UserFromContext(r.Context())
	if !ok {
		response.Unauthorized(w, "")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, maxMultipartBodyBytes)
	if err := r.ParseMultipartForm(maxMultipartBodyBytes); err != nil {
		var maxBytesErr *http.MaxBytesError
		if errors.As(err, &maxBytesErr) {
			response.PayloadTooLarge(w, "Uploaded file exceeds 2 MB limit")
			return
		}
		response.BadRequest(w, "Invalid multipart form data", nil)
		return
	}

	purpose := r.FormValue("purpose")
	var cardID *uuid.UUID
	if rawCardID := r.FormValue("card_id"); rawCardID != "" {
		parsed, err := uuid.Parse(rawCardID)
		if err != nil {
			response.ValidationError(w, map[string]string{"card_id": "must be a valid UUID"})
			return
		}
		cardID = &parsed
	}

	file, _, err := r.FormFile("file")
	if err != nil {
		response.ValidationError(w, map[string]string{"file": "file field is required"})
		return
	}
	defer func() { _ = file.Close() }()

	// Read up to MaxUploadBytes + 1 so we detect oversized payloads accurately.
	data, err := io.ReadAll(io.LimitReader(file, MaxUploadBytes+1))
	if err != nil {
		response.BadRequest(w, "Failed to read uploaded file", nil)
		return
	}

	asset, err := h.service.Upload(r.Context(), authUser.UserID, purpose, cardID, data)
	if err != nil {
		h.handleError(w, r, err)
		return
	}
	response.Created(w, asset)
}

func (h *Handler) ListMine(w http.ResponseWriter, r *http.Request) {
	authUser, ok := middleware.UserFromContext(r.Context())
	if !ok {
		response.Unauthorized(w, "")
		return
	}

	assets, err := h.service.ListMine(r.Context(), authUser.UserID)
	if err != nil {
		h.handleError(w, r, err)
		return
	}
	response.OK(w, assets)
}

func (h *Handler) DeleteMine(w http.ResponseWriter, r *http.Request) {
	authUser, ok := middleware.UserFromContext(r.Context())
	if !ok {
		response.Unauthorized(w, "")
		return
	}

	assetID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		response.BadRequest(w, "Invalid media asset ID format", nil)
		return
	}

	if err := h.service.DeleteMine(r.Context(), authUser.UserID, assetID); err != nil {
		h.handleError(w, r, err)
		return
	}
	response.NoContent(w)
}

func (h *Handler) handleError(w http.ResponseWriter, r *http.Request, err error) {
	switch {
	case errors.Is(err, ErrAssetNotFound), errors.Is(err, ErrCardNotOwned):
		response.NotFound(w, err.Error())
	case errors.Is(err, ErrFileTooLarge):
		response.PayloadTooLarge(w, err.Error())
	case errors.Is(err, ErrInvalidPurpose):
		response.ValidationError(w, map[string]string{"purpose": err.Error()})
	case errors.Is(err, ErrEmptyFile), errors.Is(err, ErrUnsupportedMIME):
		response.ValidationError(w, map[string]string{"file": err.Error()})
	default:
		h.logger.Error("media handler internal error",
			slog.String("path", r.URL.Path),
			slog.String("error", err.Error()),
		)
		response.InternalError(w)
	}
}
