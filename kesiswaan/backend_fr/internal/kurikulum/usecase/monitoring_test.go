package usecase

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
	"github.com/spenspra/kesiswaan-be/internal/ssoclient"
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

func TestBuildTeacherFolders_CompletenessAndOrphanTeacher(t *testing.T) {
	now := time.Date(2026, 12, 10, 8, 0, 0, 0, time.UTC)
	teachers := []domain.TeacherIdentity{
		{ID: "sso-1", Username: "ani", FullName: "Ani Suryani, S.Pd", Nip: "19800101"},
		{ID: "sso-2", Username: "budi", FullName: "Budi Santoso, S.Pd", Nip: "19810202"},
	}
	docs := []domain.TeachingDocument{
		{ID: "d1", TeacherSsoID: "sso-1", TeacherName: "Ani Suryani, S.Pd", DocType: "RPP", Status: domain.StatusPublished, Title: "RPP 1", SubjectName: "Matematika", UpdatedAt: now},
		{ID: "d2", TeacherSsoID: "sso-1", TeacherName: "Ani Suryani, S.Pd", DocType: "MODUL_AJAR", Status: domain.StatusPublished, Title: "Modul 1", SubjectName: "Matematika", UpdatedAt: now},
		{ID: "d3", TeacherSsoID: "sso-1", TeacherName: "Ani Suryani, S.Pd", DocType: "RPE", Status: domain.StatusDraft, Title: "RPE 1", SubjectName: "Umum", ExportedFilePath: "kurikulum/d3.pdf", UpdatedAt: now},
		{ID: "d4", TeacherSsoID: "sso-2", TeacherName: "Budi Santoso, S.Pd", DocType: "RPP", Status: domain.StatusPublished, Title: "RPP IPS", SubjectName: "IPS", UpdatedAt: now},
		{ID: "d5", TeacherSsoID: "sso-extra", TeacherName: "Guru Tamu, S.Pd", DocType: "LKPD", Status: domain.StatusPublished, Title: "LKPD 1", SubjectName: "IPA", UpdatedAt: now},
	}

	stats, folders := domain.BuildTeacherFolders(
		teachers,
		docs,
		[]string{"RPP", "MODUL_AJAR", "RPE"},
		false,
		nil,
	)

	if stats.TotalTeachers != 3 || stats.CompleteTeachers != 1 || stats.IncompleteTeachers != 2 {
		t.Fatalf("unexpected stats: %+v", stats)
	}
	if stats.TotalDocuments != 5 {
		t.Fatalf("expected 5 total documents, got %d", stats.TotalDocuments)
	}

	byID := map[string]domain.TeacherFolderSummary{}
	for _, f := range folders {
		byID[f.TeacherSsoID] = f
	}
	ani := byID["sso-1"]
	if !ani.IsComplete || ani.CompletedCount != 3 || ani.UploadedDocs != 1 || ani.CategoryCounts["RPE"] != 1 {
		t.Fatalf("expected Ani complete with 3 categories & 1 upload, got %+v", ani)
	}
	budi := byID["sso-2"]
	if budi.IsComplete || len(budi.MissingDocTypes) != 2 {
		t.Fatalf("expected Budi incomplete missing 2 categories, got %+v", budi)
	}
	extra := byID["sso-extra"]
	if extra.TeacherName != "Guru Tamu, S.Pd" || extra.CategoryCounts["LKPD"] != 1 {
		t.Fatalf("expected orphan doc teacher folder included, got %+v", extra)
	}
}

func TestListPublicTeacherFolders_SanitizesPIIAndOnlyPublished(t *testing.T) {
	now := time.Date(2026, 12, 10, 9, 0, 0, 0, time.UTC)
	repo := newStubSessionRepo()
	_ = repo.Create(context.Background(), &domain.TeachingDocument{
		ID:                "pub-1",
		AcademicYear:      "2026/2027",
		Semester:          "GANJIL",
		TeacherSsoID:      "g-1",
		TeacherName:       "Ibu Siti, S.Pd",
		DocType:           "MODUL_AJAR",
		Title:             "Modul Ajar Publik",
		Status:            domain.StatusPublished,
		IsSharedReference: true,
		CreatedAt:         now,
		UpdatedAt:         now,
	})
	_ = repo.Create(context.Background(), &domain.TeachingDocument{
		ID:                "draft-1",
		AcademicYear:      "2026/2027",
		Semester:          "GANJIL",
		TeacherSsoID:      "g-1",
		TeacherName:       "Ibu Siti, S.Pd",
		DocType:           "RPP",
		Title:             "Draf Privat Guru",
		Status:            domain.StatusDraft,
		IsSharedReference: true,
		CreatedAt:         now,
		UpdatedAt:         now,
	})

	ssoSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/api/academic-period":
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"success": true,
				"data":    ssoclient.AcademicPeriod{Year: "2026/2027", Semester: "GANJIL"},
			})
		case "/api/public/teachers":
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"success": true,
				"data": []map[string]string{
					{"id": "g-1", "full_name": "Ibu Siti, S.Pd"},
				},
			})
		default:
			_ = json.NewEncoder(w).Encode(map[string]interface{}{"success": true, "data": []interface{}{}})
		}
	}))
	defer ssoSrv.Close()

	uc := NewUseCase(repo, &stubAIProvider{}, ssoclient.NewClientWithURLs(ssoSrv.URL, ssoSrv.URL), nil, nil)
	res, err := uc.ListPublicTeacherFolders(context.Background(), domain.TeacherFolderFilter{})
	if err != nil {
		t.Fatalf("ListPublicTeacherFolders failed: %v", err)
	}
	if len(res.Folders) != 1 {
		t.Fatalf("expected 1 teacher folder, got %d", len(res.Folders))
	}
	if res.Folders[0].TotalDocs != 1 || res.Folders[0].Documents[0].ID != "pub-1" {
		t.Fatalf("expected only published shared doc in public folder, got %+v", res.Folders[0].Documents)
	}
	if res.Folders[0].Nip != "" || res.Folders[0].Phone != "" {
		t.Fatalf("expected zero PII (NIP/Phone) in public folder, got nip=%s phone=%s", res.Folders[0].Nip, res.Folders[0].Phone)
	}
	if _, _, _, dlErr := uc.DownloadPublicUploadedDocument(context.Background(), "draft-1"); dlErr == nil {
		t.Fatalf("expected error downloading unpublished draft publicly")
	}
}

