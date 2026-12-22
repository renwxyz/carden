package subscription

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Repository manages persistence strictly for `subscription_plans`, `subscriptions`, and `transactions`.
type Repository interface {
	ListPlans(ctx context.Context, activeOnly bool) ([]Plan, error)
	GetPlanByID(ctx context.Context, id uuid.UUID) (*Plan, error)
	GetPlanByCode(ctx context.Context, code string) (*Plan, error)
	CreatePlan(ctx context.Context, p *Plan) (*Plan, error)
	UpdatePlan(ctx context.Context, p *Plan) (*Plan, error)

	GetActiveSubscriptionWithPlan(ctx context.Context, userID uuid.UUID) (*Subscription, *Plan, error)
	ExpireDueSubscriptions(ctx context.Context) ([]uuid.UUID, error)
	ListAdminSubscriptions(ctx context.Context, filter AdminListSubscriptionsFilter) ([]Subscription, int64, error)

	CreateTransaction(ctx context.Context, tx *Transaction) (*Transaction, error)
	GetTransactionByOrderID(ctx context.Context, orderID string) (*Transaction, error)
	GetUserTransactionByOrderID(ctx context.Context, userID uuid.UUID, orderID string) (*Transaction, error)
	ListUserTransactions(ctx context.Context, userID uuid.UUID, limit int) ([]Transaction, error)
	ListAdminTransactions(ctx context.Context, filter AdminListTransactionsFilter) ([]Transaction, int64, error)
	UpdateTransactionStatus(ctx context.Context, orderID, status, providerRef, paymentMethod string, rawPayload json.RawMessage) error
	SettlePaidTransaction(ctx context.Context, orderID, providerRef, paymentMethod string, rawPayload json.RawMessage, paidAt time.Time) (*Subscription, bool, error)
	GetTotalPaidRevenueIDR(ctx context.Context) (int64, error)
}

// PostgresRepository implements Repository using pgxpool.
type PostgresRepository struct {
	pool *pgxpool.Pool
}

func NewPostgresRepository(pool *pgxpool.Pool) *PostgresRepository {
	return &PostgresRepository{pool: pool}
}

func (r *PostgresRepository) ListPlans(ctx context.Context, activeOnly bool) ([]Plan, error) {
	query := `
		SELECT id, code, name, description, tier, price_idr, duration_days,
		       max_personal_cards, max_business_cards, allow_pastel_pack, allow_theme_overrides,
		       features, sort_order, is_featured, is_active, created_at, updated_at
		FROM subscription_plans
	`
	if activeOnly {
		query += ` WHERE is_active = TRUE`
	}
	query += ` ORDER BY sort_order ASC, created_at ASC`

	rows, err := r.pool.Query(ctx, query)
	if err != nil {
		return nil, fmt.Errorf("list subscription plans: %w", err)
	}
	defer rows.Close()

	plans := make([]Plan, 0)
	for rows.Next() {
		p, err := scanPlan(rows)
		if err != nil {
			return nil, err
		}
		plans = append(plans, *p)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate subscription plans: %w", err)
	}
	return plans, nil
}

func (r *PostgresRepository) GetPlanByID(ctx context.Context, id uuid.UUID) (*Plan, error) {
	const query = `
		SELECT id, code, name, description, tier, price_idr, duration_days,
		       max_personal_cards, max_business_cards, allow_pastel_pack, allow_theme_overrides,
		       features, sort_order, is_featured, is_active, created_at, updated_at
		FROM subscription_plans
		WHERE id = $1
	`
	return scanPlanRow(r.pool.QueryRow(ctx, query, id))
}

func (r *PostgresRepository) GetPlanByCode(ctx context.Context, code string) (*Plan, error) {
	const query = `
		SELECT id, code, name, description, tier, price_idr, duration_days,
		       max_personal_cards, max_business_cards, allow_pastel_pack, allow_theme_overrides,
		       features, sort_order, is_featured, is_active, created_at, updated_at
		FROM subscription_plans
		WHERE code = $1
	`
	return scanPlanRow(r.pool.QueryRow(ctx, query, code))
}

