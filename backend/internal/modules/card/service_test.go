package card

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
)

type fakeThemeReader struct {
	presets map[uuid.UUID]*ThemeInfo
}

func (f *fakeThemeReader) GetPresetByID(_ context.Context, id uuid.UUID) (*ThemeInfo, error) {
	p, ok := f.presets[id]
	if !ok {
		return nil, ErrThemePresetNotFound
	}
	cp := *p
	return &cp, nil
}

type fakeEntitlementReader struct {
	byUser map[uuid.UUID]Entitlement
}

func (f *fakeEntitlementReader) GetUserEntitlement(_ context.Context, userID uuid.UUID) (Entitlement, error) {
	if ent, ok := f.byUser[userID]; ok {
		return ent, nil
	}
	return Entitlement{
		PlanCode:            "free",
		PlanTier:            "free",
		MaxPersonalCards:    1,
		MaxBusinessCards:    2,
		AllowPastelPack:     false,
		AllowThemeOverrides: false,
	}, nil
}

type fakeCardRepo struct {
	cards   map[uuid.UUID]*Card
	links   map[uuid.UUID][]CardLink
	socials map[uuid.UUID][]CardSocial
}

func newFakeCardRepo() *fakeCardRepo {
	return &fakeCardRepo{
		cards:   make(map[uuid.UUID]*Card),
		links:   make(map[uuid.UUID][]CardLink),
		socials: make(map[uuid.UUID][]CardSocial),
	}
}

func (r *fakeCardRepo) Create(_ context.Context, c *Card) (*Card, error) {
	for _, existing := range r.cards {
		if strings.EqualFold(existing.Slug, c.Slug) {
			return nil, ErrSlugTaken
		}
	}
	cp := *c
	cp.ID = uuid.New()
	cp.CreatedAt = time.Now().UTC()
	cp.UpdatedAt = cp.CreatedAt
	r.cards[cp.ID] = &cp
	out := cp
	return &out, nil
}

func (r *fakeCardRepo) GetByIDForUser(_ context.Context, id, userID uuid.UUID) (*Card, error) {
	c, ok := r.cards[id]
	if !ok || c.UserID != userID {
		return nil, ErrCardNotFound
	}
	cp := *c
	return &cp, nil
}

func (r *fakeCardRepo) GetByID(_ context.Context, id uuid.UUID) (*Card, error) {
	c, ok := r.cards[id]
	if !ok {
		return nil, ErrCardNotFound
	}
	cp := *c
	return &cp, nil
}

func (r *fakeCardRepo) GetPublicBySlug(_ context.Context, slug string) (*Card, error) {
	for _, c := range r.cards {
		if strings.EqualFold(c.Slug, slug) && c.IsPublished && c.ModerationStatus == ModerationActive {
			cp := *c
			return &cp, nil
		}
	}
	return nil, ErrCardNotFound
}

func (r *fakeCardRepo) GetPublicCardIDBySlug(ctx context.Context, slug string) (uuid.UUID, error) {
	c, err := r.GetPublicBySlug(ctx, slug)
	if err != nil {
		return uuid.Nil, err
	}
	return c.ID, nil
}

func (r *fakeCardRepo) IsCardOwnedByUser(_ context.Context, cardID, userID uuid.UUID) (bool, error) {
	c, ok := r.cards[cardID]
	return ok && c.UserID == userID, nil
}

func (r *fakeCardRepo) ListByUser(_ context.Context, userID uuid.UUID, cardType string) ([]Card, error) {
	var out []Card
	for _, c := range r.cards {
		if c.UserID != userID {
			continue
		}
		if cardType != "" && c.CardType != cardType {
			continue
		}
		out = append(out, *c)
	}
	return out, nil
}

func (r *fakeCardRepo) CountByUserGrouped(_ context.Context, userID uuid.UUID) (int, int, error) {
	var p, b int
	for _, c := range r.cards {
		if c.UserID != userID {
			continue
		}
		if c.CardType == CardTypePersonal {
			p++
		} else if c.CardType == CardTypeBusiness {
			b++
		}
	}
	return p, b, nil
}

