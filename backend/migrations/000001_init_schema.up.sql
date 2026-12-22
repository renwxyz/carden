-- ============================================================================
-- Cardén MVP v1.1 — Initial Database Schema (PostgreSQL 16+)
-- Architecture: User-as-Tenant, Go Modular Monolith, VPS + Payment Gateway
-- ============================================================================

-- Trigger helper to automatically maintain updated_at timestamps
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ----------------------------------------------------------------------------
-- 1. USERS & AUTHENTICATION
-- ----------------------------------------------------------------------------
CREATE TABLE users (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email         VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name     VARCHAR(120) NOT NULL,
    role          VARCHAR(20)  NOT NULL DEFAULT 'user'
                  CHECK (role IN ('user', 'admin')),
    plan_tier     VARCHAR(20)  NOT NULL DEFAULT 'free'
                  CHECK (plan_tier IN ('free', 'premium')),
    status        VARCHAR(20)  NOT NULL DEFAULT 'active'
                  CHECK (status IN ('active', 'suspended')),
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_users_email_lower ON users (LOWER(email));
CREATE INDEX idx_users_role_status ON users (role, status);

CREATE TRIGGER trg_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE refresh_tokens (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    user_agent TEXT,
    ip_address VARCHAR(45),
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_refresh_tokens_user_id ON refresh_tokens (user_id);
CREATE INDEX idx_refresh_tokens_expires_at ON refresh_tokens (expires_at);

CREATE TABLE password_reset_tokens (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at    TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_password_reset_tokens_user_id ON password_reset_tokens (user_id);

-- ----------------------------------------------------------------------------
-- 2. SUBSCRIPTION PLANS, SUBSCRIPTIONS & PAYMENT GATEWAY TRANSACTIONS
-- ----------------------------------------------------------------------------
CREATE TABLE subscription_plans (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code                  VARCHAR(50)  NOT NULL UNIQUE
                          CHECK (code ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
    name                  VARCHAR(100) NOT NULL,
    description           TEXT         NOT NULL DEFAULT '',
    tier                  VARCHAR(20)  NOT NULL
                          CHECK (tier IN ('free', 'premium')),
    price_idr             BIGINT       NOT NULL DEFAULT 0
                          CHECK (price_idr >= 0),
    duration_days         INT          NOT NULL DEFAULT 0
                          CHECK (duration_days >= 0),
    max_personal_cards    INT          NOT NULL DEFAULT 1
                          CHECK (max_personal_cards >= 0),
    max_business_cards    INT          NOT NULL DEFAULT 2
                          CHECK (max_business_cards >= 0),
    allow_pastel_pack     BOOLEAN      NOT NULL DEFAULT FALSE,
    allow_theme_overrides BOOLEAN      NOT NULL DEFAULT FALSE,
    features              JSONB        NOT NULL DEFAULT '[]'::jsonb,
    sort_order            INT          NOT NULL DEFAULT 0,
    is_featured           BOOLEAN      NOT NULL DEFAULT FALSE,
    is_active             BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    -- Free plans are perpetual (price = 0, duration = 0); paid plans require duration_days > 0
    CHECK (
        (tier = 'free' AND price_idr = 0 AND duration_days = 0)
        OR
        (tier = 'premium' AND duration_days > 0)
    )
);

CREATE INDEX idx_subscription_plans_active_sort
    ON subscription_plans (is_active, sort_order);

CREATE TRIGGER trg_subscription_plans_updated_at
    BEFORE UPDATE ON subscription_plans
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE subscriptions (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id              UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plan_id              UUID        NOT NULL REFERENCES subscription_plans(id) ON DELETE RESTRICT,
    plan_tier            VARCHAR(20) NOT NULL
                         CHECK (plan_tier IN ('free', 'premium')),
    status               VARCHAR(20) NOT NULL
                         CHECK (status IN ('active', 'past_due', 'expired', 'canceled')),
    current_period_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    current_period_end   TIMESTAMPTZ NOT NULL,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (current_period_end > current_period_start)
);

CREATE UNIQUE INDEX idx_subscriptions_user_active
    ON subscriptions (user_id)
    WHERE status = 'active';
CREATE INDEX idx_subscriptions_user_id ON subscriptions (user_id);
CREATE INDEX idx_subscriptions_plan_id ON subscriptions (plan_id);
CREATE INDEX idx_subscriptions_status_period_end ON subscriptions (status, current_period_end);

CREATE TRIGGER trg_subscriptions_updated_at
    BEFORE UPDATE ON subscriptions
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE transactions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID         NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    plan_id         UUID         NOT NULL REFERENCES subscription_plans(id) ON DELETE RESTRICT,
    subscription_id UUID         REFERENCES subscriptions(id) ON DELETE SET NULL,
    order_id        VARCHAR(64)  NOT NULL UNIQUE,
    provider        VARCHAR(30)  NOT NULL
                    CHECK (provider IN ('midtrans', 'xendit', 'tripay', 'mock')),
    provider_ref    VARCHAR(128) UNIQUE,
    payment_method  VARCHAR(50),
    plan_tier       VARCHAR(20)  NOT NULL DEFAULT 'premium'
                    CHECK (plan_tier IN ('premium')),
    duration_days   INT          NOT NULL DEFAULT 30
                    CHECK (duration_days > 0),
    amount_idr      BIGINT       NOT NULL
                    CHECK (amount_idr >= 0),
    status          VARCHAR(20)  NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending', 'paid', 'failed', 'expired', 'refunded')),
    checkout_url    TEXT,
    snap_token      VARCHAR(255),
    raw_payload     JSONB        NOT NULL DEFAULT '{}'::jsonb,
    paid_at         TIMESTAMPTZ,
    expired_at      TIMESTAMPTZ,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_transactions_user_created ON transactions (user_id, created_at DESC);
CREATE INDEX idx_transactions_plan_id ON transactions (plan_id);
CREATE INDEX idx_transactions_subscription_id ON transactions (subscription_id);
CREATE INDEX idx_transactions_status_created ON transactions (status, created_at DESC);

CREATE TRIGGER trg_transactions_updated_at
    BEFORE UPDATE ON transactions
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. THEME PACKS & THEME PRESETS (Cardén v1.1)
-- ----------------------------------------------------------------------------
CREATE TABLE theme_packs (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug          VARCHAR(50)  NOT NULL UNIQUE,
    name          VARCHAR(100) NOT NULL,
    tier_required VARCHAR(20)  NOT NULL
                  CHECK (tier_required IN ('free', 'premium')),
    sort_order    INT          NOT NULL DEFAULT 0,
    is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_theme_packs_updated_at
    BEFORE UPDATE ON theme_packs
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE theme_presets (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pack_id         UUID         NOT NULL REFERENCES theme_packs(id) ON DELETE RESTRICT,
    slug            VARCHAR(60)  NOT NULL UNIQUE,
    name            VARCHAR(100) NOT NULL,
    tier_label      VARCHAR(80)  NOT NULL DEFAULT '',
    font_display    VARCHAR(60)  NOT NULL,
    font_body       VARCHAR(60)  NOT NULL,
    font_meta       VARCHAR(60)  NOT NULL,
    icon_set        VARCHAR(30)  NOT NULL
                    CHECK (icon_set IN ('geo', 'strawberry', 'matcha', 'lavender')),
    card_radius_px  INT          NOT NULL CHECK (card_radius_px >= 0),
    inner_radius_px INT          NOT NULL CHECK (inner_radius_px >= 0),
    tokens          JSONB        NOT NULL DEFAULT '{}'::jsonb,
    sort_order      INT          NOT NULL DEFAULT 0,
    is_active       BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_theme_presets_pack_active
    ON theme_presets (pack_id, is_active, sort_order);

CREATE TRIGGER trg_theme_presets_updated_at
    BEFORE UPDATE ON theme_presets
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. CARDS, LINKS, SOCIALS & MEDIA ASSETS
-- ----------------------------------------------------------------------------
CREATE TABLE cards (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id           UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    theme_preset_id   UUID        NOT NULL REFERENCES theme_presets(id) ON DELETE RESTRICT,
    linked_card_id    UUID        REFERENCES cards(id) ON DELETE SET NULL,
    card_type         VARCHAR(20) NOT NULL
                      CHECK (card_type IN ('personal', 'business')),
    layout_preset     VARCHAR(30) NOT NULL
                      CHECK (layout_preset IN ('balanced-banner', 'left-rail-split')),
    slug              VARCHAR(64) NOT NULL
                      CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
    is_published      BOOLEAN     NOT NULL DEFAULT FALSE,
    moderation_status VARCHAR(20) NOT NULL DEFAULT 'active'
                      CHECK (moderation_status IN ('active', 'flagged', 'suspended')),
    moderation_note   TEXT,
    card_data         JSONB       NOT NULL DEFAULT '{}'::jsonb,
    theme_overrides   JSONB       NOT NULL DEFAULT '{}'::jsonb,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- Enforce locked v1.1 layout per product type
    CHECK (
        (card_type = 'personal' AND layout_preset = 'balanced-banner')
        OR
        (card_type = 'business' AND layout_preset = 'left-rail-split')
    ),
    -- Only personal cards can link to a business card, and never to themselves
    CHECK (
        linked_card_id IS NULL
        OR (linked_card_id <> id AND card_type = 'personal')
    )
);

CREATE UNIQUE INDEX idx_cards_slug_lower ON cards (LOWER(slug));
CREATE INDEX idx_cards_user_type ON cards (user_id, card_type);
CREATE INDEX idx_cards_theme_preset_id ON cards (theme_preset_id);
CREATE INDEX idx_cards_linked_card_id ON cards (linked_card_id) WHERE linked_card_id IS NOT NULL;
CREATE INDEX idx_cards_public_lookup
    ON cards (slug)
    WHERE is_published = TRUE AND moderation_status = 'active';

CREATE TRIGGER trg_cards_updated_at
    BEFORE UPDATE ON cards
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE card_links (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    card_id    UUID         NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
    kind       VARCHAR(30)  NOT NULL DEFAULT 'custom'
               CHECK (kind IN ('portfolio', 'calendar', 'book', 'download', 'custom')),
    title      VARCHAR(100) NOT NULL,
    subtitle   VARCHAR(140),
    url        TEXT         NOT NULL,
    is_primary BOOLEAN      NOT NULL DEFAULT FALSE,
    sort_order INT          NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_card_links_one_primary
    ON card_links (card_id)
    WHERE is_primary = TRUE;
CREATE INDEX idx_card_links_card_order ON card_links (card_id, sort_order);

CREATE TRIGGER trg_card_links_updated_at
    BEFORE UPDATE ON card_links
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE card_socials (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    card_id       UUID        NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
    platform      VARCHAR(30) NOT NULL
                  CHECK (platform IN ('instagram', 'tiktok', 'linkedin', 'youtube', 'email', 'x', 'github', 'whatsapp')),
    handle_or_url TEXT        NOT NULL,
    sort_order    INT         NOT NULL DEFAULT 0,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_card_socials_card_platform ON card_socials (card_id, platform);
CREATE INDEX idx_card_socials_card_order ON card_socials (card_id, sort_order);

CREATE TRIGGER trg_card_socials_updated_at
    BEFORE UPDATE ON card_socials
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE media_assets (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    card_id     UUID         REFERENCES cards(id) ON DELETE SET NULL,
    purpose     VARCHAR(30)  NOT NULL
                CHECK (purpose IN ('avatar', 'brand_logo', 'cover')),
    storage_key VARCHAR(255) NOT NULL UNIQUE,
    public_url  TEXT         NOT NULL,
    mime_type   VARCHAR(100) NOT NULL,
    size_bytes  BIGINT       NOT NULL CHECK (size_bytes > 0),
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_media_assets_user_id ON media_assets (user_id);
CREATE INDEX idx_media_assets_card_id ON media_assets (card_id) WHERE card_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 5. VISITOR INTERACTION ANALYTICS
-- ----------------------------------------------------------------------------
CREATE TABLE card_events (
    id            BIGSERIAL PRIMARY KEY,
    card_id       UUID         NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
    event_type    VARCHAR(30)  NOT NULL
                  CHECK (event_type IN ('view', 'flip', 'link_click', 'social_click', 'qr_scan', 'vcf_download', 'switch_card')),
    target_id     UUID,
    referrer_host VARCHAR(255),
    device_type   VARCHAR(20)  NOT NULL DEFAULT 'unknown'
                  CHECK (device_type IN ('mobile', 'desktop', 'tablet', 'unknown')),
    metadata      JSONB        NOT NULL DEFAULT '{}'::jsonb,
    occurred_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_card_events_card_time ON card_events (card_id, occurred_at DESC);
CREATE INDEX idx_card_events_card_type_time ON card_events (card_id, event_type, occurred_at DESC);