func (r *PostgresRepository) CreatePlan(ctx context.Context, p *Plan) (*Plan, error) {
	featuresJSON, err := marshalFeatures(p.Features)
	if err != nil {
		return nil, err
	}

	const query = `
		INSERT INTO subscription_plans (
			code, name, description, tier, price_idr, duration_days,
			max_personal_cards, max_business_cards, allow_pastel_pack, allow_theme_overrides,
			features, sort_order, is_featured, is_active
		)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
		RETURNING id, code, name, description, tier, price_idr, duration_days,
		          max_personal_cards, max_business_cards, allow_pastel_pack, allow_theme_overrides,
		          features, sort_order, is_featured, is_active, created_at, updated_at
	`
	created, err := scanPlanRow(r.pool.QueryRow(ctx, query,
		p.Code, p.Name, p.Description, p.Tier, p.PriceIDR, p.DurationDays,
		p.MaxPersonalCards, p.MaxBusinessCards, p.AllowPastelPack, p.AllowThemeOverrides,
		featuresJSON, p.SortOrder, p.IsFeatured, p.IsActive,
	))
	if err != nil {
		if isUniqueViolation(err) {
			return nil, ErrPlanCodeTaken
		}
		return nil, err
	}
	return created, nil
}

func (r *PostgresRepository) UpdatePlan(ctx context.Context, p *Plan) (*Plan, error) {
	featuresJSON, err := marshalFeatures(p.Features)
	if err != nil {
		return nil, err
	}

	const query = `
		UPDATE subscription_plans
		SET name = $2, description = $3, price_idr = $4, duration_days = $5,
		    max_personal_cards = $6, max_business_cards = $7,
		    allow_pastel_pack = $8, allow_theme_overrides = $9,
		    features = $10, sort_order = $11, is_featured = $12, is_active = $13
		WHERE id = $1
		RETURNING id, code, name, description, tier, price_idr, duration_days,
		          max_personal_cards, max_business_cards, allow_pastel_pack, allow_theme_overrides,
		          features, sort_order, is_featured, is_active, created_at, updated_at
	`
	return scanPlanRow(r.pool.QueryRow(ctx, query,
		p.ID, p.Name, p.Description, p.PriceIDR, p.DurationDays,
		p.MaxPersonalCards, p.MaxBusinessCards, p.AllowPastelPack, p.AllowThemeOverrides,
		featuresJSON, p.SortOrder, p.IsFeatured, p.IsActive,
	))
}

func (r *PostgresRepository) GetActiveSubscriptionWithPlan(ctx context.Context, userID uuid.UUID) (*Subscription, *Plan, error) {
	const query = `
		SELECT
			s.id, s.user_id, s.plan_id, s.plan_tier, s.status,
			s.current_period_start, s.current_period_end, s.created_at, s.updated_at,
			p.id, p.code, p.name, p.description, p.tier, p.price_idr, p.duration_days,
			p.max_personal_cards, p.max_business_cards, p.allow_pastel_pack, p.allow_theme_overrides,
			p.features, p.sort_order, p.is_featured, p.is_active, p.created_at, p.updated_at
		FROM subscriptions s
		JOIN subscription_plans p ON p.id = s.plan_id
		WHERE s.user_id = $1
		  AND s.status = 'active'
		  AND s.current_period_end > NOW()
		LIMIT 1
	`
	var s Subscription
	var p Plan
	var featuresRaw []byte
	err := r.pool.QueryRow(ctx, query, userID).Scan(
		&s.ID, &s.UserID, &s.PlanID, &s.PlanTier, &s.Status,
		&s.CurrentPeriodStart, &s.CurrentPeriodEnd, &s.CreatedAt, &s.UpdatedAt,
		&p.ID, &p.Code, &p.Name, &p.Description, &p.Tier, &p.PriceIDR, &p.DurationDays,
		&p.MaxPersonalCards, &p.MaxBusinessCards, &p.AllowPastelPack, &p.AllowThemeOverrides,
		&featuresRaw, &p.SortOrder, &p.IsFeatured, &p.IsActive, &p.CreatedAt, &p.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil, nil
		}
		return nil, nil, fmt.Errorf("get active subscription: %w", err)
	}
	p.Features = unmarshalFeatures(featuresRaw)
	return &s, &p, nil
}

