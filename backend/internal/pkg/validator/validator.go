package validator

import (
	"errors"
	"net/url"
	"reflect"
	"regexp"
	"strings"

	"github.com/go-playground/validator/v10"
)

var (
	slugRegex     = regexp.MustCompile(`^[a-z0-9]+(?:-[a-z0-9]+)*$`)
	hexColorRegex = regexp.MustCompile(`^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$`)
)

// ReservedSlugs lists route prefixes and system identifiers that users cannot claim.
var ReservedSlugs = map[string]struct{}{
	"admin":     {},
	"api":       {},
	"app":       {},
	"assets":    {},
	"auth":      {},
	"b":         {},
	"billing":   {},
	"card":      {},
	"carden":    {},
	"cards":     {},
	"checkout":  {},
	"dashboard": {},
	"docs":      {},
	"editor":    {},
	"health":    {},
	"healthz":   {},
	"help":      {},
	"login":     {},
	"logout":    {},
	"p":         {},
	"pricing":   {},
	"privacy":   {},
	"public":    {},
	"register":  {},
	"settings":  {},
	"signin":    {},
	"signup":    {},
	"static":    {},
	"studio":    {},
	"support":   {},
	"terms":     {},
	"u":         {},
	"uploads":   {},
	"webhooks":  {},
}

// Validator wraps go-playground/validator with Cardén domain rules.
type Validator struct {
	v *validator.Validate
}

// New constructs a configured Validator instance.
func New() *Validator {
	v := validator.New(validator.WithRequiredStructEnabled())

	// Use JSON tag names in validation error keys for frontend ergonomics.
	v.RegisterTagNameFunc(func(fld reflect.StructField) string {
		name := strings.SplitN(fld.Tag.Get("json"), ",", 2)[0]
		if name == "-" {
			return ""
		}
		return name
	})

	_ = v.RegisterValidation("slug", validateSlug)
	_ = v.RegisterValidation("safeurl", validateSafeURL)
	_ = v.RegisterValidation("hexcolor", validateHexColor)

	return &Validator{v: v}
}

// Struct validates a struct and returns nil or a field-to-message error map.
func (val *Validator) Struct(s any) map[string]string {
	err := val.v.Struct(s)
	if err == nil {
		return nil
	}
	return FormatErrors(err)
}

// FormatErrors converts validator.ValidationErrors into a readable field map.
func FormatErrors(err error) map[string]string {
	var ve validator.ValidationErrors
	if !errors.As(err, &ve) {
		return map[string]string{"_error": "invalid request payload"}
	}

	out := make(map[string]string, len(ve))
	for _, fe := range ve {
		field := fe.Field()
		out[field] = messageForTag(fe)
	}
	return out
}

// IsValidSlug checks slug syntax, length (3..64), and reserved list.
func IsValidSlug(s string) bool {
	if len(s) < 3 || len(s) > 64 {
		return false
	}
	if !slugRegex.MatchString(s) {
		return false
	}
	_, reserved := ReservedSlugs[s]
	return !reserved
}

// IsSafeURL ensures only http, https, mailto, or tel schemes are accepted (blocking javascript:/data: XSS).
func IsSafeURL(raw string) bool {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return false
	}
	u, err := url.Parse(trimmed)
	if err != nil {
		return false
	}
	switch strings.ToLower(u.Scheme) {
	case "http", "https":
		return u.Host != ""
	case "mailto":
		return u.Opaque != ""
	case "tel":
		return u.Opaque != ""
	default:
		return false
	}
}

func validateSlug(fl validator.FieldLevel) bool {
	return IsValidSlug(fl.Field().String())
}

func validateSafeURL(fl validator.FieldLevel) bool {
	return IsSafeURL(fl.Field().String())
}

func validateHexColor(fl validator.FieldLevel) bool {
	return hexColorRegex.MatchString(fl.Field().String())
}

func messageForTag(fe validator.FieldError) string {
	switch fe.Tag() {
	case "required":
		return "this field is required"
	case "email":
		return "must be a valid email address"
	case "min":
		return "must be at least " + fe.Param() + " characters"
	case "max":
		return "must be at most " + fe.Param() + " characters"
	case "oneof":
		return "must be one of: " + fe.Param()
	case "uuid":
		return "must be a valid UUID"
	case "slug":
		return "must be 3-64 lowercase alphanumeric characters or hyphens and not reserved"
	case "safeurl":
		return "must be a valid http, https, mailto, or tel URL"
	case "hexcolor":
		return "must be a valid hex color (e.g. #FF7AA2)"
	default:
		return "invalid value"
	}
}
