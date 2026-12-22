package subscription

import "errors"

var (
	ErrPlanNotFound            = errors.New("subscription plan not found")
	ErrPlanCodeTaken           = errors.New("subscription plan code is already in use")
	ErrPlanCodeInvalid         = errors.New("plan code must be lowercase alphanumeric with hyphens")
	ErrInvalidPlanRule         = errors.New("free plans require price=0 & duration=0; premium plans require duration_days>0")
	ErrPlanNotPurchasable      = errors.New("selected plan is not available for checkout")
	ErrTransactionNotFound     = errors.New("transaction not found")
	ErrUnsupportedProvider     = errors.New("unsupported payment provider")
	ErrInvalidWebhookSignature = errors.New("invalid payment webhook signature")
	ErrInvalidWebhookPayload   = errors.New("invalid payment webhook payload")
	ErrAmountMismatch          = errors.New("webhook paid amount does not match transaction amount")
)
