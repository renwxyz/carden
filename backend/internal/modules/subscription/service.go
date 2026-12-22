package subscription

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"regexp"
	"strings"
	"time"

	"github.com/google/uuid"
)

var planCodeRegex = regexp.MustCompile(`^[a-z0-9]+(?:-[a-z0-9]+)*$`)

// Service encapsulates subscription plans, dynamic entitlements, checkout, webhooks, and expiry sweep.
type Service struct {
	repo         Repository
	users        UserPort
	gateways     *GatewayRegistry
	publicWebURL string
	logger       *slog.Logger
}

func NewService(
	repo Repository,
	users UserPort,
	gateways *GatewayRegistry,
	publicWebURL string,
	logger *slog.Logger,
) *Service {
	return &Service{
		repo:         repo,
		users:        users,
		gateways:     gateways,
		publicWebURL: strings.TrimRight(publicWebURL, "/"),
		logger:       logger,
	}
}

func (s *Service) ListPublicPlans(ctx context.Context) ([]Plan, error) {
	return s.repo.ListPlans(ctx, true)
}

func (s *Service) ListAdminPlans(ctx context.Context) ([]Plan, error) {
	return s.repo.ListPlans(ctx, false)
}

func (s *Service) AdminCreatePlan(ctx context.Context, req CreatePlanRequest) (*Plan, error) {
	code := strings.ToLower(strings.TrimSpace(req.Code))
	if !planCodeRegex.MatchString(code) {
		return nil, ErrPlanCodeInvalid
	}
	if !isValidPlanPricingRule(req.Tier, req.PriceIDR, req.DurationDays) {
		return nil, ErrInvalidPlanRule
	}

	isActive := true
	if req.IsActive != nil {
		isActive = *req.IsActive
	}

	features := req.Features
	if features == nil {
		features = []string{}
	}

	return s.repo.CreatePlan(ctx, &Plan{
		Code:                code,
		Name:                strings.TrimSpace(req.Name),
		Description:         strings.TrimSpace(req.Description),
		Tier:                req.Tier,
		PriceIDR:            req.PriceIDR,
		DurationDays:        req.DurationDays,
		MaxPersonalCards:    req.MaxPersonalCards,
		MaxBusinessCards:    req.MaxBusinessCards,
		AllowPastelPack:     req.AllowPastelPack,
		AllowThemeOverrides: req.AllowThemeOverrides,
		Features:            features,
		SortOrder:           req.SortOrder,
		IsFeatured:          req.IsFeatured,
		IsActive:            isActive,
	})
}

func (s *Service) AdminUpdatePlan(ctx context.Context, id uuid.UUID, req UpdatePlanRequest) (*Plan, error) {
	existing, err := s.repo.GetPlanByID(ctx, id)
	if err != nil {
		return nil, err
	}

	if req.Name != nil {
		existing.Name = strings.TrimSpace(*req.Name)
	}
	if req.Description != nil {
		existing.Description = strings.TrimSpace(*req.Description)
	}
	if req.PriceIDR != nil {
		existing.PriceIDR = *req.PriceIDR
	}
	if req.DurationDays != nil {
		existing.DurationDays = *req.DurationDays
	}
	if req.MaxPersonalCards != nil {
		existing.MaxPersonalCards = *req.MaxPersonalCards
	}
	if req.MaxBusinessCards != nil {
		existing.MaxBusinessCards = *req.MaxBusinessCards
	}
	if req.AllowPastelPack != nil {
		existing.AllowPastelPack = *req.AllowPastelPack
	}
	if req.AllowThemeOverrides != nil {
		existing.AllowThemeOverrides = *req.AllowThemeOverrides
	}
	if req.HasFeatures {
		if req.Features == nil {
			existing.Features = []string{}
		} else {
			existing.Features = req.Features
		}
	}
	if req.SortOrder != nil {
		existing.SortOrder = *req.SortOrder
	}
	if req.IsFeatured != nil {
		existing.IsFeatured = *req.IsFeatured
	}
	if req.IsActive != nil {
		existing.IsActive = *req.IsActive
	}

	if !isValidPlanPricingRule(existing.Tier, existing.PriceIDR, existing.DurationDays) {
		return nil, ErrInvalidPlanRule
	}

	return s.repo.UpdatePlan(ctx, existing)
}

// GetUserEntitlement dynamically resolves card quotas & feature flags from the user's active plan
// (falling back to the DB `free` plan when no active paid subscription exists).
func (s *Service) GetUserEntitlement(ctx context.Context, userID uuid.UUID) (Entitlement, error) {
	_, activePlan, err := s.repo.GetActiveSubscriptionWithPlan(ctx, userID)
	if err != nil {
		return Entitlement{}, err
	}
	if activePlan != nil {
		return entitlementFromPlan(activePlan), nil
	}

	freePlan, err := s.repo.GetPlanByCode(ctx, TierFree)
	if err == nil && freePlan != nil {
		return entitlementFromPlan(freePlan), nil
	}

	return Entitlement{
		PlanCode:            "free",
		PlanName:            "Free",
		PlanTier:            TierFree,
		MaxPersonalCards:    1,
		MaxBusinessCards:    2,
		AllowPastelPack:     false,
		AllowThemeOverrides: false,
	}, nil
}

