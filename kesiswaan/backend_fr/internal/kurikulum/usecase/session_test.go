package usecase

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
	"github.com/spenspra/kesiswaan-be/internal/ssoclient"
)

type stubSessionRepo struct {
	stubTemplateFullRepo
	sMu       sync.Mutex
	schedules []domain.TeacherScheduleRow
	years     []string
	sessions  map[string]*domain.AISession
}

func newStubSessionRepo() *stubSessionRepo {
	return &stubSessionRepo{
		stubTemplateFullRepo: *newStubTemplateFullRepo(),
		sessions:             make(map[string]*domain.AISession),
	}
}

func (r *stubSessionRepo) ListDocuments(_ context.Context, f domain.DocumentFilter) ([]domain.TeachingDocument, error) {
	r.tMu.Lock()
	defer r.tMu.Unlock()
	var out []domain.TeachingDocument
	for _, d := range r.docs {
		if f.AcademicYear != "" && d.AcademicYear != f.AcademicYear {
			continue
		}
		if f.Semester != "" && !strings.EqualFold(d.Semester, f.Semester) {
			continue
		}
		if strings.EqualFold(f.Scope, "shared") {
			if !strings.EqualFold(d.Status, domain.StatusPublished) || !d.IsSharedReference {
				continue
			}
		} else if strings.EqualFold(f.Scope, "mine") && strings.TrimSpace(f.TeacherID) != "" {
			if !strings.EqualFold(strings.TrimSpace(d.TeacherSsoID), strings.TrimSpace(f.TeacherID)) {
				continue
			}
		}
		out = append(out, *d)
	}
	return out, nil
}

func (r *stubSessionRepo) ListTeacherSchedules(_ context.Context, _, _, _, _ string) ([]domain.TeacherScheduleRow, error) {
	r.sMu.Lock()
	defer r.sMu.Unlock()
	out := make([]domain.TeacherScheduleRow, len(r.schedules))
	copy(out, r.schedules)
	return out, nil
}

func (r *stubSessionRepo) ListDistinctAcademicYears(_ context.Context) ([]string, error) {
	r.sMu.Lock()
	defer r.sMu.Unlock()
	out := make([]string, len(r.years))
	copy(out, r.years)
	return out, nil
}

func (r *stubSessionRepo) ListAISessions(_ context.Context, guruID, docID, tplID string, limit int) ([]domain.AISession, error) {
	r.sMu.Lock()
	defer r.sMu.Unlock()
	var out []domain.AISession
	for _, s := range r.sessions {
		if guruID != "" && s.GuruID != guruID {
			continue
		}
		if docID != "" && (s.DocumentID == nil || *s.DocumentID != docID) {
			continue
		}
		if tplID != "" && (s.TemplateID == nil || *s.TemplateID != tplID) {
			continue
		}
		out = append(out, *s)
		if limit > 0 && len(out) >= limit {
			break
		}
	}
	return out, nil
}

func (r *stubSessionRepo) GetAISessionByID(_ context.Context, id string) (*domain.AISession, error) {
	r.sMu.Lock()
	defer r.sMu.Unlock()
	if s, ok := r.sessions[id]; ok {
		cp := *s
		return &cp, nil
	}
	return nil, nil
}

func (r *stubSessionRepo) CreateAISession(_ context.Context, s *domain.AISession) error {
	r.sMu.Lock()
	defer r.sMu.Unlock()
	cp := *s
	r.sessions[s.ID] = &cp
	return nil
}

func (r *stubSessionRepo) UpdateAISession(_ context.Context, s *domain.AISession) error {
	r.sMu.Lock()
	defer r.sMu.Unlock()
	cp := *s
	r.sessions[s.ID] = &cp
	return nil
}

