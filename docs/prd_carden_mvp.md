# Product Requirements Document (PRD) — Cardén MVP

## 1. Ringkasan Produk
**Cardén** adalah platform SaaS identitas digital pintar yang menghadirkan dua entitas kartu 3D *flippable* yang solid dan saling terhubung dalam satu ekosistem **User-as-Tenant**:
1. **Personal Card (Portrait — `1 : 1.586`):** Kartu profil personal / *semi-portfolio* yang berfungsi sebagai rumah identitas digital utama (cocok untuk bio media sosial). Menyediakan tombol/tautan untuk mengakses *Business Card* milik pengguna.
2. **Business Card (Landscape — `1.586 : 1`):** Kartu nama bisnis formal untuk *networking*, pemindaian *dynamic QR*, dan ekspor kontak cepat (`.vcf`).

---

## 2. Arsitektur Makro Sistem
Ekosistem Cardén dibagi menjadi tiga area utama:
1. **Public Card View (Viewer):** Halaman publik (`/{slug}`) untuk menampilkan kartu 3D solid, interaksi *grab/flip*, pemindaian QR, pengunduhan kontak `.vcf`, dan pelacakan interaksi pengunjung.
2. **Dashboard & Customization Card Page (Editor/Studio):** Area terautentikasi bagi pengguna untuk mengelola kuota kartu, mengatur *slug*, memantau analitik, mengelola langganan, dan mengedit/mengkustomisasi tampilan kartu dengan *live preview*.
3. **Cardén Admin Panel:** Area internal untuk memantau metrik platform, moderasi pengguna & kartu, pengelolaan *theme preset*, serta pemantauan transaksi dan langganan.

---

## 3. Arsitektur Komponen Visual & Spesifikasi Kartu

### 3.1 Komponen Utama
* **`BackgroundCanvas`:** Lapisan dasar *full-viewport* (`100dvh`) yang mengatur *theme mode* (`light`/`dark`), *ambient surface*, dan area tengah agar rotasi 3D kartu tidak terpotong di layar *mobile*.
* **`CardContainer` (3D Solid Modular Card):** Cangkang kartu 3D dengan ketebalan fisik solid (*perimeter 3D edge walls* termasuk lengkungan `border-radius`) yang mendukung *grab-to-rotate* bebas dan *auto-snap* kembali tegak lurus ke sisi terdekat (`front` atau `back`).

### 3.2 Dual-Product Card Format (Standar v1.1)
* **Personal Card (`card_type = 'personal'`):** Dikunci dalam format **Portrait (`1 : 1.586`, `276×438px`)** dengan layout `balanced-banner`.
  * *Front (Pasif):* Banner bermotif/solid, avatar *overlap* 50% (+ *charm badge* opsional untuk Pastel Pack), nama, handle, headline, afiliasi/lokasi, dan maks. 3 *tags*.
  * *Back (Link Hub Aktif):* `bio` singkat, maks. 3 *featured links* (1 *primary CTA* `≥48px` + 2 *secondary* `≥44px`), maks. 5 tombol *social icons* (`40×40px`), dan tautan navigasi ke **Business Card** terkait (`linked_card_id`).
* **Business Card (`card_type = 'business'`):** Dikunci dalam format **Landscape (`1.586 : 1`, `438×276px`)** dengan layout `left-rail-split`.
  * *Front:* *Left rail* (avatar + monogram perusahaan), nama, jabatan, perusahaan, dan `meta_footer` (lokasi & domain).
  * *Back:* *Left rail* berisi *dynamic QR* (`96×96px` dalam kotak putih `#FFFFFF` dengan *quiet zone* `10px`) + `qr_slug`, serta maks. 3 *direct channels* (`TEL`, `MAIL`, `WEB` `≥44px`) dan tautan balik ke Personal Card.
* **Sistem Theme Pack (6 Tema Terkunci v1.1):**
  * **Default Pack (Freemium):** `paper-light`, `obsidian-dark`, `warm-stone` (`Inter` + `JetBrains Mono`, ikon geometris utilitarian `1.5px`).
  * **Pastel Pack (Premium):** `strawberry-milk`, `matcha-butter`, `lavender-cloud` (`Fraunces`/`Quicksand` + `Plus Jakarta Sans`, motif banner/rail, ikon SVG kustom + *charm badge*).

