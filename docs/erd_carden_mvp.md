# ERD Final — Cardén v1.1 (Production-Ready Schema)

Dokumen ini menyelaraskan arsitektur basis data PostgreSQL (**User-as-Tenant**, Go Modular Monolith, deployment **VPS + Payment Gateway**) dengan standar desain **Cardén v1.1** dan seluruh *Functional Requirements* di `docs/prd_carden_mvp.md`:
- **6 Tema Terkunci** dalam 2 *pack*: **Default Pack (Freemium)** (`paper-light`, `obsidian-dark`, `warm-stone`) dan **Pastel Pack (Premium)** (`strawberry-milk`, `matcha-butter`, `lavender-cloud`).
- **Layout Terkunci per Produk:** `personal` (`portrait`, `balanced-banner`) dan `business` (`landscape`, `left-rail-split`).
- **Kontrak Konten Konsisten** (`card_data JSONB` + relasional `card_links` & `card_socials`) + **Kustomisasi Terkontrol** (`theme_overrides JSONB`) dengan validasi *tier* (*Free* vs *Premium*).
- **Siap Produksi:** Auth berbasis *refresh token* & *password reset*, moderasi admin, *slug* unik global, *media asset tracking*, analitik granular, dan transaksi Payment Gateway (*idempotent webhook*).

---

## 1. Diagram Relasi Entitas (Mermaid ERD)

