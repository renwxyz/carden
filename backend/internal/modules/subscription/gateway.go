package subscription

import (
	"bytes"
	"context"
	"crypto/sha512"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"
)

// CheckoutInput carries normalized fields passed to a PaymentGateway adapter.
type CheckoutInput struct {
	OrderID            string
	AmountIDR          int64
	PlanName           string
	CustomerEmail      string
	CustomerName       string
	PaymentMethod      string
	SuccessRedirectURL string
	ExpiryDuration     time.Duration
}

// CheckoutOutput carries checkout session data returned by a PaymentGateway adapter.
type CheckoutOutput struct {
	Provider    string
	ProviderRef string
	CheckoutURL string
	SnapToken   string
	ExpiredAt   time.Time
	RawPayload  json.RawMessage
}

// WebhookEvent is the normalized result of verifying and parsing a gateway callback.
type WebhookEvent struct {
	Provider       string
	OrderID        string
	ProviderRef    string
	PaymentMethod  string
	Status         string // paid | failed | expired | refunded | pending
	GrossAmountIDR int64
	RawPayload     json.RawMessage
}

// PaymentGateway abstracts external payment providers (Midtrans, Xendit, Tripay, Mock).
type PaymentGateway interface {
	Name() string
	CreateCheckout(ctx context.Context, in CheckoutInput) (*CheckoutOutput, error)
	ParseAndVerifyWebhook(headers http.Header, body []byte) (*WebhookEvent, error)
	GetStatus(ctx context.Context, orderID string) (*WebhookEvent, error)
}

// GatewayRegistry holds configured gateways keyed by provider name.
type GatewayRegistry struct {
	active   string
	gateways map[string]PaymentGateway
}

func NewGatewayRegistry(activeProvider string, gateways ...PaymentGateway) *GatewayRegistry {
	m := make(map[string]PaymentGateway, len(gateways))
	for _, g := range gateways {
		m[g.Name()] = g
	}
	return &GatewayRegistry{
		active:   strings.ToLower(strings.TrimSpace(activeProvider)),
		gateways: m,
	}
}

func (r *GatewayRegistry) Active() (PaymentGateway, error) {
	g, ok := r.gateways[r.active]
	if !ok {
		return nil, ErrUnsupportedProvider
	}
	return g, nil
}

func (r *GatewayRegistry) Get(provider string) (PaymentGateway, error) {
	g, ok := r.gateways[strings.ToLower(strings.TrimSpace(provider))]
	if !ok {
		return nil, ErrUnsupportedProvider
	}
	return g, nil
}

// ----------------------------------------------------------------------------
// 1. MockGateway (Development & Automated Testing)
// ----------------------------------------------------------------------------
type MockGateway struct {
	publicBaseURL string
	webhookSecret string
}

func NewMockGateway(publicBaseURL, webhookSecret string) *MockGateway {
	return &MockGateway{
		publicBaseURL: strings.TrimRight(publicBaseURL, "/"),
		webhookSecret: webhookSecret,
	}
}

func (g *MockGateway) Name() string { return "mock" }

func (g *MockGateway) CreateCheckout(_ context.Context, in CheckoutInput) (*CheckoutOutput, error) {
	exp := time.Now().UTC().Add(in.ExpiryDuration)
	ref := "mock_" + in.OrderID
	checkoutURL := fmt.Sprintf("%s/checkout/mock?order_id=%s", g.publicBaseURL, in.OrderID)
	raw, _ := json.Marshal(map[string]any{
		"provider":     "mock",
		"order_id":     in.OrderID,
		"amount_idr":   in.AmountIDR,
		"checkout_url": checkoutURL,
	})
	return &CheckoutOutput{
		Provider:    g.Name(),
		ProviderRef: ref,
		CheckoutURL: checkoutURL,
		SnapToken:   "mock_snap_" + in.OrderID,
		ExpiredAt:   exp,
		RawPayload:  raw,
	}, nil
}

