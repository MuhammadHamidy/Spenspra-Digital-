package usecase

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
	"github.com/spenspra/kesiswaan-be/internal/ssoclient"
)

func TestSaveAcademicCalendarAndCalculateAllocation(t *testing.T) {
	raporSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/api/school/courses":
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"success": true,
				"data": []ssoclient.Course{
					{ID: "crs-bi", Code: "BI", Name: "Bahasa Indonesia", SKS: 4, JPPerGrade: map[string]int{"9": 5}},
				},
			})
		default:
			http.NotFound(w, r)
		}
	}))
	defer raporSrv.Close()

	repo := newStubAssistantVersionRepo()
	ssoClient := ssoclient.NewClientWithURLs(raporSrv.URL, raporSrv.URL)
	uc := NewUseCase(repo, &stubAIProvider{}, ssoClient, nil, nil)

	calReq := domain.SaveAcademicCalendarRequest{
		AcademicYear:      "2026/2027",
		Semester:          "GANJIL",
		StartDate:         "2026-07-13",
		EndDate:           "2026-08-14", // 5 pekan kalender
		SchoolDaysPerWeek: 5,
		Status:            domain.CalendarStatusVerified,
		Events: []domain.CalendarEventInput{
			{Title: "MPLS", Category: "MPLS", StartDate: "2026-07-13", EndDate: "2026-07-17"},
		},
	}

	// Guru tidak boleh mengesahkan kalender
	if _, err := uc.SaveAcademicCalendar(context.Background(), "guru-1", "GURU", "Guru A", calReq); err == nil {
		t.Fatalf("expected forbidden error when GURU verifies calendar")
	}

	// Admin mengesahkan kalender -> 5 total - 1 MPLS = 4 minggu efektif
	saved, err := uc.SaveAcademicCalendar(context.Background(), "adm-1", "ADMIN", "Admin Sekolah", calReq)
	if err != nil {
		t.Fatalf("SaveAcademicCalendar failed: %v", err)
	}
	if !saved.CalendarVerified || saved.Result.EffectiveWeeks != 4 || saved.Source != domain.CalendarSourceVerified {
		t.Fatalf("unexpected saved calendar response: %+v", saved)
	}

	// GetEffectiveWeeks harus langsung membaca kalender terverifikasi
	ew, err := uc.GetEffectiveWeeks(context.Background(), "2026/2027", "GANJIL")
	if err != nil || !ew.CalendarVerified || ew.Result.EffectiveWeeks != 4 {
		t.Fatalf("expected verified 4 effective weeks, got %+v err=%v", ew, err)
	}

	// CalculateAllocation tanpa JPPerWeek -> lookup otomatis dari master mapel e-Rapor (kelas IX = 5 JP/minggu -> 4 x 5 = 20 JP)
	allocResp, err := uc.CalculateAllocation(ssoclient.WithAuthHeader(context.Background(), "Bearer tok"), domain.CalculateAllocationRequest{
		AcademicYear: "2026/2027",
		Semester:     "GANJIL",
		SubjectCode:  "BIND",
		GradeLevel:   "9",
		Materials: []domain.MaterialAllocationInput{
			{Title: "Teks Diskusi", TotalJP: 10, SummativeJP: 2},
			{Title: "Teks Tanggapan", TotalJP: 10, SummativeJP: 2},
		},
	})
	if err != nil {
		t.Fatalf("CalculateAllocation failed: %v", err)
	}
	if !allocResp.Allocation.CanGenerateDocuments || allocResp.Allocation.JPPerWeek != 5 || allocResp.Allocation.TotalEffectiveJP != 20 {
		t.Fatalf("unexpected allocation response: %+v", allocResp.Allocation)
	}
	if allocResp.Promes == nil || allocResp.Promes.TotalScheduledJP != 20 {
		t.Fatalf("expected promes distribution with 20 JP, got %+v", allocResp.Promes)
	}
}
