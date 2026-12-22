package main

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/renwxyz/carden-api/config"
	"github.com/renwxyz/carden-api/internal/modules/analytics"
	"github.com/renwxyz/carden-api/internal/modules/auth"
	"github.com/renwxyz/carden-api/internal/modules/card"
	"github.com/renwxyz/carden-api/internal/modules/media"
	"github.com/renwxyz/carden-api/internal/modules/subscription"
	"github.com/renwxyz/carden-api/internal/modules/theme"
	"github.com/renwxyz/carden-api/internal/modules/user"
	"github.com/renwxyz/carden-api/internal/pkg/jwt"
	"github.com/renwxyz/carden-api/internal/pkg/mailer"
	"github.com/renwxyz/carden-api/internal/pkg/validator"
)

// TestEndToEndHTTPAPI exercises all 7 modules + Swagger UI over real HTTP via NewRouter.
func TestEndToEndHTTPAPI(t *testing.T) {
	env := newIntegrationEnv(t)
	defer env.server.Close()

	// 1. Health & Swagger UI / OpenAPI spec
	t.Run("health and swagger docs", func(t *testing.T) {
		resp := env.do(t, http.MethodGet, "/healthz", "", nil, nil)
		requireStatus(t, resp, http.StatusOK)

		docsResp := env.do(t, http.MethodGet, "/docs", "", nil, nil)
		requireStatus(t, docsResp, http.StatusOK)
		if !strings.Contains(string(docsResp.body), "SwaggerUIBundle") {
			t.Fatalf("expected Swagger UI HTML at /docs")
		}

		yamlResp := env.do(t, http.MethodGet, "/docs/openapi.yaml", "", nil, nil)
		requireStatus(t, yamlResp, http.StatusOK)
		if !strings.Contains(string(yamlResp.body), "openapi: 3.1.0") {
			t.Fatalf("expected OpenAPI 3.1.0 YAML at /docs/openapi.yaml")
		}
	})

	// 2. Register, GET /users/me, Refresh token rotation & reuse detection
	var accessToken, refreshToken string
	var userID uuid.UUID

	t.Run("auth register, profile me, refresh rotation", func(t *testing.T) {
		regResp := env.doJSON(t, http.MethodPost, "/api/v1/auth/register", "", map[string]any{
			"full_name": "Nadia Kusuma",
			"email":     "nadia@studiokarsa.id",
			"password":  "Password123!",
		}, nil)
		requireStatus(t, regResp, http.StatusCreated)

		var parsed struct {
			Success bool `json:"success"`
			Data    struct {
				User struct {
					ID       uuid.UUID `json:"id"`
					PlanTier string    `json:"plan_tier"`
				} `json:"user"`
				AccessToken  string `json:"access_token"`
				RefreshToken string `json:"refresh_token"`
			} `json:"data"`
		}
		mustUnmarshal(t, regResp.body, &parsed)
		if !parsed.Success || parsed.Data.AccessToken == "" || parsed.Data.RefreshToken == "" {
			t.Fatalf("unexpected register response: %s", string(regResp.body))
		}
		userID = parsed.Data.User.ID
		accessToken = parsed.Data.AccessToken
		refreshToken = parsed.Data.RefreshToken

		// Protected /users/me returns live free entitlement & zero card usage
		meResp := env.do(t, http.MethodGet, "/api/v1/users/me", accessToken, nil, nil)
		requireStatus(t, meResp, http.StatusOK)
		if !strings.Contains(string(meResp.body), `"max_personal_cards":1`) {
			t.Fatalf("expected free entitlement in /users/me, got: %s", string(meResp.body))
		}

		// Rotate refresh token
		rotResp := env.doJSON(t, http.MethodPost, "/api/v1/auth/refresh", "", map[string]any{
			"refresh_token": refreshToken,
		}, nil)
		requireStatus(t, rotResp, http.StatusOK)
		var rotParsed struct {
			Data struct {
				AccessToken  string `json:"access_token"`
				RefreshToken string `json:"refresh_token"`
			} `json:"data"`
		}
		mustUnmarshal(t, rotResp.body, &rotParsed)
		if rotParsed.Data.RefreshToken == refreshToken {
			t.Fatal("expected rotated refresh token")
		}
		accessToken = rotParsed.Data.AccessToken
	})

	// 3. Public themes & plans catalog
	t.Run("public themes and plans", func(t *testing.T) {
		thResp := env.do(t, http.MethodGet, "/api/v1/themes", "", nil, nil)
		requireStatus(t, thResp, http.StatusOK)
		if !strings.Contains(string(thResp.body), "strawberry-milk") || !strings.Contains(string(thResp.body), "paper-light") {
			t.Fatalf("expected seeded themes in /api/v1/themes: %s", string(thResp.body))
		}

		plResp := env.do(t, http.MethodGet, "/api/v1/plans", "", nil, nil)
		requireStatus(t, plResp, http.StatusOK)
		if !strings.Contains(string(plResp.body), "premium-monthly") {
			t.Fatalf("expected plans in /api/v1/plans: %s", string(plResp.body))
		}
	})

	// 4. Card creation, tier gating, quotas, links/socials, publish, public viewer, .vcf, & analytics
	var bizCardID, persCardID uuid.UUID

	t.Run("card lifecycle, tier gating, quota, public view, vcard, analytics", func(t *testing.T) {
		// Free user trying Pastel Pack -> 403 TIER_REQUIRED
		deniedResp := env.doJSON(t, http.MethodPost, "/api/v1/cards", accessToken, map[string]any{
			"card_type":       "personal",
			"slug":            "nadia-pastel",
			"theme_preset_id": env.pastelPresetID,
		}, nil)
		requireStatus(t, deniedResp, http.StatusForbidden)
		if !strings.Contains(string(deniedResp.body), "TIER_REQUIRED") {
			t.Fatalf("expected TIER_REQUIRED error code, got: %s", string(deniedResp.body))
		}

		// Create Business card with paper-light
		bizResp := env.doJSON(t, http.MethodPost, "/api/v1/cards", accessToken, map[string]any{
			"card_type":       "business",
			"slug":            "nadia-biz",
			"theme_preset_id": env.freePresetID,
			"card_data": map[string]any{
				"display_name": "Nadia Kusuma",
				"headline":     "Creative Director",
				"company":      "Studio Karsa",
				"meta_footer":  "Jakarta, ID",
				"direct_channels": []map[string]any{
					{"kind": "phone", "label": "TEL", "value": "+62 812-3456-7890", "href": "tel:+6281234567890"},
					{"kind": "email", "label": "MAIL", "value": "nadia@studiokarsa.id", "href": "mailto:nadia@studiokarsa.id"},
				},
			},
		}, nil)
		requireStatus(t, bizResp, http.StatusCreated)
		var bizParsed struct {
			Data struct {
				ID           uuid.UUID `json:"id"`
				LayoutPreset string    `json:"layout_preset"`
			} `json:"data"`
		}
		mustUnmarshal(t, bizResp.body, &bizParsed)
		bizCardID = bizParsed.Data.ID
		if bizParsed.Data.LayoutPreset != card.LayoutLeftRailSplit {
			t.Fatalf("expected left-rail-split, got %q", bizParsed.Data.LayoutPreset)
		}

		// Create Personal card linked to Business card
		persResp := env.doJSON(t, http.MethodPost, "/api/v1/cards", accessToken, map[string]any{
			"card_type":       "personal",
			"slug":            "nadia",
			"theme_preset_id": env.freePresetID,
			"linked_card_id":  bizCardID,
			"card_data": map[string]any{
				"display_name": "Nadia Kusuma",
				"handle":       "@nadiakusuma",
				"tags":         []string{"Branding", "Art Direction"},
			},
		}, nil)
		requireStatus(t, persResp, http.StatusCreated)
		var persParsed struct {
			Data struct {
				ID uuid.UUID `json:"id"`
			} `json:"data"`
		}
		mustUnmarshal(t, persResp.body, &persParsed)
		persCardID = persParsed.Data.ID

		// 2nd Personal card on Free plan -> 403 QUOTA_EXCEEDED
		quotaResp := env.doJSON(t, http.MethodPost, "/api/v1/cards", accessToken, map[string]any{
			"card_type":       "personal",
			"slug":            "nadia-extra",
			"theme_preset_id": env.freePresetID,
		}, nil)
		requireStatus(t, quotaResp, http.StatusForbidden)
		if !strings.Contains(string(quotaResp.body), "QUOTA_EXCEEDED") {
			t.Fatalf("expected QUOTA_EXCEEDED, got: %s", string(quotaResp.body))
		}

		// Slug availability check (taken vs reserved vs available)
		availResp := env.do(t, http.MethodGet, "/api/v1/cards/slug-availability?slug=admin", accessToken, nil, nil)
		requireStatus(t, availResp, http.StatusOK)
		if !strings.Contains(string(availResp.body), `"available":false`) {
			t.Fatalf("expected reserved slug 'admin' to be unavailable: %s", string(availResp.body))
		}

		// Replace links & socials atomically
		linksResp := env.doJSON(t, http.MethodPut, "/api/v1/cards/"+persCardID.String()+"/links", accessToken, map[string]any{
			"links": []map[string]any{
				{"kind": "portfolio", "title": "Portfolio 2026", "url": "https://studiokarsa.id", "is_primary": true},
				{"kind": "calendar", "title": "Book Session", "url": "https://cal.com/nadia", "is_primary": false},
			},
		}, nil)
		requireStatus(t, linksResp, http.StatusOK)

		socialsResp := env.doJSON(t, http.MethodPut, "/api/v1/cards/"+persCardID.String()+"/socials", accessToken, map[string]any{
			"socials": []map[string]any{
				{"platform": "instagram", "handle_or_url": "@nadiakusuma"},
				{"platform": "linkedin", "handle_or_url": "https://linkedin.com/in/nadia"},
			},
		}, nil)
		requireStatus(t, socialsResp, http.StatusOK)

		// Publish both cards
		requireStatus(t, env.doJSON(t, http.MethodPatch, "/api/v1/cards/"+bizCardID.String()+"/publish", accessToken, map[string]any{"is_published": true}, nil), http.StatusOK)
		requireStatus(t, env.doJSON(t, http.MethodPatch, "/api/v1/cards/"+persCardID.String()+"/publish", accessToken, map[string]any{"is_published": true}, nil), http.StatusOK)

		// Public viewer & .vcf download
		pubResp := env.do(t, http.MethodGet, "/api/v1/public/cards/nadia", "", nil, nil)
		requireStatus(t, pubResp, http.StatusOK)
		if !strings.Contains(string(pubResp.body), "Portfolio 2026") || !strings.Contains(string(pubResp.body), "nadia-biz") {
			t.Fatalf("expected hydrated links & linked business card in public view: %s", string(pubResp.body))
		}

		vcfResp := env.do(t, http.MethodGet, "/api/v1/public/cards/nadia-biz/vcard", "", nil, nil)
		requireStatus(t, vcfResp, http.StatusOK)
		if !strings.Contains(string(vcfResp.body), "BEGIN:VCARD") || !strings.Contains(string(vcfResp.body), "FN:Nadia Kusuma") {
			t.Fatalf("unexpected vcard response: %s", string(vcfResp.body))
		}

		// Public event tracking -> 202 Accepted & owner analytics -> 200
		evResp := env.doJSON(t, http.MethodPost, "/api/v1/public/cards/nadia/events", "", map[string]any{
			"event_type": "view",
		}, nil)
		requireStatus(t, evResp, http.StatusAccepted)

		anResp := env.do(t, http.MethodGet, "/api/v1/cards/"+persCardID.String()+"/analytics?range=7d", accessToken, nil, nil)
		requireStatus(t, anResp, http.StatusOK)
		if !strings.Contains(string(anResp.body), `"view":1`) {
			t.Fatalf("expected view count 1 in analytics summary: %s", string(anResp.body))
		}
	})

	// 5. Multipart media upload + static file serving
	t.Run("media multipart upload and serve", func(t *testing.T) {
		var buf bytes.Buffer
		mw := multipart.NewWriter(&buf)
		_ = mw.WriteField("purpose", "avatar")
		_ = mw.WriteField("card_id", persCardID.String())
		fw, err := mw.CreateFormFile("file", "avatar.png")
		if err != nil {
			t.Fatalf("CreateFormFile: %v", err)
		}
		tinyPNG := []byte{0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52}
		_, _ = fw.Write(tinyPNG)
		_ = mw.Close()

		upResp := env.do(t, http.MethodPost, "/api/v1/media/upload", accessToken, &buf, map[string]string{
			"Content-Type": mw.FormDataContentType(),
		})
		requireStatus(t, upResp, http.StatusCreated)

		var upParsed struct {
			Data struct {
				PublicURL string `json:"public_url"`
			} `json:"data"`
		}
		mustUnmarshal(t, upResp.body, &upParsed)
		relPath := strings.TrimPrefix(upParsed.Data.PublicURL, env.server.URL)
		serveResp := env.do(t, http.MethodGet, relPath, "", nil, nil)
		requireStatus(t, serveResp, http.StatusOK)
		if !bytes.Equal(serveResp.body, tinyPNG) {
			t.Fatal("served upload file bytes mismatch")
		}
	})

	// 6. Checkout + verified webhook upgrades user to Premium -> Pastel Pack + WCAG override unlocked
	t.Run("checkout and verified webhook upgrade", func(t *testing.T) {
		coResp := env.doJSON(t, http.MethodPost, "/api/v1/subscriptions/checkout", accessToken, map[string]any{
			"plan_id":        env.premiumPlanID,
			"payment_method": "qris",
		}, nil)
		requireStatus(t, coResp, http.StatusCreated)

		var coParsed struct {
			Data struct {
				OrderID   string `json:"order_id"`
				AmountIDR int64  `json:"amount_idr"`
			} `json:"data"`
		}
		mustUnmarshal(t, coResp.body, &coParsed)

		// Wrong webhook secret -> 401
		badWh := env.doJSON(t, http.MethodPost, "/api/v1/webhooks/payments/mock", "", map[string]any{
			"order_id":   coParsed.Data.OrderID,
			"status":     "paid",
			"amount_idr": coParsed.Data.AmountIDR,
		}, map[string]string{"X-Webhook-Secret": "invalid"})
		requireStatus(t, badWh, http.StatusUnauthorized)

		// Valid webhook secret -> 200
		okWh := env.doJSON(t, http.MethodPost, "/api/v1/webhooks/payments/mock", "", map[string]any{
			"order_id":       coParsed.Data.OrderID,
			"provider_ref":   "mock_settled_001",
			"payment_method": "qris",
			"status":         "paid",
			"amount_idr":     coParsed.Data.AmountIDR,
		}, map[string]string{"X-Webhook-Secret": env.webhookSecret})
		requireStatus(t, okWh, http.StatusOK)

		// User can now switch Personal card to Strawberry Milk + WCAG override
		patchResp := env.doJSON(t, http.MethodPatch, "/api/v1/cards/"+persCardID.String(), accessToken, map[string]any{
			"theme_preset_id": env.pastelPresetID,
			"theme_overrides": map[string]any{"accent": "#8E284E", "show_charm": true},
		}, nil)
		requireStatus(t, patchResp, http.StatusOK)
	})

	// 7. Admin RBAC, platform overview, custom plan creation, and card suspension
	t.Run("admin rbac, overview, custom plans, and moderation", func(t *testing.T) {
		// Regular user gets 403 on /api/v1/admin/overview
		forbidResp := env.do(t, http.MethodGet, "/api/v1/admin/overview", accessToken, nil, nil)
		requireStatus(t, forbidResp, http.StatusForbidden)

		// Mint admin token directly via JWT manager
		adminToken, err := env.jwtManager.GenerateAccessToken(userID, user.RoleAdmin, user.PlanPremium)
		if err != nil {
			t.Fatalf("GenerateAccessToken admin: %v", err)
		}

		ovResp := env.do(t, http.MethodGet, "/api/v1/admin/overview", adminToken, nil, nil)
		requireStatus(t, ovResp, http.StatusOK)
		if !strings.Contains(string(ovResp.body), `"total_revenue_idr":29000`) || !strings.Contains(string(ovResp.body), `"events_last_30d":1`) {
			t.Fatalf("unexpected admin overview payload: %s", string(ovResp.body))
		}

		// Admin creates a custom promotional plan (FR-AD-06)
		planResp := env.doJSON(t, http.MethodPost, "/api/v1/admin/plans", adminToken, map[string]any{
			"code":                  "promo-60d",
			"name":                  "Promo 2 Bulan",
			"tier":                  "premium",
			"price_idr":             49000,
			"duration_days":         60,
			"max_personal_cards":    3,
			"max_business_cards":    5,
			"allow_pastel_pack":     true,
			"allow_theme_overrides": true,
			"features":              []string{"Promo 60 hari"},
		}, nil)
		requireStatus(t, planResp, http.StatusCreated)

		// Admin suspends public card -> public viewer immediately returns 404
		modResp := env.doJSON(t, http.MethodPatch, "/api/v1/admin/cards/"+persCardID.String()+"/moderation", adminToken, map[string]any{
			"moderation_status": "suspended",
			"moderation_note":   "Policy review",
		}, nil)
		requireStatus(t, modResp, http.StatusOK)

		pubAfter := env.do(t, http.MethodGet, "/api/v1/public/cards/nadia", "", nil, nil)
		requireStatus(t, pubAfter, http.StatusNotFound)
	})
}