```mermaid
erDiagram
    USERS ||--o{ REFRESH_TOKENS : holds
    USERS ||--o{ PASSWORD_RESET_TOKENS : requests
    USERS ||--o{ SUBSCRIPTIONS : has
    USERS ||--o{ TRANSACTIONS : initiates
    USERS ||--o{ CARDS : owns
    USERS ||--o{ MEDIA_ASSETS : uploads
    SUBSCRIPTION_PLANS ||--o{ SUBSCRIPTIONS : defines
    SUBSCRIPTION_PLANS ||--o{ TRANSACTIONS : snapshots
    SUBSCRIPTIONS ||--o{ TRANSACTIONS : bills
    THEME_PACKS ||--o{ THEME_PRESETS : contains
    THEME_PRESETS ||--o{ CARDS : styles
    CARDS ||--o| CARDS : links_to_business
    CARDS ||--o{ CARD_LINKS : has
    CARDS ||--o{ CARD_SOCIALS : has
    CARDS ||--o{ MEDIA_ASSETS : attaches
    CARDS ||--o{ CARD_EVENTS : tracks

    USERS {
        uuid id PK
        varchar email UK "case-insensitive unique"
        varchar password_hash
        varchar full_name
        varchar role "user | admin"
        varchar plan_tier "free | premium"
        varchar status "active | suspended"
        timestamptz created_at
        timestamptz updated_at
    }

    REFRESH_TOKENS {
        uuid id PK
        uuid user_id FK
        varchar token_hash UK
        text user_agent
        varchar ip_address
        timestamptz expires_at
        timestamptz revoked_at
        timestamptz created_at
    }

    PASSWORD_RESET_TOKENS {
        uuid id PK
        uuid user_id FK
        varchar token_hash UK
        timestamptz expires_at
        timestamptz used_at
        timestamptz created_at
    }

    SUBSCRIPTION_PLANS {
        uuid id PK
        varchar code UK "free | premium-monthly | premium-yearly | custom"
        varchar name
        text description
        varchar tier "free | premium"
        bigint price_idr
        int duration_days "0 for perpetual free, >0 for paid"
        int max_personal_cards
        int max_business_cards
        boolean allow_pastel_pack
        boolean allow_theme_overrides
        jsonb features "display bullet points"
        int sort_order
        boolean is_featured
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }

    SUBSCRIPTIONS {
        uuid id PK
        uuid user_id FK
        uuid plan_id FK
        varchar plan_tier "free | premium"
        varchar status "active | past_due | expired | canceled"
        timestamptz current_period_start
        timestamptz current_period_end
        timestamptz created_at
        timestamptz updated_at
    }

    TRANSACTIONS {
        uuid id PK
        uuid user_id FK
        uuid plan_id FK
        uuid subscription_id FK "nullable"
        varchar order_id UK "internal invoice id"
        varchar provider "midtrans | xendit | tripay | mock"
        varchar provider_ref UK "nullable external tx id"
        varchar payment_method "nullable qris | va | ewallet"
        varchar plan_tier "premium"
        int duration_days "snapshot at checkout"
        bigint amount_idr "snapshot at checkout"
        varchar status "pending | paid | failed | expired | refunded"
        text checkout_url
        varchar snap_token
        jsonb raw_payload "webhook audit payload"
        timestamptz paid_at
        timestamptz expired_at
        timestamptz created_at
        timestamptz updated_at
    }

    THEME_PACKS {
        uuid id PK
        varchar slug UK "default-pack | pastel-pack"
        varchar name
        varchar tier_required "free | premium"
        int sort_order
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }

    THEME_PRESETS {
        uuid id PK
        uuid pack_id FK
        varchar slug UK "paper-light | strawberry-milk | ..."
        varchar name
        varchar tier_label
        varchar font_display "Inter | Fraunces | Quicksand"
        varchar font_body "Inter | Plus Jakarta Sans"
        varchar font_meta "JetBrains Mono | Plus Jakarta Sans"
        varchar icon_set "geo | strawberry | matcha | lavender"
        int card_radius_px
        int inner_radius_px
        jsonb tokens "colors, motifs, edges, qr_fill"
        int sort_order
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }

    CARDS {
        uuid id PK
        uuid user_id FK
        uuid theme_preset_id FK
        uuid linked_card_id FK "nullable -> business card"
        varchar card_type "personal | business"
        varchar layout_preset "balanced-banner | left-rail-split"
        varchar slug UK "globally unique lowercase"
        boolean is_published
        varchar moderation_status "active | flagged | suspended"
        text moderation_note
        jsonb card_data "standardized front & back slots"
        jsonb theme_overrides "premium-only token overrides"
        timestamptz created_at
        timestamptz updated_at
    }

    CARD_LINKS {
        uuid id PK
        uuid card_id FK
        varchar kind "portfolio | calendar | book | download | custom"
        varchar title
        varchar subtitle
        text url
        boolean is_primary "max 1 primary per card"
        int sort_order
        timestamptz created_at
        timestamptz updated_at
    }

    CARD_SOCIALS {
        uuid id PK
        uuid card_id FK
        varchar platform "instagram | tiktok | linkedin | youtube | email | x | github | whatsapp"
        text handle_or_url
        int sort_order
        timestamptz created_at
        timestamptz updated_at
    }

    MEDIA_ASSETS {
        uuid id PK
        uuid user_id FK
        uuid card_id FK "nullable"
        varchar purpose "avatar | brand_logo | cover"
        varchar storage_key UK
        text public_url
        varchar mime_type
        bigint size_bytes
        timestamptz created_at
    }

    CARD_EVENTS {
        bigserial id PK
        uuid card_id FK
        varchar event_type "view | flip | link_click | social_click | qr_scan | vcf_download | switch_card"
        uuid target_id "nullable link/social id"
        varchar referrer_host
        varchar device_type "mobile | desktop | tablet | unknown"
        jsonb metadata
        timestamptz occurred_at
    }
```

---

## 2. Spesifikasi Tabel Kunci

### 2.1 Auth, Tenant & Sesi (`users`, `refresh_tokens`, `password_reset_tokens`)
- `users.role`: memisahkan pengguna reguler (`'user'`) dan administrator (`'admin'`) untuk Admin Panel (`FR-AD-01..05`).
- `users.plan_tier`: cache *denormalized* (`'free' | 'premium'`) yang selalu disinkronkan secara atomik dalam satu transaksi DB ketika `subscriptions` diaktifkan atau kedaluwarsa.
- `refresh_tokens`: menyimpan hash SHA-256 *refresh token* agar logout (`FR-AM-04`) dan rotasi token dapat dicabut di sisi server.
- `password_reset_tokens`: token sekali pakai dengan `expires_at` dan `used_at` untuk pemulihan kata sandi (`FR-AM-03`).

