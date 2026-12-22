package analytics

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Repository manages persistence strictly for `card_events`.
type Repository interface {
	InsertEvent(ctx context.Context, ev Event) error
	GetCardSummary(ctx context.Context, cardID uuid.UUID, since time.Time, rangeLabel string) (*CardSummary, error)
	CountEventsSince(ctx context.Context, since time.Time) (int64, error)
}

// PostgresRepository implements Repository using pgxpool.
type PostgresRepository struct {
	pool *pgxpool.Pool
}

func NewPostgresRepository(pool *pgxpool.Pool) *PostgresRepository {
	return &PostgresRepository{pool: pool}
}

func (r *PostgresRepository) InsertEvent(ctx context.Context, ev Event) error {
	meta := ev.Metadata
	if len(meta) == 0 {
		meta = json.RawMessage(`{}`)
	}

	const query = `
		INSERT INTO card_events (card_id, event_type, target_id, referrer_host, device_type, metadata)
		VALUES ($1, $2, $3, NULLIF($4, ''), $5, $6)
	`
	if _, err := r.pool.Exec(ctx, query,
		ev.CardID, ev.EventType, ev.TargetID, ev.ReferrerHost, ev.DeviceType, meta,
	); err != nil {
		return fmt.Errorf("insert card event: %w", err)
	}
	return nil
}

func (r *PostgresRepository) GetCardSummary(ctx context.Context, cardID uuid.UUID, since time.Time, rangeLabel string) (*CardSummary, error) {
	summary := &CardSummary{
		CardID:       cardID,
		Range:        rangeLabel,
		Totals:       make(map[string]int64),
		Daily:        make([]DailyPoint, 0),
		TopTargets:   make([]TargetStat, 0),
		Devices:      make(map[string]int64),
		TopReferrers: make([]ReferrerStat, 0),
	}

	// 1. Totals per event_type
	rows, err := r.pool.Query(ctx, `
		SELECT event_type, COUNT(*)
		FROM card_events
		WHERE card_id = $1 AND occurred_at >= $2
		GROUP BY event_type
	`, cardID, since)
	if err != nil {
		return nil, fmt.Errorf("query event totals: %w", err)
	}
	for rows.Next() {
		var et string
		var cnt int64
		if err := rows.Scan(&et, &cnt); err != nil {
			rows.Close()
			return nil, fmt.Errorf("scan event total: %w", err)
		}
		summary.Totals[et] = cnt
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, err
	}

	// 2. Daily timeseries (views vs interactions)
	dRows, err := r.pool.Query(ctx, `
		SELECT
			TO_CHAR(DATE_TRUNC('day', occurred_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
			COUNT(*) FILTER (WHERE event_type = 'view') AS views,
			COUNT(*) FILTER (WHERE event_type <> 'view') AS interactions
		FROM card_events
		WHERE card_id = $1 AND occurred_at >= $2
		GROUP BY 1
		ORDER BY 1 ASC
	`, cardID, since)
	if err != nil {
		return nil, fmt.Errorf("query daily analytics: %w", err)
	}
	for dRows.Next() {
		var pt DailyPoint
		if err := dRows.Scan(&pt.Date, &pt.Views, &pt.Interactions); err != nil {
			dRows.Close()
			return nil, fmt.Errorf("scan daily point: %w", err)
		}
		summary.Daily = append(summary.Daily, pt)
	}
	dRows.Close()
	if err := dRows.Err(); err != nil {
		return nil, err
	}

	// 3. Top clicked link/social targets
	tRows, err := r.pool.Query(ctx, `
		SELECT target_id, event_type, COUNT(*) AS clicks
		FROM card_events
		WHERE card_id = $1 AND occurred_at >= $2 AND target_id IS NOT NULL
		GROUP BY target_id, event_type
		ORDER BY clicks DESC
		LIMIT 10
	`, cardID, since)
	if err != nil {
		return nil, fmt.Errorf("query top targets: %w", err)
	}
	for tRows.Next() {
		var ts TargetStat
		if err := tRows.Scan(&ts.TargetID, &ts.EventType, &ts.Clicks); err != nil {
			tRows.Close()
			return nil, fmt.Errorf("scan target stat: %w", err)
		}
		summary.TopTargets = append(summary.TopTargets, ts)
	}
	tRows.Close()
	if err := tRows.Err(); err != nil {
		return nil, err
	}

	// 4. Device breakdown
	devRows, err := r.pool.Query(ctx, `
		SELECT device_type, COUNT(*)
		FROM card_events
		WHERE card_id = $1 AND occurred_at >= $2
		GROUP BY device_type
	`, cardID, since)
	if err != nil {
		return nil, fmt.Errorf("query device stats: %w", err)
	}
	for devRows.Next() {
		var dt string
		var cnt int64
		if err := devRows.Scan(&dt, &cnt); err != nil {
			devRows.Close()
			return nil, fmt.Errorf("scan device stat: %w", err)
		}
		summary.Devices[dt] = cnt
	}
	devRows.Close()
	if err := devRows.Err(); err != nil {
		return nil, err
	}

	// 5. Top referrers
	refRows, err := r.pool.Query(ctx, `
		SELECT referrer_host, COUNT(*) AS cnt
		FROM card_events
		WHERE card_id = $1 AND occurred_at >= $2 AND referrer_host IS NOT NULL
		GROUP BY referrer_host
		ORDER BY cnt DESC
		LIMIT 10
	`, cardID, since)
	if err != nil {
		return nil, fmt.Errorf("query referrer stats: %w", err)
	}
	for refRows.Next() {
		var rs ReferrerStat
		if err := refRows.Scan(&rs.Host, &rs.Count); err != nil {
			refRows.Close()
			return nil, fmt.Errorf("scan referrer stat: %w", err)
		}
		summary.TopReferrers = append(summary.TopReferrers, rs)
	}
	refRows.Close()
	if err := refRows.Err(); err != nil {
		return nil, err
	}

	return summary, nil
}

func (r *PostgresRepository) CountEventsSince(ctx context.Context, since time.Time) (int64, error) {
	var total int64
	if err := r.pool.QueryRow(ctx, `SELECT COUNT(*) FROM card_events WHERE occurred_at >= $1`, since).Scan(&total); err != nil {
		return 0, fmt.Errorf("count recent events: %w", err)
	}
	return total, nil
}
