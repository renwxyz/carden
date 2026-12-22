package media

import (
	"context"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Repository manages persistence strictly for `media_assets`.
type Repository interface {
	Create(ctx context.Context, asset *Asset) (*Asset, error)
	ListByUser(ctx context.Context, userID uuid.UUID) ([]Asset, error)
	GetByIDForUser(ctx context.Context, id, userID uuid.UUID) (*Asset, error)
	DeleteForUser(ctx context.Context, id, userID uuid.UUID) error
}

// PostgresRepository implements Repository using pgxpool.
type PostgresRepository struct {
	pool *pgxpool.Pool
}

func NewPostgresRepository(pool *pgxpool.Pool) *PostgresRepository {
	return &PostgresRepository{pool: pool}
}

func (r *PostgresRepository) Create(ctx context.Context, a *Asset) (*Asset, error) {
	const query = `
		INSERT INTO media_assets (user_id, card_id, purpose, storage_key, public_url, mime_type, size_bytes)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
		RETURNING id, user_id, card_id, purpose, storage_key, public_url, mime_type, size_bytes, created_at
	`
	var out Asset
	err := r.pool.QueryRow(ctx, query,
		a.UserID, a.CardID, a.Purpose, a.StorageKey, a.PublicURL, a.MimeType, a.SizeBytes,
	).Scan(
		&out.ID, &out.UserID, &out.CardID, &out.Purpose,
		&out.StorageKey, &out.PublicURL, &out.MimeType, &out.SizeBytes, &out.CreatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("create media asset: %w", err)
	}
	return &out, nil
}

func (r *PostgresRepository) ListByUser(ctx context.Context, userID uuid.UUID) ([]Asset, error) {
	const query = `
		SELECT id, user_id, card_id, purpose, storage_key, public_url, mime_type, size_bytes, created_at
		FROM media_assets
		WHERE user_id = $1
		ORDER BY created_at DESC
		LIMIT 100
	`
	rows, err := r.pool.Query(ctx, query, userID)
	if err != nil {
		return nil, fmt.Errorf("list media assets: %w", err)
	}
	defer rows.Close()

	out := make([]Asset, 0)
	for rows.Next() {
		var a Asset
		if err := rows.Scan(
			&a.ID, &a.UserID, &a.CardID, &a.Purpose,
			&a.StorageKey, &a.PublicURL, &a.MimeType, &a.SizeBytes, &a.CreatedAt,
		); err != nil {
			return nil, fmt.Errorf("scan media asset: %w", err)
		}
		out = append(out, a)
	}
	return out, rows.Err()
}

func (r *PostgresRepository) GetByIDForUser(ctx context.Context, id, userID uuid.UUID) (*Asset, error) {
	const query = `
		SELECT id, user_id, card_id, purpose, storage_key, public_url, mime_type, size_bytes, created_at
		FROM media_assets
		WHERE id = $1 AND user_id = $2
	`
	var a Asset
	err := r.pool.QueryRow(ctx, query, id, userID).Scan(
		&a.ID, &a.UserID, &a.CardID, &a.Purpose,
		&a.StorageKey, &a.PublicURL, &a.MimeType, &a.SizeBytes, &a.CreatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrAssetNotFound
		}
		return nil, fmt.Errorf("get media asset: %w", err)
	}
	return &a, nil
}

func (r *PostgresRepository) DeleteForUser(ctx context.Context, id, userID uuid.UUID) error {
	tag, err := r.pool.Exec(ctx, `DELETE FROM media_assets WHERE id = $1 AND user_id = $2`, id, userID)
	if err != nil {
		return fmt.Errorf("delete media asset: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrAssetNotFound
	}
	return nil
}
