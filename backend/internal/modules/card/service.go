package card

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/google/uuid"

	"github.com/renwxyz/carden-api/internal/pkg/validator"
	"github.com/renwxyz/carden-api/internal/pkg/vcard"
)

// Service encapsulates all dual-product card business rules, dynamic quotas,
// theme gating, WCAG 2.2 checks, public lookup, and vCard generation.
type Service struct {
	repo         Repository
	themes       ThemeReader
	entitlements EntitlementReader
	publicWebURL string
}

func NewService(
	repo Repository,
	themes ThemeReader,
	entitlements EntitlementReader,
	publicWebURL string,
) *Service {
	return &Service{
		repo:         repo,
		themes:       themes,
		entitlements: entitlements,
		publicWebURL: strings.TrimRight(publicWebURL, "/"),
	}
}

// CountUserCardsByType exposes card counts for user.CardUsageReader port.
func (s *Service) CountUserCardsByType(ctx context.Context, userID uuid.UUID) (int, int, error) {
	return s.repo.CountByUserGrouped(ctx, userID)
}

// GetPublicCardIDBySlug exposes published card ID lookup for analytics port.
func (s *Service) GetPublicCardIDBySlug(ctx context.Context, slug string) (uuid.UUID, error) {
	return s.repo.GetPublicCardIDBySlug(ctx, strings.ToLower(strings.TrimSpace(slug)))
}

// IsCardOwnedByUser exposes ownership check for analytics & media ports.
func (s *Service) IsCardOwnedByUser(ctx context.Context, cardID, userID uuid.UUID) (bool, error) {
	return s.repo.IsCardOwnedByUser(ctx, cardID, userID)
}

// GetPlatformStats returns aggregated card counts for admin overview.
func (s *Service) GetPlatformStats(ctx context.Context) (PlatformStats, error) {
	return s.repo.GetPlatformStats(ctx)
}

// ListMyCards returns the user's cards along with live dynamic quota metadata.
func (s *Service) ListMyCards(ctx context.Context, userID uuid.UUID, cardType string) ([]Card, CardQuotaMeta, error) {
	cards, err := s.repo.ListByUser(ctx, userID, cardType)
	if err != nil {
		return nil, CardQuotaMeta{}, err
	}

	ent, err := s.entitlements.GetUserEntitlement(ctx, userID)
	if err != nil {
		return nil, CardQuotaMeta{}, fmt.Errorf("get user entitlement: %w", err)
	}

	usedPersonal, usedBusiness, err := s.repo.CountByUserGrouped(ctx, userID)
	if err != nil {
		return nil, CardQuotaMeta{}, err
	}

	for i := range cards {
		if preset, err := s.themes.GetPresetByID(ctx, cards[i].ThemePresetID); err == nil {
			cards[i].ThemePreset = preset
		}
	}

	meta := CardQuotaMeta{
		PlanCode:          ent.PlanCode,
		PlanTier:          ent.PlanTier,
		UsedPersonalCards: usedPersonal,
		MaxPersonalCards:  ent.MaxPersonalCards,
		UsedBusinessCards: usedBusiness,
		MaxBusinessCards:  ent.MaxBusinessCards,
	}
	return cards, meta, nil
}

// CheckSlugAvailability validates slug format, reserved words, and global uniqueness.
func (s *Service) CheckSlugAvailability(ctx context.Context, rawSlug string, excludeCardID *uuid.UUID) (*SlugAvailabilityResponse, error) {
	slug := strings.ToLower(strings.TrimSpace(rawSlug))
	if !validator.IsValidSlug(slug) {
		reason := "invalid format (use 3-64 lowercase alphanumeric characters or hyphens)"
		if _, reserved := validator.ReservedSlugs[slug]; reserved {
			reason = "slug is reserved by system"
		}
		return &SlugAvailabilityResponse{
			Slug:      slug,
			Available: false,
			Reason:    reason,
		}, nil
	}

	taken, err := s.repo.IsSlugTaken(ctx, slug, excludeCardID)
	if err != nil {
		return nil, err
	}
	if taken {
		return &SlugAvailabilityResponse{
			Slug:      slug,
			Available: false,
			Reason:    "slug is already taken",
		}, nil
	}

	return &SlugAvailabilityResponse{
		Slug:      slug,
		Available: true,
	}, nil
}

