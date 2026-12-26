package postgresql

import (
	"strings"
	"testing"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
)

func TestExtractedOfficialCPPending_AllTenSMPSubjectsValidAndInactive(t *testing.T) {
	items := ExtractedOfficialCPPending(time.Now())
	if len(items) < 60 {
		t.Fatalf("expected all SMP Fase D subjects (>=60 elements), got %d", len(items))
	}

	requiredSubjects := map[string]bool{
		"PAI":  false,
		"PP":   false,
		"BI":   false,
		"MAT":  false,
		"BIG":  false,
		"IPA":  false,
		"IPS":  false,
		"PJOK": false,
		"INF":  false,
		"SBP":  false,
	}

	seenIDs := make(map[string]bool, len(items))
	for _, it := range items {
		if strings.TrimSpace(it.ID) == "" {
			t.Fatalf("found CP row with empty ID: %+v", it)
		}
		if seenIDs[it.ID] {
			t.Fatalf("duplicate CP ID detected: %s", it.ID)
		}
		seenIDs[it.ID] = true

		if it.Fase != "D" {
			t.Fatalf("expected Fase D for %s, got %q", it.ID, it.Fase)
		}
		if it.VerificationStatus != domain.CPStatusMenungguVerifikasi || it.IsActive {
			t.Fatalf("extracted CP %s MUST be menunggu_verifikasi and inactive, got status=%q active=%v", it.ID, it.VerificationStatus, it.IsActive)
		}
		if strings.TrimSpace(it.Elemen) == "" || strings.TrimSpace(it.CPText) == "" ||
			strings.TrimSpace(it.SourceRef) == "" || strings.TrimSpace(it.SourcePage) == "" {
			t.Fatalf("incomplete CP metadata on %s: %+v", it.ID, it)
		}
		if _, ok := requiredSubjects[it.SubjectCode]; ok {
			requiredSubjects[it.SubjectCode] = true
		}
	}

	for code, found := range requiredSubjects {
		if !found {
			t.Fatalf("missing SMP Fase D subject code %s in ExtractedOfficialCPPending", code)
		}
	}
}