func (s *Service) GetMyOverview(ctx context.Context, userID uuid.UUID) (*UserOverviewResponse, error) {
	activeSub, activePlan, err := s.repo.GetActiveSubscriptionWithPlan(ctx, userID)
	if err != nil {
		return nil, err
	}

	var ent Entitlement
	if activePlan != nil {
		ent = entitlementFromPlan(activePlan)
	} else {
		ent, err = s.GetUserEntitlement(ctx, userID)
		if err != nil {
			return nil, err
		}
	}

	recentTx, err := s.repo.ListUserTransactions(ctx, userID, 10)
	if err != nil {
		return nil, err
	}

	return &UserOverviewResponse{
		ActiveSubscription: activeSub,
		Entitlement:        ent,
		RecentTransactions: recentTx,
	}, nil
}

// CreateCheckout initiates a payment gateway session and snapshots price_idr & duration_days.
func (s *Service) CreateCheckout(ctx context.Context, userID uuid.UUID, req CheckoutRequest) (*Transaction, error) {
	plan, err := s.repo.GetPlanByID(ctx, req.PlanID)
	if err != nil {
		return nil, err
	}
	if !plan.IsActive || plan.Tier != TierPremium || plan.DurationDays <= 0 {
		return nil, ErrPlanNotPurchasable
	}

	gw, err := s.gateways.Active()
	if err != nil {
		return nil, err
	}

	email, fullName, err := s.users.GetContact(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("fetch customer contact: %w", err)
	}

	orderID := generateOrderID()
	out, err := gw.CreateCheckout(ctx, CheckoutInput{
		OrderID:            orderID,
		AmountIDR:          plan.PriceIDR,
		PlanName:           plan.Name,
		CustomerEmail:      email,
		CustomerName:       fullName,
		PaymentMethod:      strings.TrimSpace(req.PaymentMethod),
		SuccessRedirectURL: s.publicWebURL + "/dashboard/billing?order_id=" + orderID,
		ExpiryDuration:     24 * time.Hour,
	})
	if err != nil {
		return nil, fmt.Errorf("gateway create checkout: %w", err)
	}

	var providerRef *string
	if out.ProviderRef != "" {
		providerRef = &out.ProviderRef
	}
	var checkoutURL *string
	if out.CheckoutURL != "" {
		checkoutURL = &out.CheckoutURL
	}
	var snapToken *string
	if out.SnapToken != "" {
		snapToken = &out.SnapToken
	}
	var payMethod *string
	if pm := strings.TrimSpace(req.PaymentMethod); pm != "" {
		payMethod = &pm
	}

	exp := out.ExpiredAt
	txRec := &Transaction{
		UserID:        userID,
		PlanID:        plan.ID,
		OrderID:       orderID,
		Provider:      out.Provider,
		ProviderRef:   providerRef,
		PaymentMethod: payMethod,
		PlanTier:      plan.Tier,
		DurationDays:  plan.DurationDays,
		AmountIDR:     plan.PriceIDR,
		Status:        TxStatusPending,
		CheckoutURL:   checkoutURL,
		SnapToken:     snapToken,
		RawPayload:    out.RawPayload,
		ExpiredAt:     &exp,
	}

	return s.repo.CreateTransaction(ctx, txRec)
}

func (s *Service) GetMyTransaction(ctx context.Context, userID uuid.UUID, orderID string) (*Transaction, error) {
	trimmed := strings.TrimSpace(orderID)
	txRec, err := s.repo.GetUserTransactionByOrderID(ctx, userID, trimmed)
	if err != nil {
		return nil, err
	}

	// Fallback reconciliation: if still pending, query gateway status API directly.
	if txRec.Status == TxStatusPending {
		if gw, gwErr := s.gateways.Get(txRec.Provider); gwErr == nil {
			if ev, stErr := gw.GetStatus(ctx, txRec.OrderID); stErr != nil {
				s.logger.Warn("gateway status sync failed",
					slog.String("provider", txRec.Provider),
					slog.String("order_id", txRec.OrderID),
					slog.String("error", stErr.Error()),
				)
			} else if ev != nil && ev.Status != TxStatusPending {
				if applyErr := s.applyPaymentEvent(ctx, txRec, ev); applyErr != nil {
					s.logger.Warn("failed to apply synced payment event",
						slog.String("order_id", txRec.OrderID),
						slog.String("error", applyErr.Error()),
					)
				} else if refreshed, refErr := s.repo.GetUserTransactionByOrderID(ctx, userID, trimmed); refErr == nil {
					return refreshed, nil
				}
			}
		}
	}

	return txRec, nil
}