func (g *MockGateway) ParseAndVerifyWebhook(headers http.Header, body []byte) (*WebhookEvent, error) {
	if g.webhookSecret != "" {
		got := headers.Get("X-Webhook-Secret")
		if subtle.ConstantTimeCompare([]byte(got), []byte(g.webhookSecret)) != 1 {
			return nil, ErrInvalidWebhookSignature
		}
	}

	var payload struct {
		OrderID       string `json:"order_id"`
		ProviderRef   string `json:"provider_ref"`
		PaymentMethod string `json:"payment_method"`
		Status        string `json:"status"`
		AmountIDR     int64  `json:"amount_idr"`
	}
	if err := json.Unmarshal(body, &payload); err != nil || payload.OrderID == "" {
		return nil, ErrInvalidWebhookPayload
	}

	status := normalizeMockStatus(payload.Status)
	if status == "" {
		return nil, ErrInvalidWebhookPayload
	}

	return &WebhookEvent{
		Provider:       g.Name(),
		OrderID:        payload.OrderID,
		ProviderRef:    payload.ProviderRef,
		PaymentMethod:  payload.PaymentMethod,
		Status:         status,
		GrossAmountIDR: payload.AmountIDR,
		RawPayload:     append(json.RawMessage(nil), body...),
	}, nil
}

func (g *MockGateway) GetStatus(_ context.Context, _ string) (*WebhookEvent, error) {
	return nil, nil
}

func normalizeMockStatus(s string) string {
	switch strings.ToLower(strings.TrimSpace(s)) {
	case TxStatusPaid, "settlement", "completed":
		return TxStatusPaid
	case TxStatusFailed, "deny", "cancel":
		return TxStatusFailed
	case TxStatusExpired, "expire":
		return TxStatusExpired
	case TxStatusRefunded, "refund":
		return TxStatusRefunded
	case TxStatusPending:
		return TxStatusPending
	default:
		return ""
	}
}

// ----------------------------------------------------------------------------
// 2. MidtransGateway (Real Midtrans Snap API + SHA-512 Webhook Verification)
// ----------------------------------------------------------------------------
type MidtransGateway struct {
	serverKey    string
	isProduction bool
	httpClient   *http.Client
}

func NewMidtransGateway(serverKey string, isProduction bool) *MidtransGateway {
	return &MidtransGateway{
		serverKey:    strings.TrimSpace(serverKey),
		isProduction: isProduction,
		httpClient:   &http.Client{Timeout: 15 * time.Second},
	}
}

func (g *MidtransGateway) Name() string { return "midtrans" }

func (g *MidtransGateway) snapEndpoint() string {
	if g.isProduction {
		return "https://app.midtrans.com/snap/v1/transactions"
	}
	return "https://app.sandbox.midtrans.com/snap/v1/transactions"
}

func (g *MidtransGateway) coreAPIBaseURL() string {
	if g.isProduction {
		return "https://api.midtrans.com"
	}
	return "https://api.sandbox.midtrans.com"
}

func (g *MidtransGateway) CreateCheckout(ctx context.Context, in CheckoutInput) (*CheckoutOutput, error) {
	if g.serverKey == "" {
		return nil, fmt.Errorf("midtrans server key is not configured")
	}

	expiryMins := int(in.ExpiryDuration.Minutes())
	if expiryMins < 15 {
		expiryMins = 60
	}

	reqBody := map[string]any{
		"transaction_details": map[string]any{
			"order_id":     in.OrderID,
			"gross_amount": in.AmountIDR,
		},
		"item_details": []map[string]any{
			{
				"id":       in.OrderID,
				"price":    in.AmountIDR,
				"quantity": 1,
				"name":     truncateString(in.PlanName, 50),
			},
		},
		"customer_details": map[string]any{
			"first_name": truncateString(in.CustomerName, 60),
			"email":      in.CustomerEmail,
		},
		"expiry": map[string]any{
			"unit":     "minutes",
			"duration": expiryMins,
		},
	}
	if in.SuccessRedirectURL != "" {
		reqBody["callbacks"] = map[string]string{
			"finish": in.SuccessRedirectURL,
		}
	}

	encoded, err := json.Marshal(reqBody)
	if err != nil {
		return nil, fmt.Errorf("marshal midtrans checkout: %w", err)
	}

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, g.snapEndpoint(), bytes.NewReader(encoded))
	if err != nil {
		return nil, fmt.Errorf("create midtrans request: %w", err)
	}
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("Accept", "application/json")
	httpReq.Header.Set("Authorization", "Basic "+base64.StdEncoding.EncodeToString([]byte(g.serverKey+":")))

	resp, err := g.httpClient.Do(httpReq)
	if err != nil {
		return nil, fmt.Errorf("call midtrans snap api: %w", err)
	}
	defer func() { _ = resp.Body.Close() }()

	respBody, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return nil, fmt.Errorf("read midtrans response: %w", err)
	}

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("midtrans snap api returned %d: %s", resp.StatusCode, string(respBody))
	}

	var parsed struct {
		Token       string `json:"token"`
		RedirectURL string `json:"redirect_url"`
	}
	if err := json.Unmarshal(respBody, &parsed); err != nil || parsed.RedirectURL == "" {
		return nil, fmt.Errorf("decode midtrans snap response: %w", err)
	}

	return &CheckoutOutput{
		Provider:    g.Name(),
		CheckoutURL: parsed.RedirectURL,
		SnapToken:   parsed.Token,
		ExpiredAt:   time.Now().UTC().Add(time.Duration(expiryMins) * time.Minute),
		RawPayload:  respBody,
	}, nil
}