// Create creates a new Personal or Business card enforcing quotas, theme tier gating,
// locked layout preset, WCAG 2.2 overrides, and linked_card_id integrity.
func (s *Service) Create(ctx context.Context, userID uuid.UUID, req CreateCardRequest) (*Card, error) {
	ent, err := s.entitlements.GetUserEntitlement(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("get user entitlement: %w", err)
	}

	usedPersonal, usedBusiness, err := s.repo.CountByUserGrouped(ctx, userID)
	if err != nil {
		return nil, err
	}
	if req.CardType == CardTypePersonal && usedPersonal >= ent.MaxPersonalCards {
		return nil, ErrQuotaExceeded
	}
	if req.CardType == CardTypeBusiness && usedBusiness >= ent.MaxBusinessCards {
		return nil, ErrQuotaExceeded
	}

	preset, err := s.themes.GetPresetByID(ctx, req.ThemePresetID)
	if err != nil || preset == nil || !preset.IsActive {
		return nil, ErrThemePresetNotFound
	}
	if isPremiumTheme(preset) && !ent.AllowPastelPack {
		return nil, ErrTierRequired
	}

	if err := s.validateLinkedCard(ctx, userID, uuid.Nil, req.CardType, req.LinkedCardID); err != nil {
		return nil, err
	}

	cardData, err := validateAndNormalizeCardData(req.CardType, req.CardData)
	if err != nil {
		return nil, err
	}

	overrides, err := validateAndNormalizeOverrides(req.ThemeOverrides, ent.AllowThemeOverrides, preset.Tokens)
	if err != nil {
		return nil, err
	}

	c := &Card{
		UserID:           userID,
		ThemePresetID:    preset.ID,
		LinkedCardID:     req.LinkedCardID,
		CardType:         req.CardType,
		LayoutPreset:     lockedLayoutForType(req.CardType),
		Slug:             strings.ToLower(strings.TrimSpace(req.Slug)),
		IsPublished:      false,
		ModerationStatus: ModerationActive,
		CardData:         cardData,
		ThemeOverrides:   overrides,
	}

	created, err := s.repo.Create(ctx, c)
	if err != nil {
		return nil, err
	}

	return s.hydrateCard(ctx, created, false)
}

// GetMine returns full details of a card owned by userID.
func (s *Service) GetMine(ctx context.Context, userID, cardID uuid.UUID) (*Card, error) {
	c, err := s.repo.GetByIDForUser(ctx, cardID, userID)
	if err != nil {
		return nil, err
	}
	return s.hydrateCard(ctx, c, false)
}

// Update modifies a user's card while re-verifying theme gating, WCAG 2.2 overrides, and linked card rules.
func (s *Service) Update(ctx context.Context, userID, cardID uuid.UUID, req UpdateCardRequest) (*Card, error) {
	existing, err := s.repo.GetByIDForUser(ctx, cardID, userID)
	if err != nil {
		return nil, err
	}

	ent, err := s.entitlements.GetUserEntitlement(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("get user entitlement: %w", err)
	}

	if req.Slug != nil {
		existing.Slug = strings.ToLower(strings.TrimSpace(*req.Slug))
	}

	targetPresetID := existing.ThemePresetID
	if req.ThemePresetID != nil {
		targetPresetID = *req.ThemePresetID
	}

	preset, err := s.themes.GetPresetByID(ctx, targetPresetID)
	if err != nil || preset == nil || !preset.IsActive {
		return nil, ErrThemePresetNotFound
	}
	if req.ThemePresetID != nil && isPremiumTheme(preset) && !ent.AllowPastelPack {
		return nil, ErrTierRequired
	}
	existing.ThemePresetID = preset.ID

	if req.HasLinkedCardID {
		if err := s.validateLinkedCard(ctx, userID, existing.ID, existing.CardType, req.LinkedCardID); err != nil {
			return nil, err
		}
		existing.LinkedCardID = req.LinkedCardID
	}

	if req.CardData != nil {
		normalized, err := validateAndNormalizeCardData(existing.CardType, *req.CardData)
		if err != nil {
			return nil, err
		}
		existing.CardData = normalized
	}

	if req.ThemeOverrides != nil {
		normalizedOv, err := validateAndNormalizeOverrides(*req.ThemeOverrides, ent.AllowThemeOverrides, preset.Tokens)
		if err != nil {
			return nil, err
		}
		existing.ThemeOverrides = normalizedOv
	} else if req.ThemePresetID != nil {
		// Re-validate existing overrides against the newly selected preset's surface colors.
		normalizedOv, err := validateAndNormalizeOverrides(existing.ThemeOverrides, ent.AllowThemeOverrides, preset.Tokens)
		if err != nil {
			return nil, err
		}
		existing.ThemeOverrides = normalizedOv
	}

	updated, err := s.repo.Update(ctx, existing)
	if err != nil {
		return nil, err
	}
	return s.hydrateCard(ctx, updated, false)
}

