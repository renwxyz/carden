package jwt

import (
	"testing"
	"time"

	"github.com/google/uuid"
)

func TestAccessTokenRoundTrip(t *testing.T) {
	mgr := NewManager("super-secret-test-key-at-least-32-chars", 15*time.Minute, 30*24*time.Hour)
	uid := uuid.New()

	token, err := mgr.GenerateAccessToken(uid, "user", "premium")
	if err != nil {
		t.Fatalf("GenerateAccessToken failed: %v", err)
	}

	claims, err := mgr.ParseAccessToken(token)
	if err != nil {
		t.Fatalf("ParseAccessToken failed: %v", err)
	}

	if claims.UserID != uid {
		t.Errorf("got userID %s, want %s", claims.UserID, uid)
	}
	if claims.Role != "user" {
		t.Errorf("got role %q, want %q", claims.Role, "user")
	}
	if claims.PlanTier != "premium" {
		t.Errorf("got plan_tier %q, want %q", claims.PlanTier, "premium")
	}
}

func TestAccessTokenWrongSecretFails(t *testing.T) {
	mgr1 := NewManager("secret-one-12345678901234567890123456", 15*time.Minute, time.Hour)
	mgr2 := NewManager("secret-two-12345678901234567890123456", 15*time.Minute, time.Hour)

	token, err := mgr1.GenerateAccessToken(uuid.New(), "admin", "free")
	if err != nil {
		t.Fatalf("GenerateAccessToken failed: %v", err)
	}

	if _, err := mgr2.ParseAccessToken(token); err == nil {
		t.Fatal("expected ParseAccessToken with different secret to fail")
	}
}

func TestGenerateOpaqueToken(t *testing.T) {
	raw, hash, err := GenerateOpaqueToken()
	if err != nil {
		t.Fatalf("GenerateOpaqueToken failed: %v", err)
	}
	if len(raw) < 32 {
		t.Errorf("expected raw token length >= 32, got %d", len(raw))
	}
	if len(hash) != 64 {
		t.Errorf("expected sha256 hex length 64, got %d", len(hash))
	}
	if HashToken(raw) != hash {
		t.Errorf("HashToken mismatch")
	}
}