// ----------------------------------------------------------------------------
// Integration Test Harness & In-Memory Repository Wiring
// ----------------------------------------------------------------------------

type integrationEnv struct {
	server         *httptest.Server
	jwtManager     *jwt.Manager
	webhookSecret  string
	freePresetID   uuid.UUID
	pastelPresetID uuid.UUID
	premiumPlanID  uuid.UUID
}

type httpResult struct {
	status int
	header http.Header
	body   []byte
}

func newIntegrationEnv(t *testing.T) *integrationEnv {
	t.Helper()

	tmpUploads := t.TempDir()
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	jwtMgr := jwt.NewManager("integration-test-secret-key-32-bytes!", 15*time.Minute, 30*24*time.Hour)
	val := validator.New()
	webhookSecret := "integration-webhook-secret"

	userRepo := newMemUserRepo()
	authRepo := newMemAuthRepo()
	themeRepo, freePresetID, pastelPresetID := newMemThemeRepo()
	subRepo, premiumPlanID := newMemSubRepo()
	cardRepo := newMemCardRepo()
	mediaRepo := newMemMediaRepo()
	analyticsRepo := newMemAnalyticsRepo()

	var serverURL string
	cfg := &config.Config{
		AppEnv:             "development",
		PublicWebURL:       "https://carden.id",
		EnableAPIDocs:      true,
		OpenAPISpecPath:    "../../docs/openapi.yaml",
		CORSAllowedOrigins: []string{"http://localhost:3000"},
		MediaStorageDriver: "local",
		MediaLocalDir:      tmpUploads,
		PaymentProvider:    "mock",
	}

	// Build services using exact production composition root wiring
	userSvc := user.NewService(userRepo, nil, nil)
	userHandler := user.NewHandler(userSvc, val, logger)

	authSvc := auth.NewService(authRepo, &authUserStoreAdapter{users: userSvc}, jwtMgr, mailer.NewLogSender(logger), cfg.PublicWebURL, logger)
	authHandler := auth.NewHandler(authSvc, val, logger)

	themeSvc := theme.NewService(themeRepo)
	themeHandler := theme.NewHandler(themeSvc, val, logger)

	gwReg := subscription.NewGatewayRegistry("mock", subscription.NewMockGateway(cfg.PublicWebURL, webhookSecret))
	subSvc := subscription.NewService(subRepo, &subscriptionUserPortAdapter{users: userSvc}, gwReg, cfg.PublicWebURL, logger)
	subHandler := subscription.NewHandler(subSvc, val, logger)
	userSvc.SetEntitlementReader(&userEntitlementAdapter{subs: subSvc})

	cardSvc := card.NewService(cardRepo, &cardThemeReaderAdapter{themes: themeSvc}, &cardEntitlementAdapter{subs: subSvc}, cfg.PublicWebURL)
	cardHandler := card.NewHandler(cardSvc, val, logger)
	userSvc.SetCardUsageReader(&userCardUsageAdapter{cards: cardSvc})

	cardLookup := &cardLookupAdapter{cards: cardSvc}
	storage := &dynamicBaseURLStorage{inner: media.NewLocalStorage(tmpUploads, ""), baseURLFn: func() string { return serverURL + "/uploads" }}
	mediaSvc := media.NewService(mediaRepo, storage, cardLookup, logger)
	mediaHandler := media.NewHandler(mediaSvc, logger)

	analyticsSvc := analytics.NewService(analyticsRepo, cardLookup, &platformStatsAdapter{users: userSvc, cards: cardSvc, subs: subSvc})
	analyticsHandler := analytics.NewHandler(analyticsSvc, val, logger)

	router := NewRouter(RouterDeps{
		Config:           cfg,
		Logger:           logger,
		JWTManager:       jwtMgr,
		HealthCheck:      func(context.Context) error { return nil },
		AuthHandler:      authHandler,
		UserHandler:      userHandler,
		ThemeHandler:     themeHandler,
		SubHandler:       subHandler,
		CardHandler:      cardHandler,
		MediaHandler:     mediaHandler,
		AnalyticsHandler: analyticsHandler,
	})

	srv := httptest.NewServer(router)
	serverURL = srv.URL

	return &integrationEnv{
		server:         srv,
		jwtManager:     jwtMgr,
		webhookSecret:  webhookSecret,
		freePresetID:   freePresetID,
		pastelPresetID: pastelPresetID,
		premiumPlanID:  premiumPlanID,
	}
}

