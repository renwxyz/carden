package theme

import (
	"context"
	"encoding/json"
	"strings"

	"github.com/google/uuid"
)

// Service encapsulates theme catalog lookup and admin management rules.
type Service struct {
	repo Repository
}

func NewService(repo Repository) *Service {
	return &Service{repo: repo}
}

func (s *Service) ListPublicPacks(ctx context.Context) ([]ThemePack, error) {
	return s.repo.ListPacksWithPresets(ctx, true)
}

func (s *Service) ListAdminPacks(ctx context.Context) ([]ThemePack, error) {
	return s.repo.ListPacksWithPresets(ctx, false)
}

func (s *Service) GetPublicPresetBySlug(ctx context.Context, slug string) (*ThemePreset, error) {
	return s.repo.GetPresetBySlug(ctx, strings.ToLower(strings.TrimSpace(slug)), true)
}

// GetPresetByID retrieves preset metadata & tier_required (used by card module via port).
func (s *Service) GetPresetByID(ctx context.Context, id uuid.UUID) (*ThemePreset, error) {
	return s.repo.GetPresetByID(ctx, id)
}

func (s *Service) AdminCreatePreset(ctx context.Context, req CreatePresetRequest) (*ThemePreset, error) {
	if !isJSONObject(req.Tokens) {
		return nil, ErrInvalidTokensJSON
	}

	exists, err := s.repo.PackExists(ctx, req.PackID)
	if err != nil {
		return nil, err
	}
	if !exists {
		return nil, ErrPackNotFound
	}

	isActive := true
	if req.IsActive != nil {
		isActive = *req.IsActive
	}

	p := &ThemePreset{
		PackID:        req.PackID,
		Slug:          strings.ToLower(strings.TrimSpace(req.Slug)),
		Name:          strings.TrimSpace(req.Name),
		TierLabel:     strings.TrimSpace(req.TierLabel),
		FontDisplay:   strings.TrimSpace(req.FontDisplay),
		FontBody:      strings.TrimSpace(req.FontBody),
		FontMeta:      strings.TrimSpace(req.FontMeta),
		IconSet:       req.IconSet,
		CardRadiusPx:  req.CardRadiusPx,
		InnerRadiusPx: req.InnerRadiusPx,
		Tokens:        req.Tokens,
		SortOrder:     req.SortOrder,
		IsActive:      isActive,
	}

	return s.repo.CreatePreset(ctx, p)
}

func (s *Service) AdminUpdatePreset(ctx context.Context, id uuid.UUID, req UpdatePresetRequest) (*ThemePreset, error) {
	existing, err := s.repo.GetPresetByID(ctx, id)
	if err != nil {
		return nil, err
	}

	if req.PackID != nil && *req.PackID != existing.PackID {
		exists, err := s.repo.PackExists(ctx, *req.PackID)
		if err != nil {
			return nil, err
		}
		if !exists {
			return nil, ErrPackNotFound
		}
		existing.PackID = *req.PackID
	}
	if req.Slug != nil {
		existing.Slug = strings.ToLower(strings.TrimSpace(*req.Slug))
	}
	if req.Name != nil {
		existing.Name = strings.TrimSpace(*req.Name)
	}
	if req.TierLabel != nil {
		existing.TierLabel = strings.TrimSpace(*req.TierLabel)
	}
	if req.FontDisplay != nil {
		existing.FontDisplay = strings.TrimSpace(*req.FontDisplay)
	}
	if req.FontBody != nil {
		existing.FontBody = strings.TrimSpace(*req.FontBody)
	}
	if req.FontMeta != nil {
		existing.FontMeta = strings.TrimSpace(*req.FontMeta)
	}
	if req.IconSet != nil {
		existing.IconSet = *req.IconSet
	}
	if req.CardRadiusPx != nil {
		existing.CardRadiusPx = *req.CardRadiusPx
	}
	if req.InnerRadiusPx != nil {
		existing.InnerRadiusPx = *req.InnerRadiusPx
	}
	if req.Tokens != nil {
		if !isJSONObject(*req.Tokens) {
			return nil, ErrInvalidTokensJSON
		}
		existing.Tokens = *req.Tokens
	}
	if req.SortOrder != nil {
		existing.SortOrder = *req.SortOrder
	}
	if req.IsActive != nil {
		existing.IsActive = *req.IsActive
	}

	return s.repo.UpdatePreset(ctx, existing)
}

func isJSONObject(raw json.RawMessage) bool {
	if len(raw) == 0 {
		return false
	}
	var m map[string]any
	return json.Unmarshal(raw, &m) == nil && m != nil
}
