package media

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/google/uuid"
)

// Minimal valid 1x1 PNG magic bytes header + payload
var tinyPNG = []byte{
	0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A,
	0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52,
}

type fakeMediaRepo struct {
	assets map[uuid.UUID]*Asset
}

func (r *fakeMediaRepo) Create(_ context.Context, a *Asset) (*Asset, error) {
	cp := *a
	cp.ID = uuid.New()
	r.assets[cp.ID] = &cp
	out := cp
	return &out, nil
}

func (r *fakeMediaRepo) ListByUser(_ context.Context, userID uuid.UUID) ([]Asset, error) {
	var out []Asset
	for _, a := range r.assets {
		if a.UserID == userID {
			out = append(out, *a)
		}
	}
	return out, nil
}

func (r *fakeMediaRepo) GetByIDForUser(_ context.Context, id, userID uuid.UUID) (*Asset, error) {
	a, ok := r.assets[id]
	if !ok || a.UserID != userID {
		return nil, ErrAssetNotFound
	}
	cp := *a
	return &cp, nil
}

func (r *fakeMediaRepo) DeleteForUser(_ context.Context, id, userID uuid.UUID) error {
	a, ok := r.assets[id]
	if !ok || a.UserID != userID {
		return ErrAssetNotFound
	}
	delete(r.assets, id)
	return nil
}

type fakeOwnership struct {
	allow bool
}

func (f *fakeOwnership) IsCardOwnedByUser(_ context.Context, _, _ uuid.UUID) (bool, error) {
	return f.allow, nil
}

func TestLocalStorageUploadAndValidation(t *testing.T) {
	tmpDir := t.TempDir()
	store := NewLocalStorage(tmpDir, "https://cdn.carden.id/uploads")
	repo := &fakeMediaRepo{assets: make(map[uuid.UUID]*Asset)}
	svc := NewService(repo, store, &fakeOwnership{allow: true}, slog.New(slog.NewTextHandler(io.Discard, nil)))
	ctx := context.Background()
	uid := uuid.New()

	// Reject non-image (HTML/script disguised upload)
	_, err := svc.Upload(ctx, uid, PurposeAvatar, nil, []byte("<html><script>alert(1)</script></html>"))
	if !errors.Is(err, ErrUnsupportedMIME) {
		t.Fatalf("expected ErrUnsupportedMIME for HTML file, got %v", err)
	}

	// Reject oversized file (>2 MB)
	oversized := make([]byte, MaxUploadBytes+10)
	copy(oversized, tinyPNG)
	_, err = svc.Upload(ctx, uid, PurposeAvatar, nil, oversized)
	if !errors.Is(err, ErrFileTooLarge) {
		t.Fatalf("expected ErrFileTooLarge, got %v", err)
	}

	// Valid PNG succeeds and writes to local storage
	asset, err := svc.Upload(ctx, uid, PurposeAvatar, nil, tinyPNG)
	if err != nil {
		t.Fatalf("Upload valid PNG failed: %v", err)
	}
	if asset.MimeType != "image/png" || !strings.HasPrefix(asset.PublicURL, "https://cdn.carden.id/uploads/u/") {
		t.Fatalf("unexpected asset: %+v", asset)
	}

	// Delete succeeds
	if err := svc.DeleteMine(ctx, uid, asset.ID); err != nil {
		t.Fatalf("DeleteMine failed: %v", err)
	}
}

func TestS3StorageSigV4PutAndDelete(t *testing.T) {
	var lastMethod, lastAuth, lastPath string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		lastMethod = r.Method
		lastAuth = r.Header.Get("Authorization")
		lastPath = r.URL.Path
		if r.Method == http.MethodPut {
			w.WriteHeader(http.StatusOK)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	}))
	defer srv.Close()

	store := NewS3Storage(S3Config{
		Endpoint:      srv.URL,
		Region:        "auto",
		Bucket:        "carden-media",
		AccessKeyID:   "AKIA_TEST_R2",
		SecretKey:     "SECRET_TEST_R2",
		PublicBaseURL: "https://cdn.carden.id",
	})

	pubURL, err := store.Put(context.Background(), "u/123/avatar/test.png", "image/png", tinyPNG)
	if err != nil {
		t.Fatalf("S3 Put failed: %v", err)
	}
	if pubURL != "https://cdn.carden.id/u/123/avatar/test.png" {
		t.Fatalf("unexpected public URL: %s", pubURL)
	}
	if lastMethod != http.MethodPut || lastPath != "/carden-media/u/123/avatar/test.png" || !strings.HasPrefix(lastAuth, "AWS4-HMAC-SHA256 Credential=AKIA_TEST_R2/") {
		t.Fatalf("unexpected S3 PUT request: method=%s path=%s auth=%s", lastMethod, lastPath, lastAuth)
	}

	if err := store.Delete(context.Background(), "u/123/avatar/test.png"); err != nil {
		t.Fatalf("S3 Delete failed: %v", err)
	}
	if lastMethod != http.MethodDelete {
		t.Fatalf("expected DELETE method, got %s", lastMethod)
	}
}