func TestGetTeachingContext_ScheduleAndSSOMerge(t *testing.T) {
	ssoSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/api/academic-period":
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"success": true,
				"data":    ssoclient.AcademicPeriod{Year: "2026/2027", Semester: "GANJIL", StartDate: "2026-07-13", EndDate: "2026-12-18", KKM: 75},
			})
		case "/api/school/courses":
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"success": true,
				"data":    []ssoclient.Course{{Code: "INF", Name: "Informatika"}},
			})
		case "/api/school/classes":
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"success": true,
				"data":    []ssoclient.SchoolClass{{Code: "VII-A", Name: "VII-A", GradeLevel: "7"}},
			})
		case "/api/calendar/events":
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"success": true,
				"data": []ssoclient.CalendarEvent{
					{ID: "e1", Title: "UTS Ganjil", Category: "UJIAN", StartDate: "2026-09-21", EndDate: "2026-09-25"},
					{ID: "e2", Title: "Libur Semester", Category: "LIBUR", StartDate: "2026-12-20", EndDate: "2026-12-31"},
				},
			})
		default:
			http.NotFound(w, r)
		}
	}))
	defer ssoSrv.Close()

	repo := newStubSessionRepo()
	repo.schedules = []domain.TeacherScheduleRow{
		{SubjectCode: "INF", SubjectName: "Informatika", ClassName: "VII-A", DayOfWeek: 1, PeriodNumber: 1},
		{SubjectCode: "INF", SubjectName: "Informatika", ClassName: "VII-A", DayOfWeek: 1, PeriodNumber: 2},
		{SubjectCode: "INF", SubjectName: "Informatika", ClassName: "VII-B", DayOfWeek: 3, PeriodNumber: 3},
	}

	ssoClient := ssoclient.NewClientWithURLs(ssoSrv.URL, ssoSrv.URL)
	uc := NewUseCase(repo, &stubAIProvider{}, ssoClient, nil, nil)

	ctx := ssoclient.WithAuthHeader(context.Background(), "Bearer tok")
	tc, err := uc.GetTeachingContext(ctx, "guru-1", "Ibu Siti", "", "")
	if err != nil {
		t.Fatalf("GetTeachingContext failed: %v", err)
	}
	if tc.AcademicYear != "2026/2027" || tc.Semester != "GANJIL" || tc.KKM != 75 {
		t.Fatalf("unexpected period metadata: %+v", tc)
	}
	if len(tc.MyTeaching) != 1 || tc.MyTeaching[0].WeeklyJP != 2 || tc.Calendar.EffectiveWeeksEstimate <= 0 || tc.Calendar.TotalWeeks <= tc.Calendar.EffectiveWeeksEstimate || len(tc.Calendar.ImportantEvents) != 2 {
		t.Fatalf("expected 1 teaching summary with WeeklyJP=2, computed EffectiveWeeksEstimate>0 (< TotalWeeks), and 2 calendar events, got %+v cal=%+v", tc.MyTeaching, tc.Calendar)
	}
	if tc.Calendar.Source != domain.CalendarSourceSSO || tc.Calendar.Verified {
		t.Fatalf("expected unverified SSO calendar source, got %+v", tc.Calendar)
	}
	if tc.MasterDefaults[domain.FieldSourceMasterMapel] != "Informatika" || !strings.Contains(tc.MasterDefaults[domain.FieldSourceMasterAlokasi], "2 JP") {
		t.Fatalf("unexpected MasterDefaults: %+v", tc.MasterDefaults)
	}
}

