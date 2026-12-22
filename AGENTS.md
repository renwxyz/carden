# Cardén — Project Ground Truth (`AGENTS.md`)

This document is the authoritative engineering and product reference for the **Cardén** workspace. All code, migrations, APIs, and UI must adhere to these invariants.

---

## 1. Sources of Truth
Always consult these files before making architectural or schema changes:
- **PRD:** `docs/prd_carden_mvp.md`
- **ERD & Data Contract:** `docs/erd_carden_mvp.md`
- **API Specification:** `docs/api_spec_carden_mvp.md` & `docs/openapi.yaml`
- **Visual & Content Standard (v1.1):** `card-protoype/carde_n_v1_1_interactive_3d_prototype.html`
- **SQL Migrations:** `backend/migrations/`
- **Backend Modular Monolith Rules:** `backend/AGENTS.md`
- **Frontend App Router Rules:** `frontend/AGENTS.md`

---

## 2. Product & Domain Invariants
Cardén is a **User-as-Tenant** digital identity SaaS built around **two linked 3D flippable card products**:

| Card Type (`card_type`) | Aspect Ratio & Size | Locked Layout (`layout_preset`) | Purpose |
| :--- | :--- | :--- | :--- |
| `personal` | Portrait `1 : 1.586` (`276×438px`) | `balanced-banner` | Personal profile & active link hub; optionally links to a Business Card (`linked_card_id`) |
| `business` | Landscape `1.586 : 1` (`438×276px`) | `left-rail-split` | Formal networking card with dynamic QR (`#FFFFFF` quiet zone `≥10px`), direct channels, and `.vcf` export |

### Locked Theme System (v1.1)
- **Default Pack (`default-pack`, Freemium):** `paper-light`, `obsidian-dark`, `warm-stone` (`Inter` + `JetBrains Mono`, utilitarian 1.5px geometric icons).
- **Pastel Pack (`pastel-pack`, Premium):** `strawberry-milk`, `matcha-butter`, `lavender-cloud` (`Fraunces`/`Quicksand` + `Plus Jakarta Sans`, banner/rail motifs, custom SVG charms).

### Tier & Quota Rules (`subscription_plans`)
Quotas and feature entitlements are dynamically managed via `subscription_plans` in the Admin Dashboard (transactions snapshot `amount_idr` and `duration_days` at checkout). Default seeded entitlements:
- **`free`:**
  - Max **1 `personal`** card + **2 `business`** cards (`max_personal_cards`, `max_business_cards`).
  - `allow_pastel_pack = false` (`default-pack` presets only).
  - `allow_theme_overrides = false` (`theme_overrides` MUST remain `{}`).
- **`premium` (`premium-monthly`, `premium-yearly`, or custom admin plans):**
  - Max **2 `personal`** cards + **3 `business`** cards.
  - `allow_pastel_pack = true` (both `default-pack` and `pastel-pack`).
  - `allow_theme_overrides = true` (validated against WCAG 2.2 contrast requirements).

### Slug & Moderation Rules
- `cards.slug` is **globally unique** (case-insensitive, lowercase `[a-z0-9-]`, 3–64 chars, never a reserved route word).
- `cards.moderation_status` (`active | flagged | suspended`) is admin-controlled and independent of user-controlled `is_published`. A card is publicly visible ONLY when `is_published = true AND moderation_status = 'active'`.

---

## 3. Architecture & Deployment Target
- **Backend (`backend/`):** Go **Modular Monolith** (`chi/v5`, `pgx/v5`, `jwt/v5`, `validator/v10`) + PostgreSQL 16.
- **Frontend (`frontend/`):** Next.js 16 (App Router, TypeScript, Tailwind CSS v4, `output: "standalone"`).
- **Production Target:** Lean single VPS (Reverse Proxy HTTPS via Caddy/Nginx) + Cloudflare CDN/R2 for media & edge caching + Payment Gateway (`midtrans` / `xendit` / `tripay`, plus `mock` for dev) via verified idempotent webhooks.

---

## 4. Engineering Discipline
1. **Current Focus:** Go backend is complete and verified; build the Next.js frontend strictly against `docs/openapi.yaml` and `frontend/AGENTS.md`.
2. **Keep It Clean & Idiomatic:** Prefer simple, explicit, readable code over speculative abstractions. Never introduce dependencies or layers not justified by MVP requirements.
3. **Never Break Contracts:** Keep `docs/erd_carden_mvp.md`, `docs/api_spec_carden_mvp.md`, `docs/openapi.yaml`, `backend/migrations/`, and Go structs/DTOs strictly synchronized.
4. **Always Verify:** Every implementation milestone must compile cleanly and pass automated tests before being considered complete.
