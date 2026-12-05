package usecase

import (
	"testing"
	"time"

	"github.com/rapor/rapor-be/rapor/module/kurikulum_ai/domain"
)

func TestComputeTeacherChecklist_SubmissionAndOverdueMatrix(t *testing.T) {
	now := time.Date(2026, 12, 10, 9, 0, 0, 0, time.UTC)
	duePast := time.Date(2026, 12, 8, 16, 59, 59, 0, time.UTC)

	assignment := &domain.DocumentAssignment{
		ID:               "kassign-1",
		Title:            "Perangkat Ajar Semester Ganjil",
		AcademicYear:     "2026/2027",
		Semester:         "GANJIL",
		RequiredDocTypes: domain.StringSlice{"RPP", "MODUL_AJAR", "RPE"},
		TargetScope:      domain.TargetScopeAllTeachers,
		DueDate:          duePast,
		RequirePublished: true,
		IsActive:         true,
	}

	teachers := []domain.TeacherIdentity{
		{ID: "sso-guru-1", Username: "ani", FullName: "Ani Suryani, S.Pd", Phone: "0811111111"},
		{ID: "sso-guru-2", Username: "budi", FullName: "Budi Hartono, S.Pd", Phone: "0822222222"},
		{ID: "sso-guru-3", Username: "citra", FullName: "Citra Dewi, S.Pd"},
	}

	docs := []domain.TeachingDocument{
		// Ani: all 3 PUBLISHED on or before deadline (one matched by fallback normalized name)
		{
			ID:           "doc-1",
			AcademicYear: "2026/2027",
			Semester:     "GANJIL",
			TeacherSsoID: "sso-guru-1",
			TeacherName:  "Ani Suryani, S.Pd",
			DocType:      "RPP",
			Title:        "RPP Bab 1",
			Status:       domain.StatusPublished,
			CreatedAt:    duePast.Add(-24 * time.Hour),
			UpdatedAt:    duePast.Add(-12 * time.Hour),
		},
		{
			ID:           "doc-2",
			AcademicYear: "2026/2027",
			Semester:     "GANJIL",
			TeacherSsoID: "sso-guru-1",
			TeacherName:  "Ani Suryani, S.Pd",
			DocType:      "MODUL_AJAR",
			Title:        "Modul Bab 1",
			Status:       domain.StatusPublished,
			CreatedAt:    duePast.Add(-2 * time.Hour),
			UpdatedAt:    duePast.Add(-1 * time.Hour),
		},
		{
			ID:           "doc-3",
			AcademicYear: "2026/2027",
			Semester:     "GANJIL",
			TeacherSsoID: "", // fallback by name
			TeacherName:  "  ani suryani, s.pd ",
			DocType:      "RPE",
			Title:        "RPE Ganjil",
			Status:       domain.StatusPublished,
			CreatedAt:    duePast.Add(-48 * time.Hour),
			UpdatedAt:    duePast.Add(-48 * time.Hour),
		},
		// Budi: RPP published AFTER deadline (late), MODUL_AJAR only DRAFT, RPE missing
		{
			ID:           "doc-4",
			AcademicYear: "2026/2027",
			Semester:     "GANJIL",
			TeacherSsoID: "sso-guru-2",
			TeacherName:  "Budi Hartono, S.Pd",
			DocType:      "RPP",
			Title:        "RPP Terlambat",
			Status:       domain.StatusPublished,
			CreatedAt:    duePast.Add(5 * time.Hour),
			UpdatedAt:    duePast.Add(6 * time.Hour),
		},
		{
			ID:           "doc-5",
			AcademicYear: "2026/2027",
			Semester:     "GANJIL",
			TeacherSsoID: "sso-guru-2",
			TeacherName:  "Budi Hartono, S.Pd",
			DocType:      "MODUL_AJAR",
			Title:        "Draft Modul",
			Status:       domain.StatusDraft,
			CreatedAt:    duePast.Add(-5 * time.Hour),
			UpdatedAt:    duePast.Add(-4 * time.Hour),
		},
	}

	reminders := []domain.AssignmentReminder{
		{
			ID:           "krem-1",
			AssignmentID: "kassign-1",
			TeacherSsoID: "sso-guru-2",
			TeacherName:  "Budi Hartono, S.Pd",
			SentAt:       now.Add(-1 * time.Hour),
		},
	}

	summary, rows := domain.ComputeTeacherChecklist(assignment, teachers, docs, reminders, now)

	if summary.TotalTeachers != 3 {
		t.Fatalf("expected 3 total teachers, got %d", summary.TotalTeachers)
	}
	if summary.CompleteTeachers != 1 {
		t.Fatalf("expected 1 complete teacher, got %d", summary.CompleteTeachers)
	}
	if summary.OverdueTeachers != 2 {
		t.Fatalf("expected 2 overdue teachers, got %d", summary.OverdueTeachers)
	}
	if summary.RemindersSentCount != 1 {
		t.Fatalf("expected 1 reminder sent count, got %d", summary.RemindersSentCount)
	}

	// Sorted order: overdue + lowest progress first -> Citra (0%), Budi (33.3%), Ani (100%)
	if len(rows) != 3 {
		t.Fatalf("expected 3 rows, got %d", len(rows))
	}
	if rows[0].TeacherSsoID != "sso-guru-3" || rows[0].CompletedCount != 0 || !rows[0].HasOverdue {
		t.Fatalf("expected Citra first with 0 completed and HasOverdue=true, got %+v", rows[0])
	}
	if rows[1].TeacherSsoID != "sso-guru-2" || rows[1].CompletedCount != 1 {
		t.Fatalf("expected Budi second with 1 completed, got %+v", rows[1])
	}
	if rows[1].Cells["RPP"].Status != domain.CellSubmittedLate {
		t.Fatalf("expected Budi RPP SUBMITTED_LATE, got %s", rows[1].Cells["RPP"].Status)
	}
	if rows[1].Cells["MODUL_AJAR"].Status != domain.CellDraftOnly {
		t.Fatalf("expected Budi MODUL_AJAR DRAFT_ONLY, got %s", rows[1].Cells["MODUL_AJAR"].Status)
	}
	if rows[1].Cells["RPE"].Status != domain.CellOverdue {
		t.Fatalf("expected Budi RPE OVERDUE, got %s", rows[1].Cells["RPE"].Status)
	}
	if rows[1].ReminderCount != 1 {
		t.Fatalf("expected Budi ReminderCount=1, got %d", rows[1].ReminderCount)
	}
	if rows[2].TeacherSsoID != "sso-guru-1" || !rows[2].IsComplete || rows[2].HasOverdue {
		t.Fatalf("expected Ani last and complete, got %+v", rows[2])
	}
}