// SetPublished toggles user publication state; blocked if suspended by Admin moderation.
func (s *Service) SetPublished(ctx context.Context, userID, cardID uuid.UUID, isPublished bool) (*Card, error) {
	existing, err := s.repo.GetByIDForUser(ctx, cardID, userID)
	if err != nil {
		return nil, err
	}
	if isPublished && existing.ModerationStatus == ModerationSuspended {
		return nil, ErrCardSuspended
	}

	updated, err := s.repo.UpdatePublish(ctx, cardID, userID, isPublished)
	if err != nil {
		return nil, err
	}
	return s.hydrateCard(ctx, updated, false)
}

// Delete removes a card owned by userID.
func (s *Service) Delete(ctx context.Context, userID, cardID uuid.UUID) error {
	return s.repo.DeleteForUser(ctx, cardID, userID)
}

// ReplaceLinks atomically replaces featured links enforcing max 3 links & max 1 primary.
func (s *Service) ReplaceLinks(ctx context.Context, userID, cardID uuid.UUID, req ReplaceLinksRequest) ([]CardLink, error) {
	if _, err := s.repo.GetByIDForUser(ctx, cardID, userID); err != nil {
		return nil, err
	}

	primaryCount := 0
	links := make([]CardLink, 0, len(req.Links))
	for i, in := range req.Links {
		if in.IsPrimary {
			primaryCount++
		}
		kind := strings.ToLower(strings.TrimSpace(in.Kind))
		if kind == "" {
			kind = "custom"
		}
		links = append(links, CardLink{
			CardID:    cardID,
			Kind:      kind,
			Title:     strings.TrimSpace(in.Title),
			Subtitle:  strings.TrimSpace(in.Subtitle),
			URL:       strings.TrimSpace(in.URL),
			IsPrimary: in.IsPrimary,
			SortOrder: i,
		})
	}
	if primaryCount > 1 {
		return nil, ErrMultiplePrimaryLinks
	}

	return s.repo.ReplaceLinks(ctx, cardID, links)
}

// ReplaceSocials atomically replaces social links enforcing max 5 unique platforms.
func (s *Service) ReplaceSocials(ctx context.Context, userID, cardID uuid.UUID, req ReplaceSocialsRequest) ([]CardSocial, error) {
	if _, err := s.repo.GetByIDForUser(ctx, cardID, userID); err != nil {
		return nil, err
	}

	seen := make(map[string]struct{}, len(req.Socials))
	socials := make([]CardSocial, 0, len(req.Socials))
	for i, in := range req.Socials {
		platform := strings.ToLower(strings.TrimSpace(in.Platform))
		if _, dup := seen[platform]; dup {
			return nil, ErrDuplicateSocial
		}
		seen[platform] = struct{}{}

		val := strings.TrimSpace(in.HandleOrURL)
		if strings.Contains(val, "://") && !validator.IsSafeURL(val) {
			return nil, &FieldValidationError{Details: map[string]string{
				"socials": "social URLs must use http, https, mailto, or tel",
			}}
		}

		socials = append(socials, CardSocial{
			CardID:      cardID,
			Platform:    platform,
			HandleOrURL: val,
			SortOrder:   i,
		})
	}

	return s.repo.ReplaceSocials(ctx, cardID, socials)
}

// GetPublicView returns the sanitized public card payload for /{slug}.
func (s *Service) GetPublicView(ctx context.Context, slug string) (*PublicCardView, error) {
	c, err := s.repo.GetPublicBySlug(ctx, strings.ToLower(strings.TrimSpace(slug)))
	if err != nil {
		return nil, err
	}

	hydrated, err := s.hydrateCard(ctx, c, true)
	if err != nil {
		return nil, err
	}

	return &PublicCardView{
		ID:             hydrated.ID,
		CardType:       hydrated.CardType,
		LayoutPreset:   hydrated.LayoutPreset,
		Slug:           hydrated.Slug,
		CardData:       hydrated.CardData,
		ThemeOverrides: hydrated.ThemeOverrides,
		ThemePreset:    hydrated.ThemePreset,
		Links:          hydrated.Links,
		Socials:        hydrated.Socials,
		LinkedCard:     hydrated.LinkedCard,
	}, nil
}