func (r *fakeCardRepo) IsSlugTaken(_ context.Context, slug string, excludeCardID *uuid.UUID) (bool, error) {
	for _, c := range r.cards {
		if excludeCardID != nil && c.ID == *excludeCardID {
			continue
		}
		if strings.EqualFold(c.Slug, slug) {
			return true, nil
		}
	}
	return false, nil
}

func (r *fakeCardRepo) Update(_ context.Context, c *Card) (*Card, error) {
	existing, ok := r.cards[c.ID]
	if !ok || existing.UserID != c.UserID {
		return nil, ErrCardNotFound
	}
	for _, other := range r.cards {
		if other.ID != c.ID && strings.EqualFold(other.Slug, c.Slug) {
			return nil, ErrSlugTaken
		}
	}
	cp := *c
	cp.UpdatedAt = time.Now().UTC()
	r.cards[c.ID] = &cp
	out := cp
	return &out, nil
}

func (r *fakeCardRepo) UpdatePublish(_ context.Context, id, userID uuid.UUID, isPublished bool) (*Card, error) {
	c, ok := r.cards[id]
	if !ok || c.UserID != userID {
		return nil, ErrCardNotFound
	}
	c.IsPublished = isPublished
	cp := *c
	return &cp, nil
}

func (r *fakeCardRepo) DeleteForUser(_ context.Context, id, userID uuid.UUID) error {
	c, ok := r.cards[id]
	if !ok || c.UserID != userID {
		return ErrCardNotFound
	}
	delete(r.cards, id)
	return nil
}

func (r *fakeCardRepo) ListLinks(_ context.Context, cardID uuid.UUID) ([]CardLink, error) {
	return append([]CardLink{}, r.links[cardID]...), nil
}

func (r *fakeCardRepo) ReplaceLinks(_ context.Context, cardID uuid.UUID, links []CardLink) ([]CardLink, error) {
	out := make([]CardLink, len(links))
	for i, l := range links {
		l.ID = uuid.New()
		out[i] = l
	}
	r.links[cardID] = out
	return out, nil
}

func (r *fakeCardRepo) ListSocials(_ context.Context, cardID uuid.UUID) ([]CardSocial, error) {
	return append([]CardSocial{}, r.socials[cardID]...), nil
}

func (r *fakeCardRepo) ReplaceSocials(_ context.Context, cardID uuid.UUID, socials []CardSocial) ([]CardSocial, error) {
	out := make([]CardSocial, len(socials))
	for i, s := range socials {
		s.ID = uuid.New()
		out[i] = s
	}
	r.socials[cardID] = out
	return out, nil
}

func (r *fakeCardRepo) ListAdmin(_ context.Context, _ AdminListFilter) ([]Card, int64, error) {
	return nil, 0, nil
}

func (r *fakeCardRepo) UpdateModeration(_ context.Context, id uuid.UUID, status string, note *string) (*Card, error) {
	c, ok := r.cards[id]
	if !ok {
		return nil, ErrCardNotFound
	}
	c.ModerationStatus = status
	c.ModerationNote = note
	cp := *c
	return &cp, nil
}

func (r *fakeCardRepo) GetPlatformStats(_ context.Context) (PlatformStats, error) {
	return PlatformStats{TotalCards: int64(len(r.cards))}, nil
}

