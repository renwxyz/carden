package validator

import "testing"

func TestIsValidSlug(t *testing.T) {
	valid := []string{"nadia", "nadia-kusuma", "studio-karsa-2026", "abc"}
	for _, s := range valid {
		if !IsValidSlug(s) {
			t.Errorf("expected slug %q to be valid", s)
		}
	}

	invalid := []string{"ab", "Nadia", "nadia_kusuma", "-nadia", "nadia-", "nadia--k", "admin", "api", "dashboard", "login", "healthz"}
	for _, s := range invalid {
		if IsValidSlug(s) {
			t.Errorf("expected slug %q to be invalid", s)
		}
	}
}

func TestIsSafeURL(t *testing.T) {
	valid := []string{
		"https://studiokarsa.id",
		"http://example.com/path?a=1",
		"mailto:nadia@studiokarsa.id",
		"tel:+6281234567890",
	}
	for _, u := range valid {
		if !IsSafeURL(u) {
			t.Errorf("expected URL %q to be safe", u)
		}
	}

	invalid := []string{
		"",
		"javascript:alert(1)",
		"JAVASCRIPT:alert(1)",
		"data:text/html,<script>alert(1)</script>",
		"ftp://example.com/file",
		"https://",
		"studiokarsa.id",
	}
	for _, u := range invalid {
		if IsSafeURL(u) {
			t.Errorf("expected URL %q to be rejected", u)
		}
	}
}