func TestConsultativeSessionLifecycle_AndQuotaPoints(t *testing.T) {
	t.Setenv("AI_MONTHLY_POINTS_PER_TEACHER", "400")
	t.Setenv("AI_DAILY_POINTS_PER_TEACHER", "100")

	repo := newStubSessionRepo()
	repo.schedules = []domain.TeacherScheduleRow{
		{SubjectCode: "INF", SubjectName: "Informatika", ClassName: "VII-A", DayOfWeek: 1, PeriodNumber: 1},
		{SubjectCode: "INF", SubjectName: "Informatika", ClassName: "VII-A", DayOfWeek: 1, PeriodNumber: 2},
	}
	prov := &stubAIProvider{
		docModel:  "gemini-2.5-flash",
		chatModel: "gemini-2.5-flash-lite",
		fromAI:    true,
		usage:     domain.TokenUsage{InputTokens: 100, OutputTokens: 60, TotalTokens: 160},
	}
	uc := NewUseCase(repo, prov, nil, nil, nil)

	// Upload & publish template dulu, lalu buat dokumen tertaut
	up, err := uc.UploadTemplate(context.Background(), "wakakur-1", domain.UploadTemplateRequest{
		Name:    "Template Modul Ajar",
		DocType: domain.DocTypeModulAjar,
		Status:  domain.TemplateStatusPublished,
		SkipAI:  true,
	}, "modul.docx", makeMiniPlaceholderDocx(t))
	if err != nil {
		t.Fatalf("UploadTemplate failed: %v", err)
	}
	tplID := up.Template.ID
	doc, err := uc.CreateDocument(context.Background(), "guru-1", "Ibu Siti", domain.SaveDocumentRequest{
		SubjectCode: "INF",
		SubjectName: "Informatika",
		DocType:     domain.DocTypeModulAjar,
		Title:       "Modul Algoritma",
		TemplateID:  &tplID,
	})
	if err != nil {
		t.Fatalf("CreateDocument failed: %v", err)
	}

	sess, err := uc.CreateAISession(context.Background(), "guru-1", "Ibu Siti", domain.CreateSessionRequest{
		DocumentID: &doc.ID,
		TemplateID: &tplID,
		Topic:      "Berpikir Komputasional",
	})
	if err != nil {
		t.Fatalf("CreateAISession failed: %v", err)
	}
	if sess.SubjectCode != "INF" || sess.ClassTargets != "VII-A" {
		t.Fatalf("expected auto-filled master subject/class from schedule, got subj=%s class=%s", sess.SubjectCode, sess.ClassTargets)
	}

	// Guru lain tidak boleh mengakses sesi guru-1
	if _, err := uc.GetAISession(context.Background(), "guru-lain", "GURU", sess.ID); err == nil {
		t.Fatalf("expected forbidden error for another teacher")
	}

	// 1. Brainstorm chat (1 poin)
	msgResp, err := uc.SendSessionMessage(context.Background(), "guru-1", "GURU", sess.ID, domain.SessionMessageRequest{
		Message: "Gunakan studi kasus sehari-hari",
	})
	if err != nil || msgResp.PointsUsed != 1 {
		t.Fatalf("expected 1 pt on SendSessionMessage, got %d err=%v", msgResp.PointsUsed, err)
	}

	// 2. Fill template (8 poin) + apply to document
	fillResp, err := uc.FillTemplateFromSession(context.Background(), "guru-1", "GURU", sess.ID, domain.FillTemplateRequest{
		ApplyToDocument: true,
	})
	if err != nil || fillResp.PointsUsed != 8 || fillResp.Values["ringkasan"] == nil {
		t.Fatalf("expected 8 pts on FillTemplateFromSession, got %d err=%v", fillResp.PointsUsed, err)
	}

	// 3. Revisi kolom (3 poin)
	revResp, err := uc.ReviseSessionField(context.Background(), "guru-1", "GURU", sess.ID, domain.ReviseFieldRequest{
		FieldKey:        "ringkasan",
		Instruction:     "Buat lebih ringkas",
		ApplyToDocument: true,
	})
	if err != nil || revResp.PointsUsed != 3 {
		t.Fatalf("expected 3 pts on ReviseSessionField, got %d err=%v", revResp.PointsUsed, err)
	}

	// 4. Cek konsistensi (3 poin)
	chkResp, err := uc.CheckSessionConsistency(context.Background(), "guru-1", "GURU", sess.ID, domain.CheckConsistencyRequest{})
	if err != nil || chkResp.PointsUsed != 3 || chkResp.Report.Score != 95 {
		t.Fatalf("expected 3 pts and score 95, got pts=%d score=%d err=%v", chkResp.PointsUsed, chkResp.Report.Score, err)
	}

	// Total poin terpakai = 1 + 8 + 3 + 3 = 15 poin
	q, _ := uc.GetAIQuota(context.Background(), "guru-1")
	if q.Monthly.UsedPoints != 15 {
		t.Fatalf("expected exact 15 total points deducted, got %d", q.Monthly.UsedPoints)
	}

	// Pastikan linked document ikut terbarui template_values_json-nya
	updatedDoc, _ := uc.GetDocument(context.Background(), doc.ID)
	if !strings.Contains(string(updatedDoc.TemplateValuesJSON), "Buat lebih ringkas") {
		t.Fatalf("expected linked document TemplateValuesJSON updated, got %s", string(updatedDoc.TemplateValuesJSON))
	}
}

