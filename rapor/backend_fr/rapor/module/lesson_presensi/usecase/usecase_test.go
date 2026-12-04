package usecase_test

import (
	"testing"

	"github.com/rapor/rapor-be/rapor/module/lesson_presensi/domain"
)

func TestValidateJournalAccess_ScheduledTeacherAllowed(t *testing.T) {
	isSub, err := domain.ValidateJournalAccess("guru-1", "GURU", "guru-1", false, false, "")
	if err != nil {
		t.Fatalf("expected scheduled teacher to be allowed, got error: %v", err)
	}
	if isSub {
		t.Fatalf("expected isSubstitute=false when scheduled teacher opens own class")
	}
}

func TestValidateJournalAccess_DutyTeacherSubstituteAllowed(t *testing.T) {
	isSub, err := domain.ValidateJournalAccess("guru-piket", "GURU", "guru-lain", true, false, "")
	if err != nil {
		t.Fatalf("expected active duty teacher to be allowed as substitute, got error: %v", err)
	}
	if !isSub {
		t.Fatalf("expected isSubstitute=true when duty teacher opens another teacher's class")
	}

	isSubReason, err := domain.ValidateJournalAccess("guru-2", "GURU", "guru-lain", false, true, "Guru mapel izin sakit")
	if err != nil {
		t.Fatalf("expected explicit substitute with reason to be allowed, got error: %v", err)
	}
	if !isSubReason {
		t.Fatalf("expected isSubstitute=true")
	}
}

func TestValidateJournalAccess_UnauthorizedRejected(t *testing.T) {
	if _, err := domain.ValidateJournalAccess("guru-x", "GURU", "guru-y", false, false, ""); err == nil {
		t.Fatalf("expected unauthorized non-duty teacher to be rejected")
	}
	if _, err := domain.ValidateJournalAccess("guru-x", "GURU", "guru-y", false, true, "   "); err == nil {
		t.Fatalf("expected substitute without reason to be rejected when not on duty")
	}
}

func TestNormalizeAttendanceStatus_AllValidAndInvalid(t *testing.T) {
	valid := []string{"hadir", "SAKIT", "izin", "ALPHA", "alfa", "terlambat", "Bolos", "dispensasi"}
	for _, raw := range valid {
		if _, err := domain.NormalizeAttendanceStatus(raw); err != nil {
			t.Fatalf("expected status '%s' to be valid, got %v", raw, err)
		}
	}
	if _, err := domain.NormalizeAttendanceStatus("CABUT_LIAR"); err == nil {
		t.Fatalf("expected unknown status to fail validation")
	}
}

func TestAggregateWalasDailySIA_DeduplicatesPerDay(t *testing.T) {
	// Siswa A: tanggal 2026-12-01 Alpha di 3 JP berbeda -> di buku Walas tetap dihitung 1 hari Alfa!
	// Siswa A: tanggal 2026-12-02 Hadir JP1, Terlambat JP2 -> 1 hari Hadir + terlambat_jp=1.
	// Siswa B: tanggal 2026-12-01 Sakit JP1 & JP2 -> 1 hari Sakit.
	sources := []domain.AttendanceRecapSource{
		{StudentSsoID: "s1", StudentNISN: "1001", StudentName: "Andi", SessionDate: "2026-12-01", Status: domain.StatusAlpha},
		{StudentSsoID: "s1", StudentNISN: "1001", StudentName: "Andi", SessionDate: "2026-12-01", Status: domain.StatusAlpha},
		{StudentSsoID: "s1", StudentNISN: "1001", StudentName: "Andi", SessionDate: "2026-12-01", Status: domain.StatusHadir},
		{StudentSsoID: "s1", StudentNISN: "1001", StudentName: "Andi", SessionDate: "2026-12-02", Status: domain.StatusHadir},
		{StudentSsoID: "s1", StudentNISN: "1001", StudentName: "Andi", SessionDate: "2026-12-02", Status: domain.StatusTerlambat},
		{StudentSsoID: "s2", StudentNISN: "1002", StudentName: "Budi", SessionDate: "2026-12-01", Status: domain.StatusSakit},
		{StudentSsoID: "s2", StudentNISN: "1002", StudentName: "Budi", SessionDate: "2026-12-01", Status: domain.StatusSakit},
	}

	suggestions := domain.AggregateWalasDailySIA(sources)
	if len(suggestions) != 2 {
		t.Fatalf("expected 2 student suggestions, got %d", len(suggestions))
	}

	s1 := suggestions[0]
	if s1.StudentName != "Andi" || s1.DaysAlpha != 1 || s1.DaysPresent != 1 || s1.LateJPCount != 1 || s1.TotalDays != 2 || s1.TotalJP != 5 {
		t.Fatalf("unexpected aggregation for Andi: %+v", s1)
	}

	s2 := suggestions[1]
	if s2.StudentName != "Budi" || s2.DaysSakit != 1 || s2.DaysAlpha != 0 || s2.TotalDays != 1 || s2.TotalJP != 2 {
		t.Fatalf("unexpected aggregation for Budi: %+v", s2)
	}
}
