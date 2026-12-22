-- ============================================================================
-- Cardén MVP v1.1 — Seed 2 Theme Packs & 6 Locked Production Theme Presets
-- Source of truth: card-protoype/carde_n_v1_1_interactive_3d_prototype.html
-- ============================================================================

-- 1. Seed Theme Packs (Default Freemium + Pastel Premium)
INSERT INTO theme_packs (id, slug, name, tier_required, sort_order, is_active)
VALUES
    ('11111111-1111-4111-8111-000000000001', 'default-pack', 'Default Pack', 'free',    1, TRUE),
    ('11111111-1111-4111-8111-000000000002', 'pastel-pack',  'Pastel Pack',  'premium', 2, TRUE)
ON CONFLICT (slug) DO UPDATE SET
    name          = EXCLUDED.name,
    tier_required = EXCLUDED.tier_required,
    sort_order    = EXCLUDED.sort_order,
    is_active     = EXCLUDED.is_active;

-- 2. Seed 6 Production Theme Presets (v1.1)
INSERT INTO theme_presets (
    id, pack_id, slug, name, tier_label,
    font_display, font_body, font_meta, icon_set,
    card_radius_px, inner_radius_px, tokens, sort_order, is_active
)
VALUES
    -- Default Pack (Freemium)
    (
        '22222222-2222-4222-8222-000000000001',
        '11111111-1111-4111-8111-000000000001',
        'paper-light',
        'Paper Light',
        'Default · Freemium',
        'Inter',
        'Inter',
        'JetBrains Mono',
        'geo',
        12,
        6,
        '{
            "swatch": "#1D4ED8",
            "stage_bg": "#E5E7EB",
            "canvas_dot": "rgba(17, 24, 39, 0.09)",
            "page_ink": "#111827",
            "card_bg": "#FFFFFF",
            "surface_bg": "#F4F5F7",
            "chip_bg": "#F4F5F7",
            "ink": "#111827",
            "accent": "#1D4ED8",
            "muted": "#4B5563",
            "border": "#E5E7EB",
            "cta_bg": "#111827",
            "cta_ink": "#FFFFFF",
            "charm_bg": "#FFFFFF",
            "motif": "",
            "qr_fill": "#111827",
            "edge_3d": {
                "top": "#E5E7EB",
                "side": "#D1D5DB",
                "bottom": "#9CA3AF"
            }
        }'::jsonb,
        1,
        TRUE
    ),
    (
        '22222222-2222-4222-8222-000000000002',
        '11111111-1111-4111-8111-000000000001',
        'obsidian-dark',
        'Obsidian Dark',
        'Monochrome Dark · Freemium',
        'Inter',
        'Inter',
        'JetBrains Mono',
        'geo',
        12,
        6,
        '{
            "swatch": "#111214",
            "stage_bg": "#090A0C",
            "canvas_dot": "rgba(243, 244, 246, 0.07)",
            "page_ink": "#F3F4F6",
            "card_bg": "#111214",
            "surface_bg": "#1B1D21",
            "chip_bg": "#1B1D21",
            "ink": "#F3F4F6",
            "accent": "#E5E7EB",
            "muted": "#9CA3AF",
            "border": "#262930",
            "cta_bg": "#F3F4F6",
            "cta_ink": "#111214",
            "charm_bg": "#111214",
            "motif": "",
            "qr_fill": "#111214",
            "edge_3d": {
                "top": "#32363F",
                "side": "#23262D",
                "bottom": "#14161A"
            }
        }'::jsonb,
        2,
        TRUE
    ),
    (
        '22222222-2222-4222-8222-000000000003',
        '11111111-1111-4111-8111-000000000001',
        'warm-stone',
        'Warm Stone',
        'Warm Neutral · Freemium',
        'Inter',
        'Inter',
        'JetBrains Mono',
        'geo',
        12,
        6,
        '{
            "swatch": "#7C4D33",
            "stage_bg": "#E3DDD2",
            "canvas_dot": "rgba(39, 35, 31, 0.10)",
            "page_ink": "#27231F",
            "card_bg": "#F7F4EF",
            "surface_bg": "#EAE4DA",
            "chip_bg": "#EAE4DA",
            "ink": "#27231F",
            "accent": "#7C4D33",
            "muted": "#5C544C",
            "border": "#D8D1C5",
            "cta_bg": "#27231F",
            "cta_ink": "#F7F4EF",
            "charm_bg": "#F7F4EF",
            "motif": "",
            "qr_fill": "#27231F",
            "edge_3d": {
                "top": "#DDD6C9",
                "side": "#C9C1B3",
                "bottom": "#A9A091"
            }
        }'::jsonb,
        3,
        TRUE
    ),

    -- Pastel Pack (Premium)
    (
        '22222222-2222-4222-8222-000000000004',
        '11111111-1111-4111-8111-000000000002',
        'strawberry-milk',
        'Strawberry Milk',
        'Coquette Minimal · Premium',
        'Fraunces',
        'Plus Jakarta Sans',
        'Plus Jakarta Sans',
        'strawberry',
        20,
        12,
        '{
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
        }'::jsonb,
        1,
        TRUE
    ),
    (
        '22222222-2222-4222-8222-000000000005',
        '11111111-1111-4111-8111-000000000002',
        'matcha-butter',
        'Matcha & Butter',
        'Soft Stationery · Premium',
        'Fraunces',
        'Plus Jakarta Sans',
        'Plus Jakarta Sans',
        'matcha',
        18,
        10,
        '{
            "swatch": "#4A7C59",
            "stage_bg": "#F1F5EC",
            "canvas_dot": "rgba(35, 59, 44, 0.10)",
            "page_ink": "#233B2C",
            "card_bg": "#FCFBF4",
            "surface_bg": "#E3F0DF",
            "chip_bg": "#FFF3C4",
            "ink": "#233B2C",
            "accent": "#2F573D",
            "muted": "#4A6353",
            "border": "#D0DFC9",
            "cta_bg": "#233B2C",
            "cta_ink": "#FCFBF4",
            "charm_bg": "#FFF3C4",
            "motif": "gingham-matcha",
            "qr_fill": "#233B2C",
            "edge_3d": {
                "top": "#E5EFE1",
                "side": "#CEDCC8",
                "bottom": "#B2C4AA"
            }
        }'::jsonb,
        2,
        TRUE
    ),
    (
        '22222222-2222-4222-8222-000000000006',
        '11111111-1111-4111-8111-000000000002',
        'lavender-cloud',
        'Lavender Cloud',
        'Dreamy Pastel · Premium',
        'Quicksand',
        'Plus Jakarta Sans',
        'Plus Jakarta Sans',
        'lavender',
        20,
        12,
        '{
            "swatch": "#6D4AFF",
            "stage_bg": "#F2EEFC",
            "canvas_dot": "rgba(49, 31, 84, 0.11)",
            "page_ink": "#311F54",
            "card_bg": "#F9F6FF",
            "surface_bg": "#E9E0FF",
            "chip_bg": "#F2ECFF",
            "ink": "#311F54",
            "accent": "#4F3585",
            "muted": "#5D4A82",
            "border": "#D9CCF5",
            "cta_bg": "#412B6E",
            "cta_ink": "#F9F6FF",
            "charm_bg": "#FFF3C4",
            "motif": "starry-lavender",
            "qr_fill": "#311F54",
            "edge_3d": {
                "top": "#EAE2FC",
                "side": "#D5C7F5",
                "bottom": "#B9A7E3"
            }
        }'::jsonb,
        3,
        TRUE
    )
ON CONFLICT (slug) DO UPDATE SET
    pack_id         = EXCLUDED.pack_id,
    name            = EXCLUDED.name,
    tier_label      = EXCLUDED.tier_label,
    font_display    = EXCLUDED.font_display,
    font_body       = EXCLUDED.font_body,
    font_meta       = EXCLUDED.font_meta,
    icon_set        = EXCLUDED.icon_set,
    card_radius_px  = EXCLUDED.card_radius_px,
    inner_radius_px = EXCLUDED.inner_radius_px,
    tokens          = EXCLUDED.tokens,
    sort_order      = EXCLUDED.sort_order,
    is_active       = EXCLUDED.is_active;
