# API Specification — Cardén MVP v1.1

Dokumen ini adalah **kontrak API resmi** antara Go Backend (`carden-api`) dan Next.js Frontend (serta Payment Gateway webhooks). Versi *machine-readable* tersedia di `docs/openapi.yaml`.

---

## 1. Global Conventions

### 1.1 Base URL & Versioning
- **Local Development:** `http://localhost:8080`
- **API Prefix:** `/api/v1`
- **Health Check:** `GET /healthz` (di luar `/api/v1`)

### 1.2 Authentication
- **Access Token:** `Authorization: Bearer <jwt_access_token>` (HS256, default TTL 15 menit).
- **Refresh Token:** Opaque token (default TTL 30 hari, disimpan sebagai SHA-256 hash di `refresh_tokens`, mendukung rotasi token).
- **Admin Endpoints (`/api/v1/admin/*`):** Wajib `Authenticate` + `role = 'admin'`.

### 1.3 Standard Response Envelope
Semua endpoint JSON (kecuali `204 No Content` dan `.vcf`) mengembalikan format seragam dari `internal/pkg/response`:

```json
// Success
{
  "success": true,
  "data": { ... },
  "meta": { "page": 1, "limit": 20, "total": 42, "total_pages": 3 }
}

// Error
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Validation failed",
    "details": {
      "slug": "must be 3-64 lowercase alphanumeric characters or hyphens and not reserved"
    }
  }
}
```

### 1.4 Standard Error Codes

| HTTP | `error.code` | Arti |
| :--- | :--- | :--- |
| `400` | `BAD_REQUEST` | JSON tidak valid, parameter query/path malformed, atau state tidak valid |
| `401` | `UNAUTHORIZED` | Token tidak ada, kedaluwarsa, atau kredensial salah |
| `403` | `FORBIDDEN` | Tidak punya izin (bukan admin, akun `suspended`, atau kartu di-`suspended` admin) |
| `403` | `TIER_REQUIRED` | Fitur/tema (`pastel-pack` atau `theme_overrides`) memerlukan paket Premium |
| `403` | `QUOTA_EXCEEDED` | Jumlah kartu `personal` atau `business` sudah mencapai batas paket aktif |
| `404` | `NOT_FOUND` | Resource tidak ditemukan (atau tidak dimiliki tenant) |
| `409` | `CONFLICT` | Konflik umum (mis. email sudah terdaftar) |
| `409` | `SLUG_TAKEN` | Slug kartu sudah digunakan secara global |
| `413` | `PAYLOAD_TOO_LARGE` | Ukuran body JSON atau file upload melebihi batas |
| `422` | `VALIDATION_ERROR` | Validasi field gagal (`error.details` berisi `map[field]message`) |
| `429` | `RATE_LIMITED` | Melebihi batas permintaan per IP |
| `500` | `INTERNAL_ERROR` | Kesalahan internal server (tidak pernah membocorkan error SQL) |

### 1.5 Pagination Query Parameters
Semua endpoint list berpaginasi menerima `?page=1&limit=20` (`limit` maks. `100`) dan mengembalikan `meta: { page, limit, total, total_pages }`.

---

## 2. Standard JSON Contracts (v1.1)

### 2.1 `card_data` — Personal Card (`card_type = 'personal'`, `layout_preset = 'balanced-banner'`)
```json
{
  "avatar_url": "https://cdn.carden.id/u/123/avatar.webp",
  "display_name": "Nadia Kusuma",
  "handle": "@nadiakusuma",
  "headline": "Creative Director & Brand Strategist",
  "affiliation": "Studio Karsa · Jakarta",
  "status": "Open for commissions",
  "tags": ["Branding", "Art Direction", "Campaigns"],
  "bio": "Helping boutique brands craft warm, memorable visual identities from Jakarta."
}
```
*Aturan:* `tags` maks. **3 item** (maks. 24 karakter/tag); `bio` maks. **160 karakter** (disarankan ≤90 karakter untuk proporsi kartu 276×438px).

### 2.2 `card_data` — Business Card (`card_type = 'business'`, `layout_preset = 'left-rail-split'`)
```json
{
  "avatar_url": "https://cdn.carden.id/u/123/avatar.webp",
  "monogram": "SK",
  "display_name": "Nadia Kusuma",
  "headline": "Creative Director",
  "company": "Studio Karsa",
  "meta_footer": "Jakarta, ID · studiokarsa.id",
  "direct_channels": [
    { "kind": "phone", "label": "TEL", "value": "+62 812-3456-7890", "href": "tel:+6281234567890" },
    { "kind": "email", "label": "MAIL", "value": "nadia@studiokarsa.id", "href": "mailto:nadia@studiokarsa.id" },
    { "kind": "web", "label": "WEB", "value": "studiokarsa.id", "href": "https://studiokarsa.id" }
  ]
}
```
*Aturan:* `monogram` maks. 4 karakter; `direct_channels` maks. **3 item** (`kind`: `phone | email | web | whatsapp`), `href` wajib lolos validasi `safeurl`.

