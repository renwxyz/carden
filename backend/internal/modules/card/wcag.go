package card

import (
	"bytes"
	"encoding/json"
	"fmt"
	"math"
	"regexp"
	"strconv"
	"strings"

	"github.com/renwxyz/carden-api/internal/pkg/validator"
)

const minWCAGContrastRatio = 4.5

var hexColorPattern = regexp.MustCompile(`^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$`)

// ContrastRatio computes the WCAG 2.2 contrast ratio between two hex colors (#RGB or #RRGGBB).
func ContrastRatio(hexA, hexB string) (float64, error) {
	l1, err := relativeLuminance(hexA)
	if err != nil {
		return 0, err
	}
	l2, err := relativeLuminance(hexB)
	if err != nil {
		return 0, err
	}
	if l1 < l2 {
		l1, l2 = l2, l1
	}
	return (l1 + 0.05) / (l2 + 0.05), nil
}

func relativeLuminance(hexColor string) (float64, error) {
	r, g, b, err := parseHexRGB(hexColor)
	if err != nil {
		return 0, err
	}
	lin := func(c uint8) float64 {
		s := float64(c) / 255.0
		if s <= 0.04045 {
			return s / 12.92
		}
		return math.Pow((s+0.055)/1.055, 2.4)
	}
	return 0.2126*lin(r) + 0.7152*lin(g) + 0.0722*lin(b), nil
}

func parseHexRGB(hexColor string) (uint8, uint8, uint8, error) {
	c := strings.TrimSpace(hexColor)
	if !hexColorPattern.MatchString(c) {
		return 0, 0, 0, fmt.Errorf("invalid hex color %q", hexColor)
	}
	c = strings.TrimPrefix(c, "#")
	if len(c) == 3 {
		c = string([]byte{c[0], c[0], c[1], c[1], c[2], c[2]})
	}
	rv, _ := strconv.ParseUint(c[0:2], 16, 8)
	gv, _ := strconv.ParseUint(c[2:4], 16, 8)
	bv, _ := strconv.ParseUint(c[4:6], 16, 8)
	return uint8(rv), uint8(gv), uint8(bv), nil
}

