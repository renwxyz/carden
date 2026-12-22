package subscription

import (
	"context"
	"crypto/sha512"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"testing"
	"time"

	"github.com/google/uuid"
)

type fakeUserPort struct {
	tiers map[uuid.UUID]string
}

func (f *fakeUserPort) GetContact(_ context.Context, _ uuid.UUID) (string, string, error) {
	return "nadia@studiokarsa.id", "Nadia Kusuma", nil
}

func (f *fakeUserPort) SetPlanTier(_ context.Context, userID uuid.UUID, planTier string) error {
	f.tiers[userID] = planTier
	return nil
}

type fakeSubRepo struct {
	plans map[uuid.UUID]*Plan
	subs  map[uuid.UUID]*Subscription
	txs   map[string]*Transaction
}

func newFakeSubRepo() *fakeSubRepo {
	freeID := uuid.New()
	premID := uuid.New()
	return &fakeSubRepo{
		plans: map[uuid.UUID]*Plan{
			freeID: {
				ID: freeID, Code: "free", Name: "Free", Tier: TierFree,
				PriceIDR: 0, DurationDays: 0, MaxPersonalCards: 1, MaxBusinessCards: 2,
				AllowPastelPack: false, AllowThemeOverrides: false, IsActive: true,
			},
			premID: {
				ID: premID, Code: "premium-monthly", Name: "Premium Bulanan", Tier: TierPremium,
				PriceIDR: 29000, DurationDays: 30, MaxPersonalCards: 2, MaxBusinessCards: 3,
				AllowPastelPack: true, AllowThemeOverrides: true, IsActive: true,
			},
		},
		subs: make(map[uuid.UUID]*Subscription),
		txs:  make(map[string]*Transaction),
	}
}

func (r *fakeSubRepo) ListPlans(_ context.Context, activeOnly bool) ([]Plan, error) {
	var out []Plan
	for _, p := range r.plans {
		if activeOnly && !p.IsActive {
			continue
		}
		out = append(out, *p)
	}
	return out, nil
}

func (r *fakeSubRepo) GetPlanByID(_ context.Context, id uuid.UUID) (*Plan, error) {
	p, ok := r.plans[id]
	if !ok {
		return nil, ErrPlanNotFound
	}
	cp := *p
	return &cp, nil
}

func (r *fakeSubRepo) GetPlanByCode(_ context.Context, code string) (*Plan, error) {
	for _, p := range r.plans {
		if p.Code == code {
			cp := *p
			return &cp, nil
		}
	}
	return nil, ErrPlanNotFound
}

func (r *fakeSubRepo) CreatePlan(_ context.Context, p *Plan) (*Plan, error) {
	for _, existing := range r.plans {
		if existing.Code == p.Code {
			return nil, ErrPlanCodeTaken
		}
	}
	cp := *p
	cp.ID = uuid.New()
	r.plans[cp.ID] = &cp
	out := cp
	return &out, nil
}

func (r *fakeSubRepo) UpdatePlan(_ context.Context, p *Plan) (*Plan, error) {
	if _, ok := r.plans[p.ID]; !ok {
		return nil, ErrPlanNotFound
	}
	cp := *p
	r.plans[cp.ID] = &cp
	out := cp
	return &out, nil
}

func (r *fakeSubRepo) GetActiveSubscriptionWithPlan(_ context.Context, userID uuid.UUID) (*Subscription, *Plan, error) {
	sub, ok := r.subs[userID]
	if !ok || sub.Status != SubStatusActive || !sub.CurrentPeriodEnd.After(time.Now().UTC()) {
		return nil, nil, nil
	}
	p := r.plans[sub.PlanID]
	subCp := *sub
	planCp := *p
	return &subCp, &planCp, nil
}

func (r *fakeSubRepo) ExpireDueSubscriptions(_ context.Context) ([]uuid.UUID, error) {
	var expired []uuid.UUID
	now := time.Now().UTC()
	for uid, sub := range r.subs {
		if sub.Status == SubStatusActive && !sub.CurrentPeriodEnd.After(now) {
			sub.Status = SubStatusExpired
			expired = append(expired, uid)
		}
	}
	return expired, nil
}

func (r *fakeSubRepo) ListAdminSubscriptions(_ context.Context, _ AdminListSubscriptionsFilter) ([]Subscription, int64, error) {
	return nil, 0, nil
}