func setupCardTest() (*Service, *fakeEntitlementReader, uuid.UUID, uuid.UUID) {
	freePresetID := uuid.New()
	pastelPresetID := uuid.New()
	themes := &fakeThemeReader{
		presets: map[uuid.UUID]*ThemeInfo{
			freePresetID: {
				ID: freePresetID, PackSlug: "default-pack", TierRequired: "free", Slug: "paper-light",
				IsActive: true, Tokens: json.RawMessage(`{"card_bg":"#FFFFFF","ink":"#111827","cta_bg":"#111827","cta_ink":"#FFFFFF"}`),
			},
			pastelPresetID: {
				ID: pastelPresetID, PackSlug: "pastel-pack", TierRequired: "premium", Slug: "strawberry-milk",
				IsActive: true, Tokens: json.RawMessage(`{"card_bg":"#FFF7F9","ink":"#591C33","cta_bg":"#6E1E3B","cta_ink":"#FFF7F9"}`),
			},
		},
	}
	ents := &fakeEntitlementReader{byUser: make(map[uuid.UUID]Entitlement)}
	svc := NewService(newFakeCardRepo(), themes, ents, "https://carden.id")
	return svc, ents, freePresetID, pastelPresetID
}

func TestQuotasTierGatingLinkedCardAndModeration(t *testing.T) {
	svc, ents, freePresetID, pastelPresetID := setupCardTest()
	ctx := context.Background()
	userA := uuid.New()
	userB := uuid.New()

	// Free user cannot pick pastel preset
	_, err := svc.Create(ctx, userA, CreateCardRequest{
		CardType: CardTypePersonal, Slug: "nadia", ThemePresetID: pastelPresetID,
	})
	if !errors.Is(err, ErrTierRequired) {
		t.Fatalf("expected ErrTierRequired for pastel preset on free tier, got %v", err)
	}

	// Free user creates 1 Business card (layout locked to left-rail-split)
	biz, err := svc.Create(ctx, userA, CreateCardRequest{
		CardType:      CardTypeBusiness,
		Slug:          "nadia-biz",
		ThemePresetID: freePresetID,
		CardData: json.RawMessage(`{
			"display_name": "Nadia Kusuma",
			"headline": "Creative Director",
			"company": "Studio Karsa",
			"meta_footer": "Jakarta, ID",
			"direct_channels": [
				{"kind":"phone","label":"TEL","value":"+62 812-3456-7890","href":"tel:+6281234567890"},
				{"kind":"email","label":"MAIL","value":"nadia@studiokarsa.id","href":"mailto:nadia@studiokarsa.id"},
				{"kind":"web","label":"WEB","value":"studiokarsa.id","href":"https://studiokarsa.id"}
			]
		}`),
	})
	if err != nil {
		t.Fatalf("Create business card failed: %v", err)
	}
	if biz.LayoutPreset != LayoutLeftRailSplit {
		t.Fatalf("expected locked layout %q, got %q", LayoutLeftRailSplit, biz.LayoutPreset)
	}

	// Free user creates 1 Personal card linked to own Business card
	pers, err := svc.Create(ctx, userA, CreateCardRequest{
		CardType:      CardTypePersonal,
		Slug:          "nadia",
		ThemePresetID: freePresetID,
		LinkedCardID:  &biz.ID,
	})
	if err != nil {
		t.Fatalf("Create personal card failed: %v", err)
	}
	if pers.LayoutPreset != LayoutBalancedBanner {
		t.Fatalf("expected locked layout %q, got %q", LayoutBalancedBanner, pers.LayoutPreset)
	}

	// 2nd Personal card exceeds Free quota (max 1)
	_, err = svc.Create(ctx, userA, CreateCardRequest{
		CardType: CardTypePersonal, Slug: "nadia-2", ThemePresetID: freePresetID,
	})
	if !errors.Is(err, ErrQuotaExceeded) {
		t.Fatalf("expected ErrQuotaExceeded on 2nd personal card, got %v", err)
	}

	// User B cannot link to User A's Business card
	_, err = svc.Create(ctx, userB, CreateCardRequest{
		CardType: CardTypePersonal, Slug: "user-b", ThemePresetID: freePresetID, LinkedCardID: &biz.ID,
	})
	if !errors.Is(err, ErrInvalidLinkedCard) {
		t.Fatalf("expected ErrInvalidLinkedCard for cross-tenant link, got %v", err)
	}

	// Publish business card and verify public view + .vcf export
	if _, err := svc.SetPublished(ctx, userA, biz.ID, true); err != nil {
		t.Fatalf("SetPublished failed: %v", err)
	}
	pub, err := svc.GetPublicView(ctx, "nadia-biz")
	if err != nil || pub.Slug != "nadia-biz" {
		t.Fatalf("GetPublicView failed: %v", err)
	}

	filename, vcf, err := svc.BuildPublicVCard(ctx, "nadia-biz")
	if err != nil {
		t.Fatalf("BuildPublicVCard failed: %v", err)
	}
	if filename != "nadia-biz.vcf" || !strings.Contains(vcf, "FN:Nadia Kusuma") || !strings.Contains(vcf, "TEL;TYPE=CELL,VOICE:+6281234567890") {
		t.Fatalf("unexpected vCard output:\n%s", vcf)
	}

	// Admin suspends card -> hidden from public & user cannot re-publish
	note := "TOS violation"
	if _, err := svc.AdminModerateCard(ctx, biz.ID, AdminModerationRequest{
		ModerationStatus: ModerationSuspended,
		ModerationNote:   &note,
	}); err != nil {
		t.Fatalf("AdminModerateCard failed: %v", err)
	}
	if _, err := svc.GetPublicView(ctx, "nadia-biz"); !errors.Is(err, ErrCardNotFound) {
		t.Fatalf("suspended card must not be publicly visible, got %v", err)
	}
	if _, err := svc.SetPublished(ctx, userA, biz.ID, true); !errors.Is(err, ErrCardSuspended) {
		t.Fatalf("user must not bypass suspension by re-publishing, got %v", err)
	}

	// Upgrade User A to Premium -> can switch to Pastel Pack + WCAG override
	ents.byUser[userA] = Entitlement{
		PlanCode: "premium-monthly", PlanTier: "premium",
		MaxPersonalCards: 2, MaxBusinessCards: 3, AllowPastelPack: true, AllowThemeOverrides: true,
	}
	ov := json.RawMessage(`{"accent":"#8E284E","show_charm":true}`)
	updated, err := svc.Update(ctx, userA, pers.ID, UpdateCardRequest{
		ThemePresetID:  &pastelPresetID,
		ThemeOverrides: &ov,
	})
	if err != nil {
		t.Fatalf("Premium upgrade update failed: %v", err)
	}
	if updated.ThemePresetID != pastelPresetID {
		t.Fatal("expected preset updated to strawberry-milk")
	}
}