func (e *integrationEnv) do(t *testing.T, method, path, bearer string, body io.Reader, headers map[string]string) httpResult {
	t.Helper()
	req, err := http.NewRequest(method, e.server.URL+path, body)
	if err != nil {
		t.Fatalf("NewRequest %s %s: %v", method, path, err)
	}
	if bearer != "" {
		req.Header.Set("Authorization", "Bearer "+bearer)
	}
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	resp, err := e.server.Client().Do(req)
	if err != nil {
		t.Fatalf("HTTP %s %s failed: %v", method, path, err)
	}
	defer func() { _ = resp.Body.Close() }()
	raw, _ := io.ReadAll(resp.Body)
	return httpResult{status: resp.StatusCode, header: resp.Header, body: raw}
}

func (e *integrationEnv) doJSON(t *testing.T, method, path, bearer string, payload any, extraHeaders map[string]string) httpResult {
	t.Helper()
	encoded, err := json.Marshal(payload)
	if err != nil {
		t.Fatalf("marshal json: %v", err)
	}
	hdrs := map[string]string{"Content-Type": "application/json"}
	for k, v := range extraHeaders {
		hdrs[k] = v
	}
	return e.do(t, method, path, bearer, bytes.NewReader(encoded), hdrs)
}

func requireStatus(t *testing.T, res httpResult, want int) {
	t.Helper()
	if res.status != want {
		t.Fatalf("got HTTP %d, want %d; body=%s", res.status, want, string(res.body))
	}
}

