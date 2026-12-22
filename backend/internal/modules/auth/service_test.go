package auth

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/renwxyz/carden-api/internal/pkg/jwt"
)

type fakeUserStore struct {
	byID map[uuid.UUID]*UserAccount
}

func newFakeUserStore() *fakeUserStore {
	return &fakeUserStore{byID: make(map[uuid.UUID]*UserAccount)}
}

func (f *fakeUserStore) CreateAccount(_ context.Context, email, passwordHash, fullName string) (*UserAccount, error) {
	norm := strings.ToLower(strings.TrimSpace(email))
	for _, u := range f.byID {
		if u.Email == norm {
			return nil, ErrEmailTaken
		}
	}
	u := &UserAccount{
		ID:           uuid.New(),
		Email:        norm,
		PasswordHash: passwordHash,
		FullName:     strings.TrimSpace(fullName),
		Role:         "user",
		PlanTier:     "free",
		Status:       "active",
		CreatedAt:    time.Now().UTC(),
		UpdatedAt:    time.Now().UTC(),
	}
	f.byID[u.ID] = u
	cp := *u
	return &cp, nil
}

func (f *fakeUserStore) GetByEmail(_ context.Context, email string) (*UserAccount, error) {
	norm := strings.ToLower(strings.TrimSpace(email))
	for _, u := range f.byID {
		if u.Email == norm {
			cp := *u
			return &cp, nil
		}
	}
	return nil, ErrAccountNotFound
}

func (f *fakeUserStore) GetByID(_ context.Context, id uuid.UUID) (*UserAccount, error) {
	u, ok := f.byID[id]
	if !ok {
		return nil, ErrAccountNotFound
	}
	cp := *u
	return &cp, nil
}

func (f *fakeUserStore) SetPasswordHash(_ context.Context, id uuid.UUID, hash string) error {
	u, ok := f.byID[id]
	if !ok {
		return ErrAccountNotFound
	}
	u.PasswordHash = hash
	return nil
}

type fakeAuthRepo struct {
	refresh map[string]*RefreshTokenRecord
	resets  map[string]*PasswordResetRecord
}

func newFakeAuthRepo() *fakeAuthRepo {
	return &fakeAuthRepo{
		refresh: make(map[string]*RefreshTokenRecord),
		resets:  make(map[string]*PasswordResetRecord),
	}
}

func (r *fakeAuthRepo) CreateRefreshToken(_ context.Context, rec RefreshTokenRecord) error {
	cp := rec
	if cp.ID == uuid.Nil {
		cp.ID = uuid.New()
	}
	cp.CreatedAt = time.Now().UTC()
	r.refresh[cp.TokenHash] = &cp
	return nil
}

func (r *fakeAuthRepo) GetRefreshTokenByHash(_ context.Context, tokenHash string) (*RefreshTokenRecord, error) {
	rec, ok := r.refresh[tokenHash]
	if !ok {
		return nil, ErrTokenNotFound
	}
	cp := *rec
	return &cp, nil
}

func (r *fakeAuthRepo) RotateRefreshToken(_ context.Context, oldTokenID uuid.UUID, newRec RefreshTokenRecord) error {
	now := time.Now().UTC()
	found := false
	for _, rec := range r.refresh {
		if rec.ID == oldTokenID && rec.RevokedAt == nil {
			rec.RevokedAt = &now
			found = true
			break
		}
	}
	if !found {
		return ErrInvalidRefreshToken
	}
	return r.CreateRefreshToken(context.Background(), newRec)
}

func (r *fakeAuthRepo) RevokeRefreshTokenByHash(_ context.Context, tokenHash string) error {
	if rec, ok := r.refresh[tokenHash]; ok && rec.RevokedAt == nil {
		now := time.Now().UTC()
		rec.RevokedAt = &now
	}
	return nil
}