// validateAndNormalizeOverrides enforces Premium gating, strict allowlisted keys,
// hex syntax, and WCAG 2.2 contrast ratio >= 4.5:1 against the chosen preset tokens.
func validateAndNormalizeOverrides(raw json.RawMessage, allowOverrides bool, presetTokens json.RawMessage) (json.RawMessage, error) {
	trimmed := bytes.TrimSpace(raw)
	if len(trimmed) == 0 || bytes.Equal(trimmed, []byte("null")) || bytes.Equal(trimmed, []byte("{}")) {
		return json.RawMessage(`{}`), nil
	}

	var rawMap map[string]any
	if err := json.Unmarshal(trimmed, &rawMap); err != nil || rawMap == nil {
		return nil, &FieldValidationError{Details: map[string]string{"theme_overrides": "must be a JSON object"}}
	}
	if len(rawMap) == 0 {
		return json.RawMessage(`{}`), nil
	}

	if !allowOverrides {
		return nil, ErrTierRequired
	}

	// Strict field decoding to reject arbitrary unknown override keys.
	var ov ThemeOverrides
	dec := json.NewDecoder(bytes.NewReader(trimmed))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&ov); err != nil {
		return nil, &FieldValidationError{Details: map[string]string{
			"theme_overrides": "only accent, cta_bg, cta_ink, chip_bg, and show_charm are permitted",
		}}
	}

	// Extract base preset colors for contrast comparison.
	var base struct {
		CardBg string `json:"card_bg"`
		Ink    string `json:"ink"`
		CTABg  string `json:"cta_bg"`
		CTAInk string `json:"cta_ink"`
	}
	_ = json.Unmarshal(presetTokens, &base)

	errs := make(map[string]string)

	checkHex := func(field string, ptr *string) string {
		if ptr == nil {
			return ""
		}
		v := strings.ToUpper(strings.TrimSpace(*ptr))
		if !hexColorPattern.MatchString(v) {
			errs["theme_overrides."+field] = "must be a valid hex color (e.g. #8E284E)"
			return ""
		}
		*ptr = v
		return v
	}

	accent := checkHex("accent", ov.Accent)
	ctaBg := checkHex("cta_bg", ov.CTABg)
	ctaInk := checkHex("cta_ink", ov.CTAInk)
	chipBg := checkHex("chip_bg", ov.ChipBg)

	if len(errs) > 0 {
		return nil, &FieldValidationError{Details: errs}
	}

	// WCAG 2.2 >= 4.5:1 checks
	if accent != "" && hexColorPattern.MatchString(base.CardBg) {
		if ratio, err := ContrastRatio(accent, base.CardBg); err == nil && ratio < minWCAGContrastRatio {
			errs["theme_overrides.accent"] = fmt.Sprintf("contrast ratio %.2f:1 against card background is below WCAG 2.2 minimum 4.5:1", ratio)
		}
	}

	if ctaBg != "" || ctaInk != "" {
		effBg := ctaBg
		if effBg == "" {
			effBg = base.CTABg
		}
		effInk := ctaInk
		if effInk == "" {
			effInk = base.CTAInk
		}
		if hexColorPattern.MatchString(effBg) && hexColorPattern.MatchString(effInk) {
			if ratio, err := ContrastRatio(effBg, effInk); err == nil && ratio < minWCAGContrastRatio {
				errs["theme_overrides.cta_bg"] = fmt.Sprintf("CTA contrast ratio %.2f:1 is below WCAG 2.2 minimum 4.5:1", ratio)
			}
		}
	}

	if chipBg != "" && hexColorPattern.MatchString(base.Ink) {
		if ratio, err := ContrastRatio(chipBg, base.Ink); err == nil && ratio < minWCAGContrastRatio {
			errs["theme_overrides.chip_bg"] = fmt.Sprintf("chip background contrast ratio %.2f:1 against ink is below WCAG 2.2 minimum 4.5:1", ratio)
		}
	}

	if len(errs) > 0 {
		return nil, &FieldValidationError{Details: errs}
	}

	normalized, err := json.Marshal(ov)
	if err != nil {
		return nil, ErrInvalidThemeOverride
	}
	return normalized, nil
}