func TestLinksAndSocialsGuards(t *testing.T) {
	svc, _, freePresetID, _ := setupCardTest()
	ctx := context.Background()
	uid := uuid.New()

	c, err := svc.Create(ctx, uid, CreateCardRequest{
		CardType: CardTypePersonal, Slug: "rendhi", ThemePresetID: freePresetID,
	})
	if err != nil {
		t.Fatalf("Create card failed: %v", err)
	}

	// Reject 2 primary links
	_, err = svc.ReplaceLinks(ctx, uid, c.ID, ReplaceLinksRequest{
		Links: []CardLinkInput{
			{Kind: "portfolio", Title: "One", URL: "https://example.com/1", IsPrimary: true},
			{Kind: "calendar", Title: "Two", URL: "https://example.com/2", IsPrimary: true},
		},
	})
	if !errors.Is(err, ErrMultiplePrimaryLinks) {
		t.Fatalf("expected ErrMultiplePrimaryLinks, got %v", err)
	}

	// Reject duplicate social platforms
	_, err = svc.ReplaceSocials(ctx, uid, c.ID, ReplaceSocialsRequest{
		Socials: []CardSocialInput{
			{Platform: "instagram", HandleOrURL: "@rendhi"},
			{Platform: "instagram", HandleOrURL: "@rendhi2"},
		},
	})
	if !errors.Is(err, ErrDuplicateSocial) {
		t.Fatalf("expected ErrDuplicateSocial, got %v", err)
	}
}