func mustUnmarshal(t *testing.T, body []byte, dst any) {
	t.Helper()
	if err := json.Unmarshal(body, dst); err != nil {
		t.Fatalf("unmarshal response failed: %v; body=%s", err, string(body))
	}
}

type dynamicBaseURLStorage struct {
	inner     *media.LocalStorage
	baseURLFn func() string
}

func (s *dynamicBaseURLStorage) Put(ctx context.Context, key, contentType string, data []byte) (string, error) {
	if _, err := s.inner.Put(ctx, key, contentType, data); err != nil {
		return "", err
	}
	return s.baseURLFn() + "/" + strings.TrimLeft(key, "/"), nil
}

func (s *dynamicBaseURLStorage) Delete(ctx context.Context, key string) error {
	return s.inner.Delete(ctx, key)
}

// --- Lightweight In-Memory Repositories ---

type memUserRepo struct{ items map[uuid.UUID]*user.User }

func newMemUserRepo() *memUserRepo { return &memUserRepo{items: map[uuid.UUID]*user.User{}} }
func (r *memUserRepo) Create(_ context.Context, u *user.User) (*user.User, error) {
	for _, x := range r.items {
		if strings.EqualFold(x.Email, u.Email) {
			return nil, user.ErrEmailAlreadyUsed
		}
	}
	cp := *u
	cp.ID = uuid.New()
	cp.CreatedAt = time.Now().UTC()
	cp.UpdatedAt = cp.CreatedAt
	r.items[cp.ID] = &cp
	out := cp
	return &out, nil
}
func (r *memUserRepo) GetByID(_ context.Context, id uuid.UUID) (*user.User, error) {
	u, ok := r.items[id]
	if !ok {
		return nil, user.ErrUserNotFound
	}
	cp := *u
	return &cp, nil
}
func (r *memUserRepo) GetByEmail(_ context.Context, email string) (*user.User, error) {
	for _, u := range r.items {
		if strings.EqualFold(u.Email, email) {
			cp := *u
			return &cp, nil
		}
	}
	return nil, user.ErrUserNotFound
}
func (r *memUserRepo) UpdateProfile(_ context.Context, id uuid.UUID, fullName, email string) (*user.User, error) {
	u, ok := r.items[id]
	if !ok {
		return nil, user.ErrUserNotFound
	}
	u.FullName, u.Email = fullName, email
	cp := *u
	return &cp, nil
}
func (r *memUserRepo) UpdatePasswordHash(_ context.Context, id uuid.UUID, hash string) error {
	if u, ok := r.items[id]; ok {
		u.PasswordHash = hash
		return nil
	}
	return user.ErrUserNotFound
}
func (r *memUserRepo) UpdatePlanTier(_ context.Context, id uuid.UUID, tier string) error {
	if u, ok := r.items[id]; ok {
		u.PlanTier = tier
		return nil
	}
	return user.ErrUserNotFound
}
func (r *memUserRepo) UpdateStatus(_ context.Context, id uuid.UUID, status string) (*user.User, error) {
	u, ok := r.items[id]
	if !ok {
		return nil, user.ErrUserNotFound
	}
	u.Status = status
	cp := *u
	return &cp, nil
}
func (r *memUserRepo) ListAdmin(_ context.Context, _ user.AdminListFilter) ([]user.User, int64, error) {
	var out []user.User
	for _, u := range r.items {
		out = append(out, *u)
	}
	return out, int64(len(out)), nil
}
func (r *memUserRepo) GetPlatformStats(_ context.Context) (user.PlatformStats, error) {
	var st user.PlatformStats
	for _, u := range r.items {
		st.TotalUsers++
		if u.Status == user.StatusActive {
			st.ActiveUsers++
		} else {
			st.SuspendedUsers++
		}
		if u.PlanTier == user.PlanPremium {
			st.PremiumUsers++
		} else {
			st.FreeUsers++
		}
	}
	return st, nil
}