func (r *fakeAuthRepo) RevokeAllUserRefreshTokens(_ context.Context, userID uuid.UUID) error {
	now := time.Now().UTC()
	for _, rec := range r.refresh {
		if rec.UserID == userID && rec.RevokedAt == nil {
			rec.RevokedAt = &now
		}
	}
	return nil
}

func (r *fakeAuthRepo) CreatePasswordResetToken(_ context.Context, rec PasswordResetRecord) error {
	cp := rec
	cp.ID = uuid.New()
	cp.CreatedAt = time.Now().UTC()
	r.resets[cp.TokenHash] = &cp
	return nil
}

func (r *fakeAuthRepo) ConsumePasswordResetToken(_ context.Context, tokenHash string) (*PasswordResetRecord, error) {
	rec, ok := r.resets[tokenHash]
	if !ok || rec.UsedAt != nil || time.Now().UTC().After(rec.ExpiresAt) {
		return nil, ErrInvalidResetToken
	}
	now := time.Now().UTC()
	rec.UsedAt = &now
	cp := *rec
	return &cp, nil
}

type fakeMailer struct {
	lastEmail    string
	lastResetURL string
	sendCount    int
}

func (m *fakeMailer) SendPasswordReset(_ context.Context, toEmail, _, resetURL string, _ time.Time) error {
	m.lastEmail = toEmail
	m.lastResetURL = resetURL
	m.sendCount++
	return nil
}

func newTestService() (*Service, *fakeUserStore, *fakeAuthRepo, *fakeMailer) {
	users := newFakeUserStore()
	repo := newFakeAuthRepo()
	mail := &fakeMailer{}
	jwtMgr := jwt.NewManager("test-secret-key-at-least-32-characters", 15*time.Minute, 30*24*time.Hour)
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	svc := NewService(repo, users, jwtMgr, mail, "https://carden.id", logger)
	return svc, users, repo, mail
}

func TestRegisterLoginAndSuspendedCheck(t *testing.T) {
	svc, users, _, _ := newTestService()
	ctx := context.Background()
	meta := ClientMeta{UserAgent: "test-agent", IPAddress: "127.0.0.1"}

	res, err := svc.Register(ctx, RegisterRequest{
		FullName: "Nadia Kusuma",
		Email:    "Nadia@StudioKarsa.ID",
		Password: "Password123!",
	}, meta)
	if err != nil {
		t.Fatalf("Register failed: %v", err)
	}
	if res.AccessToken == "" || res.RefreshToken == "" {
		t.Fatal("expected both access and refresh tokens")
	}

	// Duplicate email fails
	_, err = svc.Register(ctx, RegisterRequest{
		FullName: "Nadia 2",
		Email:    "nadia@studiokarsa.id",
		Password: "Password123!",
	}, meta)
	if !errors.Is(err, ErrEmailTaken) {
		t.Fatalf("expected ErrEmailTaken, got %v", err)
	}

	// Wrong password fails
	_, err = svc.Login(ctx, LoginRequest{Email: "nadia@studiokarsa.id", Password: "wrong"}, meta)
	if !errors.Is(err, ErrInvalidCredentials) {
		t.Fatalf("expected ErrInvalidCredentials, got %v", err)
	}

	// Valid login succeeds
	loginRes, err := svc.Login(ctx, LoginRequest{Email: "nadia@studiokarsa.id", Password: "Password123!"}, meta)
	if err != nil {
		t.Fatalf("Login failed: %v", err)
	}
	if loginRes.User.ID != res.User.ID {
		t.Fatal("login user ID mismatch")
	}

	// Suspended user cannot login
	users.byID[res.User.ID].Status = "suspended"
	_, err = svc.Login(ctx, LoginRequest{Email: "nadia@studiokarsa.id", Password: "Password123!"}, meta)
	if !errors.Is(err, ErrAccountSuspended) {
		t.Fatalf("expected ErrAccountSuspended, got %v", err)
	}
}

