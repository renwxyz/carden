package user

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/renwxyz/carden-api/internal/pkg/password"
)

type memRepo struct {
	users map[uuid.UUID]*User
}

func newMemRepo() *memRepo {
	return &memRepo{users: make(map[uuid.UUID]*User)}
}

func (m *memRepo) Create(_ context.Context, u *User) (*User, error) {
	for _, existing := range m.users {
		if strings.EqualFold(existing.Email, u.Email) {
			return nil, ErrEmailAlreadyUsed
		}
	}
	cp := *u
	cp.ID = uuid.New()
	cp.CreatedAt = time.Now().UTC()
	cp.UpdatedAt = cp.CreatedAt
	m.users[cp.ID] = &cp
	out := cp
	return &out, nil
}

func (m *memRepo) GetByID(_ context.Context, id uuid.UUID) (*User, error) {
	u, ok := m.users[id]
	if !ok {
		return nil, ErrUserNotFound
	}
	cp := *u
	return &cp, nil
}

func (m *memRepo) GetByEmail(_ context.Context, email string) (*User, error) {
	for _, u := range m.users {
		if strings.EqualFold(u.Email, email) {
			cp := *u
			return &cp, nil
		}
	}
	return nil, ErrUserNotFound
}

func (m *memRepo) UpdateProfile(_ context.Context, id uuid.UUID, fullName, email string) (*User, error) {
	u, ok := m.users[id]
	if !ok {
		return nil, ErrUserNotFound
	}
	for otherID, other := range m.users {
		if otherID != id && strings.EqualFold(other.Email, email) {
			return nil, ErrEmailAlreadyUsed
		}
	}
	u.FullName = fullName
	u.Email = email
	u.UpdatedAt = time.Now().UTC()
	cp := *u
	return &cp, nil
}

func (m *memRepo) UpdatePasswordHash(_ context.Context, id uuid.UUID, hash string) error {
	u, ok := m.users[id]
	if !ok {
		return ErrUserNotFound
	}
	u.PasswordHash = hash
	return nil
}

func (m *memRepo) UpdatePlanTier(_ context.Context, id uuid.UUID, tier string) error {
	u, ok := m.users[id]
	if !ok {
		return ErrUserNotFound
	}
	u.PlanTier = tier
	return nil
}

func (m *memRepo) UpdateStatus(_ context.Context, id uuid.UUID, status string) (*User, error) {
	u, ok := m.users[id]
	if !ok {
		return nil, ErrUserNotFound
	}
	u.Status = status
	cp := *u
	return &cp, nil
}

func (m *memRepo) ListAdmin(_ context.Context, _ AdminListFilter) ([]User, int64, error) {
	out := make([]User, 0, len(m.users))
	for _, u := range m.users {
		out = append(out, *u)
	}
	return out, int64(len(out)), nil
}

func (m *memRepo) GetPlatformStats(_ context.Context) (PlatformStats, error) {
	return PlatformStats{TotalUsers: int64(len(m.users))}, nil
}

func TestUpdateProfileAndDuplicateEmail(t *testing.T) {
	repo := newMemRepo()
	svc := NewService(repo, nil, nil)
	ctx := context.Background()

	u1, err := svc.CreateAccount(ctx, "Nadia@StudioKarsa.ID", "hash1", "Nadia Kusuma")
	if err != nil {
		t.Fatalf("CreateAccount u1 failed: %v", err)
	}
	if u1.Email != "nadia@studiokarsa.id" {
		t.Fatalf("expected normalized lowercase email, got %q", u1.Email)
	}

	_, err = svc.CreateAccount(ctx, "other@example.com", "hash2", "Other User")
	if err != nil {
		t.Fatalf("CreateAccount u2 failed: %v", err)
	}

	newName := "Nadia K."
	updated, err := svc.UpdateProfile(ctx, u1.ID, UpdateProfileRequest{FullName: &newName})
	if err != nil {
		t.Fatalf("UpdateProfile failed: %v", err)
	}
	if updated.FullName != "Nadia K." {
		t.Errorf("got full_name %q, want %q", updated.FullName, "Nadia K.")
	}

	dupEmail := "OTHER@example.com"
	_, err = svc.UpdateProfile(ctx, u1.ID, UpdateProfileRequest{Email: &dupEmail})
	if !errors.Is(err, ErrEmailAlreadyUsed) {
		t.Errorf("expected ErrEmailAlreadyUsed, got %v", err)
	}
}

func TestChangePassword(t *testing.T) {
	repo := newMemRepo()
	svc := NewService(repo, nil, nil)
	ctx := context.Background()

	initialHash, err := password.Hash("OldPass123!")
	if err != nil {
		t.Fatalf("hash failed: %v", err)
	}
	u, err := svc.CreateAccount(ctx, "user@carden.id", initialHash, "Test User")
	if err != nil {
		t.Fatalf("CreateAccount failed: %v", err)
	}

	// Wrong current password should fail
	err = svc.ChangePassword(ctx, u.ID, ChangePasswordRequest{
		CurrentPassword: "WrongPassword!",
		NewPassword:     "NewPass456!",
	})
	if !errors.Is(err, ErrInvalidCurrentPassword) {
		t.Fatalf("expected ErrInvalidCurrentPassword, got %v", err)
	}

	// Correct current password should update hash
	err = svc.ChangePassword(ctx, u.ID, ChangePasswordRequest{
		CurrentPassword: "OldPass123!",
		NewPassword:     "NewPass456!",
	})
	if err != nil {
		t.Fatalf("ChangePassword failed: %v", err)
	}

	fresh, _ := svc.GetByID(ctx, u.ID)
	if !password.Verify(fresh.PasswordHash, "NewPass456!") {
		t.Fatal("expected updated password hash to verify new password")
	}
}

func TestAdminCannotSuspendSelf(t *testing.T) {
	repo := newMemRepo()
	svc := NewService(repo, nil, nil)
	ctx := context.Background()

	admin, _ := svc.CreateAccount(ctx, "admin@carden.id", "hash", "Admin")
	_, err := svc.AdminUpdateStatus(ctx, admin.ID, admin.ID, StatusSuspended)
	if !errors.Is(err, ErrCannotSuspendSelf) {
		t.Fatalf("expected ErrCannotSuspendSelf, got %v", err)
	}
}
