package card

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Repository manages persistence strictly for `cards`, `card_links`, and `card_socials`.
type Repository interface {
	Create(ctx context.Context, c *Card) (*Card, error)
	GetByIDForUser(ctx context.Context, id, userID uuid.UUID) (*Card, error)
	GetByID(ctx context.Context, id uuid.UUID) (*Card, error)
	GetPublicBySlug(ctx context.Context, slug string) (*Card, error)
	GetPublicCardIDBySlug(ctx context.Context, slug string) (uuid.UUID, error)
	IsCardOwnedByUser(ctx context.Context, cardID, userID uuid.UUID) (bool, error)
	ListByUser(ctx context.Context, userID uuid.UUID, cardType string) ([]Card, error)
	CountByUserGrouped(ctx context.Context, userID uuid.UUID) (personal int, business int, err error)
	IsSlugTaken(ctx context.Context, slug string, excludeCardID *uuid.UUID) (bool, error)
	Update(ctx context.Context, c *Card) (*Card, error)
	UpdatePublish(ctx context.Context, id, userID uuid.UUID, isPublished bool) (*Card, error)
	DeleteForUser(ctx context.Context, id, userID uuid.UUID) error

	ListLinks(ctx context.Context, cardID uuid.UUID) ([]CardLink, error)
	ReplaceLinks(ctx context.Context, cardID uuid.UUID, links []CardLink) ([]CardLink, error)
	ListSocials(ctx context.Context, cardID uuid.UUID) ([]CardSocial, error)
	ReplaceSocials(ctx context.Context, cardID uuid.UUID, socials []CardSocial) ([]CardSocial, error)

	ListAdmin(ctx context.Context, filter AdminListFilter) ([]Card, int64, error)
	UpdateModeration(ctx context.Context, id uuid.UUID, status string, note *string) (*Card, error)
	GetPlatformStats(ctx context.Context) (PlatformStats, error)
}

// PostgresRepository implements Repository using pgxpool.
type PostgresRepository struct {
	pool *pgxpool.Pool
}

func NewPostgresRepository(pool *pgxpool.Pool) *PostgresRepository {
	return &PostgresRepository{pool: pool}
}

func (r *PostgresRepository) Create(ctx context.Context, c *Card) (*Card, error) {
	const query = `
		INSERT INTO cards (
			user_id, theme_preset_id, linked_card_id, card_type, layout_preset,
			slug, is_published, moderation_status, card_data, theme_overrides
		)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
		RETURNING id, user_id, theme_preset_id, linked_card_id, card_type, layout_preset,
		          slug, is_published, moderation_status, moderation_note,
		          card_data, theme_overrides, created_at, updated_at
	`
	created, err := scanCardRow(r.pool.QueryRow(ctx, query,
		c.UserID, c.ThemePresetID, c.LinkedCardID, c.CardType, c.LayoutPreset,
		c.Slug, c.IsPublished, c.ModerationStatus, ensureJSONObject(c.CardData), ensureJSONObject(c.ThemeOverrides),
	))
	if err != nil {
		if isUniqueViolation(err) {
			return nil, ErrSlugTaken
		}
		return nil, err
	}
	return created, nil
}

func (r *PostgresRepository) GetByIDForUser(ctx context.Context, id, userID uuid.UUID) (*Card, error) {
	const query = `
		SELECT id, user_id, theme_preset_id, linked_card_id, card_type, layout_preset,
		       slug, is_published, moderation_status, moderation_note,
		       card_data, theme_overrides, created_at, updated_at
		FROM cards
		WHERE id = $1 AND user_id = $2
	`
	return scanCardRow(r.pool.QueryRow(ctx, query, id, userID))
}

func (r *PostgresRepository) GetByID(ctx context.Context, id uuid.UUID) (*Card, error) {
	const query = `
		SELECT id, user_id, theme_preset_id, linked_card_id, card_type, layout_preset,
		       slug, is_published, moderation_status, moderation_note,
		       card_data, theme_overrides, created_at, updated_at
		FROM cards
		WHERE id = $1
	`
	return scanCardRow(r.pool.QueryRow(ctx, query, id))
}