### 2.3 `theme_overrides` (Premium Only, WCAG 2.2 Validated)
```json
{
  "accent": "#8E284E",
  "cta_bg": "#6E1E3B",
  "cta_ink": "#FFF7F9",
  "chip_bg": "#FFEAF0",
  "show_charm": true
}
```
*Aturan:* Wajib `{}` untuk paket dengan `allow_theme_overrides = false`. Warna hex divalidasi kontras WCAG 2.2 (`≥4.5:1`) di backend terhadap permukaan kartu.

---

## 3. Endpoints by Module

### 3.1 System
| Method | Path | Auth | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/healthz` | Public | Cek status service & koneksi PostgreSQL |

---

### 3.2 Auth Module (`FR-AM-01..04`)
*Dedicated stricter rate limit:* mis. 20 req/menit per IP.

| Method | Path | Auth | Deskripsi |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/register` | Public | Registrasi akun baru (`full_name`, `email`, `password` min 8 char) |
| `POST` | `/api/v1/auth/login` | Public | Login dengan `email` & `password` |
| `POST` | `/api/v1/auth/refresh` | Public | Rotasi `refresh_token` → token akses & refresh baru |
| `POST` | `/api/v1/auth/logout` | Public | Cabut `refresh_token` di DB (`204 No Content`) |
| `POST` | `/api/v1/auth/forgot-password` | Public | Buat token reset password (`email`), selalu `200 OK` |
| `POST` | `/api/v1/auth/reset-password` | Public | Reset kata sandi (`token`, `new_password`) & cabut semua sesi aktif |

**Response `register` (`201`) & `login` (`200`):**
```json
{
  "success": true,
  "data": {
    "user": {
      "id": "uuid",
      "email": "nadia@studiokarsa.id",
      "full_name": "Nadia Kusuma",
      "role": "user",
      "plan_tier": "free",
      "status": "active",
      "created_at": "2026-12-21T10:00:00Z"
    },
    "access_token": "eyJhbGciOi...",
    "refresh_token": "opaque_base64url_token",
    "expires_in": 900
  }
}
```

---

### 3.3 User Module (`FR-UD-05`)
| Method | Path | Auth | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/users/me` | User | Profil akun + ringkasan *entitlement* & pemakaian kuota kartu |
| `PATCH` | `/api/v1/users/me` | User | Perbarui `full_name` dan/atau `email` |
| `PATCH` | `/api/v1/users/me/password` | User | Ubah kata sandi (`current_password`, `new_password`) |

---

### 3.4 Theme Module (`FR-UCC-04`)
| Method | Path | Auth | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/themes` | Public | Daftar `theme_packs` aktif beserta `presets` (6 tema v1.1) |
| `GET` | `/api/v1/themes/{slug}` | Public | Detail satu `theme_preset` berdasarkan `slug` |

---

### 3.5 Card Module — Studio & Public Viewer (`FR-UD-01..02`, `FR-UCC-01..06`, `FR-PC-01..04`)

#### Authenticated (Owner)
| Method | Path | Auth | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/cards` | User | Daftar kartu milik user (`?card_type=personal\|business`) + `meta.quota` |
| `POST` | `/api/v1/cards` | User | Buat kartu baru (cek kuota dinamis, tier tema, layout terkunci, slug unik) |
| `GET` | `/api/v1/cards/slug-availability` | User | Cek ketersediaan slug (`?slug=nadiakusuma&exclude_card_id=<uuid>`) |
| `GET` | `/api/v1/cards/{id}` | User | Detail lengkap kartu milik user (`theme_preset`, `links`, `socials`, `linked_card`) |
| `PATCH` | `/api/v1/cards/{id}` | User | Update `slug`, `theme_preset_id`, `linked_card_id`, `card_data`, `theme_overrides` |
| `PATCH` | `/api/v1/cards/{id}/publish` | User | Ubah status publikasi (`{ "is_published": true \| false }`) |
| `DELETE` | `/api/v1/cards/{id}` | User | Hapus kartu milik user (`204 No Content`) |
| `PUT` | `/api/v1/cards/{id}/links` | User | Ganti & urutkan daftar `card_links` (maks. 3 link, maks. 1 `is_primary`) |
| `PUT` | `/api/v1/cards/{id}/socials` | User | Ganti & urutkan daftar `card_socials` (maks. 5 platform unik) |

#### Public Viewer
| Method | Path | Auth | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/public/cards/{slug}` | Public | Ambil kartu publik (`is_published = true AND moderation_status = 'active'`) beserta `theme_preset`, `links`, `socials`, & ringkasan `linked_card` |
| `GET` | `/api/v1/public/cards/{slug}/vcard` | Public | Unduh file kontak `.vcf` (vCard 3.0, `Content-Type: text/vcard; charset=utf-8`) |

