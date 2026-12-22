package vcard

import (
	"fmt"
	"strings"
)

// Contact holds fields used to render a vCard 3.0 (.vcf) file.
type Contact struct {
	FullName     string
	Organization string
	Title        string
	Phone        string
	Email        string
	Website      string
	Location     string
	Note         string
	ProfileURL   string
}

// Build renders a CRLF-delimited vCard 3.0 document.
func Build(c Contact) string {
	firstName, lastName := splitName(strings.TrimSpace(c.FullName))

	lines := []string{
		"BEGIN:VCARD",
		"VERSION:3.0",
		fmt.Sprintf("N:%s;%s;;;", escape(lastName), escape(firstName)),
		fmt.Sprintf("FN:%s", escape(strings.TrimSpace(c.FullName))),
	}

	if org := strings.TrimSpace(c.Organization); org != "" {
		lines = append(lines, fmt.Sprintf("ORG:%s", escape(org)))
	}
	if title := strings.TrimSpace(c.Title); title != "" {
		lines = append(lines, fmt.Sprintf("TITLE:%s", escape(title)))
	}
	if phone := strings.TrimSpace(c.Phone); phone != "" {
		lines = append(lines, fmt.Sprintf("TEL;TYPE=CELL,VOICE:%s", sanitizePhone(phone)))
	}
	if email := strings.TrimSpace(c.Email); email != "" {
		lines = append(lines, fmt.Sprintf("EMAIL;TYPE=WORK,INTERNET:%s", escape(email)))
	}
	if web := normalizeURL(c.Website); web != "" {
		lines = append(lines, fmt.Sprintf("URL:%s", web))
	}
	if profileURL := normalizeURL(c.ProfileURL); profileURL != "" && profileURL != normalizeURL(c.Website) {
		lines = append(lines, fmt.Sprintf("URL;TYPE=CARDEN:%s", profileURL))
	}
	if loc := strings.TrimSpace(c.Location); loc != "" {
		lines = append(lines, fmt.Sprintf("ADR;TYPE=WORK:;;%s;;;;", escape(loc)))
	}
	if note := strings.TrimSpace(c.Note); note != "" {
		lines = append(lines, fmt.Sprintf("NOTE:%s", escape(note)))
	}

	lines = append(lines, "END:VCARD", "")
	return strings.Join(lines, "\r\n")
}

func splitName(fullName string) (first, last string) {
	parts := strings.Fields(fullName)
	if len(parts) == 0 {
		return "", ""
	}
	if len(parts) == 1 {
		return parts[0], ""
	}
	return strings.Join(parts[:len(parts)-1], " "), parts[len(parts)-1]
}

func escape(v string) string {
	r := strings.NewReplacer(
		`\`, `\\`,
		"\r\n", `\n`,
		"\n", `\n`,
		";", `\;`,
		",", `\,`,
	)
	return r.Replace(v)
}

func sanitizePhone(v string) string {
	var b strings.Builder
	for i, ch := range v {
		if ch >= '0' && ch <= '9' {
			b.WriteRune(ch)
		} else if ch == '+' && i == 0 {
			b.WriteRune(ch)
		}
	}
	return b.String()
}

func normalizeURL(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return ""
	}
	lower := strings.ToLower(trimmed)
	if strings.HasPrefix(lower, "http://") || strings.HasPrefix(lower, "https://") {
		return trimmed
	}
	return "https://" + trimmed
}