func (r *fakeSubRepo) CreateTransaction(_ context.Context, txRec *Transaction) (*Transaction, error) {
	cp := *txRec
	cp.ID = uuid.New()
	cp.CreatedAt = time.Now().UTC()
	r.txs[cp.OrderID] = &cp
	out := cp
	return &out, nil
}

func (r *fakeSubRepo) GetTransactionByOrderID(_ context.Context, orderID string) (*Transaction, error) {
	tr, ok := r.txs[orderID]
	if !ok {
		return nil, ErrTransactionNotFound
	}
	cp := *tr
	return &cp, nil
}

func (r *fakeSubRepo) GetUserTransactionByOrderID(_ context.Context, userID uuid.UUID, orderID string) (*Transaction, error) {
	tr, ok := r.txs[orderID]
	if !ok || tr.UserID != userID {
		return nil, ErrTransactionNotFound
	}
	cp := *tr
	return &cp, nil
}

func (r *fakeSubRepo) ListUserTransactions(_ context.Context, userID uuid.UUID, _ int) ([]Transaction, error) {
	var out []Transaction
	for _, tr := range r.txs {
		if tr.UserID == userID {
			out = append(out, *tr)
		}
	}
	return out, nil
}

func (r *fakeSubRepo) ListAdminTransactions(_ context.Context, _ AdminListTransactionsFilter) ([]Transaction, int64, error) {
	return nil, 0, nil
}

func (r *fakeSubRepo) UpdateTransactionStatus(_ context.Context, orderID, status, providerRef, paymentMethod string, _ json.RawMessage) error {
	tr, ok := r.txs[orderID]
	if !ok {
		return ErrTransactionNotFound
	}
	if tr.Status != TxStatusPaid {
		tr.Status = status
		if providerRef != "" {
			tr.ProviderRef = &providerRef
		}
		if paymentMethod != "" {
			tr.PaymentMethod = &paymentMethod
		}
	}
	return nil
}

func (r *fakeSubRepo) SettlePaidTransaction(_ context.Context, orderID, providerRef, paymentMethod string, _ json.RawMessage, paidAt time.Time) (*Subscription, bool, error) {
	tr, ok := r.txs[orderID]
	if !ok {
		return nil, false, ErrTransactionNotFound
	}
	if tr.Status == TxStatusPaid {
		return nil, false, nil
	}
	tr.Status = TxStatusPaid
	tr.PaidAt = &paidAt
	tr.ProviderRef = &providerRef
	tr.PaymentMethod = &paymentMethod

	sub := &Subscription{
		ID:                 uuid.New(),
		UserID:             tr.UserID,
		PlanID:             tr.PlanID,
		PlanTier:           tr.PlanTier,
		Status:             SubStatusActive,
		CurrentPeriodStart: paidAt,
		CurrentPeriodEnd:   paidAt.Add(time.Duration(tr.DurationDays) * 24 * time.Hour),
	}
	r.subs[tr.UserID] = sub
	tr.SubscriptionID = &sub.ID
	cp := *sub
	return &cp, true, nil
}

func (r *fakeSubRepo) GetTotalPaidRevenueIDR(_ context.Context) (int64, error) {
	var total int64
	for _, tr := range r.txs {
		if tr.Status == TxStatusPaid {
			total += tr.AmountIDR
		}
	}
	return total, nil
}