### 2.2 Monetisasi & Payment Gateway (`subscription_plans`, `subscriptions`, `transactions`)
- `subscription_plans`: katalog skema paket yang dapat **dicustom bebas dari Admin Dashboard** (`FR-AD-06`) tanpa deploy ulang — mengatur nama, `price_idr`, `duration_days`, kuota kartu (`max_personal_cards`, `max_business_cards`), *feature flags* (`allow_pastel_pack`, `allow_theme_overrides`), `features JSONB`, status aktif, dan badge *featured*.
- `subscriptions`: merujuk ke `plan_id` aktif milik user (`ON DELETE RESTRICT`) dan mencatat periode aktif (`current_period_start`, `current_period_end`) dengan *partial unique index* `WHERE status = 'active'` sehingga setiap user memiliki maksimal 1 langganan aktif.
- `transactions`: siap integrasi **Midtrans / Xendit / Tripay** maupun `mock` gateway:
  - Menyimpan `plan_id` sekaligus **snapshot** `amount_idr` & `duration_days` pada saat checkout agar perubahan harga/paket oleh admin di masa depan tidak merusak transaksi historis maupun langganan berjalan.
  - `order_id` unik sebagai referensi invoice internal yang dikirim ke gateway; `provider_ref` unik untuk ID transaksi dari gateway (*idempotency*).
  - `checkout_url` / `snap_token` dan `expired_at` memungkinkan user melanjutkan pembayaran `pending`.
  - `raw_payload (JSONB)` menyimpan payload webhook untuk audit dan rekonsiliasi.

### 2.3 Sistem Tema v1.1 (`theme_packs`, `theme_presets`)
- `theme_packs`: mengelompokkan `'default-pack'` (`tier_required = 'free'`) dan `'pastel-pack'` (`tier_required = 'premium'`).
- `theme_presets`: menyimpan **6 tema final v1.1** beserta batas tipografi (maks. 2 keluarga font per tema), `icon_set`, `card_radius_px`, `inner_radius_px`, dan `tokens (JSONB)` lengkap termasuk palet permukaan, motif, warna tepi 3D (`edge_3d`), dan `qr_fill` (dengan *quiet zone* `#FFFFFF` dikunci di *renderer*).

### 2.4 Entitas Kartu, Media & Analitik (`cards`, `card_links`, `card_socials`, `media_assets`, `card_events`)
- `cards`:
  - Pasangan `card_type` & `layout_preset` dikunci di level PostgreSQL `CHECK`: `personal` wajib `balanced-banner`, `business` wajib `left-rail-split`.
  - `slug`: unik secara global (*case-insensitive*, lowercase alfanumerik + `-`), dilengkapi daftar *reserved slugs* di backend agar tidak pernah terjadi konflik antara draf vs terpublikasi.
  - `moderation_status`: dipisahkan dari `is_published` (kendali user) agar kartu yang di-`suspended` admin tidak dapat dipublikasikan ulang oleh user.
  - `linked_card_id`: relasi opsional dari Personal Card ke Business Card milik user yang sama (`ON DELETE SET NULL`, `CHECK (linked_card_id <> id)`).
  - `card_data (JSONB)`: kontrak slot standar v1.1 (`avatar_url`, `display_name`, `handle`, `headline`, `affiliation`, `status`, `tags[0..2]`, `bio`, `monogram`, `company`, `meta_footer`, `qr_slug`, `direct_channels[0..2]`).
  - `theme_overrides (JSONB)`: *patch* terbatas untuk pengguna `premium` (mis. `accent`, `chip_bg`, `show_charm`), divalidasi di backend agar tetap memenuhi kontras WCAG 2.2.
