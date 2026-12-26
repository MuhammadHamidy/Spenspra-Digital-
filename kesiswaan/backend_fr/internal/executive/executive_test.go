package executive

import (
	"strings"
	"testing"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/ssoclient"
)

func TestNormalizePeriod(t *testing.T) {
	now := time.Date(2026, 12, 23, 10, 0, 0, 0, time.Local)
	code, lbl, start, _ := NormalizePeriod("week", now)
	if code != "week" || lbl != "Minggu ini" || start.Format("2006-01-02") != "2026-12-17" {
		t.Fatalf("unexpected week period: %s %s %s", code, lbl, start.Format("2006-01-02"))
	}
	code, lbl, start, _ = NormalizePeriod("month", now)
	if code != "month" || lbl != "Bulan ini" || start.Format("2006-01-02") != "2026-12-01" {
		t.Fatalf("unexpected month period: %s %s %s", code, lbl, start.Format("2006-01-02"))
	}
	code, lbl, start, _ = NormalizePeriod("semester", now)
	if code != "semester" || lbl != "Semester ini" || start.Format("2006-01-02") != "2026-07-01" {
		t.Fatalf("unexpected semester period: %s %s %s", code, lbl, start.Format("2006-01-02"))
	}
}

func TestComputeTeacherPresence_RequiresClosedAndJournal(t *testing.T) {
	journals := []journalRecord{
		// g1: buka, tutup (CLOSED), dan isi materi -> dihitung selesai
		{TeacherID: "g1", Status: "CLOSED", TopicSummary: "Teks Diskusi", CpTpRef: ""},
		// g2: masih OPEN meskipun sudah ada materi -> BELUM dihitung
		{TeacherID: "g2", Status: "OPEN", TopicSummary: "Aljabar", CpTpRef: ""},
		// g3: CLOSED tapi jurnal kosong -> BELUM dihitung
		{TeacherID: "g3", Status: "CLOSED", TopicSummary: "   ", CpTpRef: ""},
	}
	res := ComputeTeacherPresence(journals, []string{"g1", "g2", "g3", "g4"})
	if res.CompletedTeachers != 1 {
		t.Fatalf("expected only 1 completed teacher (g1), got %d", res.CompletedTeachers)
	}
	if res.ScheduledTeachers != 4 || res.PendingTeachers != 3 {
		t.Fatalf("expected 4 scheduled and 3 pending, got %+v", res)
	}
	if res.UnfinishedJournalsCount != 2 || res.ClosedWithJournalCount != 1 {
		t.Fatalf("unexpected journal counters: %+v", res)
	}
}

func TestComputeAttendanceDays_AndDelta(t *testing.T) {
	rows := []attendanceRecord{
		{SessionDate: "2026-12-21", Status: "HADIR"},
		{SessionDate: "2026-12-21", Status: "ALPHA"},
		{SessionDate: "2026-12-22", Status: "HADIR"},
		{SessionDate: "2026-12-22", Status: "TERLAMBAT"},
	}
	res := ComputeAttendanceDays(rows)
	if !res.HasData || res.LatestPercent != 100 || res.DeltaPercent == nil || *res.DeltaPercent != 50 {
		t.Fatalf("unexpected attendance summary: %+v", res)
	}
	if len(res.Daily5Days) != 2 || res.Daily5Days[0].DayLabel != "Sen" || res.Daily5Days[1].DayLabel != "Sel" {
		t.Fatalf("unexpected daily 5 days: %+v", res.Daily5Days)
	}
}

func TestBuildExecutiveReportPDF_ValidPDF14(t *testing.T) {
	now := time.Now()
	pdf, err := BuildExecutiveReportPDF(ReportPDFRequest{
		SchoolName:    "SMP Negeri 1 Prambon",
		PrincipalName: "Yekti Eriani, S.Pd., M.Pd.",
		PerpusVisits:  42,
		PerpusOverdue: 1,
		Summary: &ExecutiveSummary{
			Period:       "month",
			PeriodLabel:  "Bulan ini",
			StartDate:    "2026-12-01",
			EndDate:      "2026-12-23",
			AcademicYear: "2026/2027",
			Semester:     "GANJIL",
			GeneratedAt:  now,
			Kesiswaan:    KesiswaanSummary{HighPointThreshold: 25, BKPrivacyNote: bkPrivacyNote},
		},
	})
	if err != nil {
		t.Fatalf("BuildExecutiveReportPDF failed: %v", err)
	}
	s := string(pdf)
	if !strings.HasPrefix(s, "%PDF-1.4\n") || !strings.HasSuffix(strings.TrimSpace(s), "%%EOF") {
		t.Fatalf("invalid PDF structure")
	}
	if !strings.Contains(s, "SMP NEGERI 1 PRAMBON") || !strings.Contains(s, bkPrivacyNote) {
		t.Fatalf("expected header and BK privacy note in PDF")
	}
}

func TestCollectCurriculumTeacherSet_ExcludesPrincipalUnlessScheduled(t *testing.T) {
	ssoTeachers := []ssoclient.Person{
		{ID: "guru-1", PersonType: "GURU", FullName: "Guru Satu"},
		{ID: "kepsek-1", PersonType: "KEPALA_SEKOLAH", FullName: "Kepala Sekolah"},
	}

	// Tanpa jadwal mengajar: hanya guru-1 yang dihitung (total = 1)
	setNoSched := collectCurriculumTeacherSet(nil, ssoTeachers)
	if len(setNoSched) != 1 || !setNoSched["guru-1"] || setNoSched["kepsek-1"] {
		t.Fatalf("expected only guru-1 when principal is not scheduled, got %+v", setNoSched)
	}

	// Jika kepsek tercatat di jadwal mengajar: kepsek-1 ikut dihitung (total = 2)
	setWithSched := collectCurriculumTeacherSet([]string{"kepsek-1"}, ssoTeachers)
	if len(setWithSched) != 2 || !setWithSched["guru-1"] || !setWithSched["kepsek-1"] {
		t.Fatalf("expected both guru-1 and scheduled kepsek-1, got %+v", setWithSched)
	}
}
