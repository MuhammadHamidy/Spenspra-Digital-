package bk

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gofiber/fiber/v2"
)

type fakeRepo struct {
	plots        []CounselorPlot
	sessions     map[string]*AISession
	messages     map[string][]AIMessage
	appointments []BKAppointment
	records      []BKSessionRecord
}

func newFakeRepo() *fakeRepo {
	return &fakeRepo{
		sessions: make(map[string]*AISession),
		messages: make(map[string][]AIMessage),
	}
}

func (f *fakeRepo) UpsertPlot(_ context.Context, plot *CounselorPlot) error {
	for i := range f.plots {
		if f.plots[i].AcademicYear == plot.AcademicYear && f.plots[i].Semester == plot.Semester && strings.EqualFold(f.plots[i].ClassName, plot.ClassName) {
			plot.ID = f.plots[i].ID
			f.plots[i] = *plot
			return nil
		}
	}
	f.plots = append(f.plots, *plot)
	return nil
}

func (f *fakeRepo) ListPlots(_ context.Context, _, _ string) ([]CounselorPlot, error) {
	return f.plots, nil
}

func (f *fakeRepo) FindPlotByClass(_ context.Context, academicYear, semester, className string) (*CounselorPlot, error) {
	for i := range f.plots {
		p := f.plots[i]
		if p.AcademicYear == academicYear && p.Semester == semester && strings.EqualFold(p.ClassName, className) && p.IsActive {
			return &p, nil
		}
	}
	return nil, nil
}

func (f *fakeRepo) DeletePlot(_ context.Context, id string) error {
	for i := range f.plots {
		if f.plots[i].ID == id {
			f.plots = append(f.plots[:i], f.plots[i+1:]...)
			break
		}
	}
	return nil
}

func (f *fakeRepo) CreateAISession(_ context.Context, sess *AISession) error {
	cp := *sess
	f.sessions[sess.ID] = &cp
	return nil
}

func (f *fakeRepo) UpdateAISession(_ context.Context, sess *AISession) error {
	cp := *sess
	f.sessions[sess.ID] = &cp
	return nil
}

func (f *fakeRepo) GetAISessionByID(_ context.Context, id string) (*AISession, error) {
	s, ok := f.sessions[id]
	if !ok {
		return nil, nil
	}
	cp := *s
	return &cp, nil
}

func (f *fakeRepo) ListAISessionsByStudent(_ context.Context, studentSsoID string) ([]AISession, error) {
	var out []AISession
	for _, s := range f.sessions {
		if s.StudentSsoID == studentSsoID {
			out = append(out, *s)
		}
	}
	return out, nil
}

func (f *fakeRepo) ListCrisisAISessions(_ context.Context) ([]AISession, error) {
	var out []AISession
	for _, s := range f.sessions {
		if s.CrisisFlag {
			out = append(out, *s)
		}
	}
	return out, nil
}

func (f *fakeRepo) CreateAIMessage(_ context.Context, msg *AIMessage) error {
	f.messages[msg.SessionID] = append(f.messages[msg.SessionID], *msg)
	return nil
}

func (f *fakeRepo) ListAIMessages(_ context.Context, sessionID string) ([]AIMessage, error) {
	return f.messages[sessionID], nil
}

func (f *fakeRepo) CreateAppointment(_ context.Context, appt *BKAppointment) error {
	f.appointments = append(f.appointments, *appt)
	return nil
}

func (f *fakeRepo) GetAppointmentByID(_ context.Context, id string) (*BKAppointment, error) {
	for i := range f.appointments {
		if f.appointments[i].ID == id {
			cp := f.appointments[i]
			return &cp, nil
		}
	}
	return nil, nil
}

func (f *fakeRepo) UpdateAppointment(_ context.Context, appt *BKAppointment) error {
	for i := range f.appointments {
		if f.appointments[i].ID == appt.ID {
			f.appointments[i] = *appt
			return nil
		}
	}
	return nil
}