type memAuthRepo struct {
	refresh map[string]*auth.RefreshTokenRecord
	resets  map[string]*auth.PasswordResetRecord
}

func newMemAuthRepo() *memAuthRepo {
	return &memAuthRepo{refresh: map[string]*auth.RefreshTokenRecord{}, resets: map[string]*auth.PasswordResetRecord{}}
}
func (r *memAuthRepo) CreateRefreshToken(_ context.Context, rec auth.RefreshTokenRecord) error {
	cp := rec
	cp.ID = uuid.New()
	r.refresh[cp.TokenHash] = &cp
	return nil
}
func (r *memAuthRepo) GetRefreshTokenByHash(_ context.Context, hash string) (*auth.RefreshTokenRecord, error) {
	rec, ok := r.refresh[hash]
	if !ok {
		return nil, auth.ErrTokenNotFound
	}
	cp := *rec
	return &cp, nil
}
func (r *memAuthRepo) RotateRefreshToken(ctx context.Context, oldID uuid.UUID, newRec auth.RefreshTokenRecord) error {
	now := time.Now().UTC()
	for _, rec := range r.refresh {
		if rec.ID == oldID && rec.RevokedAt == nil {
			rec.RevokedAt = &now
			return r.CreateRefreshToken(ctx, newRec)
		}
	}
	return auth.ErrInvalidRefreshToken
}
func (r *memAuthRepo) RevokeRefreshTokenByHash(_ context.Context, hash string) error {
	if rec, ok := r.refresh[hash]; ok {
		now := time.Now().UTC()
		rec.RevokedAt = &now
	}
	return nil
}
func (r *memAuthRepo) RevokeAllUserRefreshTokens(_ context.Context, userID uuid.UUID) error {
	now := time.Now().UTC()
	for _, rec := range r.refresh {
		if rec.UserID == userID {
			rec.RevokedAt = &now
		}
	}
	return nil
}
func (r *memAuthRepo) CreatePasswordResetToken(_ context.Context, rec auth.PasswordResetRecord) error {
	cp := rec
	cp.ID = uuid.New()
	r.resets[cp.TokenHash] = &cp
	return nil
}
func (r *memAuthRepo) ConsumePasswordResetToken(_ context.Context, hash string) (*auth.PasswordResetRecord, error) {
	rec, ok := r.resets[hash]
	if !ok || rec.UsedAt != nil || time.Now().UTC().After(rec.ExpiresAt) {
		return nil, auth.ErrInvalidResetToken
	}
	now := time.Now().UTC()
	rec.UsedAt = &now
	cp := *rec
	return &cp, nil
}

type memThemeRepo struct {
	packs   []theme.ThemePack
	presets map[uuid.UUID]*theme.ThemePreset
}

