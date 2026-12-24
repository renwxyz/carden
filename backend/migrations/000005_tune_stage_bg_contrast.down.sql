-- Revert public card `stage_bg` tokens back to original v1.1 values.

UPDATE theme_presets
SET tokens = jsonb_set(tokens, '{stage_bg}', '"#090A0C"'::jsonb)
WHERE slug = 'obsidian-dark';

UPDATE theme_presets
SET tokens = jsonb_set(tokens, '{stage_bg}', '"#FFF2F6"'::jsonb)
WHERE slug = 'strawberry-milk';

UPDATE theme_presets
SET tokens = jsonb_set(tokens, '{stage_bg}', '"#F1F5EC"'::jsonb)
WHERE slug = 'matcha-butter';

UPDATE theme_presets
SET tokens = jsonb_set(tokens, '{stage_bg}', '"#F2EEFC"'::jsonb)
WHERE slug = 'lavender-cloud';