func TestGetKurikulumMeta_FullCanonicalResponse(t *testing.T) {
	ssoSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/api/academic-period":
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"success": true,
				"data":    ssoclient.AcademicPeriod{Year: "2026/2027", Semester: "GENAP", StartDate: "2027-01-05", EndDate: "2027-06-15", KKM: 78},
			})
		case "/api/school/classes":
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"success": true,
				"data": []ssoclient.SchoolClass{
					{Code: "7A", Name: "7A", GradeLevel: "7"},
					{Code: "8A", Name: "8A", GradeLevel: "8"},
					{Code: "9A", Name: "9A", GradeLevel: "9"},
				},
			})
		case "/api/master/people":
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"success": true,
				"data": []ssoclient.Person{
					{ID: "kepsek-1", PersonType: "KEPALA_SEKOLAH", FullName: "Dr. Budi Kepala, M.Pd.", NIP: "197001012000011001"},
				},
			})
		default:
			_ = json.NewEncoder(w).Encode(map[string]interface{}{"success": true, "data": []interface{}{}})
		}
	}))
	defer ssoSrv.Close()

	repo := newStubSessionRepo()
	repo.years = []string{"2025/2026", "2024/2025"}
	prov := &stubAIProvider{docModel: "gemini-2.5-flash", chatModel: "gemini-2.5-flash-lite", fromAI: true}
	uc := NewUseCase(repo, prov, ssoclient.NewClientWithURLs(ssoSrv.URL, ssoSrv.URL), nil, nil)

	meta, err := uc.GetKurikulumMeta(context.Background(), "guru-1", "Ibu Siti")
	if err != nil {
		t.Fatalf("GetKurikulumMeta failed: %v", err)
	}
	if meta.ActivePeriod.AcademicYear != "2026/2027" || meta.ActivePeriod.Semester != "GENAP" || meta.ActivePeriod.KKM != 78 {
		t.Fatalf("unexpected active_period: %+v", meta.ActivePeriod)
	}
	if meta.SchoolProfile.PrincipalName != "Dr. Budi Kepala, M.Pd." || meta.SchoolProfile.PrincipalNIP != "197001012000011001" {
		t.Fatalf("expected SSO principal lookup, got %+v", meta.SchoolProfile)
	}
	if len(meta.AcademicYears) != 3 || meta.AcademicYears[0] != "2026/2027" {
		t.Fatalf("expected sorted academic years including SSO + DB years, got %v", meta.AcademicYears)
	}
	if len(meta.DocTypes) < 8 || len(meta.GradeLevels) != 3 {
		t.Fatalf("unexpected doc_types (%d) or grade_levels (%d)", len(meta.DocTypes), len(meta.GradeLevels))
	}
	if meta.DefaultSchemas["deep_learning"] == nil || len(meta.DefaultSchemas["deep_learning"].Sections) == 0 {
		t.Fatalf("expected deep_learning schema in default_schemas")
	}
	if meta.QuotaDefaults.MonthlyPoints <= 0 || meta.QuotaDefaults.ActionWeights[domain.AIActionIsiTemplate] <= 0 {
		t.Fatalf("unexpected quota_defaults: %+v", meta.QuotaDefaults)
	}
	if len(meta.StarterPrompt.Options) == 0 || len(meta.DefaultWeights) != 5 {
		t.Fatalf("expected starter_prompt options and 5 default_weights")
	}
}