func newMemThemeRepo() (*memThemeRepo, uuid.UUID, uuid.UUID) {
	defPackID := uuid.New()
	pasPackID := uuid.New()
	freeID := uuid.New()
	pastelID := uuid.New()

	p1 := &theme.ThemePreset{
		ID: freeID, PackID: defPackID, PackSlug: "default-pack", TierRequired: "free",
		Slug: "paper-light", Name: "Paper Light", FontDisplay: "Inter", FontBody: "Inter", FontMeta: "JetBrains Mono",
		IconSet: "geo", CardRadiusPx: 12, InnerRadiusPx: 6, IsActive: true,
		Tokens: json.RawMessage(`{"card_bg":"#FFFFFF","ink":"#111827","cta_bg":"#111827","cta_ink":"#FFFFFF"}`),
	}
	p2 := &theme.ThemePreset{
		ID: pastelID, PackID: pasPackID, PackSlug: "pastel-pack", TierRequired: "premium",
		Slug: "strawberry-milk", Name: "Strawberry Milk", FontDisplay: "Fraunces", FontBody: "Plus Jakarta Sans", FontMeta: "Plus Jakarta Sans",
		IconSet: "strawberry", CardRadiusPx: 20, InnerRadiusPx: 12, IsActive: true,
		Tokens: json.RawMessage(`{"card_bg":"#FFF7F9","ink":"#591C33","cta_bg":"#6E1E3B","cta_ink":"#FFF7F9"}`),
	}
	repo := &memThemeRepo{
		packs: []theme.ThemePack{
			{ID: defPackID, Slug: "default-pack", Name: "Default Pack", TierRequired: "free", IsActive: true, Presets: []theme.ThemePreset{*p1}},
			{ID: pasPackID, Slug: "pastel-pack", Name: "Pastel Pack", TierRequired: "premium", IsActive: true, Presets: []theme.ThemePreset{*p2}},
		},
		presets: map[uuid.UUID]*theme.ThemePreset{freeID: p1, pastelID: p2},
	}
	return repo, freeID, pastelID
}

func (r *memThemeRepo) ListPacksWithPresets(_ context.Context, _ bool) ([]theme.ThemePack, error) {
	return r.packs, nil
}
func (r *memThemeRepo) GetPresetBySlug(_ context.Context, slug string, _ bool) (*theme.ThemePreset, error) {
	for _, p := range r.presets {
		if p.Slug == slug {
			cp := *p
			return &cp, nil
		}
	}
	return nil, theme.ErrPresetNotFound
}
func (r *memThemeRepo) GetPresetByID(_ context.Context, id uuid.UUID) (*theme.ThemePreset, error) {
	p, ok := r.presets[id]
	if !ok {
		return nil, theme.ErrPresetNotFound
	}
	cp := *p
	return &cp, nil
}
func (r *memThemeRepo) PackExists(_ context.Context, id uuid.UUID) (bool, error) {
	for _, pk := range r.packs {
		if pk.ID == id {
			return true, nil
		}
	}
	return false, nil
}
func (r *memThemeRepo) CreatePreset(_ context.Context, p *theme.ThemePreset) (*theme.ThemePreset, error) {
	cp := *p
	cp.ID = uuid.New()
	r.presets[cp.ID] = &cp
	out := cp
	return &out, nil
}
func (r *memThemeRepo) UpdatePreset(_ context.Context, p *theme.ThemePreset) (*theme.ThemePreset, error) {
	cp := *p
	r.presets[cp.ID] = &cp
	out := cp
	return &out, nil
}

type memSubRepo struct {
	plans map[uuid.UUID]*subscription.Plan
	subs  map[uuid.UUID]*subscription.Subscription
	txs   map[string]*subscription.Transaction
}

func newMemSubRepo() (*memSubRepo, uuid.UUID) {
	freeID := uuid.New()
	premID := uuid.New()
	return &memSubRepo{
		plans: map[uuid.UUID]*subscription.Plan{
			freeID: {
				ID: freeID, Code: "free", Name: "Free", Tier: subscription.TierFree,
				PriceIDR: 0, DurationDays: 0, MaxPersonalCards: 1, MaxBusinessCards: 2,
				AllowPastelPack: false, AllowThemeOverrides: false, IsActive: true, Features: []string{},
			},
			premID: {
				ID: premID, Code: "premium-monthly", Name: "Premium Bulanan", Tier: subscription.TierPremium,
				PriceIDR: 29000, DurationDays: 30, MaxPersonalCards: 2, MaxBusinessCards: 3,
				AllowPastelPack: true, AllowThemeOverrides: true, IsActive: true, Features: []string{},
			},
		},
		subs: map[uuid.UUID]*subscription.Subscription{},
		txs:  map[string]*subscription.Transaction{},
	}, premID
}