// ParseAndVerifyWebhook verifies Midtrans SHA512(order_id + status_code + gross_amount + server_key).
func (g *MidtransGateway) ParseAndVerifyWebhook(_ http.Header, body []byte) (*WebhookEvent, error) {
	if g.serverKey == "" {
		return nil, ErrInvalidWebhookSignature
	}

	var payload struct {
		OrderID           string `json:"order_id"`
		StatusCode        string `json:"status_code"`
		GrossAmount       string `json:"gross_amount"`
		SignatureKey      string `json:"signature_key"`
		TransactionID     string `json:"transaction_id"`
		TransactionStatus string `json:"transaction_status"`
		FraudStatus       string `json:"fraud_status"`
		PaymentType       string `json:"payment_type"`
	}
	if err := json.Unmarshal(body, &payload); err != nil || payload.OrderID == "" || payload.SignatureKey == "" {
		return nil, ErrInvalidWebhookPayload
	}

	sum := sha512.Sum512([]byte(payload.OrderID + payload.StatusCode + payload.GrossAmount + g.serverKey))
	expected := hex.EncodeToString(sum[:])
	if subtle.ConstantTimeCompare([]byte(strings.ToLower(payload.SignatureKey)), []byte(expected)) != 1 {
		return nil, ErrInvalidWebhookSignature
	}

	grossAmount, err := parseAmountIDR(payload.GrossAmount)
	if err != nil {
		return nil, ErrInvalidWebhookPayload
	}

	status := mapMidtransStatus(payload.TransactionStatus, payload.FraudStatus)
	return &WebhookEvent{
		Provider:       g.Name(),
		OrderID:        payload.OrderID,
		ProviderRef:    payload.TransactionID,
		PaymentMethod:  payload.PaymentType,
		Status:         status,
		GrossAmountIDR: grossAmount,
		RawPayload:     append(json.RawMessage(nil), body...),
	}, nil
}

// GetStatus queries Midtrans Core API GET /v2/{order_id}/status for fallback reconciliation.
func (g *MidtransGateway) GetStatus(ctx context.Context, orderID string) (*WebhookEvent, error) {
	if g.serverKey == "" {
		return nil, fmt.Errorf("midtrans server key is not configured")
	}

	endpoint := fmt.Sprintf("%s/v2/%s/status", g.coreAPIBaseURL(), orderID)
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, fmt.Errorf("create midtrans status request: %w", err)
	}
	httpReq.Header.Set("Accept", "application/json")
	httpReq.Header.Set("Authorization", "Basic "+base64.StdEncoding.EncodeToString([]byte(g.serverKey+":")))

	resp, err := g.httpClient.Do(httpReq)
	if err != nil {
		return nil, fmt.Errorf("call midtrans status api: %w", err)
	}
	defer func() { _ = resp.Body.Close() }()

	respBody, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return nil, fmt.Errorf("read midtrans status response: %w", err)
	}
	if resp.StatusCode == http.StatusNotFound {
		return nil, nil
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("midtrans status api returned %d: %s", resp.StatusCode, string(respBody))
	}

	var payload struct {
		StatusCode        string `json:"status_code"`
		OrderID           string `json:"order_id"`
		GrossAmount       string `json:"gross_amount"`
		TransactionID     string `json:"transaction_id"`
		TransactionStatus string `json:"transaction_status"`
		FraudStatus       string `json:"fraud_status"`
		PaymentType       string `json:"payment_type"`
	}
	if err := json.Unmarshal(respBody, &payload); err != nil {
		return nil, fmt.Errorf("decode midtrans status response: %w", err)
	}
	// Midtrans returns HTTP 200 with status_code "404" when customer hasn't selected a payment method on Snap yet.
	if payload.StatusCode == "404" || payload.OrderID == "" {
		return nil, nil
	}

	grossAmount, _ := parseAmountIDR(payload.GrossAmount)
	return &WebhookEvent{
		Provider:       g.Name(),
		OrderID:        payload.OrderID,
		ProviderRef:    payload.TransactionID,
		PaymentMethod:  payload.PaymentType,
		Status:         mapMidtransStatus(payload.TransactionStatus, payload.FraudStatus),
		GrossAmountIDR: grossAmount,
		RawPayload:     respBody,
	}, nil
}