func TestGetTeachingContext_TwoTeachersSameSubjectFullJPPerRombel(t *testing.T) {
	ssoSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/api/academic-period":
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"success": true,
				"data":    ssoclient.AcademicPeriod{Year: "2026/2027", Semester: "GANJIL", KKM: 75},
			})
		case "/api/master/people":
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"success": true,
				"data": []ssoclient.Person{
					{ID: "guru-a", PersonType: "GURU", FullName: "Guru A", NIP: "19800101"},
					{ID: "guru-b", PersonType: "GURU", FullName: "Guru B", NIP: "19850202"},
				},
			})
		case "/api/calendar/events":
			_ = json.NewEncoder(w).Encode(map[string]interface{}{"success": true, "data": []ssoclient.CalendarEvent{}})
		default:
			http.NotFound(w, r)
		}
	}))
	defer ssoSrv.Close()

	raporSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/api/school/courses":
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"success": true,
				"data": []ssoclient.Course{
					{ID: "crs-bi", Code: "BI", Name: "Bahasa Indonesia", SKS: 4, JPPerGrade: map[string]int{"9": 5}},
				},
			})
		case "/api/school/classes":
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"success": true,
				"data": []ssoclient.SchoolClass{
					{ID: "c1", CourseCode: "BI", CourseName: "Bahasa Indonesia", ClassCode: "9A", TeacherID: "guru-a", TeacherName: "Guru A"},
					{ID: "c2", CourseCode: "BI", CourseName: "Bahasa Indonesia", ClassCode: "9B", TeacherID: "guru-a", TeacherName: "Guru A"},
					{ID: "c3", CourseCode: "BI", CourseName: "Bahasa Indonesia", ClassCode: "9C", TeacherID: "guru-b", TeacherName: "Guru B"},
					{ID: "c4", CourseCode: "BI", CourseName: "Bahasa Indonesia", ClassCode: "7A", TeacherID: "guru-b", TeacherName: "Guru B"},
				},
			})
		default:
			http.NotFound(w, r)
		}
	}))
	defer raporSrv.Close()

	repo := newStubSessionRepo()
	uc := NewUseCase(repo, &stubAIProvider{}, ssoclient.NewClientWithURLs(ssoSrv.URL, raporSrv.URL), nil, nil)
	ctx := ssoclient.WithAuthHeader(context.Background(), "Bearer tok")

	tcA, err := uc.GetTeachingContext(ctx, "guru-a", "Guru A", "", "")
	if err != nil {
		t.Fatalf("GetTeachingContext guru-a failed: %v", err)
	}
	if len(tcA.MyTeaching) != 1 {
		t.Fatalf("expected 1 teaching summary for guru-a, got %+v", tcA.MyTeaching)
	}
	// 2 rombel di kelas IX: JP perangkat tetap 5 (bukan dibagi 2 guru dan bukan 10), TotalLoadJP=10
	if tcA.MyTeaching[0].WeeklyJP != 5 || tcA.MyTeaching[0].TotalLoadJP != 10 || tcA.MyTeaching[0].JPSource != "master_mapel_tingkat" {
		t.Fatalf("unexpected guru-a summary: %+v", tcA.MyTeaching[0])
	}
	if strings.Join(tcA.MyTeaching[0].ClassNames, ",") != "9A,9B" {
		t.Fatalf("unexpected guru-a classes: %+v", tcA.MyTeaching[0].ClassNames)
	}

	tcB, err := uc.GetTeachingContext(ctx, "guru-b", "Guru B", "", "")
	if err != nil {
		t.Fatalf("GetTeachingContext guru-b failed: %v", err)
	}
	if len(tcB.MyTeaching) != 2 {
		t.Fatalf("expected 2 summaries (grade 7 & 9) for guru-b, got %+v", tcB.MyTeaching)
	}
	// Kelas 7 memakai default SKS=4, kelas 9 memakai jp_per_grade["9"]=5
	if tcB.MyTeaching[0].GradeLevel != "7" || tcB.MyTeaching[0].WeeklyJP != 4 || tcB.MyTeaching[0].JPSource != "master_mapel" {
		t.Fatalf("unexpected guru-b grade 7 summary: %+v", tcB.MyTeaching[0])
	}
	if tcB.MyTeaching[1].GradeLevel != "9" || tcB.MyTeaching[1].WeeklyJP != 5 || tcB.MyTeaching[1].TotalLoadJP != 5 {
		t.Fatalf("unexpected guru-b grade 9 summary: %+v", tcB.MyTeaching[1])
	}
}