---

## 4. Functional Requirements (FR)

### 4.1 Authentication Modul
* **FR-AM-01 — Registrasi Akun (Sign-up):** Pengguna baru dapat mendaftarkan akun menggunakan email dan kata sandi dengan validasi format email unik dan standar keamanan kata sandi.
* **FR-AM-02 — Masuk Akun (Sign-in):** Pengguna dapat masuk ke dalam *Dashboard & Studio* menggunakan kredensial terdaftar dan menerima sesi autentikasi yang aman.
* **FR-AM-03 — Lupa Kata Sandi (Reset Password):** Pengguna dapat meminta tautan/token pengaturan ulang kata sandi melalui email untuk memulihkan akses akun.
* **FR-AM-04 — Keluar Akun (Logout):** Pengguna dapat mengakhiri sesi aktif dan menghapus token sesi di sisi klien/server.

### 4.2 Public Card View Modul
* **FR-PC-01 — Flippable Card Interaction:** Pengunjung dapat membalik kartu 3D (`front` ↔ `back`) melalui ketukan/klik maupun interaksi *grab & drag* dinamis dengan *auto-snap* ke sisi terdekat saat dilepas.
* **FR-PC-02 — Dynamic QR Code Sharing:** Kartu menampilkan QR Code dinamis yang mengarah ke URL kanonis kartu (`/{slug}`) sehingga pembaruan data tidak mengubah kode QR.
* **FR-PC-03 — Personal Link Sharing:** Pengunjung dapat menyalin tautan kartu atau membagikan URL kartu menggunakan fitur berbagi native perangkat (*Web Share API*).
* **FR-PC-04 — Save Contact:** Pengunjung dapat mengunduh file kontak `.vcf` (vCard 3.0) yang dihasilkan secara dinamis oleh backend Go dari data terbaru kartu.
* **FR-PC-05 — Visitor Interaction Tracking:** Sistem mencatat metrik interaksi dasar pada kartu publik (kunjungan halaman, *flip*, klik tautan, klik tombol Business Card, *scan* QR, dan unduhan `.vcf`).

### 4.3 User Dashboard Modul
* **FR-UD-01 — Card Management:** Pengguna dapat melihat daftar, membuat, mengubah, menghapus, dan menautkan (*link*) Personal Card dan Business Card sesuai batas kuota paket (*Free* atau *Premium*).
* **FR-UD-02 — Personal Link (Slug) Management:** Pengguna dapat menentukan dan memperbarui `slug` unik (*lowercase*, alfanumerik + `-`) untuk setiap kartu, dilengkapi validasi keunikan dan daftar *reserved slugs*.
* **FR-UD-03 — Card Analytics Summary:** Pengguna dapat melihat ringkasan performa dan statistik interaksi pengunjung dari masing-masing kartu.
* **FR-UD-04 — Plan & Subscription Management:** Pengguna dapat melihat status paket aktif (*Free* / *Premium*), sisa kuota kartu, serta melakukan *upgrade* atau pengelolaan langganan.
* **FR-UD-05 — Account Settings:** Pengguna dapat memperbarui informasi profil akun dasar, email, dan kata sandi.

### 4.4 User Customization Card Modul (Editor / Studio)
* **FR-UCC-01 — Live Card Preview:** Editor menampilkan pratinjau kartu 3D *real-time* (dikunci sesuai rasio *portrait* untuk Personal Card atau *landscape* untuk Business Card) saat pengguna melakukan perubahan.
* **FR-UCC-02 — Card Content Editing:** Pengguna dapat mengedit konten modular kartu (identitas, bio, status, *featured work*, informasi kontak, tautan sosial, serta tautan ke Business Card).
* **FR-UCC-03 — Profile & Brand Media Upload:** Pengguna dapat mengunggah dan mengelola foto profil/avatar maupun logo *brand* yang disajikan secara optimal melalui CDN.
* **FR-UCC-04 — Theme Preset Selection:** Pengguna dapat memilih preset tema kartu sesuai *tier* paketnya (**Default Pack** untuk *Free* & *Premium*; **Pastel Pack** khusus *Premium*) yang dikelola admin.
* **FR-UCC-05 — Custom Card Colors & Design (Premium):** Pengguna paket **Premium** dapat mengatur *override* visual terkontrol (`theme_overrides`: aksen warna, warna badge/chip, *toggle charm badge*, serta ketebalan/tepi kartu) yang divalidasi di backend agar tetap memenuhi kontras WCAG 2.2.
* **FR-UCC-06 — Save, Reset & Publish Changes:** Pengguna dapat menyimpan draf perubahan, mereset ke kondisi tersimpan terakhir, dan mempublikasikan kartu ke URL publik.

