package theme

import (
	"context"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Repository manages persistence strictly for `theme_packs` and `theme_presets`.
type Repository interface {
	ListPacksWithPresets(ctx context.Context, activeOnly bool) ([]ThemePack, error)
	GetPresetBySlug(ctx context.Context, slug string, activeOnly bool) (*ThemePreset, error)
	GetPresetByID(ctx context.Context, id uuid.UUID) (*ThemePreset, error)
	PackExists(ctx context.Context, packID uuid.UUID) (bool, error)
	CreatePreset(ctx context.Context, p *ThemePreset) (*ThemePreset, error)
	UpdatePreset(ctx context.Context, p *ThemePreset) (*ThemePreset, error)
}

// PostgresRepository implements Repository using pgxpool.
type PostgresRepository struct {
	pool *pgxpool.Pool
}

func NewPostgresRepository(pool *pgxpool.Pool) *PostgresRepository {
	return &PostgresRepository{pool: pool}
}

func (r *PostgresRepository) ListPacksWithPresets(ctx context.Context, activeOnly bool) ([]ThemePack, error) {
	packQuery := `
		SELECT id, slug, name, tier_required, sort_order, is_active, created_at, updated_at
		FROM theme_packs
	`
	if activeOnly {
		packQuery += ` WHERE is_active = TRUE`
	}
	packQuery += ` ORDER BY sort_order ASC, created_at ASC`

	rows, err := r.pool.Query(ctx, packQuery)
	if err != nil {
		return nil, fmt.Errorf("list theme packs: %w", err)
	}
	defer rows.Close()

	packs := make([]ThemePack, 0)
	packIndex := make(map[uuid.UUID]int)
	for rows.Next() {
		var p ThemePack
		if err := rows.Scan(
			&p.ID,
			&p.Slug,
			&p.Name,
			&p.TierRequired,
			&p.SortOrder,
			&p.IsActive,
			&p.CreatedAt,
			&p.UpdatedAt,
		); err != nil {
			return nil, fmt.Errorf("scan theme pack: %w", err)
		}
		p.Presets = make([]ThemePreset, 0)
		packIndex[p.ID] = len(packs)
		packs = append(packs, p)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate theme packs: %w", err)
	}

	if len(packs) == 0 {
		return packs, nil
	}

	presetQuery := `
		SELECT tp.id, tp.pack_id, pk.slug, pk.tier_required, tp.slug, tp.name, tp.tier_label,
		       tp.font_display, tp.font_body, tp.font_meta, tp.icon_set,
		       tp.card_radius_px, tp.inner_radius_px, tp.tokens, tp.sort_order, tp.is_active,
		       tp.created_at, tp.updated_at
		FROM theme_presets tp
		JOIN theme_packs pk ON pk.id = tp.pack_id
	`
	if activeOnly {
		presetQuery += ` WHERE tp.is_active = TRUE AND pk.is_active = TRUE`
	}
	presetQuery += ` ORDER BY tp.sort_order ASC, tp.created_at ASC`

	pRows, err := r.pool.Query(ctx, presetQuery)
	if err != nil {
		return nil, fmt.Errorf("list theme presets: %w", err)
	}
	defer pRows.Close()

	for pRows.Next() {
		var pr ThemePreset
		if err := pRows.Scan(
			&pr.ID,
			&pr.PackID,
			&pr.PackSlug,
			&pr.TierRequired,
			&pr.Slug,
			&pr.Name,
			&pr.TierLabel,
			&pr.FontDisplay,
			&pr.FontBody,
			&pr.FontMeta,
			&pr.IconSet,
			&pr.CardRadiusPx,
			&pr.InnerRadiusPx,
			&pr.Tokens,
			&pr.SortOrder,
			&pr.IsActive,
			&pr.CreatedAt,
			&pr.UpdatedAt,
		); err != nil {
			return nil, fmt.Errorf("scan theme preset: %w", err)
		}
		if idx, ok := packIndex[pr.PackID]; ok {
			packs[idx].Presets = append(packs[idx].Presets, pr)
		}
	}
	if err := pRows.Err(); err != nil {
		return nil, fmt.Errorf("iterate theme presets: %w", err)
	}

	return packs, nil
}

func (r *PostgresRepository) GetPresetBySlug(ctx context.Context, slug string, activeOnly bool) (*ThemePreset, error) {
	query := `
		SELECT tp.id, tp.pack_id, pk.slug, pk.tier_required, tp.slug, tp.name, tp.tier_label,
		       tp.font_display, tp.font_body, tp.font_meta, tp.icon_set,
		       tp.card_radius_px, tp.inner_radius_px, tp.tokens, tp.sort_order, tp.is_active,
		       tp.created_at, tp.updated_at
		FROM theme_presets tp
		JOIN theme_packs pk ON pk.id = tp.pack_id
		WHERE tp.slug = $1
	`
	if activeOnly {
		query += ` AND tp.is_active = TRUE AND pk.is_active = TRUE`
	}
	return r.scanPreset(ctx, query, slug)
}

func (r *PostgresRepository) GetPresetByID(ctx context.Context, id uuid.UUID) (*ThemePreset, error) {
	const query = `
		SELECT tp.id, tp.pack_id, pk.slug, pk.tier_required, tp.slug, tp.name, tp.tier_label,
		       tp.font_display, tp.font_body, tp.font_meta, tp.icon_set,
		       tp.card_radius_px, tp.inner_radius_px, tp.tokens, tp.sort_order, tp.is_active,
		       tp.created_at, tp.updated_at
		FROM theme_presets tp
		JOIN theme_packs pk ON pk.id = tp.pack_id
		WHERE tp.id = $1
	`
	return r.scanPreset(ctx, query, id)
}

func (r *PostgresRepository) PackExists(ctx context.Context, packID uuid.UUID) (bool, error) {
	var exists bool
	if err := r.pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM theme_packs WHERE id = $1)`, packID).Scan(&exists); err != nil {
		return false, fmt.Errorf("check theme pack exists: %w", err)
	}
	return exists, nil
}

func (r *PostgresRepository) CreatePreset(ctx context.Context, p *ThemePreset) (*ThemePreset, error) {
	const query = `
		INSERT INTO theme_presets (
			pack_id, slug, name, tier_label,
			font_display, font_body, font_meta, icon_set,
			card_radius_px, inner_radius_px, tokens, sort_order, is_active
		)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
		RETURNING id
	`
	var newID uuid.UUID
	err := r.pool.QueryRow(ctx, query,
		p.PackID, p.Slug, p.Name, p.TierLabel,
		p.FontDisplay, p.FontBody, p.FontMeta, p.IconSet,
		p.CardRadiusPx, p.InnerRadiusPx, p.Tokens, p.SortOrder, p.IsActive,
	).Scan(&newID)
	if err != nil {
		if isUniqueViolation(err) {
			return nil, ErrPresetSlugTaken
		}
		return nil, fmt.Errorf("create theme preset: %w", err)
	}
	return r.GetPresetByID(ctx, newID)
}

func (r *PostgresRepository) UpdatePreset(ctx context.Context, p *ThemePreset) (*ThemePreset, error) {
	const query = `
		UPDATE theme_presets
		SET pack_id = $2, slug = $3, name = $4, tier_label = $5,
		    font_display = $6, font_body = $7, font_meta = $8, icon_set = $9,
		    card_radius_px = $10, inner_radius_px = $11, tokens = $12,
		    sort_order = $13, is_active = $14
		WHERE id = $1
	`
	tag, err := r.pool.Exec(ctx, query,
		p.ID, p.PackID, p.Slug, p.Name, p.TierLabel,
		p.FontDisplay, p.FontBody, p.FontMeta, p.IconSet,
		p.CardRadiusPx, p.InnerRadiusPx, p.Tokens, p.SortOrder, p.IsActive,
	)
	if err != nil {
		if isUniqueViolation(err) {
			return nil, ErrPresetSlugTaken
		}
		return nil, fmt.Errorf("update theme preset: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return nil, ErrPresetNotFound
	}
	return r.GetPresetByID(ctx, p.ID)
}

func (r *PostgresRepository) scanPreset(ctx context.Context, query string, arg any) (*ThemePreset, error) {
	var pr ThemePreset
	err := r.pool.QueryRow(ctx, query, arg).Scan(
		&pr.ID,
		&pr.PackID,
		&pr.PackSlug,
		&pr.TierRequired,
		&pr.Slug,
		&pr.Name,
		&pr.TierLabel,
		&pr.FontDisplay,
		&pr.FontBody,
		&pr.FontMeta,
		&pr.IconSet,
		&pr.CardRadiusPx,
		&pr.InnerRadiusPx,
		&pr.Tokens,
		&pr.SortOrder,
		&pr.IsActive,
		&pr.CreatedAt,
		&pr.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrPresetNotFound
		}
		return nil, fmt.Errorf("get theme preset: %w", err)
	}
	return &pr, nil
}

func isUniqueViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505"
}