func (f *fakeRepo) ListAppointments(_ context.Context, studentSsoID, counselorSsoID, status string) ([]BKAppointment, error) {
	var out []BKAppointment
	for _, a := range f.appointments {
		if studentSsoID != "" && a.StudentSsoID != studentSsoID {
			continue
		}
		if counselorSsoID != "" && a.CounselorSsoID != counselorSsoID {
			continue
		}
		if status != "" && a.Status != status {
			continue
		}
		out = append(out, a)
	}
	return out, nil
}

func (f *fakeRepo) CreateSessionRecord(_ context.Context, rec *BKSessionRecord) error {
	f.records = append(f.records, *rec)
	return nil
}

func (f *fakeRepo) GetSessionRecordByID(_ context.Context, id string) (*BKSessionRecord, error) {
	for i := range f.records {
		if f.records[i].ID == id {
			cp := f.records[i]
			return &cp, nil
		}
	}
	return nil, nil
}

func (f *fakeRepo) UpdateSessionRecord(_ context.Context, rec *BKSessionRecord) error {
	for i := range f.records {
		if f.records[i].ID == rec.ID {
			f.records[i] = *rec
			return nil
		}
	}
	return nil
}

func (f *fakeRepo) ListSessionRecords(_ context.Context, studentSsoID, studentNISN, counselorSsoID string) ([]BKSessionRecord, error) {
	var out []BKSessionRecord
	for _, r := range f.records {
		if studentSsoID != "" && r.StudentSsoID != studentSsoID && (studentNISN == "" || r.StudentNISN != studentNISN) {
			continue
		}
		if counselorSsoID != "" && r.CounselorSsoID != counselorSsoID {
			continue
		}
		out = append(out, r)
	}
	return out, nil
}

type spyAIClient struct {
	calls int
}

func (s *spyAIClient) GenerateCounselingReply(_ context.Context, _, _, _ string, _ []AIMessage, _ string) (string, string, error) {
	s.calls++
	return "Jawaban suportif dari AI BK", "gemini-2.5-flash-lite", nil
}

func TestZeroTokenCrisisFilterBypassesAI(t *testing.T) {
	repo := newFakeRepo()
	ai := &spyAIClient{}
	uc := NewUseCase(repo, ai)

	_, err := uc.UpsertPlot(context.Background(), UpsertPlotInput{
		AcademicYear:   "2026/2027",
		Semester:       "GANJIL",
		ClassName:      "7A",
		CounselorSsoID: "bk-01",
		CounselorName:  "Bu Sari BK",
	})
	if err != nil {
		t.Fatalf("unexpected UpsertPlot err: %v", err)
	}

	detail, err := uc.CreateAISession(context.Background(), CreateAISessionInput{
		StudentSsoID: "stu-01",
		StudentName:  "Bima",
		ClassName:    "7A",
		Title:        "Curhat",
	})
	if err != nil {
		t.Fatalf("CreateAISession err: %v", err)
	}

	// Normal message hits AI once
	res1, err := uc.SendAIMessage(context.Background(), SendAIMessageInput{
		SessionID:    detail.Session.ID,
		StudentSsoID: "stu-01",
		Content:      "Saya bingung mengatur jadwal belajar ulangan IPA.",
	})
	if err != nil {
		t.Fatalf("SendAIMessage normal err: %v", err)
	}
	if res1.CrisisDetected || ai.calls != 1 {
		t.Fatalf("expected normal AI call once, got crisis=%v calls=%d", res1.CrisisDetected, ai.calls)
	}

	// Crisis message MUST NOT increment ai.calls (strict 0-token guard)
	res2, err := uc.SendAIMessage(context.Background(), SendAIMessageInput{
		SessionID:    detail.Session.ID,
		StudentSsoID: "stu-01",
		Content:      "Rasanya saya ingin bunuh diri saja karena terus diejek.",
	})
	if err != nil {
		t.Fatalf("SendAIMessage crisis err: %v", err)
	}
	if !res2.CrisisDetected || res2.Session.Status != StatusEscalated || ai.calls != 1 {
		t.Fatalf("expected 0-token crisis bypass, got crisis=%v status=%s aiCalls=%d", res2.CrisisDetected, res2.Session.Status, ai.calls)
	}
	if !strings.Contains(res2.ReplyMessage.Content, "Bu Sari BK") {
		t.Fatalf("expected assigned rombel BK counselor in crisis reply, got %q", res2.ReplyMessage.Content)
	}
}