func mapMidtransStatus(txStatus, fraudStatus string) string {
	switch strings.ToLower(strings.TrimSpace(txStatus)) {
	case "settlement":
		return TxStatusPaid
	case "capture":
		if strings.EqualFold(fraudStatus, "accept") || fraudStatus == "" {
			return TxStatusPaid
		}
		return TxStatusPending
	case "expire":
		return TxStatusExpired
	case "cancel", "deny", "failure":
		return TxStatusFailed
	case "refund", "partial_refund":
		return TxStatusRefunded
	default:
		return TxStatusPending
	}
}

// ----------------------------------------------------------------------------
// 3. XenditGateway (Real Xendit Invoice API + x-callback-token Verification)
// ----------------------------------------------------------------------------
type XenditGateway struct {
	secretKey     string
	callbackToken string
	httpClient    *http.Client
}

func NewXenditGateway(secretKey, callbackToken string) *XenditGateway {
	return &XenditGateway{
		secretKey:     strings.TrimSpace(secretKey),
		callbackToken: strings.TrimSpace(callbackToken),
		httpClient:    &http.Client{Timeout: 15 * time.Second},
	}
}

func (g *XenditGateway) Name() string { return "xendit" }

func (g *XenditGateway) CreateCheckout(ctx context.Context, in CheckoutInput) (*CheckoutOutput, error) {
	if g.secretKey == "" {
		return nil, fmt.Errorf("xendit secret key is not configured")
	}

	invoiceDuration := int(in.ExpiryDuration.Seconds())
	if invoiceDuration < 900 {
		invoiceDuration = 3600
	}

	reqBody := map[string]any{
		"external_id":      in.OrderID,
		"amount":           in.AmountIDR,
		"currency":         "IDR",
		"payer_email":      in.CustomerEmail,
		"description":      "Cardén — " + in.PlanName,
		"invoice_duration": invoiceDuration,
	}
	if in.SuccessRedirectURL != "" {
		reqBody["success_redirect_url"] = in.SuccessRedirectURL
	}

	encoded, err := json.Marshal(reqBody)
	if err != nil {
		return nil, fmt.Errorf("marshal xendit invoice: %w", err)
	}

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://api.xendit.co/v2/invoices", bytes.NewReader(encoded))
	if err != nil {
		return nil, fmt.Errorf("create xendit request: %w", err)
	}
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("Authorization", "Basic "+base64.StdEncoding.EncodeToString([]byte(g.secretKey+":")))

	resp, err := g.httpClient.Do(httpReq)
	if err != nil {
		return nil, fmt.Errorf("call xendit invoice api: %w", err)
	}
	defer func() { _ = resp.Body.Close() }()

	respBody, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return nil, fmt.Errorf("read xendit response: %w", err)
	}

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("xendit invoice api returned %d: %s", resp.StatusCode, string(respBody))
	}

	var parsed struct {
		ID         string `json:"id"`
		InvoiceURL string `json:"invoice_url"`
		ExpiryDate string `json:"expiry_date"`
	}
	if err := json.Unmarshal(respBody, &parsed); err != nil || parsed.InvoiceURL == "" {
		return nil, fmt.Errorf("decode xendit response: %w", err)
	}

	exp := time.Now().UTC().Add(time.Duration(invoiceDuration) * time.Second)
	if parsedTime, err := time.Parse(time.RFC3339, parsed.ExpiryDate); err == nil {
		exp = parsedTime.UTC()
	}

	return &CheckoutOutput{
		Provider:    g.Name(),
		ProviderRef: parsed.ID,
		CheckoutURL: parsed.InvoiceURL,
		ExpiredAt:   exp,
		RawPayload:  respBody,
	}, nil
}