// ProcessWebhook verifies the gateway signature, checks amount integrity, and settles idempotently.
func (s *Service) ProcessWebhook(ctx context.Context, provider string, headers http.Header, body []byte) error {
	gw, err := s.gateways.Get(provider)
	if err != nil {
		return err
	}

	event, err := gw.ParseAndVerifyWebhook(headers, body)
	if err != nil {
		return err
	}

	txRec, err := s.repo.GetTransactionByOrderID(ctx, event.OrderID)
	if err != nil {
		return err
	}

	return s.applyPaymentEvent(ctx, txRec, event)
}

func (s *Service) applyPaymentEvent(ctx context.Context, txRec *Transaction, event *WebhookEvent) error {
	switch event.Status {
	case TxStatusPaid:
		if event.GrossAmountIDR > 0 && event.GrossAmountIDR < txRec.AmountIDR {
			return ErrAmountMismatch
		}
		sub, newlySettled, err := s.repo.SettlePaidTransaction(
			ctx,
			event.OrderID,
			event.ProviderRef,
			event.PaymentMethod,
			event.RawPayload,
			time.Now().UTC(),
		)
		if err != nil {
			return err
		}
		if newlySettled && sub != nil {
			if err := s.users.SetPlanTier(ctx, sub.UserID, sub.PlanTier); err != nil {
				s.logger.Error("failed to sync user plan_tier after webhook settlement",
					slog.String("user_id", sub.UserID.String()),
					slog.String("order_id", event.OrderID),
					slog.String("error", err.Error()),
				)
				return err
			}
		}
		return nil

	case TxStatusFailed, TxStatusExpired, TxStatusRefunded:
		return s.repo.UpdateTransactionStatus(
			ctx,
			event.OrderID,
			event.Status,
			event.ProviderRef,
			event.PaymentMethod,
			event.RawPayload,
		)
	default:
		// Pending or informational notification: persist latest payload safely.
		return s.repo.UpdateTransactionStatus(
			ctx,
			event.OrderID,
			TxStatusPending,
			event.ProviderRef,
			event.PaymentMethod,
			event.RawPayload,
		)
	}
}

// RunExpirySweep expires subscriptions past current_period_end and downgrades users to free.
func (s *Service) RunExpirySweep(ctx context.Context) (int, error) {
	expiredUserIDs, err := s.repo.ExpireDueSubscriptions(ctx)
	if err != nil {
		return 0, err
	}

	for _, uid := range expiredUserIDs {
		if err := s.users.SetPlanTier(ctx, uid, TierFree); err != nil {
			s.logger.Error("failed to downgrade expired subscription user to free",
				slog.String("user_id", uid.String()),
				slog.String("error", err.Error()),
			)
		}
	}
	return len(expiredUserIDs), nil
}

// StartExpiryWorker runs periodic subscription expiration checks until ctx is canceled.
func (s *Service) StartExpiryWorker(ctx context.Context, interval time.Duration) {
	go func() {
		ticker := time.NewTicker(interval)
		defer ticker.Stop()

		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				sweepCtx, cancel := context.WithTimeout(ctx, 15*time.Second)
				count, err := s.RunExpirySweep(sweepCtx)
				cancel()
				if err != nil && !errors.Is(err, context.Canceled) {
					s.logger.Error("subscription expiry sweep failed", slog.String("error", err.Error()))
				} else if count > 0 {
					s.logger.Info("expired subscriptions downgraded to free", slog.Int("count", count))
				}
			}
		}
	}()
}

func (s *Service) AdminListSubscriptions(ctx context.Context, filter AdminListSubscriptionsFilter) ([]Subscription, int64, error) {
	return s.repo.ListAdminSubscriptions(ctx, filter)
}

func (s *Service) AdminListTransactions(ctx context.Context, filter AdminListTransactionsFilter) ([]Transaction, int64, error) {
	return s.repo.ListAdminTransactions(ctx, filter)
}

// GetTotalPaidRevenueIDR returns cumulative paid IDR revenue for admin overview.
func (s *Service) GetTotalPaidRevenueIDR(ctx context.Context) (int64, error) {
	return s.repo.GetTotalPaidRevenueIDR(ctx)
}

func entitlementFromPlan(p *Plan) Entitlement {
	return Entitlement{
		PlanCode:            p.Code,
		PlanName:            p.Name,
		PlanTier:            p.Tier,
		MaxPersonalCards:    p.MaxPersonalCards,
		MaxBusinessCards:    p.MaxBusinessCards,
		AllowPastelPack:     p.AllowPastelPack,
		AllowThemeOverrides: p.AllowThemeOverrides,
	}
}

func isValidPlanPricingRule(tier string, priceIDR int64, durationDays int) bool {
	if tier == TierFree {
		return priceIDR == 0 && durationDays == 0
	}
	if tier == TierPremium {
		return priceIDR >= 0 && durationDays > 0
	}
	return false
}

func generateOrderID() string {
	b := make([]byte, 4)
	_, _ = rand.Read(b)
	return fmt.Sprintf("CRD-%s-%s", time.Now().UTC().Format("20060102"), strings.ToUpper(hex.EncodeToString(b)))
}
