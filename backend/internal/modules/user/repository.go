package user

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Repository defines data persistence strictly for the `users` table.
type Repository interface {
	Create(ctx context.Context, u *User) (*User, error)
	GetByID(ctx context.Context, id uuid.UUID) (*User, error)
	GetByEmail(ctx context.Context, email string) (*User, error)
	UpdateProfile(ctx context.Context, id uuid.UUID, fullName, email string) (*User, error)
	UpdatePasswordHash(ctx context.Context, id uuid.UUID, passwordHash string) error
	UpdatePlanTier(ctx context.Context, id uuid.UUID, planTier string) error
	UpdateStatus(ctx context.Context, id uuid.UUID, status string) (*User, error)
	ListAdmin(ctx context.Context, filter AdminListFilter) ([]User, int64, error)
	GetPlatformStats(ctx context.Context) (PlatformStats, error)
}

// PostgresRepository implements Repository using pgxpool.
type PostgresRepository struct {
	pool *pgxpool.Pool
}

func NewPostgresRepository(pool *pgxpool.Pool) *PostgresRepository {
	return &PostgresRepository{pool: pool}
}

func (r *PostgresRepository) Create(ctx context.Context, u *User) (*User, error) {
	const query = `
		INSERT INTO users (email, password_hash, full_name, role, plan_tier, status)
		VALUES ($1, $2, $3, $4, $5, $6)
		RETURNING id, email, password_hash, full_name, role, plan_tier, status, created_at, updated_at
	`

	var created User
	err := r.pool.QueryRow(ctx, query,
		u.Email,
		u.PasswordHash,
		u.FullName,
		u.Role,
		u.PlanTier,
		u.Status,
	).Scan(
		&created.ID,
		&created.Email,
		&created.PasswordHash,
		&created.FullName,
		&created.Role,
		&created.PlanTier,
		&created.Status,
		&created.CreatedAt,
		&created.UpdatedAt,
	)
	if err != nil {
		if isUniqueViolation(err) {
			return nil, ErrEmailAlreadyUsed
		}
		return nil, fmt.Errorf("create user: %w", err)
	}
	return &created, nil
}

func (r *PostgresRepository) GetByID(ctx context.Context, id uuid.UUID) (*User, error) {
	const query = `
		SELECT id, email, password_hash, full_name, role, plan_tier, status, created_at, updated_at
		FROM users
		WHERE id = $1
	`
	return r.scanOne(ctx, query, id)
}

func (r *PostgresRepository) GetByEmail(ctx context.Context, email string) (*User, error) {
	const query = `
		SELECT id, email, password_hash, full_name, role, plan_tier, status, created_at, updated_at
		FROM users
		WHERE LOWER(email) = LOWER($1)
	`
	return r.scanOne(ctx, query, email)
}

func (r *PostgresRepository) UpdateProfile(ctx context.Context, id uuid.UUID, fullName, email string) (*User, error) {
	const query = `
		UPDATE users
		SET full_name = $2, email = $3
		WHERE id = $1
		RETURNING id, email, password_hash, full_name, role, plan_tier, status, created_at, updated_at
	`

	var updated User
	err := r.pool.QueryRow(ctx, query, id, fullName, email).Scan(
		&updated.ID,
		&updated.Email,
		&updated.PasswordHash,
		&updated.FullName,
		&updated.Role,
		&updated.PlanTier,
		&updated.Status,
		&updated.CreatedAt,
		&updated.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrUserNotFound
		}
		if isUniqueViolation(err) {
			return nil, ErrEmailAlreadyUsed
		}
		return nil, fmt.Errorf("update user profile: %w", err)
	}
	return &updated, nil
}

