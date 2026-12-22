# Cardén Backend — Go Modular Monolith Playbook (`backend/AGENTS.md`)

All code inside `backend/` MUST follow these **Modular Monolith** and clean-code standards.

---

## 1. Directory Architecture

```text
backend/
├── cmd/api/main.go             # Composition root: config, DB pool, module wiring, HTTP server, graceful shutdown
├── config/                     # Typed env configuration & production validation
├── migrations/                 # Numbered golang-migrate SQL files (*.up.sql / *.down.sql)
└── internal/
    ├── middleware/             # Cross-cutting HTTP middlewares (auth, admin, slog logger, rate limit)
    ├── pkg/                    # Pure technical utilities (NO domain business logic)
    │   ├── database/           # pgxpool initialization
    │   ├── jwt/                # HS256 access JWT + opaque SHA-256 token helpers
    │   ├── password/           # bcrypt hashing & verification
    │   ├── response/           # Standardized JSON API envelope
    │   ├── validator/          # Domain validation tags (slug, safeurl, hexcolor)
    │   └── vcard/              # RFC-compliant vCard 3.0 (.vcf) generator
    └── modules/                # 7 isolated business domains
        ├── auth/
        ├── user/
        ├── theme/
        ├── card/
        ├── media/
        ├── analytics/
        └── subscription/
```

---

## 2. Strict Modular Monolith Boundaries

### 2.1 Table Ownership (Single Writer Rule)
Each module owns its PostgreSQL tables exclusively. **No module may execute SQL against tables owned by another module.**

| Module | Owned Tables | Primary Responsibilities |
| :--- | :--- | :--- |
| `auth` | `refresh_tokens`, `password_reset_tokens` | Register, login, refresh token rotation, logout, forgot/reset password |
| `user` | `users` | Account profile, password change, admin user moderation, `plan_tier` updates |
| `theme` | `theme_packs`, `theme_presets` | Theme catalog (v1.1), tier-aware preset lookup, admin preset CRUD |
| `card` | `cards`, `card_links`, `card_socials` | Card CRUD, quota/tier gating, slug management, public `/{slug}` & `.vcf`, admin card moderation |
| `media` | `media_assets` | Avatar/logo upload, MIME/size validation, pluggable `Storage` (`local` / `r2`) |
| `analytics` | `card_events` | Public interaction ingestion, per-card owner summary, platform global metrics |
| `subscription` | `subscription_plans`, `subscriptions`, `transactions` | Admin-customizable plans/entitlements, Payment Gateway adapter (`mock`/`midtrans`/`xendit`/`tripay`), idempotent webhooks, expiry worker |

### 2.2 Cross-Module Communication Rules
1. **No Direct Cross-Module Repository Imports:** Module A MUST NEVER import Module B's `repository` or access Module B's SQL tables.
2. **Depend on Narrow Consumer-Defined Interfaces (Ports):** When Module A needs data or an action from Module B (e.g., `card` validating a theme preset from `theme`, or `subscription` updating `users.plan_tier` in `user`), define a minimal interface in the consumer module (`ports.go` or `service.go`) and wire the concrete implementation in `cmd/api/main.go`.
3. **No Cyclic Dependencies:** Dependency direction must remain acyclic:
   - `cmd/api/main.go` -> all modules
   - `auth` -> `user` (port)
   - `card` -> `theme` (port), `subscription` (`EntitlementProvider` port)
   - `media` -> `card` (optional ownership port)
   - `analytics` -> `card` (ownership/public lookup port)
   - `subscription` -> `user` (port to sync `plan_tier`)
   - `internal/pkg/*` and `internal/middleware/*` MUST NEVER import any `internal/modules/*`.

---

## 3. Standard Internal Module Layout

Every module under `internal/modules/<name>/` should follow this consistent, flat file layout (omit files only if genuinely unused):

```text
internal/modules/<name>/
├── model.go          # Domain structs & constants (sensitive fields tagged `json:"-"`)
├── dto.go            # HTTP request & response structs with `json` and `validate` tags
├── errors.go         # Typed sentinel domain errors (e.g. ErrCardNotFound, ErrQuotaExceeded)
├── repository.go     # Repository interface + pgxpool implementation (SQL only)
├── service.go        # Business logic, quota/tier checks, cross-module ports, orchestration
├── handler.go        # Thin HTTP adapter: decode -> validate -> call service -> map errors -> response.*
├── routes.go         # chi.Router mount functions (PublicRoutes, ProtectedRoutes, AdminRoutes)
└── service_test.go   # Unit tests using in-memory fakes/stubs for repository & ports
```

### Layer Responsibilities
- **`handler.go`:** NEVER write SQL or business rules here. Only parse path/query/JSON, run `validator.Struct()`, call `service`, map domain errors to HTTP status via `response.*`.
- **`service.go`:** Owns all domain invariants (quotas, tier gating, ownership checks, state transitions, WCAG/URL safety). Must be unit-testable without a running PostgreSQL instance by mocking `Repository` and ports.
- **`repository.go`:** Pure data access using `pgx/v5` parameterized queries (`$1, $2, ...`). Map `pgx.ErrNoRows` and unique-violation (`23505`) to domain sentinel errors cleanly.

---

## 4. Security, Data & API Conventions

1. **Tenant Isolation (User-as-Tenant):** Every user-scoped read/write/delete query MUST filter by both resource ID and `user_id` from `middleware.UserFromContext(r.Context())` — never trust client-supplied `user_id`.
2. **Response Envelope:** All JSON endpoints MUST use `internal/pkg/response` (`OK`, `OKWithMeta`, `Created`, `BadRequest`, `ValidationError`, `Unauthorized`, `Forbidden`, `NotFound`, `Conflict`, `TooManyRequests`, `InternalError`).
3. **API Versioning & Naming:** All endpoints and DTOs MUST strictly conform to `docs/api_spec_carden_mvp.md` and `docs/openapi.yaml` under `/api/v1`:
   - Public: `/api/v1/public/...` and `/api/v1/auth/...` and `/api/v1/webhooks/...`
   - Authenticated User: `/api/v1/users/me`, `/api/v1/cards`, `/api/v1/themes`, `/api/v1/media`, `/api/v1/subscriptions`
   - Admin (`Authenticate` + `RequireAdmin`): `/api/v1/admin/...`
4. **Input & Output Safety:**
   - Validate all payloads via `internal/pkg/validator` (`slug`, `safeurl`, `hexcolor`, etc.).
   - Limit request body size (`http.MaxBytesReader`) on JSON and multipart uploads.
   - Never return `password_hash`, `token_hash`, raw SQL errors, or stack traces in HTTP responses; log internal errors with `slog.Error` including `request_id`.
5. **Context & Transactions:**
   - Always propagate `ctx := r.Context()` down to services and `pgx` queries.
   - Use `pgx.Tx` for multi-statement atomic operations (e.g., rotating refresh tokens, saving card + links + socials, settling payment webhook + activating subscription + updating `users.plan_tier`).
6. **Payment Webhooks:** Always verify gateway signature first, enforce idempotency on `order_id` / `provider_ref`, persist `raw_payload`, and never activate a subscription twice for duplicate callbacks.

---

## 5. Verification Checklist
Before finishing any backend task:
- Run `go build ./...` inside `backend/` (zero warnings/errors).
- Run `go test -v ./...` inside `backend/` (all unit tests pass).
- Verify any new endpoint is properly wired in `cmd/api/main.go` with appropriate middleware (`Authenticate`, `RequireAdmin`, or dedicated `RateLimiter`).