// ParseAndVerifyWebhook validates Xendit's x-callback-token header using constant-time comparison.
func (g *XenditGateway) ParseAndVerifyWebhook(headers http.Header, body []byte) (*WebhookEvent, error) {
	if g.callbackToken == "" {
		return nil, ErrInvalidWebhookSignature
	}
	got := headers.Get("x-callback-token")
	if subtle.ConstantTimeCompare([]byte(got), []byte(g.callbackToken)) != 1 {
		return nil, ErrInvalidWebhookSignature
	}

	var payload struct {
		ID            string  `json:"id"`
		ExternalID    string  `json:"external_id"`
		Status        string  `json:"status"`
		PaymentMethod string  `json:"payment_method"`
		PaidAmount    float64 `json:"paid_amount"`
		Amount        float64 `json:"amount"`
	}
	if err := json.Unmarshal(body, &payload); err != nil || payload.ExternalID == "" {
		return nil, ErrInvalidWebhookPayload
	}

	amt := int64(payload.PaidAmount)
	if amt <= 0 {
		amt = int64(payload.Amount)
	}

	status := TxStatusPending
	switch strings.ToUpper(strings.TrimSpace(payload.Status)) {
	case "PAID", "SETTLED":
		status = TxStatusPaid
	case "EXPIRED":
		status = TxStatusExpired
	case "FAILED":
		status = TxStatusFailed
	}

	return &WebhookEvent{
		Provider:       g.Name(),
		OrderID:        payload.ExternalID,
		ProviderRef:    payload.ID,
		PaymentMethod:  strings.ToLower(payload.PaymentMethod),
		Status:         status,
		GrossAmountIDR: amt,
		RawPayload:     append(json.RawMessage(nil), body...),
	}, nil
}

// GetStatus queries Xendit Invoice API by external_id for fallback reconciliation.
func (g *XenditGateway) GetStatus(ctx context.Context, orderID string) (*WebhookEvent, error) {
	if g.secretKey == "" {
		return nil, fmt.Errorf("xendit secret key is not configured")
	}

	endpoint := "https://api.xendit.co/v2/invoices?external_id=" + orderID
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, fmt.Errorf("create xendit status request: %w", err)
	}
	httpReq.Header.Set("Authorization", "Basic "+base64.StdEncoding.EncodeToString([]byte(g.secretKey+":")))

	resp, err := g.httpClient.Do(httpReq)
	if err != nil {
		return nil, fmt.Errorf("call xendit status api: %w", err)
	}
	defer func() { _ = resp.Body.Close() }()

	respBody, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return nil, fmt.Errorf("read xendit status response: %w", err)
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("xendit status api returned %d: %s", resp.StatusCode, string(respBody))
	}

	var list []struct {
		ID            string  `json:"id"`
		ExternalID    string  `json:"external_id"`
		Status        string  `json:"status"`
		PaymentMethod string  `json:"payment_method"`
		PaidAmount    float64 `json:"paid_amount"`
		Amount        float64 `json:"amount"`
	}
	if err := json.Unmarshal(respBody, &list); err != nil || len(list) == 0 {
		return nil, nil
	}

	inv := list[0]
	amt := int64(inv.PaidAmount)
	if amt <= 0 {
		amt = int64(inv.Amount)
	}
	status := TxStatusPending
	switch strings.ToUpper(strings.TrimSpace(inv.Status)) {
	case "PAID", "SETTLED":
		status = TxStatusPaid
	case "EXPIRED":
		status = TxStatusExpired
	case "FAILED":
		status = TxStatusFailed
	}

	return &WebhookEvent{
		Provider:       g.Name(),
		OrderID:        inv.ExternalID,
		ProviderRef:    inv.ID,
		PaymentMethod:  strings.ToLower(inv.PaymentMethod),
		Status:         status,
		GrossAmountIDR: amt,
		RawPayload:     respBody,
	}, nil
}

func parseAmountIDR(raw string) (int64, error) {
	f, err := strconv.ParseFloat(strings.TrimSpace(raw), 64)
	if err != nil {
		return 0, err
	}
	return int64(f), nil
}

func truncateString(s string, maxLen int) string {
	if len(s) <= maxLen {
		return s
	}
	return s[:maxLen]
}