func (r *PostgresRepository) GetPublicBySlug(ctx context.Context, slug string) (*Card, error) {
	const query = `
		SELECT id, user_id, theme_preset_id, linked_card_id, card_type, layout_preset,
		       slug, is_published, moderation_status, moderation_note,
		       card_data, theme_overrides, created_at, updated_at
		FROM cards
		WHERE LOWER(slug) = LOWER($1)
		  AND is_published = TRUE
		  AND moderation_status = 'active'
	`
	return scanCardRow(r.pool.QueryRow(ctx, query, slug))
}

func (r *PostgresRepository) GetPublicCardIDBySlug(ctx context.Context, slug string) (uuid.UUID, error) {
	const query = `
		SELECT id
		FROM cards
		WHERE LOWER(slug) = LOWER($1)
		  AND is_published = TRUE
		  AND moderation_status = 'active'
	`
	var id uuid.UUID
	if err := r.pool.QueryRow(ctx, query, slug).Scan(&id); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return uuid.Nil, ErrCardNotFound
		}
		return uuid.Nil, fmt.Errorf("get public card id by slug: %w", err)
	}
	return id, nil
}

func (r *PostgresRepository) IsCardOwnedByUser(ctx context.Context, cardID, userID uuid.UUID) (bool, error) {
	var owned bool
	if err := r.pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM cards WHERE id = $1 AND user_id = $2)`, cardID, userID).Scan(&owned); err != nil {
		return false, fmt.Errorf("check card ownership: %w", err)
	}
	return owned, nil
}

func (r *PostgresRepository) ListByUser(ctx context.Context, userID uuid.UUID, cardType string) ([]Card, error) {
	query := `
		SELECT id, user_id, theme_preset_id, linked_card_id, card_type, layout_preset,
		       slug, is_published, moderation_status, moderation_note,
		       card_data, theme_overrides, created_at, updated_at
		FROM cards
		WHERE user_id = $1
	`
	args := []any{userID}
	if cardType != "" {
		query += ` AND card_type = $2`
		args = append(args, cardType)
	}
	query += ` ORDER BY created_at DESC`

	rows, err := r.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, fmt.Errorf("list user cards: %w", err)
	}
	defer rows.Close()

	cards := make([]Card, 0)
	for rows.Next() {
		c, err := scanCard(rows)
		if err != nil {
			return nil, err
		}
		cards = append(cards, *c)
	}
	return cards, rows.Err()
}

func (r *PostgresRepository) CountByUserGrouped(ctx context.Context, userID uuid.UUID) (personal int, business int, err error) {
	const query = `
		SELECT card_type, COUNT(*)
		FROM cards
		WHERE user_id = $1
		GROUP BY card_type
	`
	rows, err := r.pool.Query(ctx, query, userID)
	if err != nil {
		return 0, 0, fmt.Errorf("count user cards: %w", err)
	}
	defer rows.Close()

	for rows.Next() {
		var ct string
		var cnt int
		if err := rows.Scan(&ct, &cnt); err != nil {
			return 0, 0, fmt.Errorf("scan card count: %w", err)
		}
		switch ct {
		case CardTypePersonal:
			personal = cnt
		case CardTypeBusiness:
			business = cnt
		}
	}
	return personal, business, rows.Err()
}

func (r *PostgresRepository) IsSlugTaken(ctx context.Context, slug string, excludeCardID *uuid.UUID) (bool, error) {
	var taken bool
	if excludeCardID != nil {
		err := r.pool.QueryRow(ctx,
			`SELECT EXISTS(SELECT 1 FROM cards WHERE LOWER(slug) = LOWER($1) AND id <> $2)`,
			slug, *excludeCardID,
		).Scan(&taken)
		if err != nil {
			return false, fmt.Errorf("check slug taken: %w", err)
		}
		return taken, nil
	}

	err := r.pool.QueryRow(ctx,
		`SELECT EXISTS(SELECT 1 FROM cards WHERE LOWER(slug) = LOWER($1))`,
		slug,
	).Scan(&taken)
	if err != nil {
		return false, fmt.Errorf("check slug taken: %w", err)
	}
	return taken, nil
}

func (r *PostgresRepository) Update(ctx context.Context, c *Card) (*Card, error) {
	const query = `
		UPDATE cards
		SET slug = $3,
		    theme_preset_id = $4,
		    linked_card_id = $5,
		    card_data = $6,
		    theme_overrides = $7
		WHERE id = $1 AND user_id = $2
		RETURNING id, user_id, theme_preset_id, linked_card_id, card_type, layout_preset,
		          slug, is_published, moderation_status, moderation_note,
		          card_data, theme_overrides, created_at, updated_at
	`
	updated, err := scanCardRow(r.pool.QueryRow(ctx, query,
		c.ID, c.UserID, c.Slug, c.ThemePresetID, c.LinkedCardID,
		ensureJSONObject(c.CardData), ensureJSONObject(c.ThemeOverrides),
	))
	if err != nil {
		if isUniqueViolation(err) {
			return nil, ErrSlugTaken
		}
		return nil, err
	}
	return updated, nil
}

func (r *PostgresRepository) UpdatePublish(ctx context.Context, id, userID uuid.UUID, isPublished bool) (*Card, error) {
	const query = `
		UPDATE cards
		SET is_published = $3
		WHERE id = $1 AND user_id = $2
		RETURNING id, user_id, theme_preset_id, linked_card_id, card_type, layout_preset,
		          slug, is_published, moderation_status, moderation_note,
		          card_data, theme_overrides, created_at, updated_at
	`
	return scanCardRow(r.pool.QueryRow(ctx, query, id, userID, isPublished))
}

func (r *PostgresRepository) DeleteForUser(ctx context.Context, id, userID uuid.UUID) error {
	tag, err := r.pool.Exec(ctx, `DELETE FROM cards WHERE id = $1 AND user_id = $2`, id, userID)
	if err != nil {
		return fmt.Errorf("delete card: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrCardNotFound
	}
	return nil
}

func (r *PostgresRepository) ListLinks(ctx context.Context, cardID uuid.UUID) ([]CardLink, error) {
	const query = `
		SELECT id, card_id, kind, title, COALESCE(subtitle, ''), url, is_primary, sort_order, created_at, updated_at
		FROM card_links
		WHERE card_id = $1
		ORDER BY sort_order ASC, created_at ASC
	`
	rows, err := r.pool.Query(ctx, query, cardID)
	if err != nil {
		return nil, fmt.Errorf("list card links: %w", err)
	}
	defer rows.Close()

	out := make([]CardLink, 0)
	for rows.Next() {
		var l CardLink
		if err := rows.Scan(
			&l.ID, &l.CardID, &l.Kind, &l.Title, &l.Subtitle, &l.URL,
			&l.IsPrimary, &l.SortOrder, &l.CreatedAt, &l.UpdatedAt,
		); err != nil {
			return nil, fmt.Errorf("scan card link: %w", err)
		}
		out = append(out, l)
	}
	return out, rows.Err()
}

func (r *PostgresRepository) ReplaceLinks(ctx context.Context, cardID uuid.UUID, links []CardLink) ([]CardLink, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("begin replace links tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if _, err := tx.Exec(ctx, `DELETE FROM card_links WHERE card_id = $1`, cardID); err != nil {
		return nil, fmt.Errorf("clear card links: %w", err)
	}

	out := make([]CardLink, 0, len(links))
	for i, l := range links {
		var inserted CardLink
		err := tx.QueryRow(ctx, `
			INSERT INTO card_links (card_id, kind, title, subtitle, url, is_primary, sort_order)
			VALUES ($1, $2, $3, NULLIF($4, ''), $5, $6, $7)
			RETURNING id, card_id, kind, title, COALESCE(subtitle, ''), url, is_primary, sort_order, created_at, updated_at
		`, cardID, l.Kind, l.Title, l.Subtitle, l.URL, l.IsPrimary, i).Scan(
			&inserted.ID, &inserted.CardID, &inserted.Kind, &inserted.Title, &inserted.Subtitle,
			&inserted.URL, &inserted.IsPrimary, &inserted.SortOrder, &inserted.CreatedAt, &inserted.UpdatedAt,
		)
		if err != nil {
			return nil, fmt.Errorf("insert card link: %w", err)
		}
		out = append(out, inserted)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit replace links tx: %w", err)
	}
	return out, nil
}

func (r *PostgresRepository) ListSocials(ctx context.Context, cardID uuid.UUID) ([]CardSocial, error) {
	const query = `
		SELECT id, card_id, platform, handle_or_url, sort_order, created_at, updated_at
		FROM card_socials
		WHERE card_id = $1
		ORDER BY sort_order ASC, created_at ASC
	`
	rows, err := r.pool.Query(ctx, query, cardID)
	if err != nil {
		return nil, fmt.Errorf("list card socials: %w", err)
	}
	defer rows.Close()

	out := make([]CardSocial, 0)
	for rows.Next() {
		var s CardSocial
		if err := rows.Scan(
			&s.ID, &s.CardID, &s.Platform, &s.HandleOrURL, &s.SortOrder, &s.CreatedAt, &s.UpdatedAt,
		); err != nil {
			return nil, fmt.Errorf("scan card social: %w", err)
		}
		out = append(out, s)
	}
	return out, rows.Err()
}

func (r *PostgresRepository) ReplaceSocials(ctx context.Context, cardID uuid.UUID, socials []CardSocial) ([]CardSocial, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("begin replace socials tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if _, err := tx.Exec(ctx, `DELETE FROM card_socials WHERE card_id = $1`, cardID); err != nil {
		return nil, fmt.Errorf("clear card socials: %w", err)
	}

	out := make([]CardSocial, 0, len(socials))
	for i, s := range socials {
		var inserted CardSocial
		err := tx.QueryRow(ctx, `
			INSERT INTO card_socials (card_id, platform, handle_or_url, sort_order)
			VALUES ($1, $2, $3, $4)
			RETURNING id, card_id, platform, handle_or_url, sort_order, created_at, updated_at
		`, cardID, s.Platform, s.HandleOrURL, i).Scan(
			&inserted.ID, &inserted.CardID, &inserted.Platform, &inserted.HandleOrURL,
			&inserted.SortOrder, &inserted.CreatedAt, &inserted.UpdatedAt,
		)
		if err != nil {
			if isUniqueViolation(err) {
				return nil, ErrDuplicateSocial
			}
			return nil, fmt.Errorf("insert card social: %w", err)
		}
		out = append(out, inserted)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit replace socials tx: %w", err)
	}
	return out, nil
}

func (r *PostgresRepository) ListAdmin(ctx context.Context, filter AdminListFilter) ([]Card, int64, error) {
	var conds []string
	var args []any
	idx := 1

	if q := strings.TrimSpace(filter.Query); q != "" {
		conds = append(conds, fmt.Sprintf("(LOWER(slug) LIKE $%d OR LOWER(COALESCE(card_data->>'display_name', '')) LIKE $%d)", idx, idx))
		args = append(args, "%"+strings.ToLower(q)+"%")
		idx++
	}
	if filter.CardType != "" {
		conds = append(conds, fmt.Sprintf("card_type = $%d", idx))
		args = append(args, filter.CardType)
		idx++
	}
	if filter.ModerationStatus != "" {
		conds = append(conds, fmt.Sprintf("moderation_status = $%d", idx))
		args = append(args, filter.ModerationStatus)
		idx++
	}
	if filter.IsPublished != nil {
		conds = append(conds, fmt.Sprintf("is_published = $%d", idx))
		args = append(args, *filter.IsPublished)
		idx++
	}

	where := ""
	if len(conds) > 0 {
		where = "WHERE " + strings.Join(conds, " AND ")
	}

	var total int64
	if err := r.pool.QueryRow(ctx, "SELECT COUNT(*) FROM cards "+where, args...).Scan(&total); err != nil {
		return nil, 0, fmt.Errorf("count admin cards: %w", err)
	}

	query := fmt.Sprintf(`
		SELECT id, user_id, theme_preset_id, linked_card_id, card_type, layout_preset,
		       slug, is_published, moderation_status, moderation_note,
		       card_data, theme_overrides, created_at, updated_at
		FROM cards
		%s
		ORDER BY created_at DESC
		LIMIT $%d OFFSET $%d
	`, where, idx, idx+1)

	rows, err := r.pool.Query(ctx, query, append(append([]any{}, args...), filter.Limit, filter.Offset)...)
	if err != nil {
		return nil, 0, fmt.Errorf("list admin cards: %w", err)
	}
	defer rows.Close()

	cards := make([]Card, 0)
	for rows.Next() {
		c, err := scanCard(rows)
		if err != nil {
			return nil, 0, err
		}
		cards = append(cards, *c)
	}
	return cards, total, rows.Err()
}

func (r *PostgresRepository) UpdateModeration(ctx context.Context, id uuid.UUID, status string, note *string) (*Card, error) {
	const query = `
		UPDATE cards
		SET moderation_status = $2,
		    moderation_note = $3
		WHERE id = $1
		RETURNING id, user_id, theme_preset_id, linked_card_id, card_type, layout_preset,
		          slug, is_published, moderation_status, moderation_note,
		          card_data, theme_overrides, created_at, updated_at
	`
	return scanCardRow(r.pool.QueryRow(ctx, query, id, status, note))
}

func (r *PostgresRepository) GetPlatformStats(ctx context.Context) (PlatformStats, error) {
	const query = `
		SELECT
			COUNT(*) AS total_cards,
			COUNT(*) FILTER (WHERE card_type = 'personal') AS personal_cards,
			COUNT(*) FILTER (WHERE card_type = 'business') AS business_cards,
			COUNT(*) FILTER (WHERE is_published = TRUE AND moderation_status = 'active') AS published_cards
		FROM cards
	`
	var st PlatformStats
	if err := r.pool.QueryRow(ctx, query).Scan(
		&st.TotalCards, &st.PersonalCards, &st.BusinessCards, &st.PublishedCards,
	); err != nil {
		return PlatformStats{}, fmt.Errorf("get card platform stats: %w", err)
	}
	return st, nil
}

type rowScanner interface {
	Scan(dest ...any) error
}

func scanCard(s rowScanner) (*Card, error) {
	var c Card
	err := s.Scan(
		&c.ID, &c.UserID, &c.ThemePresetID, &c.LinkedCardID, &c.CardType, &c.LayoutPreset,
		&c.Slug, &c.IsPublished, &c.ModerationStatus, &c.ModerationNote,
		&c.CardData, &c.ThemeOverrides, &c.CreatedAt, &c.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	c.Links = make([]CardLink, 0)
	c.Socials = make([]CardSocial, 0)
	return &c, nil
}

func scanCardRow(row pgx.Row) (*Card, error) {
	c, err := scanCard(row)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrCardNotFound
		}
		return nil, fmt.Errorf("scan card: %w", err)
	}
	return c, nil
}

func ensureJSONObject(raw json.RawMessage) json.RawMessage {
	if len(raw) == 0 {
		return json.RawMessage(`{}`)
	}
	return raw
}

func isUniqueViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505"
}