// BuildPublicVCard dynamically builds a vCard 3.0 (.vcf) document from the card's latest data.
func (s *Service) BuildPublicVCard(ctx context.Context, slug string) (filename string, content string, err error) {
	c, err := s.repo.GetPublicBySlug(ctx, strings.ToLower(strings.TrimSpace(slug)))
	if err != nil {
		return "", "", err
	}

	contact := vcard.Contact{
		ProfileURL: fmt.Sprintf("%s/%s", s.publicWebURL, c.Slug),
	}

	switch c.CardType {
	case CardTypeBusiness:
		var d BusinessCardData
		_ = json.Unmarshal(c.CardData, &d)
		contact.FullName = d.DisplayName
		contact.Organization = d.Company
		contact.Title = d.Headline
		contact.Location = d.MetaFooter
		for _, ch := range d.DirectChannels {
			switch ch.Kind {
			case "phone", "whatsapp":
				if contact.Phone == "" {
					contact.Phone = ch.Value
				}
			case "email":
				if contact.Email == "" {
					contact.Email = ch.Value
				}
			case "web":
				if contact.Website == "" {
					contact.Website = ch.Href
				}
			}
		}
	default:
		var d PersonalCardData
		_ = json.Unmarshal(c.CardData, &d)
		contact.FullName = d.DisplayName
		contact.Title = d.Headline
		contact.Organization = d.Affiliation
		contact.Note = d.Bio
		if socials, err := s.repo.ListSocials(ctx, c.ID); err == nil {
			for _, soc := range socials {
				if soc.Platform == "email" && contact.Email == "" {
					contact.Email = strings.TrimPrefix(soc.HandleOrURL, "mailto:")
				}
				if soc.Platform == "whatsapp" && contact.Phone == "" {
					contact.Phone = soc.HandleOrURL
				}
			}
		}
	}

	if strings.TrimSpace(contact.FullName) == "" {
		contact.FullName = c.Slug
	}

	return c.Slug + ".vcf", vcard.Build(contact), nil
}

// AdminListCards returns paginated cards for moderation (FR-AD-03).
func (s *Service) AdminListCards(ctx context.Context, filter AdminListFilter) ([]Card, int64, error) {
	return s.repo.ListAdmin(ctx, filter)
}

// AdminModerateCard updates moderation_status independently from user is_published.
func (s *Service) AdminModerateCard(ctx context.Context, cardID uuid.UUID, req AdminModerationRequest) (*Card, error) {
	var note *string
	if req.ModerationNote != nil {
		trimmed := strings.TrimSpace(*req.ModerationNote)
		if trimmed != "" {
			note = &trimmed
		}
	}
	updated, err := s.repo.UpdateModeration(ctx, cardID, req.ModerationStatus, note)
	if err != nil {
		return nil, err
	}
	return s.hydrateCard(ctx, updated, false)
}

func (s *Service) validateLinkedCard(ctx context.Context, userID, selfID uuid.UUID, cardType string, linkedID *uuid.UUID) error {
	if linkedID == nil {
		return nil
	}
	if cardType != CardTypePersonal {
		return ErrInvalidLinkedCard
	}
	if selfID != uuid.Nil && *linkedID == selfID {
		return ErrInvalidLinkedCard
	}

	target, err := s.repo.GetByIDForUser(ctx, *linkedID, userID)
	if err != nil {
		if errors.Is(err, ErrCardNotFound) {
			return ErrInvalidLinkedCard
		}
		return err
	}
	if target.CardType != CardTypeBusiness {
		return ErrInvalidLinkedCard
	}
	return nil
}

func (s *Service) hydrateCard(ctx context.Context, c *Card, publicOnlyLinked bool) (*Card, error) {
	if preset, err := s.themes.GetPresetByID(ctx, c.ThemePresetID); err == nil {
		c.ThemePreset = preset
	}

	links, err := s.repo.ListLinks(ctx, c.ID)
	if err != nil {
		return nil, err
	}
	c.Links = links

	socials, err := s.repo.ListSocials(ctx, c.ID)
	if err != nil {
		return nil, err
	}
	c.Socials = socials

	if c.LinkedCardID != nil {
		linked, err := s.repo.GetByID(ctx, *c.LinkedCardID)
		if err == nil && linked != nil {
			if !publicOnlyLinked || (linked.IsPublished && linked.ModerationStatus == ModerationActive) {
				var bd BusinessCardData
				_ = json.Unmarshal(linked.CardData, &bd)
				c.LinkedCard = &LinkedSummary{
					ID:          linked.ID,
					Slug:        linked.Slug,
					CardType:    linked.CardType,
					DisplayName: bd.DisplayName,
					Company:     bd.Company,
				}
			}
		}
	}

	return c, nil
}

func lockedLayoutForType(cardType string) string {
	if cardType == CardTypeBusiness {
		return LayoutLeftRailSplit
	}
	return LayoutBalancedBanner
}

func isPremiumTheme(p *ThemeInfo) bool {
	return p.TierRequired == "premium" || p.PackSlug == "pastel-pack"
}
