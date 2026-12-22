package vcard

import (
	"strings"
	"testing"
)

func TestBuildVCard(t *testing.T) {
	out := Build(Contact{
		FullName:     "Nadia Kusuma",
		Organization: "Studio Karsa, Inc.",
		Title:        "Creative Director",
		Phone:        "+62 812-3456-7890",
		Email:        "nadia@studiokarsa.id",
		Website:      "studiokarsa.id",
		Location:     "Jakarta; ID",
		ProfileURL:   "https://carden.id/nadia",
	})

	checks := []string{
		"BEGIN:VCARD\r\n",
		"VERSION:3.0\r\n",
		"N:Kusuma;Nadia;;;\r\n",
		"FN:Nadia Kusuma\r\n",
		"ORG:Studio Karsa\\, Inc.\r\n",
		"TITLE:Creative Director\r\n",
		"TEL;TYPE=CELL,VOICE:+6281234567890\r\n",
		"EMAIL;TYPE=WORK,INTERNET:nadia@studiokarsa.id\r\n",
		"URL:https://studiokarsa.id\r\n",
		"URL;TYPE=CARDEN:https://carden.id/nadia\r\n",
		"ADR;TYPE=WORK:;;Jakarta\\; ID;;;;\r\n",
		"END:VCARD\r\n",
	}

	for _, want := range checks {
		if !strings.Contains(out, want) {
			t.Errorf("expected vCard to contain %q, got:\n%s", want, out)
		}
	}
}
