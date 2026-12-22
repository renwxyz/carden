-- ============================================================================
-- Cardén MVP v1.1 — Rollback Seeded Theme Presets & Theme Packs
-- ============================================================================

DELETE FROM theme_presets
WHERE slug IN (
    'paper-light',
    'obsidian-dark',
    'warm-stone',
    'strawberry-milk',
    'matcha-butter',
    'lavender-cloud'
);

DELETE FROM theme_packs
WHERE slug IN ('default-pack', 'pastel-pack');