func TestCheckoutIdempotentWebhookAndExpirySweep(t *testing.T) {
	repo := newFakeSubRepo()
	users := &fakeUserPort{tiers: make(map[uuid.UUID]string)}
	secret := "test-webhook-secret"
	reg := NewGatewayRegistry("mock", NewMockGateway("https://carden.id", secret))
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	svc := NewService(repo, users, reg, "https://carden.id", logger)

	ctx := context.Background()
	uid := uuid.New()

	// Default entitlement resolves to free plan
	ent, err := svc.GetUserEntitlement(ctx, uid)
	if err != nil {
		t.Fatalf("GetUserEntitlement failed: %v", err)
	}
	if ent.PlanTier != TierFree || ent.MaxPersonalCards != 1 || ent.AllowPastelPack {
		t.Fatalf("unexpected free entitlement: %+v", ent)
	}

	premPlan, _ := repo.GetPlanByCode(ctx, "premium-monthly")
	txRec, err := svc.CreateCheckout(ctx, uid, CheckoutRequest{PlanID: premPlan.ID, PaymentMethod: "qris"})
	if err != nil {
		t.Fatalf("CreateCheckout failed: %v", err)
	}
	if txRec.AmountIDR != 29000 || txRec.DurationDays != 30 {
		t.Fatalf("unexpected transaction snapshot: %+v", txRec)
	}

	// Webhook with wrong secret must fail
	body, _ := json.Marshal(map[string]any{
		"order_id":       txRec.OrderID,
		"provider_ref":   "mock_pay_1",
		"payment_method": "qris",
		"status":         "paid",
		"amount_idr":     29000,
	})
	if err := svc.ProcessWebhook(ctx, "mock", http.Header{"X-Webhook-Secret": []string{"wrong"}}, body); !errors.Is(err, ErrInvalidWebhookSignature) {
		t.Fatalf("expected ErrInvalidWebhookSignature, got %v", err)
	}

	// Webhook with underpaid amount must fail
	tamperedBody, _ := json.Marshal(map[string]any{
		"order_id":   txRec.OrderID,
		"status":     "paid",
		"amount_idr": 1000,
	})
	validHdr := http.Header{"X-Webhook-Secret": []string{secret}}
	if err := svc.ProcessWebhook(ctx, "mock", validHdr, tamperedBody); !errors.Is(err, ErrAmountMismatch) {
		t.Fatalf("expected ErrAmountMismatch, got %v", err)
	}

	// Valid webhook activates subscription and upgrades user plan_tier
	if err := svc.ProcessWebhook(ctx, "mock", validHdr, body); err != nil {
		t.Fatalf("ProcessWebhook failed: %v", err)
	}
	if users.tiers[uid] != TierPremium {
		t.Fatalf("expected user plan_tier upgraded to premium, got %q", users.tiers[uid])
	}

	// Duplicate webhook is idempotent (period end does not double)
	firstPeriodEnd := repo.subs[uid].CurrentPeriodEnd
	if err := svc.ProcessWebhook(ctx, "mock", validHdr, body); err != nil {
		t.Fatalf("duplicate ProcessWebhook failed: %v", err)
	}
	if !repo.subs[uid].CurrentPeriodEnd.Equal(firstPeriodEnd) {
		t.Fatal("duplicate webhook must not extend subscription period twice")
	}

	// Dynamic entitlement now reflects premium
	ent, err = svc.GetUserEntitlement(ctx, uid)
	if err != nil {
		t.Fatalf("GetUserEntitlement after upgrade failed: %v", err)
	}
	if ent.PlanTier != TierPremium || !ent.AllowPastelPack || !ent.AllowThemeOverrides {
		t.Fatalf("unexpected premium entitlement: %+v", ent)
	}

	// Simulate expiry and run sweep
	repo.subs[uid].CurrentPeriodEnd = time.Now().UTC().Add(-1 * time.Minute)
	count, err := svc.RunExpirySweep(ctx)
	if err != nil || count != 1 {
		t.Fatalf("expected 1 expired subscription, got count=%d err=%v", count, err)
	}
	if users.tiers[uid] != TierFree {
		t.Fatalf("expected user downgraded to free after expiry, got %q", users.tiers[uid])
	}
}

func TestAdminCreateCustomPlanValidation(t *testing.T) {
	repo := newFakeSubRepo()
	svc := NewService(repo, &fakeUserPort{tiers: map[uuid.UUID]string{}}, NewGatewayRegistry("mock"), "https://carden.id", slog.New(slog.NewTextHandler(io.Discard, nil)))
	ctx := context.Background()

	// Invalid rule: premium with 0 duration_days
	_, err := svc.AdminCreatePlan(ctx, CreatePlanRequest{
		Code: "bad-prem", Name: "Bad", Tier: TierPremium, PriceIDR: 50000, DurationDays: 0,
	})
	if !errors.Is(err, ErrInvalidPlanRule) {
		t.Fatalf("expected ErrInvalidPlanRule, got %v", err)
	}

	// Valid custom quarterly promo plan
	created, err := svc.AdminCreatePlan(ctx, CreatePlanRequest{
		Code: "promo-90d", Name: "Promo 3 Bulan", Tier: TierPremium,
		PriceIDR: 69000, DurationDays: 90, MaxPersonalCards: 3, MaxBusinessCards: 5,
		AllowPastelPack: true, AllowThemeOverrides: true, Features: []string{"Promo 90 hari"},
	})
	if err != nil {
		t.Fatalf("AdminCreatePlan failed: %v", err)
	}
	if created.MaxPersonalCards != 3 || created.DurationDays != 90 {
		t.Fatalf("unexpected custom plan: %+v", created)
	}
}

