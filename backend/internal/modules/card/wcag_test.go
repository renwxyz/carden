package card

import (
	"encoding/json"
	"errors"
	"math"
	"testing"
)

func TestContrastRatioBlackWhite(t *testing.T) {
	ratio, err := ContrastRatio("#000000", "#FFFFFF")
	if err != nil {
		t.Fatalf("ContrastRatio failed: %v", err)
	}
	if math.Abs(ratio-21.0) > 0.01 {
		t.Fatalf("expected 21.0 contrast ratio, got %.3f", ratio)
	}
}

func TestValidateThemeOverridesWCAGAndTierGating(t *testing.T) {
	strawberryTokens := json.RawMessage(`{
		"card_bg": "#FFF7F9",
		"ink": "#591C33",
		"cta_bg": "#6E1E3B",
		"cta_ink": "#FFF7F9"
	}`)

	// Free tier rejects non-empty overrides
	_, err := validateAndNormalizeOverrides(json.RawMessage(`{"show_charm":true}`), false, strawberryTokens)
	if !errors.Is(err, ErrTierRequired) {
		t.Fatalf("expected ErrTierRequired for free tier, got %v", err)
	}

	// Free tier allows empty overrides
	out, err := validateAndNormalizeOverrides(json.RawMessage(`{}`), false, strawberryTokens)
	if err != nil || string(out) != "{}" {
		t.Fatalf("expected empty overrides to pass on free tier, got %s err=%v", string(out), err)
	}

	// Premium tier accepts high-contrast accent (#8E284E on #FFF7F9)
	out, err = validateAndNormalizeOverrides(json.RawMessage(`{"accent":"#8e284e","show_charm":true}`), true, strawberryTokens)
	if err != nil {
		t.Fatalf("expected valid WCAG accent override to pass, got %v", err)
	}
	if string(out) == "" {
		t.Fatal("expected normalized JSON output")
	}

	// Premium tier rejects low-contrast accent (#FFC0CB on #FFF7F9)
	_, err = validateAndNormalizeOverrides(json.RawMessage(`{"accent":"#FFC0CB"}`), true, strawberryTokens)
	var fve *FieldValidationError
	if !errors.As(err, &fve) || fve.Details["theme_overrides.accent"] == "" {
		t.Fatalf("expected WCAG contrast FieldValidationError, got %v", err)
	}

	// Premium tier rejects unknown keys
	_, err = validateAndNormalizeOverrides(json.RawMessage(`{"custom_css":"body{display:none}"}`), true, strawberryTokens)
	if !errors.As(err, &fve) {
		t.Fatalf("expected unknown override key to be rejected, got %v", err)
	}
}

func TestValidateCardDataContracts(t *testing.T) {
	// Valid Personal card data
	personalJSON := json.RawMessage(`{
		"avatar_url": "https://cdn.carden.id/avatar.webp",
		"display_name": "Nadia Kusuma",
		"handle": "@nadiakusuma",
		"tags": ["Branding", "Art Direction", "Campaigns"],
		"bio": "Helping boutique brands."
	}`)
	if _, err := validateAndNormalizeCardData(CardTypePersonal, personalJSON); err != nil {
		t.Fatalf("expected valid personal card_data to pass, got %v", err)
	}

	// >3 tags rejected on Personal
	tooManyTags := json.RawMessage(`{"tags":["A","B","C","D"]}`)
	var fve *FieldValidationError
	if _, err := validateAndNormalizeCardData(CardTypePersonal, tooManyTags); !errors.As(err, &fve) {
		t.Fatalf("expected >3 tags error, got %v", err)
	}

	// XSS javascript: URL rejected on Business direct_channels
	xssBusiness := json.RawMessage(`{
		"display_name": "Nadia",
		"direct_channels": [{"kind":"web","label":"WEB","value":"bad","href":"javascript:alert(1)"}]
	}`)
	if _, err := validateAndNormalizeCardData(CardTypeBusiness, xssBusiness); !errors.As(err, &fve) {
		t.Fatalf("expected XSS href rejection, got %v", err)
	}
}