### 4.5 Admin Dashboard Modul
* **FR-AD-01 — Platform Overview & Metrics:** Admin dapat melihat ringkasan statistik global platform (total pengguna, jumlah kartu Personal vs Business, rasio *Free* vs *Premium*, dan tren interaksi).
* **FR-AD-02 — User Management & Moderation:** Admin dapat mencari, melihat detail, menangguhkan (*suspend*), atau memulihkan akun pengguna.
* **FR-AD-03 — Card Moderation:** Admin dapat meninjau kartu yang dilaporkan, menyembunyikan (*unpublish*), atau menonaktifkan kartu yang melanggar ketentuan layanan.
* **FR-AD-04 — Theme Preset Management:** Admin dapat menambah, memperbarui, mengaktifkan/menonaktifkan preset tema kartu yang tersedia bagi pengguna.
* **FR-AD-05 — Subscription & Transaction Monitoring:** Admin dapat memantau riwayat langganan aktif, status pembayaran, dan transaksi *upgrade* ke paket Premium.
* **FR-AD-06 — Subscription Plan Management:** Admin dapat menambah, mengubah, mengaktifkan/menonaktifkan skema paket langganan secara bebas (`subscription_plans`: nama, harga IDR, durasi hari, kuota `max_personal_cards` & `max_business_cards`, hak akses *Pastel Pack* & `theme_overrides`, badge *featured*, serta daftar benefit) tanpa deploy ulang, dengan *snapshot* harga/durasi terjaga pada transaksi historis.

---

## 5. Fondasi Teknis & Skema Data Ringkas
* **Arsitektur Backend:** Go Modular Monolith (`chi`, `pgx/v5`, `jwt/v5`, `validator`) + PostgreSQL (**User-as-Tenant**), dilengkapi modul `subscription` dengan *Payment Gateway adapter* (siap integrasi Midtrans / Xendit / Tripay via webhook HTTPS terverifikasi).
* **Frontend:** Next.js (App Router, TypeScript, Tailwind CSS) yang terpisah (*decoupled*) dari *backend*.
* **Deployment Production MVP:** VPS (*Virtual Private Server*) + Reverse Proxy HTTPS (Caddy/Nginx) + CDN & Object Storage (Cloudflare CDN / R2 untuk caching halaman publik dan penyimpanan aset media).
* **Skema Data Inti (Detail lengkap pada `docs/erd_carden_mvp.md`):**
  * **Auth & Tenant:** `users` (termasuk `role` & `plan_tier`), `refresh_tokens`, `password_reset_tokens`.
  * **Monetisasi & Payment Gateway:** `subscription_plans` (skema paket & kuota dinamis yang dikelola admin), `subscriptions`, dan `transactions` (mendukung `plan_id`, *snapshot* `amount_idr`/`duration_days`, `order_id`, `provider`, `provider_ref`, `payment_method`, `checkout_url`, `raw_payload JSONB`, dan *idempotent webhook*).
  * **Sistem Tema v1.1:** `theme_packs` dan `theme_presets` (tipografi, `icon_set`, radius, dan `tokens JSONB` termasuk warna tepi 3D).
  * **Entitas Kartu & Media:** `cards` (`card_type`, `layout_preset`, `linked_card_id`, `slug` unik global, `moderation_status`, `card_data JSONB`, `theme_overrides JSONB`), `card_links`, `card_socials`, `media_assets`, dan `card_events`.