func TestMidtransAndXenditWebhookVerification(t *testing.T) {
	// Midtrans SHA-512 verification
	mt := NewMidtransGateway("SB-Mid-server-TESTKEY", false)
	sum := sha512.Sum512([]byte("CRD-20261221-ABCD" + "200" + "29000.00" + "SB-Mid-server-TESTKEY"))
	mtBody, _ := json.Marshal(map[string]any{
		"order_id":           "CRD-20261221-ABCD",
		"status_code":        "200",
		"gross_amount":       "29000.00",
		"signature_key":      hex.EncodeToString(sum[:]),
		"transaction_id":     "mt-tx-1",
		"transaction_status": "settlement",
		"payment_type":       "qris",
	})
	ev, err := mt.ParseAndVerifyWebhook(http.Header{}, mtBody)
	if err != nil {
		t.Fatalf("Midtrans ParseAndVerifyWebhook failed: %v", err)
	}
	if ev.Status != TxStatusPaid || ev.GrossAmountIDR != 29000 {
		t.Fatalf("unexpected midtrans event: %+v", ev)
	}

	// Xendit callback token verification
	xn := NewXenditGateway("xnd_dev_key", "xnd_cb_token_123")
	xnBody, _ := json.Marshal(map[string]any{
		"id":             "inv-123",
		"external_id":    "CRD-20261221-EFGH",
		"status":         "PAID",
		"payment_method": "QRIS",
		"paid_amount":    249000,
	})
	xnEv, err := xn.ParseAndVerifyWebhook(http.Header{"X-Callback-Token": []string{"xnd_cb_token_123"}}, xnBody)
	if err != nil {
		t.Fatalf("Xendit ParseAndVerifyWebhook failed: %v", err)
	}
	if xnEv.Status != TxStatusPaid || xnEv.GrossAmountIDR != 249000 {
		t.Fatalf("unexpected xendit event: %+v", xnEv)
	}
}

type stubSyncGateway struct {
	name   string
	status *WebhookEvent
}

func (g *stubSyncGateway) Name() string { return g.name }
func (g *stubSyncGateway) CreateCheckout(_ context.Context, in CheckoutInput) (*CheckoutOutput, error) {
	return &CheckoutOutput{
		Provider:    g.name,
		CheckoutURL: "https://app.sandbox.midtrans.com/snap/v4/redirection/test",
		SnapToken:   "snap-token-123",
		ExpiredAt:   time.Now().UTC().Add(24 * time.Hour),
	}, nil
}
func (g *stubSyncGateway) ParseAndVerifyWebhook(_ http.Header, _ []byte) (*WebhookEvent, error) {
	return g.status, nil
}
func (g *stubSyncGateway) GetStatus(_ context.Context, orderID string) (*WebhookEvent, error) {
	if g.status == nil {
		return nil, nil
	}
	cp := *g.status
	cp.OrderID = orderID
	return &cp, nil
}

func TestGetMyTransactionFallbackReconciliation(t *testing.T) {
	repo := newFakeSubRepo()
	users := &fakeUserPort{tiers: make(map[uuid.UUID]string)}
	gw := &stubSyncGateway{name: "midtrans"}
	svc := NewService(repo, users, NewGatewayRegistry("midtrans", gw), "https://carden.id", slog.New(slog.NewTextHandler(io.Discard, nil)))

	ctx := context.Background()
	uid := uuid.New()
	premPlan, _ := repo.GetPlanByCode(ctx, "premium-monthly")

	txRec, err := svc.CreateCheckout(ctx, uid, CheckoutRequest{PlanID: premPlan.ID})
	if err != nil {
		t.Fatalf("CreateCheckout failed: %v", err)
	}

	// Simulate customer paying on Midtrans Sandbox without webhook reaching localhost
	gw.status = &WebhookEvent{
		Provider:       "midtrans",
		ProviderRef:    "mt-sandbox-999",
		PaymentMethod:  "qris",
		Status:         TxStatusPaid,
		GrossAmountIDR: 29000,
	}

	synced, err := svc.GetMyTransaction(ctx, uid, txRec.OrderID)
	if err != nil {
		t.Fatalf("GetMyTransaction fallback sync failed: %v", err)
	}
	if synced.Status != TxStatusPaid {
		t.Fatalf("expected status paid after fallback sync, got %q", synced.Status)
	}
	if users.tiers[uid] != TierPremium {
		t.Fatalf("expected user upgraded to premium after fallback sync, got %q", users.tiers[uid])
	}
}
