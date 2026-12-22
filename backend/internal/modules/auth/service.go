package auth

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/url"
	"strings"
	"time"

	"github.com/renwxyz/carden-api/internal/pkg/jwt"
	"github.com/renwxyz/carden-api/internal/pkg/mailer"
	"github.com/renwxyz/carden-api/internal/pkg/password"
)

// dummyBcryptHash is verified on non-existent email logins to mitigate timing-based account enumeration.
const dummyBcryptHash = "$2a$12$C6UzMDM.H6dfI/f/IKcEeO5P/s9Q5p7L5f1L1xG/j8xK9wG0K7k8e"

// Service handles authentication flows, session rotation, and password resets.
type Service struct {
	repo         Repository
	users        UserStore
	jwtManager   *jwt.Manager
	mailer       mailer.Sender
	publicWebURL string
	logger       *slog.Logger
}

func NewService(
	repo Repository,
	users UserStore,
	jwtManager *jwt.Manager,
	mailSender mailer.Sender,
	publicWebURL string,
	logger *slog.Logger,
) *Service {
	return &Service{
		repo:         repo,
		users:        users,
		jwtManager:   jwtManager,
		mailer:       mailSender,
		publicWebURL: strings.TrimRight(publicWebURL, "/"),
		logger:       logger,
	}
}

// Register creates a new user account and immediately issues an authenticated session.
func (s *Service) Register(ctx context.Context, req RegisterRequest, meta ClientMeta) (*AuthResponse, error) {
	hashed, err := password.Hash(req.Password)
	if err != nil {
		return nil, fmt.Errorf("hash password: %w", err)
	}

	u, err := s.users.CreateAccount(ctx, req.Email, hashed, req.FullName)
	if err != nil {
		return nil, err
	}

	return s.issueSession(ctx, u, meta)
}

// Login authenticates credentials and issues an access + refresh token pair.
func (s *Service) Login(ctx context.Context, req LoginRequest, meta ClientMeta) (*AuthResponse, error) {
	u, err := s.users.GetByEmail(ctx, req.Email)
	if err != nil {
		if errors.Is(err, ErrAccountNotFound) {
			// Run constant-cost verification against dummy hash to reduce timing oracle.
			_ = password.Verify(dummyBcryptHash, req.Password)
			return nil, ErrInvalidCredentials
		}
		return nil, err
	}

	if !password.Verify(u.PasswordHash, req.Password) {
		return nil, ErrInvalidCredentials
	}

	if u.Status != "active" {
		return nil, ErrAccountSuspended
	}

	return s.issueSession(ctx, u, meta)
}

// Refresh rotates a refresh token, enforces reuse detection, and issues fresh claims from DB.
func (s *Service) Refresh(ctx context.Context, rawRefreshToken string, meta ClientMeta) (*AuthResponse, error) {
	tokenHash := jwt.HashToken(strings.TrimSpace(rawRefreshToken))
	rec, err := s.repo.GetRefreshTokenByHash(ctx, tokenHash)
	if err != nil {
		if errors.Is(err, ErrTokenNotFound) {
			return nil, ErrInvalidRefreshToken
		}
		return nil, err
	}

	// Reuse detection: a revoked refresh token being replayed indicates possible token theft.
	if rec.RevokedAt != nil {
		if revokeErr := s.repo.RevokeAllUserRefreshTokens(ctx, rec.UserID); revokeErr != nil {
			s.logger.Error("failed to revoke sessions on refresh token reuse",
				slog.String("user_id", rec.UserID.String()),
				slog.String("error", revokeErr.Error()),
			)
		}
		return nil, ErrInvalidRefreshToken
	}

	if time.Now().UTC().After(rec.ExpiresAt) {
		return nil, ErrInvalidRefreshToken
	}

	u, err := s.users.GetByID(ctx, rec.UserID)
	if err != nil {
		if errors.Is(err, ErrAccountNotFound) {
			return nil, ErrInvalidRefreshToken
		}
		return nil, err
	}

	if u.Status != "active" {
		_ = s.repo.RevokeAllUserRefreshTokens(ctx, u.ID)
		return nil, ErrAccountSuspended
	}

	newRaw, newHash, err := jwt.GenerateOpaqueToken()
	if err != nil {
		return nil, err
	}

	newRec := RefreshTokenRecord{
		UserID:    u.ID,
		TokenHash: newHash,
		UserAgent: truncate(meta.UserAgent, 512),
		IPAddress: truncate(meta.IPAddress, 45),
		ExpiresAt: time.Now().UTC().Add(s.jwtManager.RefreshTTL()),
	}

	if err := s.repo.RotateRefreshToken(ctx, rec.ID, newRec); err != nil {
		return nil, err
	}

	accessToken, err := s.jwtManager.GenerateAccessToken(u.ID, u.Role, u.PlanTier)
	if err != nil {
		return nil, err
	}

	return &AuthResponse{
		User:         *u,
		AccessToken:  accessToken,
		RefreshToken: newRaw,
		ExpiresIn:    int64(s.jwtManager.AccessTTL().Seconds()),
	}, nil
}