func (r *PostgresRepository) ExpireDueSubscriptions(ctx context.Context) ([]uuid.UUID, error) {
	const query = `
		UPDATE subscriptions
		SET status = 'expired'
		WHERE status = 'active' AND current_period_end <= NOW()
		RETURNING user_id
	`
	rows, err := r.pool.Query(ctx, query)
	if err != nil {
		return nil, fmt.Errorf("expire due subscriptions: %w", err)
	}
	defer rows.Close()

	var userIDs []uuid.UUID
	for rows.Next() {
		var uid uuid.UUID
		if err := rows.Scan(&uid); err != nil {
			return nil, fmt.Errorf("scan expired subscription user_id: %w", err)
		}
		userIDs = append(userIDs, uid)
	}
	return userIDs, rows.Err()
}

func (r *PostgresRepository) ListAdminSubscriptions(ctx context.Context, filter AdminListSubscriptionsFilter) ([]Subscription, int64, error) {
	var conds []string
	var args []any
	idx := 1

	if filter.Status != "" {
		conds = append(conds, fmt.Sprintf("status = $%d", idx))
		args = append(args, filter.Status)
		idx++
	}
	if filter.PlanTier != "" {
		conds = append(conds, fmt.Sprintf("plan_tier = $%d", idx))
		args = append(args, filter.PlanTier)
		idx++
	}

	where := ""
	if len(conds) > 0 {
		where = "WHERE " + strings.Join(conds, " AND ")
	}

	var total int64
	if err := r.pool.QueryRow(ctx, "SELECT COUNT(*) FROM subscriptions "+where, args...).Scan(&total); err != nil {
		return nil, 0, fmt.Errorf("count subscriptions: %w", err)
	}

	query := fmt.Sprintf(`
		SELECT id, user_id, plan_id, plan_tier, status, current_period_start, current_period_end, created_at, updated_at
		FROM subscriptions
		%s
		ORDER BY created_at DESC
		LIMIT $%d OFFSET $%d
	`, where, idx, idx+1)

	rows, err := r.pool.Query(ctx, query, append(append([]any{}, args...), filter.Limit, filter.Offset)...)
	if err != nil {
		return nil, 0, fmt.Errorf("list subscriptions: %w", err)
	}
	defer rows.Close()

	out := make([]Subscription, 0)
	for rows.Next() {
		var s Subscription
		if err := rows.Scan(
			&s.ID, &s.UserID, &s.PlanID, &s.PlanTier, &s.Status,
			&s.CurrentPeriodStart, &s.CurrentPeriodEnd, &s.CreatedAt, &s.UpdatedAt,
		); err != nil {
			return nil, 0, fmt.Errorf("scan subscription: %w", err)
		}
		out = append(out, s)
	}
	return out, total, rows.Err()
}

func (r *PostgresRepository) CreateTransaction(ctx context.Context, txRec *Transaction) (*Transaction, error) {
	raw := txRec.RawPayload
	if len(raw) == 0 {
		raw = json.RawMessage(`{}`)
	}

	const query = `
		INSERT INTO transactions (
			user_id, plan_id, order_id, provider, provider_ref, payment_method,
			plan_tier, duration_days, amount_idr, status,
			checkout_url, snap_token, raw_payload, expired_at
		)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
		RETURNING id, user_id, plan_id, subscription_id, order_id, provider, provider_ref,
		          payment_method, plan_tier, duration_days, amount_idr, status,
		          checkout_url, snap_token, raw_payload, paid_at, expired_at, created_at, updated_at
	`
	return scanTransactionRow(r.pool.QueryRow(ctx, query,
		txRec.UserID, txRec.PlanID, txRec.OrderID, txRec.Provider, txRec.ProviderRef, txRec.PaymentMethod,
		txRec.PlanTier, txRec.DurationDays, txRec.AmountIDR, txRec.Status,
		txRec.CheckoutURL, txRec.SnapToken, raw, txRec.ExpiredAt,
	))
}

