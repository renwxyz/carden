package auth

import (
	"errors"
	"log/slog"
	"net"
	"net/http"

	"github.com/renwxyz/carden-api/internal/pkg/httpx"
	"github.com/renwxyz/carden-api/internal/pkg/response"
	"github.com/renwxyz/carden-api/internal/pkg/validator"
)

// Handler translates HTTP requests into auth service calls.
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

func (h *Handler) Register(w http.ResponseWriter, r *http.Request) {
	var req RegisterRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		handleDecodeError(w, err)
		return
	}
	if errs := h.validator.Struct(req); errs != nil {
		response.ValidationError(w, errs)
		return
	}

	res, err := h.service.Register(r.Context(), req, extractClientMeta(r))
	if err != nil {
		h.handleError(w, r, err)
		return
	}

	response.Created(w, res)
}

func (h *Handler) Login(w http.ResponseWriter, r *http.Request) {
	var req LoginRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		handleDecodeError(w, err)
		return
	}
	if errs := h.validator.Struct(req); errs != nil {
		response.ValidationError(w, errs)
		return
	}

	res, err := h.service.Login(r.Context(), req, extractClientMeta(r))
	if err != nil {
		h.handleError(w, r, err)
		return
	}

	response.OK(w, res)
}

func (h *Handler) Refresh(w http.ResponseWriter, r *http.Request) {
	var req RefreshTokenRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		handleDecodeError(w, err)
		return
	}
	if errs := h.validator.Struct(req); errs != nil {
		response.ValidationError(w, errs)
		return
	}

	res, err := h.service.Refresh(r.Context(), req.RefreshToken, extractClientMeta(r))
	if err != nil {
		h.handleError(w, r, err)
		return
	}

	response.OK(w, res)
}

func (h *Handler) Logout(w http.ResponseWriter, r *http.Request) {
	var req RefreshTokenRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		handleDecodeError(w, err)
		return
	}
	if errs := h.validator.Struct(req); errs != nil {
		response.ValidationError(w, errs)
		return
	}

	if err := h.service.Logout(r.Context(), req.RefreshToken); err != nil {
		h.handleError(w, r, err)
		return
	}

	response.NoContent(w)
}

func (h *Handler) ForgotPassword(w http.ResponseWriter, r *http.Request) {
	var req ForgotPasswordRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		handleDecodeError(w, err)
		return
	}
	if errs := h.validator.Struct(req); errs != nil {
		response.ValidationError(w, errs)
		return
	}

	if err := h.service.ForgotPassword(r.Context(), req.Email); err != nil {
		h.handleError(w, r, err)
		return
	}

	response.OK(w, map[string]string{
		"message": "If an account with that email exists, a password reset link has been sent.",
	})
}

func (h *Handler) ResetPassword(w http.ResponseWriter, r *http.Request) {
	var req ResetPasswordRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		handleDecodeError(w, err)
		return
	}
	if errs := h.validator.Struct(req); errs != nil {
		response.ValidationError(w, errs)
		return
	}

	if err := h.service.ResetPassword(r.Context(), req); err != nil {
		h.handleError(w, r, err)
		return
	}

	response.OK(w, map[string]string{
		"message": "Password has been reset successfully. Please sign in with your new password.",
	})
}

func (h *Handler) handleError(w http.ResponseWriter, r *http.Request, err error) {
	switch {
	case errors.Is(err, ErrEmailTaken):
		response.Conflict(w, "Email address is already registered")
	case errors.Is(err, ErrInvalidCredentials):
		response.Unauthorized(w, "Invalid email or password")
	case errors.Is(err, ErrAccountSuspended):
		response.Forbidden(w, "Your account has been suspended")
	case errors.Is(err, ErrInvalidRefreshToken):
		response.Unauthorized(w, "Invalid or expired refresh token")
	case errors.Is(err, ErrInvalidResetToken):
		response.BadRequest(w, "Invalid or expired password reset token", nil)
	default:
		h.logger.Error("auth handler internal error",
			slog.String("path", r.URL.Path),
			slog.String("error", err.Error()),
		)
		response.InternalError(w)
	}
}

func extractClientMeta(r *http.Request) ClientMeta {
	ip := r.RemoteAddr
	if host, _, err := net.SplitHostPort(r.RemoteAddr); err == nil {
		ip = host
	}
	return ClientMeta{
		UserAgent: r.UserAgent(),
		IPAddress: ip,
	}
}

func handleDecodeError(w http.ResponseWriter, err error) {
	if errors.Is(err, httpx.ErrPayloadTooLarge) {
		response.PayloadTooLarge(w, "")
		return
	}
	response.BadRequest(w, "Invalid JSON request body", nil)
}