// Logout revokes the provided refresh token idempotently.
func (s *Service) Logout(ctx context.Context, rawRefreshToken string) error {
	trimmed := strings.TrimSpace(rawRefreshToken)
	if trimmed == "" {
		return nil
	}
	return s.repo.RevokeRefreshTokenByHash(ctx, jwt.HashToken(trimmed))
}

// ForgotPassword creates a one-time reset token and dispatches an email.
// Silently succeeds for unknown emails to prevent account enumeration.
func (s *Service) ForgotPassword(ctx context.Context, email string) error {
	u, err := s.users.GetByEmail(ctx, email)
	if err != nil {
		if errors.Is(err, ErrAccountNotFound) {
			return nil
		}
		return err
	}

	if u.Status != "active" {
		return nil
	}

	rawToken, tokenHash, err := jwt.GenerateOpaqueToken()
	if err != nil {
		return err
	}

	expiresAt := time.Now().UTC().Add(passwordResetTTL)
	if err := s.repo.CreatePasswordResetToken(ctx, PasswordResetRecord{
		UserID:    u.ID,
		TokenHash: tokenHash,
		ExpiresAt: expiresAt,
	}); err != nil {
		return err
	}

	resetURL := fmt.Sprintf("%s/reset-password?token=%s", s.publicWebURL, url.QueryEscape(rawToken))
	if err := s.mailer.SendPasswordReset(ctx, u.Email, u.FullName, resetURL, expiresAt); err != nil {
		return fmt.Errorf("send password reset email: %w", err)
	}

	return nil
}

// ResetPassword consumes a one-time reset token, updates the password hash,
// and revokes all active refresh tokens for the user.
func (s *Service) ResetPassword(ctx context.Context, req ResetPasswordRequest) error {
	tokenHash := jwt.HashToken(strings.TrimSpace(req.Token))
	rec, err := s.repo.ConsumePasswordResetToken(ctx, tokenHash)
	if err != nil {
		return err
	}

	hashed, err := password.Hash(req.NewPassword)
	if err != nil {
		return fmt.Errorf("hash new password: %w", err)
	}

	if err := s.users.SetPasswordHash(ctx, rec.UserID, hashed); err != nil {
		return err
	}

	if err := s.repo.RevokeAllUserRefreshTokens(ctx, rec.UserID); err != nil {
		s.logger.Error("failed to revoke refresh tokens after password reset",
			slog.String("user_id", rec.UserID.String()),
			slog.String("error", err.Error()),
		)
	}

	return nil
}

func (s *Service) issueSession(ctx context.Context, u *UserAccount, meta ClientMeta) (*AuthResponse, error) {
	accessToken, err := s.jwtManager.GenerateAccessToken(u.ID, u.Role, u.PlanTier)
	if err != nil {
		return nil, err
	}

	rawRefresh, refreshHash, err := jwt.GenerateOpaqueToken()
	if err != nil {
		return nil, err
	}

	err = s.repo.CreateRefreshToken(ctx, RefreshTokenRecord{
		UserID:    u.ID,
		TokenHash: refreshHash,
		UserAgent: truncate(meta.UserAgent, 512),
		IPAddress: truncate(meta.IPAddress, 45),
		ExpiresAt: time.Now().UTC().Add(s.jwtManager.RefreshTTL()),
	})
	if err != nil {
		return nil, err
	}

	return &AuthResponse{
		User:         *u,
		AccessToken:  accessToken,
		RefreshToken: rawRefresh,
		ExpiresIn:    int64(s.jwtManager.AccessTTL().Seconds()),
	}, nil
}

func truncate(s string, maxLen int) string {
	if len(s) <= maxLen {
		return s
	}
	return s[:maxLen]
}