func (r *PostgresRepository) GetTransactionByOrderID(ctx context.Context, orderID string) (*Transaction, error) {
	const query = `
		SELECT id, user_id, plan_id, subscription_id, order_id, provider, provider_ref,
		       payment_method, plan_tier, duration_days, amount_idr, status,
		       checkout_url, snap_token, raw_payload, paid_at, expired_at, created_at, updated_at
		FROM transactions
		WHERE order_id = $1
	`
	return scanTransactionRow(r.pool.QueryRow(ctx, query, orderID))
}

func (r *PostgresRepository) GetUserTransactionByOrderID(ctx context.Context, userID uuid.UUID, orderID string) (*Transaction, error) {
	const query = `
		SELECT id, user_id, plan_id, subscription_id, order_id, provider, provider_ref,
		       payment_method, plan_tier, duration_days, amount_idr, status,
		       checkout_url, snap_token, raw_payload, paid_at, expired_at, created_at, updated_at
		FROM transactions
		WHERE user_id = $1 AND order_id = $2
	`
	return scanTransactionRow(r.pool.QueryRow(ctx, query, userID, orderID))
}

func (r *PostgresRepository) ListUserTransactions(ctx context.Context, userID uuid.UUID, limit int) ([]Transaction, error) {
	const query = `
		SELECT id, user_id, plan_id, subscription_id, order_id, provider, provider_ref,
		       payment_method, plan_tier, duration_days, amount_idr, status,
		       checkout_url, snap_token, raw_payload, paid_at, expired_at, created_at, updated_at
		FROM transactions
		WHERE user_id = $1
		ORDER BY created_at DESC
		LIMIT $2
	`
	rows, err := r.pool.Query(ctx, query, userID, limit)
	if err != nil {
		return nil, fmt.Errorf("list user transactions: %w", err)
	}
	defer rows.Close()

	out := make([]Transaction, 0)
	for rows.Next() {
		tr, err := scanTransaction(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, *tr)
	}
	return out, rows.Err()
}

func (r *PostgresRepository) ListAdminTransactions(ctx context.Context, filter AdminListTransactionsFilter) ([]Transaction, int64, error) {
	var conds []string
	var args []any
	idx := 1

	if filter.Status != "" {
		conds = append(conds, fmt.Sprintf("status = $%d", idx))
		args = append(args, filter.Status)
		idx++
	}
	if filter.Provider != "" {
		conds = append(conds, fmt.Sprintf("provider = $%d", idx))
		args = append(args, filter.Provider)
		idx++
	}

	where := ""
	if len(conds) > 0 {
		where = "WHERE " + strings.Join(conds, " AND ")
	}

	var total int64
	if err := r.pool.QueryRow(ctx, "SELECT COUNT(*) FROM transactions "+where, args...).Scan(&total); err != nil {
		return nil, 0, fmt.Errorf("count transactions: %w", err)
	}

	query := fmt.Sprintf(`
		SELECT id, user_id, plan_id, subscription_id, order_id, provider, provider_ref,
		       payment_method, plan_tier, duration_days, amount_idr, status,
		       checkout_url, snap_token, raw_payload, paid_at, expired_at, created_at, updated_at
		FROM transactions
		%s
		ORDER BY created_at DESC
		LIMIT $%d OFFSET $%d
	`, where, idx, idx+1)

	rows, err := r.pool.Query(ctx, query, append(append([]any{}, args...), filter.Limit, filter.Offset)...)
	if err != nil {
		return nil, 0, fmt.Errorf("list transactions: %w", err)
	}
	defer rows.Close()

	out := make([]Transaction, 0)
	for rows.Next() {
		tr, err := scanTransaction(rows)
		if err != nil {
			return nil, 0, err
		}
		out = append(out, *tr)
	}
	return out, total, rows.Err()
}

