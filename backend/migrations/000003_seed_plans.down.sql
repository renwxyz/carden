-- ============================================================================
-- Cardén MVP v1.1 — Rollback Seeded Subscription Plans
-- ============================================================================

DELETE FROM subscription_plans
WHERE code IN ('free', 'premium-monthly', 'premium-yearly');