func TestListTeacherFolders_RegularTeacherOnlySeesOwnFolder(t *testing.T) {
	now := time.Date(2026, 12, 10, 9, 0, 0, 0, time.UTC)
	repo := newStubSessionRepo()
	_ = repo.Create(context.Background(), &domain.TeachingDocument{
		ID:                "doc-hamid",
		AcademicYear:      "2026/2027",
		Semester:          "GANJIL",
		TeacherSsoID:      "g-hamid",
		TeacherName:       "hamid",
		DocType:           "RPP",
		Title:             "RPP Informatika",
		Status:            domain.StatusDraft,
		IsSharedReference: false,
		CreatedAt:         now,
		UpdatedAt:         now,
	})
	_ = repo.Create(context.Background(), &domain.TeachingDocument{
		ID:                "doc-other",
		AcademicYear:      "2026/2027",
		Semester:          "GANJIL",
		TeacherSsoID:      "g-other",
		TeacherName:       "Guru Lain",
		DocType:           "MODUL_AJAR",
		Title:             "Modul Orang Lain",
		Status:            domain.StatusPublished,
		IsSharedReference: true,
		CreatedAt:         now,
		UpdatedAt:         now,
	})

	ssoSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/api/academic-period":
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"success": true,
				"data":    ssoclient.AcademicPeriod{Year: "2026/2027", Semester: "GANJIL"},
			})
		case "/api/master/people":
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"success": true,
				"data": []ssoclient.Person{
					{ID: "g-hamid", FullName: "hamid", NIP: "123123", PersonType: "GURU", IsActive: true},
					{ID: "g-kep", FullName: "kep", NIP: "98889", PersonType: "KEPALA_SEKOLAH", IsActive: true},
					{ID: "g-other", FullName: "Guru Lain", NIP: "77777", PersonType: "GURU", IsActive: true},
				},
			})
		default:
			_ = json.NewEncoder(w).Encode(map[string]interface{}{"success": true, "data": []interface{}{}})
		}
	}))
	defer ssoSrv.Close()

	uc := NewUseCase(repo, &stubAIProvider{}, ssoclient.NewClientWithURLs(ssoSrv.URL, ssoSrv.URL), nil, nil)

	// Regular teacher should ONLY see their own folder (no kepsek, no other teacher).
	guruRes, err := uc.ListTeacherFolders(context.Background(), domain.TeacherFolderFilter{
		ActorID:       "g-hamid",
		ActorUsername: "hamid",
		ActorName:     "hamid",
		ActorRole:     "GURU",
	})
	if err != nil {
		t.Fatalf("ListTeacherFolders(GURU) failed: %v", err)
	}
	if len(guruRes.Folders) != 1 || guruRes.Folders[0].TeacherSsoID != "g-hamid" {
		t.Fatalf("expected only hamid folder for GURU, got %+v", guruRes.Folders)
	}
	if guruRes.Folders[0].TotalDocs != 1 || guruRes.Folders[0].Documents[0].ID != "doc-hamid" {
		t.Fatalf("expected only hamid doc, got %+v", guruRes.Folders[0].Documents)
	}

	// Admin/Wakakur should see GURU folders (excluding KEPALA_SEKOLAH).
	adminRes, err := uc.ListTeacherFolders(context.Background(), domain.TeacherFolderFilter{
		ActorID:   "adm-1",
		ActorName: "Admin",
		ActorRole: "WAKA_KURIKULUM",
	})
	if err != nil {
		t.Fatalf("ListTeacherFolders(WAKA_KURIKULUM) failed: %v", err)
	}
	if len(adminRes.Folders) != 2 {
		t.Fatalf("expected 2 teacher folders (excluding kepsek), got %+v", adminRes.Folders)
	}
	for _, f := range adminRes.Folders {
		if f.TeacherName == "kep" {
			t.Fatalf("expected kepsek folder excluded, got %+v", f)
		}
	}
}