---

### 3.6 Media Module (`FR-UCC-03`)
| Method | Path | Auth | Deskripsi |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/media/upload` | User | Upload `multipart/form-data` (`file`, `purpose`: `avatar\|brand_logo\|cover`, opsional `card_id`). Maks. 2 MB (`image/jpeg`, `image/png`, `image/webp`) |
| `GET` | `/api/v1/media` | User | Daftar aset media milik user |
| `DELETE` | `/api/v1/media/{id}` | User | Hapus aset media dari DB & storage (`204 No Content`) |

---

### 3.7 Analytics Module (`FR-PC-05`, `FR-UD-03`)
| Method | Path | Auth | Deskripsi |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/public/cards/{slug}/events` | Public | Catat event interaksi (`view`, `flip`, `link_click`, `social_click`, `qr_scan`, `vcf_download`, `switch_card`, opsional `target_id`, `referrer_host`, `device_type`) → `202 Accepted` |
| `GET` | `/api/v1/cards/{id}/analytics` | User | Ringkasan analitik kartu milik user (`?range=7d\|30d\|90d`): total per tipe event, seri harian, top links, top referrers, breakdown device |

---

### 3.8 Subscription & Payment Gateway Module (`FR-UD-04`)
| Method | Path | Auth | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/plans` | Public | Daftar `subscription_plans` yang `is_active = true` untuk halaman Pricing |
| `GET` | `/api/v1/subscriptions/me` | User | Status langganan aktif, *effective entitlement*, & riwayat transaksi terakhir |
| `POST` | `/api/v1/subscriptions/checkout` | User | Buat transaksi checkout (`plan_id`, opsional `payment_method`) → kembalikan `order_id`, `checkout_url`, `snap_token`, `expired_at` |
| `GET` | `/api/v1/subscriptions/transactions/{orderId}` | User | Cek status transaksi milik user (sekaligus sinkronisasi fallback ke gateway jika masih `pending`) |
| `POST` | `/api/v1/webhooks/payments/{provider}` | Webhook Sig | Callback Payment Gateway (`midtrans \| xendit \| tripay \| mock`), verifikasi signature + aktivasi langganan secara *idempotent* |

---

### 3.9 Admin Panel Endpoints (`FR-AD-01..06`)
Seluruh endpoint di bawah memerlukan `Authorization: Bearer <token>` dengan `role = 'admin'`.

| Method | Path | FR | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/admin/overview` | `FR-AD-01` | Metrik global platform (users, Free vs Premium, Personal vs Business, published cards, events 30d, total revenue IDR) |
| `GET` | `/api/v1/admin/users` | `FR-AD-02` | List & cari user (`?q=&role=&plan_tier=&status=&page=1&limit=20`) |
| `GET` | `/api/v1/admin/users/{id}` | `FR-AD-02` | Detail user, jumlah kartu, & langganan aktif |
| `PATCH` | `/api/v1/admin/users/{id}/status` | `FR-AD-02` | Tangguhkan/aktifkan user (`{ "status": "active" \| "suspended" }`) |
| `GET` | `/api/v1/admin/cards` | `FR-AD-03` | List & filter semua kartu (`?q=&card_type=&moderation_status=&is_published=&page=1&limit=20`) |
| `PATCH` | `/api/v1/admin/cards/{id}/moderation` | `FR-AD-03` | Moderasi kartu (`{ "moderation_status": "active" \| "flagged" \| "suspended", "moderation_note": "..." }`) |
| `GET` | `/api/v1/admin/themes` | `FR-AD-04` | List semua theme packs & presets (termasuk nonaktif) |
| `POST` | `/api/v1/admin/themes/presets` | `FR-AD-04` | Tambah preset tema baru |
| `PATCH` | `/api/v1/admin/themes/presets/{id}` | `FR-AD-04` | Ubah metadata/token/aktif-nonaktif preset tema |
| `GET` | `/api/v1/admin/subscriptions` | `FR-AD-05` | Monitoring langganan (`?status=&plan_tier=&page=1&limit=20`) |
| `GET` | `/api/v1/admin/transactions` | `FR-AD-05` | Monitoring transaksi pembayaran (`?status=&provider=&page=1&limit=20`) |
| `GET` | `/api/v1/admin/plans` | `FR-AD-06` | List semua `subscription_plans` (aktif & nonaktif) |
| `POST` | `/api/v1/admin/plans` | `FR-AD-06` | Buat skema paket langganan baru secara bebas |
| `PATCH` | `/api/v1/admin/plans/{id}` | `FR-AD-06` | Ubah harga, durasi, kuota kartu, feature flags, benefit, status aktif/featured |