func (r *PostgresRepository) UpdateTransactionStatus(ctx context.Context, orderID, status, providerRef, paymentMethod string, rawPayload json.RawMessage) error {
	const query = `
		UPDATE transactions
		SET status = $2,
		    provider_ref = COALESCE(NULLIF($3, ''), provider_ref),
		    payment_method = COALESCE(NULLIF($4, ''), payment_method),
		    raw_payload = $5
		WHERE order_id = $1 AND status <> 'paid'
	`
	_, err := r.pool.Exec(ctx, query, orderID, status, providerRef, paymentMethod, ensureJSON(rawPayload))
	if err != nil {
		return fmt.Errorf("update transaction status: %w", err)
	}
	return nil
}

// SettlePaidTransaction locks the transaction row FOR UPDATE, activates or extends
// the user's active subscription atomically, and returns (sub, newlySettled, err).
func (r *PostgresRepository) SettlePaidTransaction(
	ctx context.Context,
	orderID, providerRef, paymentMethod string,
	rawPayload json.RawMessage,
	paidAt time.Time,
) (*Subscription, bool, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, false, fmt.Errorf("begin settle tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var tr Transaction
	err = tx.QueryRow(ctx, `
		SELECT id, user_id, plan_id, subscription_id, plan_tier, duration_days, status
		FROM transactions
		WHERE order_id = $1
		FOR UPDATE
	`, orderID).Scan(
		&tr.ID, &tr.UserID, &tr.PlanID, &tr.SubscriptionID, &tr.PlanTier, &tr.DurationDays, &tr.Status,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, false, ErrTransactionNotFound
		}
		return nil, false, fmt.Errorf("lock transaction: %w", err)
	}

	// Idempotent guard: already settled previously.
	if tr.Status == TxStatusPaid {
		if err := tx.Commit(ctx); err != nil {
			return nil, false, err
		}
		return nil, false, nil
	}

	// Check if user already has an active subscription to extend rather than conflict on partial unique index.
	var sub Subscription
	err = tx.QueryRow(ctx, `
		SELECT id, user_id, plan_id, plan_tier, status, current_period_start, current_period_end, created_at, updated_at
		FROM subscriptions
		WHERE user_id = $1 AND status = 'active'
		FOR UPDATE
	`, tr.UserID).Scan(
		&sub.ID, &sub.UserID, &sub.PlanID, &sub.PlanTier, &sub.Status,
		&sub.CurrentPeriodStart, &sub.CurrentPeriodEnd, &sub.CreatedAt, &sub.UpdatedAt,
	)

	addDuration := time.Duration(tr.DurationDays) * 24 * time.Hour

	if errors.Is(err, pgx.ErrNoRows) {
		periodStart := paidAt.UTC()
		periodEnd := periodStart.Add(addDuration)
		err = tx.QueryRow(ctx, `
			INSERT INTO subscriptions (user_id, plan_id, plan_tier, status, current_period_start, current_period_end)
			VALUES ($1, $2, $3, 'active', $4, $5)
			RETURNING id, user_id, plan_id, plan_tier, status, current_period_start, current_period_end, created_at, updated_at
		`, tr.UserID, tr.PlanID, tr.PlanTier, periodStart, periodEnd).Scan(
			&sub.ID, &sub.UserID, &sub.PlanID, &sub.PlanTier, &sub.Status,
			&sub.CurrentPeriodStart, &sub.CurrentPeriodEnd, &sub.CreatedAt, &sub.UpdatedAt,
		)
		if err != nil {
			return nil, false, fmt.Errorf("insert active subscription: %w", err)
		}
	} else if err != nil {
		return nil, false, fmt.Errorf("query active subscription: %w", err)
	} else {
		baseEnd := paidAt.UTC()
		if sub.CurrentPeriodEnd.After(baseEnd) {
			baseEnd = sub.CurrentPeriodEnd
		}
		newEnd := baseEnd.Add(addDuration)
		err = tx.QueryRow(ctx, `
			UPDATE subscriptions
			SET plan_id = $2, plan_tier = $3, current_period_end = $4
			WHERE id = $1
			RETURNING id, user_id, plan_id, plan_tier, status, current_period_start, current_period_end, created_at, updated_at
		`, sub.ID, tr.PlanID, tr.PlanTier, newEnd).Scan(
			&sub.ID, &sub.UserID, &sub.PlanID, &sub.PlanTier, &sub.Status,
			&sub.CurrentPeriodStart, &sub.CurrentPeriodEnd, &sub.CreatedAt, &sub.UpdatedAt,
		)
		if err != nil {
			return nil, false, fmt.Errorf("extend active subscription: %w", err)
		}
	}

	_, err = tx.Exec(ctx, `
		UPDATE transactions
		SET status = 'paid',
		    subscription_id = $2,
		    provider_ref = COALESCE(NULLIF($3, ''), provider_ref),
		    payment_method = COALESCE(NULLIF($4, ''), payment_method),
		    raw_payload = $5,
		    paid_at = $6
		WHERE id = $1
	`, tr.ID, sub.ID, providerRef, paymentMethod, ensureJSON(rawPayload), paidAt.UTC())
	if err != nil {
		return nil, false, fmt.Errorf("mark transaction paid: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, false, fmt.Errorf("commit settle tx: %w", err)
	}
	return &sub, true, nil
}

func (r *PostgresRepository) GetTotalPaidRevenueIDR(ctx context.Context) (int64, error) {
	var total int64
	if err := r.pool.QueryRow(ctx, `SELECT COALESCE(SUM(amount_idr), 0) FROM transactions WHERE status = 'paid'`).Scan(&total); err != nil {
		return 0, fmt.Errorf("get total paid revenue: %w", err)
	}
	return total, nil
}

type rowScanner interface {
	Scan(dest ...any) error
}

func scanPlan(s rowScanner) (*Plan, error) {
	var p Plan
	var featuresRaw []byte
	err := s.Scan(
		&p.ID, &p.Code, &p.Name, &p.Description, &p.Tier, &p.PriceIDR, &p.DurationDays,
		&p.MaxPersonalCards, &p.MaxBusinessCards, &p.AllowPastelPack, &p.AllowThemeOverrides,
		&featuresRaw, &p.SortOrder, &p.IsFeatured, &p.IsActive, &p.CreatedAt, &p.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	p.Features = unmarshalFeatures(featuresRaw)
	return &p, nil
}

func scanPlanRow(row pgx.Row) (*Plan, error) {
	p, err := scanPlan(row)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrPlanNotFound
		}
		return nil, fmt.Errorf("scan plan: %w", err)
	}
	return p, nil
}

