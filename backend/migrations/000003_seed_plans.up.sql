-- ============================================================================
-- Cardén MVP v1.1 — Seed Default Subscription Plans (Customizable via Admin)
-- ============================================================================

INSERT INTO subscription_plans (
    id, code, name, description, tier,
    price_idr, duration_days,
    max_personal_cards, max_business_cards,
    allow_pastel_pack, allow_theme_overrides,
    features, sort_order, is_featured, is_active
)
VALUES
    (
        '33333333-3333-4333-8333-000000000001',
        'free',
        'Free',
        'Cocok untuk mulai membangun identitas digital 3D Anda.',
        'free',
        0,
        0,
        1,
        2,
        FALSE,
        FALSE,
        '[
            "1 Personal Card (Portrait 3D)",
            "2 Business Cards (Landscape 3D)",
            "Akses Default Pack (Paper Light, Obsidian Dark, Warm Stone)",
            "Dynamic QR Code & Export vCard (.vcf)",
            "Statistik interaksi dasar"
        ]'::jsonb,
        1,
        FALSE,
        TRUE
    ),
    (
        '33333333-3333-4333-8333-000000000002',
        'premium-monthly',
        'Premium Bulanan',
        'Fleksibel per bulan dengan akses penuh Pastel Pack dan kustomisasi warna.',
        'premium',
        29000,
        30,
        2,
        3,
        TRUE,
        TRUE,
        '[
            "2 Personal Cards (Portrait 3D)",
            "3 Business Cards (Landscape 3D)",
            "Akses penuh Default Pack & Pastel Pack (Strawberry, Matcha, Lavender)",
            "Kustomisasi warna aksen & charm badge (WCAG 2.2)",
            "Analitik interaksi detail per tautan"
        ]'::jsonb,
        2,
        FALSE,
        TRUE
    ),
    (
        '33333333-3333-4333-8333-000000000003',
        'premium-yearly',
        'Premium Tahunan',
        'Pilihan paling hemat untuk kreator dan profesional sepanjang tahun.',
        'premium',
        249000,
        365,
        2,
        3,
        TRUE,
        TRUE,
        '[
            "Hemat hampir 30% dibanding paket bulanan",
            "2 Personal Cards & 3 Business Cards",
            "Akses penuh Default Pack & Pastel Pack",
            "Kustomisasi warna aksen & charm badge (WCAG 2.2)",
            "Analitik interaksi detail per tautan"
        ]'::jsonb,
        3,
        TRUE,
        TRUE
    )
ON CONFLICT (code) DO UPDATE SET
    name                  = EXCLUDED.name,
    description           = EXCLUDED.description,
    tier                  = EXCLUDED.tier,
    price_idr             = EXCLUDED.price_idr,
    duration_days         = EXCLUDED.duration_days,
    max_personal_cards    = EXCLUDED.max_personal_cards,
    max_business_cards    = EXCLUDED.max_business_cards,
    allow_pastel_pack     = EXCLUDED.allow_pastel_pack,
    allow_theme_overrides = EXCLUDED.allow_theme_overrides,
    features              = EXCLUDED.features,
    sort_order            = EXCLUDED.sort_order,
    is_featured           = EXCLUDED.is_featured,
    is_active             = EXCLUDED.is_active;