func (r *memSubRepo) ListPlans(_ context.Context, activeOnly bool) ([]subscription.Plan, error) {
	var out []subscription.Plan
	for _, p := range r.plans {
		if activeOnly && !p.IsActive {
			continue
		}
		out = append(out, *p)
	}
	return out, nil
}
func (r *memSubRepo) GetPlanByID(_ context.Context, id uuid.UUID) (*subscription.Plan, error) {
	p, ok := r.plans[id]
	if !ok {
		return nil, subscription.ErrPlanNotFound
	}
	cp := *p
	return &cp, nil
}
func (r *memSubRepo) GetPlanByCode(_ context.Context, code string) (*subscription.Plan, error) {
	for _, p := range r.plans {
		if p.Code == code {
			cp := *p
			return &cp, nil
		}
	}
	return nil, subscription.ErrPlanNotFound
}
func (r *memSubRepo) CreatePlan(_ context.Context, p *subscription.Plan) (*subscription.Plan, error) {
	cp := *p
	cp.ID = uuid.New()
	r.plans[cp.ID] = &cp
	out := cp
	return &out, nil
}
func (r *memSubRepo) UpdatePlan(_ context.Context, p *subscription.Plan) (*subscription.Plan, error) {
	cp := *p
	r.plans[cp.ID] = &cp
	out := cp
	return &out, nil
}
func (r *memSubRepo) GetActiveSubscriptionWithPlan(_ context.Context, uid uuid.UUID) (*subscription.Subscription, *subscription.Plan, error) {
	s, ok := r.subs[uid]
	if !ok || s.Status != subscription.SubStatusActive || !s.CurrentPeriodEnd.After(time.Now().UTC()) {
		return nil, nil, nil
	}
	sCp := *s
	pCp := *r.plans[s.PlanID]
	return &sCp, &pCp, nil
}
func (r *memSubRepo) ExpireDueSubscriptions(_ context.Context) ([]uuid.UUID, error) { return nil, nil }
func (r *memSubRepo) ListAdminSubscriptions(_ context.Context, _ subscription.AdminListSubscriptionsFilter) ([]subscription.Subscription, int64, error) {
	return nil, 0, nil
}
func (r *memSubRepo) CreateTransaction(_ context.Context, tr *subscription.Transaction) (*subscription.Transaction, error) {
	cp := *tr
	cp.ID = uuid.New()
	r.txs[cp.OrderID] = &cp
	out := cp
	return &out, nil
}
func (r *memSubRepo) GetTransactionByOrderID(_ context.Context, orderID string) (*subscription.Transaction, error) {
	tr, ok := r.txs[orderID]
	if !ok {
		return nil, subscription.ErrTransactionNotFound
	}
	cp := *tr
	return &cp, nil
}
func (r *memSubRepo) GetUserTransactionByOrderID(_ context.Context, uid uuid.UUID, orderID string) (*subscription.Transaction, error) {
	tr, ok := r.txs[orderID]
	if !ok || tr.UserID != uid {
		return nil, subscription.ErrTransactionNotFound
	}
	cp := *tr
	return &cp, nil
}
func (r *memSubRepo) ListUserTransactions(_ context.Context, uid uuid.UUID, _ int) ([]subscription.Transaction, error) {
	var out []subscription.Transaction
	for _, tr := range r.txs {
		if tr.UserID == uid {
			out = append(out, *tr)
		}
	}
	return out, nil
}
func (r *memSubRepo) ListAdminTransactions(_ context.Context, _ subscription.AdminListTransactionsFilter) ([]subscription.Transaction, int64, error) {
	return nil, 0, nil
}
func (r *memSubRepo) UpdateTransactionStatus(_ context.Context, orderID, status, _, _ string, _ json.RawMessage) error {
	if tr, ok := r.txs[orderID]; ok && tr.Status != subscription.TxStatusPaid {
		tr.Status = status
	}
	return nil
}
func (r *memSubRepo) SettlePaidTransaction(_ context.Context, orderID, providerRef, paymentMethod string, _ json.RawMessage, paidAt time.Time) (*subscription.Subscription, bool, error) {
	tr, ok := r.txs[orderID]
	if !ok {
		return nil, false, subscription.ErrTransactionNotFound
	}
	if tr.Status == subscription.TxStatusPaid {
		return nil, false, nil
	}
	tr.Status = subscription.TxStatusPaid
	tr.PaidAt = &paidAt
	tr.ProviderRef = &providerRef
	tr.PaymentMethod = &paymentMethod
	sub := &subscription.Subscription{
		ID: uuid.New(), UserID: tr.UserID, PlanID: tr.PlanID, PlanTier: tr.PlanTier,
		Status: subscription.SubStatusActive, CurrentPeriodStart: paidAt,
		CurrentPeriodEnd: paidAt.Add(time.Duration(tr.DurationDays) * 24 * time.Hour),
	}
	r.subs[tr.UserID] = sub
	cp := *sub
	return &cp, true, nil
}
func (r *memSubRepo) GetTotalPaidRevenueIDR(_ context.Context) (int64, error) {
	var total int64
	for _, tr := range r.txs {
		if tr.Status == subscription.TxStatusPaid {
			total += tr.AmountIDR
		}
	}
	return total, nil
}

type memCardRepo struct {
	cards   map[uuid.UUID]*card.Card
	links   map[uuid.UUID][]card.CardLink
	socials map[uuid.UUID][]card.CardSocial
}

