-- Revert launch promo pricing back to normal seeded prices

UPDATE subscription_plans
SET price_idr = 29000, is_featured = FALSE
WHERE code = 'premium-monthly';

UPDATE subscription_plans
SET price_idr = 249000, is_featured = TRUE
WHERE code = 'premium-yearly';