func TestEndToEndWorkflow_AssignmentDraftVsPublishedAndSubjectFilter(t *testing.T) {
	now := time.Date(2026, 12, 20, 10, 0, 0, 0, time.UTC)
	dueFuture := now.Add(72 * time.Hour)

	assignment := &domain.DocumentAssignment{
		ID:               "assign-e2e-1",
		Title:            "Wajib Perangkat Bahasa Indonesia Ganjil",
		AcademicYear:     "2026/2027",
		Semester:         "GANJIL",
		RequiredDocTypes: domain.StringSlice{domain.DocTypeCover, domain.DocTypeKKTP, domain.DocTypePromes},
		TargetScope:      domain.TargetScopeAllTeachers,
		SubjectCode:      "BIND",
		DueDate:          dueFuture,
		RequirePublished: true,
		IsActive:         true,
	}

	teachers := []domain.TeacherIdentity{
		{ID: "guru-1", Username: "198705122015031002", FullName: "Hamid, S.Pd", Nip: "198705122015031002"},
	}

	// Step 1: Guru baru punya KKTP berstatus DRAFT (dan KKTP MTK published) -> tidak boleh dihitung selesai
	docsStep1 := []domain.TeachingDocument{
		{
			ID:           "doc-draft-kktp",
			AcademicYear: "2026/2027",
			Semester:     "GANJIL",
			SubjectCode:  "BIND",
			TeacherSsoID: "guru-1",
			TeacherName:  "Hamid, S.Pd",
			DocType:      domain.DocTypeKKTP,
			Title:        "KKTP B. Indonesia (Draft)",
			Status:       domain.StatusDraft,
			CreatedAt:    now,
			UpdatedAt:    now,
		},
		{
			ID:           "doc-other-subject",
			AcademicYear: "2026/2027",
			Semester:     "GANJIL",
			SubjectCode:  "MTK",
			TeacherSsoID: "guru-1",
			TeacherName:  "Hamid, S.Pd",
			DocType:      domain.DocTypeKKTP,
			Title:        "KKTP Matematika (Published)",
			Status:       domain.StatusPublished,
			CreatedAt:    now,
			UpdatedAt:    now,
		},
	}

	sum1, rows1 := domain.ComputeTeacherChecklist(assignment, teachers, docsStep1, nil, now)
	if sum1.CompleteTeachers != 0 || rows1[0].IsComplete {
		t.Fatalf("expected 0 complete when only DRAFT or wrong subject exists, got %+v", rows1[0])
	}
	if rows1[0].Cells[domain.DocTypeKKTP].Status != domain.CellDraftOnly {
		t.Fatalf("expected DRAFT_ONLY for KKTP, got %s", rows1[0].Cells[domain.DocTypeKKTP].Status)
	}
	if rows1[0].Cells[domain.DocTypeCover].Status != domain.CellPending {
		t.Fatalf("expected PENDING for COVER, got %s", rows1[0].Cells[domain.DocTypeCover].Status)
	}

	// Step 2: Guru menerbitkan (PUBLISHED) COVER, KKTP, PROMES untuk mapel BIND
	docsStep2 := []domain.TeachingDocument{
		{
			ID: "doc-cover", AcademicYear: "2026/2027", Semester: "GANJIL", SubjectCode: "BIND",
			TeacherSsoID: "guru-1", TeacherName: "Hamid, S.Pd", DocType: domain.DocTypeCover,
			Title: "Cover B. Indonesia", Status: domain.StatusPublished, CreatedAt: now, UpdatedAt: now,
		},
		{
			ID: "doc-kktp-pub", AcademicYear: "2026/2027", Semester: "GANJIL", SubjectCode: "BIND",
			TeacherSsoID: "guru-1", TeacherName: "Hamid, S.Pd", DocType: domain.DocTypeKKTP,
			Title: "KKTP B. Indonesia", Status: domain.StatusPublished, CreatedAt: now, UpdatedAt: now,
		},
		{
			ID: "doc-promes-pub", AcademicYear: "2026/2027", Semester: "GANJIL", SubjectCode: "BIND",
			TeacherSsoID: "guru-1", TeacherName: "Hamid, S.Pd", DocType: domain.DocTypePromes,
			Title: "Promes B. Indonesia", Status: domain.StatusPublished, CreatedAt: now, UpdatedAt: now,
		},
	}

	sum2, rows2 := domain.ComputeTeacherChecklist(assignment, teachers, docsStep2, nil, now)
	if sum2.CompleteTeachers != 1 || !rows2[0].IsComplete || rows2[0].ProgressPercent != 100 {
		t.Fatalf("expected 100%% completion after publishing all required BIND docs, got sum=%+v row=%+v", sum2, rows2[0])
	}
	if rows2[0].Cells[domain.DocTypePromes].Status != domain.CellSubmittedOnTime {
		t.Fatalf("expected SUBMITTED_ON_TIME for PROMES, got %s", rows2[0].Cells[domain.DocTypePromes].Status)
	}
}