func TestCPAliasesAndImportPermissions(t *testing.T) {
	if domain.CanonicalCPSubjectCode("BIND") != "BI" || domain.CanonicalCPSubjectCode("B_ING") != "BIG" {
		t.Fatalf("canonical CP alias mismatch")
	}
	biCands := domain.CPSubjectCodeCandidates("BIND")
	for _, c := range biCands {
		if c == "BIG" {
			t.Fatalf("BIND candidates must not include BIG: %v", biCands)
		}
	}

	_, err := domain.NormalizeCPImportItem(0, domain.ImportCPReferenceItem{
		SubjectCode: "BJ",
		SubjectName: "Bahasa Jawa",
		Fase:        "D",
		Elemen:      "Menyimak",
		CPText:      "",
		SourceRef:   "SK Kadindik Jatim",
	})
	if err == nil {
		t.Fatalf("expected error when cp_text is empty")
	}

	item, err := domain.NormalizeCPImportItem(0, domain.ImportCPReferenceItem{
		SubjectCode: "PAI_BP",
		SubjectName: "Pendidikan Agama Islam dan Budi Pekerti",
		Fase:        "Fase D",
		Elemen:      "Akhlak",
		CPText:      "Isi CP resmi.",
		SourceRef:   "Kepka BKPDM Nomor 020 Tahun 2026",
	})
	if err != nil || item.SubjectCode != "PAI" || item.Fase != "D" || item.IsActive || item.VerificationStatus != domain.CPStatusMenungguVerifikasi {
		t.Fatalf("unexpected normalized CP item: %+v err=%v", item, err)
	}

	repo := newStubAssistantVersionRepo()
	uc := NewUseCase(repo, &stubAIProvider{}, nil, nil, nil)
	req := domain.ImportCPReferencesRequest{
		Items: []domain.ImportCPReferenceItem{{
			SubjectCode: "PAI",
			SubjectName: "Pendidikan Agama Islam dan Budi Pekerti",
			Fase:        "D",
			Elemen:      "Akidah",
			CPText:      "Isi CP resmi.",
			SourceRef:   "Kepka BKPDM Nomor 020 Tahun 2026",
		}},
	}
	if _, err := uc.ImportCPReferences(context.Background(), "GURU", req); err == nil {
		t.Fatalf("expected forbidden error for GURU importing CP references")
	}
	saved, err := uc.ImportCPReferences(context.Background(), "ADMIN", req)
	if err != nil || len(saved) != 1 || saved[0].SubjectCode != "PAI" {
		t.Fatalf("expected ADMIN import success, got %+v err=%v", saved, err)
	}
}
