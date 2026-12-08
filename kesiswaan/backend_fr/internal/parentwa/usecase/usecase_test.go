package usecase_test

import (
	"strings"
	"testing"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/parentwa/domain"
)

func TestNormalizeIndonesianPhone(t *testing.T) {
	cases := []struct {
		in   string
		want string
	}{
		{"0812-3456-7890", "6281234567890"},
		{"+62 813 9876 5432", "6281398765432"},
		{"85612345678", "6285612345678"},
		{"12345", ""},
		{"", ""},
	}
	for _, c := range cases {
		got := domain.NormalizeIndonesianPhone(c.in)
		if got != c.want {
			t.Fatalf("NormalizeIndonesianPhone(%q) = %q, want %q", c.in, got, c.want)
		}
	}
}

func TestFormatDailyParentWAMessage_AllPresent(t *testing.T) {
	entries := []domain.PeriodAttendanceEntry{
		{PeriodNumber: 2, SubjectName: "Bahasa Indonesia", Status: "HADIR"},
		{PeriodNumber: 1, SubjectName: "Matematika", Status: "HADIR"},
	}

	msg, hasAlert := domain.FormatDailyParentWAMessage("2026-12-05", "Ahmad Budi", "7A", "Ibu Siti", entries)
	if hasAlert {
		t.Fatalf("expected hasAlert=false when all entries are HADIR")
	}
	if strings.Contains(msg, "[!]") {
		t.Fatalf("expected no alert tag [!] when all HADIR, got:\n%s", msg)
	}
	idxJam1 := strings.Index(msg, "Jam ke-1 (Matematika): HADIR")
	idxJam2 := strings.Index(msg, "Jam ke-2 (Bahasa Indonesia): HADIR")
	if idxJam1 == -1 || idxJam2 == -1 || idxJam1 > idxJam2 {
		t.Fatalf("expected sorted Jam ke-1 before Jam ke-2, got:\n%s", msg)
	}
}

func TestFormatDailyParentWAMessage_WithAbsenceAlertAndNote(t *testing.T) {
	entries := []domain.PeriodAttendanceEntry{
		{PeriodNumber: 1, SubjectName: "Matematika", Status: "HADIR"},
		{PeriodNumber: 3, SubjectName: "IPA Terpadu", Status: "ALPHA", ReasonNote: "Tanpa keterangan setelah istirahat"},
	}

	msg, hasAlert := domain.FormatDailyParentWAMessage("2026-12-05", "Ahmad Budi", "7A", "", entries)
	if !hasAlert {
		t.Fatalf("expected hasAlert=true when ALPHA entry exists")
	}
	expectedTag := "[!] TIDAK HADIR — Jam ke-3 (IPA Terpadu): ALPHA — Keterangan: Tanpa keterangan setelah istirahat"
	if !strings.Contains(msg, expectedTag) {
		t.Fatalf("expected %q in message, got:\n%s", expectedTag, msg)
	}
}

func TestShouldTriggerDismissalNow(t *testing.T) {
	wib := time.FixedZone("WIB", 7*3600)
	sched := &domain.ParentWASchedule{DayOfWeek: 1, DismissalTime: "14:30", IsEnabled: true}

	matchTime := time.Date(2026, 12, 7, 14, 30, 12, 0, wib)
	if !domain.ShouldTriggerDismissalNow(matchTime, sched) {
		t.Fatalf("expected dismissal trigger at 14:30 WIB")
	}

	otherTime := time.Date(2026, 12, 7, 14, 29, 59, 0, wib)
	if domain.ShouldTriggerDismissalNow(otherTime, sched) {
		t.Fatalf("did not expect dismissal trigger at 14:29 WIB")
	}

	disabled := &domain.ParentWASchedule{DayOfWeek: 1, DismissalTime: "14:30", IsEnabled: false}
	if domain.ShouldTriggerDismissalNow(matchTime, disabled) {
		t.Fatalf("did not expect trigger when schedule disabled")
	}
}
