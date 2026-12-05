package usecase

import (
	"testing"

	"github.com/sso/sso-be/sso/module/academic_calendar/domain"
)

func TestAllowedAudiencesForRole(t *testing.T) {
	siswa := domain.AllowedAudiencesForRole("SISWA")
	if len(siswa) != 2 || siswa[0] != "ALL" || siswa[1] != "SISWA" {
		t.Fatalf("expected [ALL SISWA] for SISWA, got %+v", siswa)
	}

	guru := domain.AllowedAudiencesForRole("GURU")
	if len(guru) != 2 || guru[0] != "ALL" || guru[1] != "GURU" {
		t.Fatalf("expected [ALL GURU] for GURU, got %+v", guru)
	}

	admin := domain.AllowedAudiencesForRole("SUPER_ADMIN")
	if admin != nil {
		t.Fatalf("expected nil (all audiences) for SUPER_ADMIN, got %+v", admin)
	}

	kepsek := domain.AllowedAudiencesForRole("KEPALA_SEKOLAH")
	if kepsek != nil {
		t.Fatalf("expected nil (all audiences) for KEPALA_SEKOLAH, got %+v", kepsek)
	}
}

func TestValidateAndNormalizeRequest(t *testing.T) {
	ev, err := validateAndNormalizeRequest(domain.SaveEventRequest{
		Title:     "  Penilaian Akhir Semester  ",
		Category:  "ujian",
		Audience:  "siswa",
		StartDate: "2026-12-10",
		IsAllDay:  true,
	})
	if err != nil {
		t.Fatalf("expected valid all-day event, got error: %v", err)
	}
	if ev.EndDate != "2026-12-10" || ev.Category != domain.CategoryUjian || ev.Audience != domain.AudienceSiswa {
		t.Fatalf("unexpected normalized fields: %+v", ev)
	}
	if ev.StartTime != "" || ev.EndTime != "" {
		t.Fatalf("expected empty times for all-day event, got %s - %s", ev.StartTime, ev.EndTime)
	}

	// Reject end_date < start_date
	if _, err := validateAndNormalizeRequest(domain.SaveEventRequest{
		Title:     "Libur Sekolah",
		StartDate: "2026-12-20",
		EndDate:   "2026-12-15",
		IsAllDay:  true,
	}); err == nil {
		t.Fatalf("expected error when end_date < start_date")
	}

	// Reject invalid HH:MM when timed
	if _, err := validateAndNormalizeRequest(domain.SaveEventRequest{
		Title:     "Rapat Dinas",
		StartDate: "2026-12-12",
		StartTime: "25:99",
		IsAllDay:  false,
	}); err == nil {
		t.Fatalf("expected error for invalid HH:MM time")
	}
}
