package theme

import (
	"context"
	"encoding/json"
	"errors"
	"testing"

	"github.com/google/uuid"
)

type fakeRepo struct {
	packs   map[uuid.UUID]ThemePack
	presets map[uuid.UUID]*ThemePreset
}

func newFakeRepo() *fakeRepo {
	packID := uuid.New()
	return &fakeRepo{
		packs: map[uuid.UUID]ThemePack{
			packID: {ID: packID, Slug: "pastel-pack", Name: "Pastel Pack", TierRequired: "premium", IsActive: true},
		},
		presets: make(map[uuid.UUID]*ThemePreset),
	}
}

func (f *fakeRepo) ListPacksWithPresets(_ context.Context, _ bool) ([]ThemePack, error) {
	out := make([]ThemePack, 0, len(f.packs))
	for _, p := range f.packs {
		out = append(out, p)
	}
	return out, nil
}

func (f *fakeRepo) GetPresetBySlug(_ context.Context, slug string, _ bool) (*ThemePreset, error) {
	for _, pr := range f.presets {
		if pr.Slug == slug {
			cp := *pr
			return &cp, nil
		}
	}
	return nil, ErrPresetNotFound
}

func (f *fakeRepo) GetPresetByID(_ context.Context, id uuid.UUID) (*ThemePreset, error) {
	pr, ok := f.presets[id]
	if !ok {
		return nil, ErrPresetNotFound
	}
	cp := *pr
	return &cp, nil
}

func (f *fakeRepo) PackExists(_ context.Context, packID uuid.UUID) (bool, error) {
	_, ok := f.packs[packID]
	return ok, nil
}

func (f *fakeRepo) CreatePreset(_ context.Context, p *ThemePreset) (*ThemePreset, error) {
	for _, existing := range f.presets {
		if existing.Slug == p.Slug {
			return nil, ErrPresetSlugTaken
		}
	}
	cp := *p
	cp.ID = uuid.New()
	pack := f.packs[p.PackID]
	cp.PackSlug = pack.Slug
	cp.TierRequired = pack.TierRequired
	f.presets[cp.ID] = &cp
	out := cp
	return &out, nil
}

func (f *fakeRepo) UpdatePreset(_ context.Context, p *ThemePreset) (*ThemePreset, error) {
	if _, ok := f.presets[p.ID]; !ok {
		return nil, ErrPresetNotFound
	}
	cp := *p
	f.presets[cp.ID] = &cp
	out := cp
	return &out, nil
}

func TestAdminCreateAndUpdatePreset(t *testing.T) {
	repo := newFakeRepo()
	var packID uuid.UUID
	for id := range repo.packs {
		packID = id
	}
	svc := NewService(repo)
	ctx := context.Background()

	// Invalid JSON tokens rejected
	_, err := svc.AdminCreatePreset(ctx, CreatePresetRequest{
		PackID:      packID,
		Slug:        "peach-cream",
		Name:        "Peach Cream",
		FontDisplay: "Fraunces",
		FontBody:    "Plus Jakarta Sans",
		FontMeta:    "Plus Jakarta Sans",
		IconSet:     "strawberry",
		Tokens:      json.RawMessage(`["not-an-object"]`),
	})
	if !errors.Is(err, ErrInvalidTokensJSON) {
		t.Fatalf("expected ErrInvalidTokensJSON, got %v", err)
	}

	// Valid create succeeds
	created, err := svc.AdminCreatePreset(ctx, CreatePresetRequest{
		PackID:        packID,
		Slug:          "peach-cream",
		Name:          "Peach Cream",
		FontDisplay:   "Fraunces",
		FontBody:      "Plus Jakarta Sans",
		FontMeta:      "Plus Jakarta Sans",
		IconSet:       "strawberry",
		CardRadiusPx:  20,
		InnerRadiusPx: 12,
		Tokens:        json.RawMessage(`{"card_bg":"#FFF7F0","ink":"#4A2416"}`),
	})
	if err != nil {
		t.Fatalf("AdminCreatePreset failed: %v", err)
	}
	if created.TierRequired != "premium" || !created.IsActive {
		t.Fatalf("unexpected preset metadata: %+v", created)
	}

	// Toggle inactive via update
	inactive := false
	updated, err := svc.AdminUpdatePreset(ctx, created.ID, UpdatePresetRequest{IsActive: &inactive})
	if err != nil {
		t.Fatalf("AdminUpdatePreset failed: %v", err)
	}
	if updated.IsActive {
		t.Fatal("expected preset to be deactivated")
	}
}