func scanTransaction(s rowScanner) (*Transaction, error) {
	var tr Transaction
	err := s.Scan(
		&tr.ID, &tr.UserID, &tr.PlanID, &tr.SubscriptionID, &tr.OrderID, &tr.Provider, &tr.ProviderRef,
		&tr.PaymentMethod, &tr.PlanTier, &tr.DurationDays, &tr.AmountIDR, &tr.Status,
		&tr.CheckoutURL, &tr.SnapToken, &tr.RawPayload, &tr.PaidAt, &tr.ExpiredAt, &tr.CreatedAt, &tr.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	return &tr, nil
}

func scanTransactionRow(row pgx.Row) (*Transaction, error) {
	tr, err := scanTransaction(row)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrTransactionNotFound
		}
		return nil, fmt.Errorf("scan transaction: %w", err)
	}
	return tr, nil
}

func marshalFeatures(features []string) ([]byte, error) {
	if features == nil {
		features = []string{}
	}
	return json.Marshal(features)
}

func unmarshalFeatures(raw []byte) []string {
	var out []string
	if len(raw) == 0 || json.Unmarshal(raw, &out) != nil || out == nil {
		return []string{}
	}
	return out
}

func ensureJSON(raw json.RawMessage) json.RawMessage {
	if len(raw) == 0 {
		return json.RawMessage(`{}`)
	}
	return raw
}

func isUniqueViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505"
}