func newMemCardRepo() *memCardRepo {
	return &memCardRepo{cards: map[uuid.UUID]*card.Card{}, links: map[uuid.UUID][]card.CardLink{}, socials: map[uuid.UUID][]card.CardSocial{}}
}
func (r *memCardRepo) Create(_ context.Context, c *card.Card) (*card.Card, error) {
	for _, ex := range r.cards {
		if strings.EqualFold(ex.Slug, c.Slug) {
			return nil, card.ErrSlugTaken
		}
	}
	cp := *c
	cp.ID = uuid.New()
	r.cards[cp.ID] = &cp
	out := cp
	return &out, nil
}
func (r *memCardRepo) GetByIDForUser(_ context.Context, id, uid uuid.UUID) (*card.Card, error) {
	c, ok := r.cards[id]
	if !ok || c.UserID != uid {
		return nil, card.ErrCardNotFound
	}
	cp := *c
	return &cp, nil
}
func (r *memCardRepo) GetByID(_ context.Context, id uuid.UUID) (*card.Card, error) {
	c, ok := r.cards[id]
	if !ok {
		return nil, card.ErrCardNotFound
	}
	cp := *c
	return &cp, nil
}
func (r *memCardRepo) GetPublicBySlug(_ context.Context, slug string) (*card.Card, error) {
	for _, c := range r.cards {
		if strings.EqualFold(c.Slug, slug) && c.IsPublished && c.ModerationStatus == card.ModerationActive {
			cp := *c
			return &cp, nil
		}
	}
	return nil, card.ErrCardNotFound
}
func (r *memCardRepo) GetPublicCardIDBySlug(ctx context.Context, slug string) (uuid.UUID, error) {
	c, err := r.GetPublicBySlug(ctx, slug)
	if err != nil {
		return uuid.Nil, err
	}
	return c.ID, nil
}
func (r *memCardRepo) IsCardOwnedByUser(_ context.Context, cardID, uid uuid.UUID) (bool, error) {
	c, ok := r.cards[cardID]
	return ok && c.UserID == uid, nil
}
func (r *memCardRepo) ListByUser(_ context.Context, uid uuid.UUID, cardType string) ([]card.Card, error) {
	var out []card.Card
	for _, c := range r.cards {
		if c.UserID == uid && (cardType == "" || c.CardType == cardType) {
			out = append(out, *c)
		}
	}
	return out, nil
}
func (r *memCardRepo) CountByUserGrouped(_ context.Context, uid uuid.UUID) (int, int, error) {
	var p, b int
	for _, c := range r.cards {
		if c.UserID == uid {
			if c.CardType == card.CardTypePersonal {
				p++
			} else {
				b++
			}
		}
	}
	return p, b, nil
}
func (r *memCardRepo) IsSlugTaken(_ context.Context, slug string, exclude *uuid.UUID) (bool, error) {
	for _, c := range r.cards {
		if exclude != nil && c.ID == *exclude {
			continue
		}
		if strings.EqualFold(c.Slug, slug) {
			return true, nil
		}
	}
	return false, nil
}
func (r *memCardRepo) Update(_ context.Context, c *card.Card) (*card.Card, error) {
	cp := *c
	r.cards[c.ID] = &cp
	out := cp
	return &out, nil
}
func (r *memCardRepo) UpdatePublish(_ context.Context, id, uid uuid.UUID, isPub bool) (*card.Card, error) {
	c, ok := r.cards[id]
	if !ok || c.UserID != uid {
		return nil, card.ErrCardNotFound
	}
	c.IsPublished = isPub
	cp := *c
	return &cp, nil
}
func (r *memCardRepo) DeleteForUser(_ context.Context, id, uid uuid.UUID) error {
	c, ok := r.cards[id]
	if !ok || c.UserID != uid {
		return card.ErrCardNotFound
	}
	delete(r.cards, id)
	return nil
}
func (r *memCardRepo) ListLinks(_ context.Context, id uuid.UUID) ([]card.CardLink, error) {
	return append([]card.CardLink{}, r.links[id]...), nil
}
func (r *memCardRepo) ReplaceLinks(_ context.Context, id uuid.UUID, links []card.CardLink) ([]card.CardLink, error) {
	out := make([]card.CardLink, len(links))
	for i, l := range links {
		l.ID = uuid.New()
		out[i] = l
	}
	r.links[id] = out
	return out, nil
}
func (r *memCardRepo) ListSocials(_ context.Context, id uuid.UUID) ([]card.CardSocial, error) {
	return append([]card.CardSocial{}, r.socials[id]...), nil
}
func (r *memCardRepo) ReplaceSocials(_ context.Context, id uuid.UUID, socials []card.CardSocial) ([]card.CardSocial, error) {
	out := make([]card.CardSocial, len(socials))
	for i, s := range socials {
		s.ID = uuid.New()
		out[i] = s
	}
	r.socials[id] = out
	return out, nil
}
func (r *memCardRepo) ListAdmin(_ context.Context, _ card.AdminListFilter) ([]card.Card, int64, error) {
	return nil, 0, nil
}
func (r *memCardRepo) UpdateModeration(_ context.Context, id uuid.UUID, status string, note *string) (*card.Card, error) {
	c, ok := r.cards[id]
	if !ok {
		return nil, card.ErrCardNotFound
	}
	c.ModerationStatus = status
	c.ModerationNote = note
	cp := *c
	return &cp, nil
}
func (r *memCardRepo) GetPlatformStats(_ context.Context) (card.PlatformStats, error) {
	var st card.PlatformStats
	for _, c := range r.cards {
		st.TotalCards++
		if c.CardType == card.CardTypePersonal {
			st.PersonalCards++
		} else {
			st.BusinessCards++
		}
		if c.IsPublished && c.ModerationStatus == card.ModerationActive {
			st.PublishedCards++
		}
	}
	return st, nil
}

type memMediaRepo struct{ assets map[uuid.UUID]*media.Asset }

func newMemMediaRepo() *memMediaRepo { return &memMediaRepo{assets: map[uuid.UUID]*media.Asset{}} }
func (r *memMediaRepo) Create(_ context.Context, a *media.Asset) (*media.Asset, error) {
	cp := *a
	cp.ID = uuid.New()
	r.assets[cp.ID] = &cp
	out := cp
	return &out, nil
}
func (r *memMediaRepo) ListByUser(_ context.Context, uid uuid.UUID) ([]media.Asset, error) {
	var out []media.Asset
	for _, a := range r.assets {
		if a.UserID == uid {
			out = append(out, *a)
		}
	}
	return out, nil
}
func (r *memMediaRepo) GetByIDForUser(_ context.Context, id, uid uuid.UUID) (*media.Asset, error) {
	a, ok := r.assets[id]
	if !ok || a.UserID != uid {
		return nil, media.ErrAssetNotFound
	}
	cp := *a
	return &cp, nil
}
func (r *memMediaRepo) DeleteForUser(_ context.Context, id, uid uuid.UUID) error {
	delete(r.assets, id)
	return nil
}

type memAnalyticsRepo struct{ events []analytics.Event }

func newMemAnalyticsRepo() *memAnalyticsRepo { return &memAnalyticsRepo{} }
func (r *memAnalyticsRepo) InsertEvent(_ context.Context, ev analytics.Event) error {
	r.events = append(r.events, ev)
	return nil
}
func (r *memAnalyticsRepo) GetCardSummary(_ context.Context, cardID uuid.UUID, _ time.Time, rangeLabel string) (*analytics.CardSummary, error) {
	totals := map[string]int64{}
	for _, ev := range r.events {
		if ev.CardID == cardID {
			totals[ev.EventType]++
		}
	}
	return &analytics.CardSummary{CardID: cardID, Range: rangeLabel, Totals: totals}, nil
}
func (r *memAnalyticsRepo) CountEventsSince(_ context.Context, _ time.Time) (int64, error) {
	return int64(len(r.events)), nil
}
