-- ============================================================================
-- Cardén MVP v1.1 — Rollback Initial Database Schema
-- ============================================================================

DROP TABLE IF EXISTS card_events;
DROP TABLE IF EXISTS media_assets;
DROP TABLE IF EXISTS card_socials;
DROP TABLE IF EXISTS card_links;
DROP TABLE IF EXISTS cards;
DROP TABLE IF EXISTS theme_presets;
DROP TABLE IF EXISTS theme_packs;
DROP TABLE IF EXISTS transactions;
DROP TABLE IF EXISTS subscriptions;
DROP TABLE IF EXISTS subscription_plans;
DROP TABLE IF EXISTS password_reset_tokens;
DROP TABLE IF EXISTS refresh_tokens;
DROP TABLE IF EXISTS users;

DROP FUNCTION IF EXISTS set_updated_at();