- `card_links`: maksimal 1 link dengan `is_primary = true` per kartu (dikunci *partial unique index*) sesuai standar ergonomi v1.1 (`48px` primary + `44px` secondary).
- `card_socials`: satu baris per `platform` per kartu (`UNIQUE (card_id, platform)`).
- `media_assets`: melacak file upload avatar/logo di VPS/Cloudflare R2 agar kepemilikan terverifikasi dan mudah dibersihkan saat diganti/dihapus.
- `card_events`: mencatat interaksi pengunjung termasuk `target_id` untuk mengetahui tautan/sosial spesifik yang paling sering diklik.

---

## 3. Aturan Integritas & Indeks Performa (PostgreSQL + Go)

1. **Kuota & Paket Dinamis (`subscription_plans` + `users.plan_tier`):**
   - Kuota kartu dan hak akses tema dibaca dinamis dari `subscription_plans` melalui *active subscription* user (dengan fallback ke paket `code = 'free'`).
   - Nilai *default seed* awal (dapat diubah kapan saja dari Admin Dashboard):
     - `free`: maks. 1 `personal` + 2 `business`; `allow_pastel_pack = false`; `allow_theme_overrides = false` (`theme_overrides` harus `'{}'::jsonb`).
     - `premium-monthly` / `premium-yearly`: maks. 2 `personal` + 3 `business`; `allow_pastel_pack = true`; `allow_theme_overrides = true` (tervalidasi WCAG 2.2).
2. **Konsistensi Relasi Linked Card:**
   - Di DB: `CHECK (linked_card_id IS NULL OR (linked_card_id <> id AND card_type = 'personal'))`.
   - Di Go Service Layer: wajib memverifikasi kartu target memiliki `card_type = 'business'` dan `user_id` yang sama.
3. **Indeks Utama:**
   - `UNIQUE INDEX idx_users_email_lower ON users (LOWER(email));`
   - `UNIQUE INDEX idx_cards_slug_lower ON cards (LOWER(slug));`
   - `UNIQUE INDEX idx_subscriptions_user_active ON subscriptions (user_id) WHERE status = 'active';`
   - `INDEX idx_subscription_plans_active_sort ON subscription_plans (is_active, sort_order);`
   - `UNIQUE INDEX idx_card_links_one_primary ON card_links (card_id) WHERE is_primary = true;`
   - `UNIQUE INDEX idx_card_socials_card_platform ON card_socials (card_id, platform);`
   - `INDEX idx_cards_user_type ON cards (user_id, card_type);`
   - `INDEX idx_cards_public_lookup ON cards (slug) WHERE is_published = true AND moderation_status = 'active';`
   - `INDEX idx_card_events_card_time ON card_events (card_id, occurred_at DESC);`
   - `INDEX idx_transactions_user_created ON transactions (user_id, created_at DESC);`
   - `INDEX idx_theme_presets_pack_active ON theme_presets (pack_id, is_active, sort_order);`

---

## 4. Contoh Payload `tokens` (Sinkron v1.1) & `theme_overrides`

```json
{
  "theme_preset_slug": "strawberry-milk",
  "tokens": {
    "swatch": "#FF7AA2",
    "stage_bg": "#FFF2F6",
    "canvas_dot": "rgba(89, 28, 51, 0.11)",
    "page_ink": "#591C33",
    "card_bg": "#FFF7F9",
    "surface_bg": "#FFE4EC",
    "chip_bg": "#FFEAF0",
    "ink": "#591C33",
    "accent": "#8E284E",
    "muted": "#7B3E55",
    "border": "#F3CEDB",
    "cta_bg": "#6E1E3B",
    "cta_ink": "#FFF7F9",
    "charm_bg": "#FFFFFF",
    "motif": "polka-strawberry",
    "qr_fill": "#591C33",
    "edge_3d": {
      "top": "#F7DCE4",
      "side": "#EBC2D0",
      "bottom": "#D6A4B6"
    }
  },
  "theme_overrides": {
    "show_charm": true
  }
}
```
