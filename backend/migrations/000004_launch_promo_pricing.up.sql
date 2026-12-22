-- ============================================================================
-- Cardén — Launch Promo Pricing (Premium Monthly Rp9.999, Yearly Rp89.999)
-- ============================================================================

UPDATE subscription_plans
SET
    description = 'Mulai membangun kartu identitas digital Anda gratis selamanya.',
    features = '[
        "1 Personal Card + 2 Business Cards",
        "3 tema Default Pack (Paper Light, Obsidian Dark, Warm Stone)",
        "QR dinamis & simpan kontak (.vcf) sekali ketuk",
        "Statistik kunjungan & interaksi langsung di dashboard"
    ]'::jsonb
WHERE code = 'free';

UPDATE subscription_plans
SET
    price_idr = 9999,
    description = 'Harga peluncuran spesial dengan akses penuh Pastel Pack & kustomisasi warna.',
    is_featured = TRUE,
    features = '[
        "2 Personal Cards + 3 Business Cards",
        "Akses penuh Pastel Pack (Strawberry, Matcha, Lavender)",
        "Kustomisasi warna aksen & tombol yang selalu nyaman dibaca",
        "Aksen charm & motif permukaan eksklusif",
        "Statistik interaksi detail per kartu"
    ]'::jsonb
WHERE code = 'premium-monthly';

UPDATE subscription_plans
SET
    price_idr = 89999,
    description = 'Paling hemat — akses penuh sepanjang tahun dengan harga peluncuran.',
    is_featured = FALSE,
    features = '[
        "Semua keunggulan Premium Bulanan selama 365 hari penuh",
        "2 Personal Cards + 3 Business Cards",
        "Akses penuh Pastel Pack & kustomisasi warna",
        "Hemat ~25% ekstra dibanding paket bulanan promo",
        "Statistik interaksi detail per kartu"
    ]'::jsonb
WHERE code = 'premium-yearly';