func TestAppointmentAutoAssignsRombelBKAndPrivacySeparation(t *testing.T) {
	repo := newFakeRepo()
	uc := NewUseCase(repo, &spyAIClient{})

	_, _ = uc.UpsertPlot(context.Background(), UpsertPlotInput{
		AcademicYear:   "2026/2027",
		Semester:       "GANJIL",
		ClassName:      "8B",
		CounselorSsoID: "bk-08b",
		CounselorName:  "Pak Budi Konselor",
	})

	appt, err := uc.CreateAppointment(context.Background(), CreateAppointmentInput{
		AcademicYear:  "2026/2027",
		Semester:      "GANJIL",
		StudentSsoID:  "stu-8b",
		StudentNISN:   "0088123",
		StudentName:   "Citra",
		ClassName:     "8B",
		Topic:         "Kesulitan fokus di kelas",
		PreferredDate: "2026-12-10",
		PreferredTime: "10:00",
	})
	if err != nil {
		t.Fatalf("CreateAppointment err: %v", err)
	}
	if appt.CounselorSsoID != "bk-08b" || appt.CounselorName != "Pak Budi Konselor" {
		t.Fatalf("expected auto-plotted counselor bk-08b, got %s (%s)", appt.CounselorSsoID, appt.CounselorName)
	}

	_, err = uc.CreateSessionRecord(context.Background(), CreateSessionRecordInput{
		AppointmentID:         appt.ID,
		StudentSsoID:          "stu-8b",
		StudentNISN:           "0088123",
		StudentName:           "Citra",
		ClassName:             "8B",
		CounselorSsoID:        "bk-08b",
		CounselorName:         "Pak Budi Konselor",
		SessionDate:           "2026-12-10",
		Category:              CategoryBelajar,
		PrivateCounselorNotes: "RAHASIA ASESMEN KLINIS INTERNAL BK",
		StudentResume:         "Latihan teknik Pomodoro 25 menit",
		StudentFeedback:       "Teruskan progres mingguanmu ya",
	})
	if err != nil {
		t.Fatalf("CreateSessionRecord err: %v", err)
	}

	pub, err := uc.ListMyPublicSessionRecords(context.Background(), "stu-8b", "0088123")
	if err != nil || len(pub) != 1 {
		t.Fatalf("expected 1 public record, got len=%d err=%v", len(pub), err)
	}
	raw, _ := json.Marshal(pub)
	if strings.Contains(string(raw), "private_counselor_notes") || strings.Contains(string(raw), "RAHASIA ASESMEN") {
		t.Fatalf("privacy leak! student payload exposed private notes: %s", string(raw))
	}
}

func TestPrincipalBlockedFromBKPrivacyRoutes(t *testing.T) {
	app := fiber.New()
	app.Use(func(c *fiber.Ctx) error {
		c.Locals("user_id", "kepsek-01")
		c.Locals("user_role", "KEPALA_SEKOLAH")
		c.Locals("full_name", "Kepala Sekolah")
		return c.Next()
	})

	h := NewHandler(NewUseCase(newFakeRepo(), &spyAIClient{}))
	// Mount privacy middleware directly as in RegisterRoutes
	app.Get("/api/kesiswaan/bk/ai/sessions", denyPrincipal, h.ListAISessions)
	app.Get("/api/kesiswaan/bk/appointments", denyPrincipal, h.ListAppointments)
	app.Get("/api/kesiswaan/bk/records", requireBKOrAdmin, h.ListCounselorRecords)

	for _, path := range []string{
		"/api/kesiswaan/bk/ai/sessions",
		"/api/kesiswaan/bk/appointments",
		"/api/kesiswaan/bk/records",
	} {
		req := httptest.NewRequest(http.MethodGet, path, nil)
		resp, err := app.Test(req)
		if err != nil {
			t.Fatalf("app.Test %s err: %v", path, err)
		}
		if resp.StatusCode != http.StatusForbidden {
			t.Fatalf("expected 403 FORBIDDEN for KEPALA_SEKOLAH on %s, got %d", path, resp.StatusCode)
		}
	}
}