func (r *PostgresRepository) UpdatePasswordHash(ctx context.Context, id uuid.UUID, passwordHash string) error {
	const query = `UPDATE users SET password_hash = $2 WHERE id = $1`
	tag, err := r.pool.Exec(ctx, query, id, passwordHash)
	if err != nil {
		return fmt.Errorf("update user password: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrUserNotFound
	}
	return nil
}

func (r *PostgresRepository) UpdatePlanTier(ctx context.Context, id uuid.UUID, planTier string) error {
	const query = `UPDATE users SET plan_tier = $2 WHERE id = $1`
	tag, err := r.pool.Exec(ctx, query, id, planTier)
	if err != nil {
		return fmt.Errorf("update user plan tier: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrUserNotFound
	}
	return nil
}

func (r *PostgresRepository) UpdateStatus(ctx context.Context, id uuid.UUID, status string) (*User, error) {
	const query = `
		UPDATE users
		SET status = $2
		WHERE id = $1
		RETURNING id, email, password_hash, full_name, role, plan_tier, status, created_at, updated_at
	`
	var updated User
	err := r.pool.QueryRow(ctx, query, id, status).Scan(
		&updated.ID,
		&updated.Email,
		&updated.PasswordHash,
		&updated.FullName,
		&updated.Role,
		&updated.PlanTier,
		&updated.Status,
		&updated.CreatedAt,
		&updated.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrUserNotFound
		}
		return nil, fmt.Errorf("update user status: %w", err)
	}
	return &updated, nil
}

func (r *PostgresRepository) ListAdmin(ctx context.Context, filter AdminListFilter) ([]User, int64, error) {
	var conds []string
	var args []any
	argIdx := 1

	if q := strings.TrimSpace(filter.Query); q != "" {
		conds = append(conds, fmt.Sprintf("(LOWER(email) LIKE $%d OR LOWER(full_name) LIKE $%d)", argIdx, argIdx))
		args = append(args, "%"+strings.ToLower(q)+"%")
		argIdx++
	}
	if filter.Role != "" {
		conds = append(conds, fmt.Sprintf("role = $%d", argIdx))
		args = append(args, filter.Role)
		argIdx++
	}
	if filter.PlanTier != "" {
		conds = append(conds, fmt.Sprintf("plan_tier = $%d", argIdx))
		args = append(args, filter.PlanTier)
		argIdx++
	}
	if filter.Status != "" {
		conds = append(conds, fmt.Sprintf("status = $%d", argIdx))
		args = append(args, filter.Status)
		argIdx++
	}

	whereClause := ""
	if len(conds) > 0 {
		whereClause = "WHERE " + strings.Join(conds, " AND ")
	}

	var total int64
	countQuery := "SELECT COUNT(*) FROM users " + whereClause
	if err := r.pool.QueryRow(ctx, countQuery, args...).Scan(&total); err != nil {
		return nil, 0, fmt.Errorf("count users: %w", err)
	}

	listQuery := fmt.Sprintf(`
		SELECT id, email, password_hash, full_name, role, plan_tier, status, created_at, updated_at
		FROM users
		%s
		ORDER BY created_at DESC
		LIMIT $%d OFFSET $%d
	`, whereClause, argIdx, argIdx+1)

	listArgs := append(append([]any{}, args...), filter.Limit, filter.Offset)
	rows, err := r.pool.Query(ctx, listQuery, listArgs...)
	if err != nil {
		return nil, 0, fmt.Errorf("list users: %w", err)
	}
	defer rows.Close()

	users := make([]User, 0)
	for rows.Next() {
		var u User
		if err := rows.Scan(
			&u.ID,
			&u.Email,
			&u.PasswordHash,
			&u.FullName,
			&u.Role,
			&u.PlanTier,
			&u.Status,
			&u.CreatedAt,
			&u.UpdatedAt,
		); err != nil {
			return nil, 0, fmt.Errorf("scan user: %w", err)
		}
		users = append(users, u)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, fmt.Errorf("iterate users: %w", err)
	}

	return users, total, nil
}

func (r *PostgresRepository) GetPlatformStats(ctx context.Context) (PlatformStats, error) {
	const query = `
		SELECT
			COUNT(*) AS total_users,
			COUNT(*) FILTER (WHERE status = 'active') AS active_users,
			COUNT(*) FILTER (WHERE status = 'suspended') AS suspended_users,
			COUNT(*) FILTER (WHERE plan_tier = 'free') AS free_users,
			COUNT(*) FILTER (WHERE plan_tier = 'premium') AS premium_users
		FROM users
	`
	var st PlatformStats
	if err := r.pool.QueryRow(ctx, query).Scan(
		&st.TotalUsers, &st.ActiveUsers, &st.SuspendedUsers, &st.FreeUsers, &st.PremiumUsers,
	); err != nil {
		return PlatformStats{}, fmt.Errorf("get user platform stats: %w", err)
	}
	return st, nil
}

func (r *PostgresRepository) scanOne(ctx context.Context, query string, arg any) (*User, error) {
	var u User
	err := r.pool.QueryRow(ctx, query, arg).Scan(
		&u.ID,
		&u.Email,
		&u.PasswordHash,
		&u.FullName,
		&u.Role,
		&u.PlanTier,
		&u.Status,
		&u.CreatedAt,
		&u.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrUserNotFound
		}
		return nil, fmt.Errorf("get user: %w", err)
	}
	return &u, nil
}

func isUniqueViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505"
}
