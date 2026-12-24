-- Tune public card `stage_bg` tokens for stronger 3D figure-ground contrast
-- while keeping each preset's color mood intact.

UPDATE theme_presets
SET tokens = jsonb_set(tokens, '{stage_bg}', '"#1A1D22"'::jsonb)
WHERE slug = 'obsidian-dark';

UPDATE theme_presets
SET tokens = jsonb_set(tokens, '{stage_bg}', '"#F7DCE5"'::jsonb)
WHERE slug = 'strawberry-milk';

UPDATE theme_presets
SET tokens = jsonb_set(tokens, '{stage_bg}', '"#E2EBE0"'::jsonb)
WHERE slug = 'matcha-butter';

UPDATE theme_presets
SET tokens = jsonb_set(tokens, '{stage_bg}', '"#E5DDF7"'::jsonb)
WHERE slug = 'lavender-cloud';