func TestComputeTeacherChecklist_SelectedTeachersAndDraftAllowed(t *testing.T) {
	now := time.Date(2026, 12, 1, 9, 0, 0, 0, time.UTC)
	dueFuture := time.Date(2026, 12, 20, 16, 59, 59, 0, time.UTC)

	assignment := &domain.DocumentAssignment{
		ID:               "kassign-2",
		Title:            "Persiapan RPP IPA",
		RequiredDocTypes: domain.StringSlice{"RPP"},
		TargetScope:      domain.TargetScopeSelected,
		TargetTeacherIDs: domain.StringSlice{"sso-guru-2"},
		DueDate:          dueFuture,
		RequirePublished: false,
	}

	teachers := []domain.TeacherIdentity{
		{ID: "sso-guru-1", FullName: "Guru Lain"},
		{ID: "sso-guru-2", FullName: "Guru IPA"},
	}
	docs := []domain.TeachingDocument{
		{
			ID:           "doc-ipa",
			TeacherSsoID: "sso-guru-2",
			TeacherName:  "Guru IPA",
			DocType:      "RPP",
			Status:       domain.StatusDraft,
			CreatedAt:    now,
			UpdatedAt:    now,
		},
	}

	summary, rows := domain.ComputeTeacherChecklist(assignment, teachers, docs, nil, now)
	if summary.TotalTeachers != 1 || summary.CompleteTeachers != 1 {
		t.Fatalf("expected 1/1 selected teacher complete when draft allowed, got %+v", summary)
	}
	if rows[0].Cells["RPP"].Status != domain.CellSubmittedOnTime {
		t.Fatalf("expected SUBMITTED_ON_TIME for draft when RequirePublished=false, got %s", rows[0].Cells["RPP"].Status)
	}
}