// validateAndNormalizeCardData enforces the locked v1.1 Personal / Business JSON contract.
func validateAndNormalizeCardData(cardType string, raw json.RawMessage) (json.RawMessage, error) {
	trimmed := bytes.TrimSpace(raw)
	if len(trimmed) == 0 || bytes.Equal(trimmed, []byte("null")) {
		return json.RawMessage(`{}`), nil
	}

	errs := make(map[string]string)

	switch cardType {
	case CardTypePersonal:
		var d PersonalCardData
		dec := json.NewDecoder(bytes.NewReader(trimmed))
		dec.DisallowUnknownFields()
		if err := dec.Decode(&d); err != nil {
			return nil, &FieldValidationError{Details: map[string]string{"card_data": "invalid personal card_data structure"}}
		}
		d.AvatarURL = strings.TrimSpace(d.AvatarURL)
		d.DisplayName = strings.TrimSpace(d.DisplayName)
		d.Handle = strings.TrimSpace(d.Handle)
		d.Headline = strings.TrimSpace(d.Headline)
		d.Affiliation = strings.TrimSpace(d.Affiliation)
		d.Status = strings.TrimSpace(d.Status)
		d.Bio = strings.TrimSpace(d.Bio)

		if d.AvatarURL != "" && !validator.IsSafeURL(d.AvatarURL) {
			errs["card_data.avatar_url"] = "must be a valid http or https URL"
		}
		if len(d.DisplayName) > 100 {
			errs["card_data.display_name"] = "must be at most 100 characters"
		}
		if len(d.Handle) > 50 {
			errs["card_data.handle"] = "must be at most 50 characters"
		}
		if len(d.Headline) > 120 {
			errs["card_data.headline"] = "must be at most 120 characters"
		}
		if len(d.Affiliation) > 120 {
			errs["card_data.affiliation"] = "must be at most 120 characters"
		}
		if len(d.Status) > 60 {
			errs["card_data.status"] = "must be at most 60 characters"
		}
		if len(d.Bio) > 160 {
			errs["card_data.bio"] = "must be at most 160 characters"
		}
		if len(d.Tags) > 3 {
			errs["card_data.tags"] = "at most 3 tags are allowed by v1.1 standard"
		}
		for i, t := range d.Tags {
			d.Tags[i] = strings.TrimSpace(t)
			if len(d.Tags[i]) == 0 || len(d.Tags[i]) > 24 {
				errs["card_data.tags"] = "each tag must be 1-24 characters"
			}
		}
		if len(errs) > 0 {
			return nil, &FieldValidationError{Details: errs}
		}
		out, err := json.Marshal(d)
		if err != nil {
			return nil, ErrInvalidCardData
		}
		return out, nil

	case CardTypeBusiness:
		var d BusinessCardData
		dec := json.NewDecoder(bytes.NewReader(trimmed))
		dec.DisallowUnknownFields()
		if err := dec.Decode(&d); err != nil {
			return nil, &FieldValidationError{Details: map[string]string{"card_data": "invalid business card_data structure"}}
		}
		d.AvatarURL = strings.TrimSpace(d.AvatarURL)
		d.Monogram = strings.ToUpper(strings.TrimSpace(d.Monogram))
		d.DisplayName = strings.TrimSpace(d.DisplayName)
		d.Headline = strings.TrimSpace(d.Headline)
		d.Company = strings.TrimSpace(d.Company)
		d.MetaFooter = strings.TrimSpace(d.MetaFooter)

		if d.AvatarURL != "" && !validator.IsSafeURL(d.AvatarURL) {
			errs["card_data.avatar_url"] = "must be a valid http or https URL"
		}
		if len(d.Monogram) > 4 {
			errs["card_data.monogram"] = "must be at most 4 characters"
		}
		if len(d.DisplayName) > 100 {
			errs["card_data.display_name"] = "must be at most 100 characters"
		}
		if len(d.Headline) > 120 {
			errs["card_data.headline"] = "must be at most 120 characters"
		}
		if len(d.Company) > 120 {
			errs["card_data.company"] = "must be at most 120 characters"
		}
		if len(d.MetaFooter) > 120 {
			errs["card_data.meta_footer"] = "must be at most 120 characters"
		}
		if len(d.DirectChannels) > 3 {
			errs["card_data.direct_channels"] = "at most 3 direct channels are allowed by v1.1 standard"
		}
		for i, ch := range d.DirectChannels {
			kind := strings.ToLower(strings.TrimSpace(ch.Kind))
			if kind != "phone" && kind != "email" && kind != "web" && kind != "whatsapp" {
				errs["card_data.direct_channels"] = "channel kind must be one of: phone, email, web, whatsapp"
			}
			ch.Kind = kind
			ch.Label = strings.ToUpper(strings.TrimSpace(ch.Label))
			ch.Value = strings.TrimSpace(ch.Value)
			ch.Href = strings.TrimSpace(ch.Href)
			if len(ch.Label) == 0 || len(ch.Label) > 12 {
				errs["card_data.direct_channels"] = "channel label must be 1-12 characters"
			}
			if len(ch.Value) == 0 || len(ch.Value) > 120 {
				errs["card_data.direct_channels"] = "channel value must be 1-120 characters"
			}
			if !validator.IsSafeURL(ch.Href) {
				errs["card_data.direct_channels"] = "channel href must be a valid http, https, mailto, or tel URL"
			}
			d.DirectChannels[i] = ch
		}
		if len(errs) > 0 {
			return nil, &FieldValidationError{Details: errs}
		}
		out, err := json.Marshal(d)
		if err != nil {
			return nil, ErrInvalidCardData
		}
		return out, nil

	default:
		return nil, ErrInvalidCardData
	}
}
