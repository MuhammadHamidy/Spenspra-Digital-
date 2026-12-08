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
	sessions  map[string]*domain.AISession
}

func newStubSessionRepo() *stubSessionRepo {
	return &stubSessionRepo{
		stubTemplateFullRepo: *newStubTemplateFullRepo(),
		sessions:             make(map[string]*domain.AISession),
	}
}

func (r *stubSessionRepo) ListTeacherSchedules(_ context.Context, _, _, _, _ string) ([]domain.TeacherScheduleRow, error) {
	r.sMu.Lock()
	defer r.sMu.Unlock()
	out := make([]domain.TeacherScheduleRow, len(r.schedules))
	copy(out, r.schedules)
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
	if len(tc.MyTeaching) != 1 || tc.MyTeaching[0].WeeklyJP != 2 || tc.Calendar.EffectiveWeeksEstimate != 18 {
		t.Fatalf("expected 1 teaching summary with WeeklyJP=2 and 18 effective weeks, got %+v cal=%+v", tc.MyTeaching, tc.Calendar)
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