func TestRefreshRotationAndReuseDetection(t *testing.T) {
	svc, _, _, _ := newTestService()
	ctx := context.Background()
	meta := ClientMeta{UserAgent: "test-agent", IPAddress: "127.0.0.1"}

	reg, err := svc.Register(ctx, RegisterRequest{
		FullName: "Nadia",
		Email:    "nadia@carden.id",
		Password: "Password123!",
	}, meta)
	if err != nil {
		t.Fatalf("Register failed: %v", err)
	}

	rotated, err := svc.Refresh(ctx, reg.RefreshToken, meta)
	if err != nil {
		t.Fatalf("Refresh failed: %v", err)
	}
	if rotated.RefreshToken == reg.RefreshToken {
		t.Fatal("expected refresh token to rotate")
	}

	// Reusing the old (revoked) refresh token triggers reuse detection and invalidates the new token too.
	if _, err := svc.Refresh(ctx, reg.RefreshToken, meta); !errors.Is(err, ErrInvalidRefreshToken) {
		t.Fatalf("expected ErrInvalidRefreshToken on reuse, got %v", err)
	}
	if _, err := svc.Refresh(ctx, rotated.RefreshToken, meta); !errors.Is(err, ErrInvalidRefreshToken) {
		t.Fatalf("expected rotated token to be revoked after reuse detection, got %v", err)
	}
}

func TestForgotAndResetPassword(t *testing.T) {
	svc, _, _, mail := newTestService()
	ctx := context.Background()
	meta := ClientMeta{UserAgent: "test-agent", IPAddress: "127.0.0.1"}

	reg, err := svc.Register(ctx, RegisterRequest{
		FullName: "Nadia",
		Email:    "nadia@carden.id",
		Password: "OldPassword123!",
	}, meta)
	if err != nil {
		t.Fatalf("Register failed: %v", err)
	}

	// Unknown email should silently succeed with 0 emails sent
	if err := svc.ForgotPassword(ctx, "nobody@carden.id"); err != nil {
		t.Fatalf("ForgotPassword for unknown email should not fail: %v", err)
	}
	if mail.sendCount != 0 {
		t.Fatalf("expected 0 emails sent for unknown email, got %d", mail.sendCount)
	}

	// Valid email sends reset link
	if err := svc.ForgotPassword(ctx, "nadia@carden.id"); err != nil {
		t.Fatalf("ForgotPassword failed: %v", err)
	}
	if mail.sendCount != 1 {
		t.Fatalf("expected 1 email sent, got %d", mail.sendCount)
	}

	parsedURL, err := url.Parse(mail.lastResetURL)
	if err != nil {
		t.Fatalf("invalid reset URL %q: %v", mail.lastResetURL, err)
	}
	rawToken := parsedURL.Query().Get("token")
	if rawToken == "" {
		t.Fatal("expected token query param in reset URL")
	}

	// Reset password succeeds
	if err := svc.ResetPassword(ctx, ResetPasswordRequest{
		Token:       rawToken,
		NewPassword: "BrandNewPassword123!",
	}); err != nil {
		t.Fatalf("ResetPassword failed: %v", err)
	}

	// Replaying the same reset token must fail
	if err := svc.ResetPassword(ctx, ResetPasswordRequest{
		Token:       rawToken,
		NewPassword: "AnotherPassword123!",
	}); !errors.Is(err, ErrInvalidResetToken) {
		t.Fatalf("expected ErrInvalidResetToken on replay, got %v", err)
	}

	// Previous refresh token must be revoked
	if _, err := svc.Refresh(ctx, reg.RefreshToken, meta); !errors.Is(err, ErrInvalidRefreshToken) {
		t.Fatalf("expected old refresh token revoked after password reset, got %v", err)
	}

	// Login with new password succeeds
	if _, err := svc.Login(ctx, LoginRequest{
		Email:    "nadia@carden.id",
		Password: "BrandNewPassword123!",
	}, meta); err != nil {
		t.Fatalf("Login with new password failed: %v", err)
	}
}
