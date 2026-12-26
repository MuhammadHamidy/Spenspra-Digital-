package bk

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gofiber/fiber/v2"
)

type fakeRepo struct {
	plots        []CounselorPlot
	sessions     map[string]*AISession
	messages     map[string][]AIMessage
	appointments []BKAppointment
	records      []BKSessionRecord
	auditLogs    []AccessAuditLog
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

func (f *fakeRepo) CountStudentAIMessagesSince(_ context.Context, studentSsoID string, since time.Time) (int64, error) {
	var total int64
	for sid, sess := range f.sessions {
		if sess.StudentSsoID != studentSsoID {
			continue
		}
		for _, m := range f.messages[sid] {
			if m.Role == "USER" && !m.IsCrisisTriggered && !m.CreatedAt.Before(since) {
				total++
			}
		}
	}
	return total, nil
}

func (f *fakeRepo) CreateAccessAuditLog(_ context.Context, entry *AccessAuditLog) error {
	if entry != nil {
		f.auditLogs = append(f.auditLogs, *entry)
	}
	return nil
}

func (f *fakeRepo) ListAccessAuditLogs(_ context.Context, actorSsoID string, limit int) ([]AccessAuditLog, error) {
	var out []AccessAuditLog
	for i := len(f.auditLogs) - 1; i >= 0; i-- {
		a := f.auditLogs[i]
		if actorSsoID == "" || a.ActorSsoID == actorSsoID {
			out = append(out, a)
			if limit > 0 && len(out) >= limit {
				break
			}
		}
	}
	return out, nil
}

func (f *fakeRepo) PurgeExpiredNonCrisisMessages(_ context.Context, cutoff time.Time) (int64, error) {
	var purged int64
	now := time.Now()
	for sid, sess := range f.sessions {
		if sess.CrisisFlag || sess.AnonymizedAt != nil || !sess.UpdatedAt.Before(cutoff) {
			continue
		}
		msgs := f.messages[sid]
		for i := range msgs {
			msgs[i].Content = "[DIHAPUS SESUAI KEBIJAKAN RETENSI DATA]"
		}
		f.messages[sid] = msgs
		sess.StudentName = "Siswa (Dianonimkan)"
		sess.StudentNISN = ""
		t := now
		sess.AnonymizedAt = &t
		purged++
	}
	return purged, nil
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

type spyWASender struct {
	calls []struct {
		phone string
		msg   string
	}
}

func (s *spyWASender) Send(_ context.Context, phone, message string) (string, error) {
	s.calls = append(s.calls, struct {
		phone string
		msg   string
	}{phone: phone, msg: message})
	return "MOCK_OK", nil
}

func TestRecordsMeIgnoresQueryNISNPreventingIDOR(t *testing.T) {
	repo := newFakeRepo()
	uc := NewUseCase(repo, &spyAIClient{})

	// Seed session record belonging strictly to Student B
	_, err := uc.CreateSessionRecord(context.Background(), CreateSessionRecordInput{
		StudentSsoID:          "stu-b",
		StudentNISN:           "0099999999",
		StudentName:           "Siswa Korban",
		ClassName:             "8A",
		CounselorSsoID:        "bk-01",
		CounselorName:         "Bu Sari",
		SessionDate:           "2026-12-09",
		Category:              CategoryPribadi,
		PrivateCounselorNotes: "Catatan klinis privat B",
		StudentResume:         "Resume sangat sensitif milik Siswa B",
	})
	if err != nil {
		t.Fatalf("CreateSessionRecord err: %v", err)
	}

	app := fiber.New()
	app.Use(func(c *fiber.Ctx) error {
		c.Locals("user_id", "stu-a")
		c.Locals("user_role", "SISWA")
		c.Locals("username", "siswa_0011111111")
		c.Locals("nisn", "0011111111")
		return c.Next()
	})
	h := NewHandler(uc)
	app.Get("/api/kesiswaan/bk/records/me", denyPrincipal, h.ListMyPublicRecords)

	// Student A attempts IDOR by supplying ?nisn=0099999999 (Student B's NISN)
	req := httptest.NewRequest(http.MethodGet, "/api/kesiswaan/bk/records/me?nisn=0099999999", nil)
	resp, err := app.Test(req)
	if err != nil {
		t.Fatalf("app.Test err: %v", err)
	}
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 OK, got %d", resp.StatusCode)
	}
	bodyBytes, _ := io.ReadAll(resp.Body)
	bodyStr := string(bodyBytes)
	if strings.Contains(bodyStr, "Resume sangat sensitif milik Siswa B") || strings.Contains(bodyStr, "0099999999") {
		t.Fatalf("IDOR vulnerability! Student A received Student B's record: %s", bodyStr)
	}
}

func TestGeminiClientStripsPIIAndUsesHeaderAuth(t *testing.T) {
	var capturedPath string
	var capturedRawQuery string
	var capturedHeaderKey string
	var capturedBody string

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		capturedPath = r.URL.Path
		capturedRawQuery = r.URL.RawQuery
		capturedHeaderKey = r.Header.Get("x-goog-api-key")
		b, _ := io.ReadAll(r.Body)
		capturedBody = string(b)
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"candidates":[{"content":{"parts":[{"text":"Terima kasih sudah bercerita dengan tenang."}]}}]}`))
	}))
	defer srv.Close()

	client := &GeminiClient{
		apiKey:     "test-secret-api-key",
		model:      "gemini-2.5-flash-lite",
		baseURL:    srv.URL,
		httpClient: srv.Client(),
	}

	history := []AIMessage{
		{
			Role:              "USER",
			Content:           "Nama saya Budi Santoso kelas 8C, nomor HP 081234567890.",
			IsCrisisTriggered: false,
		},
		{
			Role:              "SYSTEM_CRISIS",
			Content:           "Pesan darurat internal yang tidak boleh dikirim ke Gemini",
			IsCrisisTriggered: true,
		},
	}

	reply, modelUsed, err := client.GenerateCounselingReply(
		context.Background(),
		"Budi Santoso",
		"8C",
		"Ibu Sari Konselor",
		history,
		"Email saya budi@example.com dan NISN 0088776655 rumah di Jl. Melati No. 12.",
	)
	if err != nil {
		t.Fatalf("GenerateCounselingReply err: %v", err)
	}
	if modelUsed != "gemini-2.5-flash-lite" || reply == "" {
		t.Fatalf("unexpected reply/model: %q / %q", reply, modelUsed)
	}

	if strings.Contains(capturedRawQuery, "key=") || strings.Contains(capturedRawQuery, "test-secret-api-key") {
		t.Fatalf("API key must NOT be in URL query string, got %s?%s", capturedPath, capturedRawQuery)
	}
	if capturedHeaderKey != "test-secret-api-key" {
		t.Fatalf("expected x-goog-api-key header, got %q", capturedHeaderKey)
	}

	forbiddenLeaks := []string{
		"Budi Santoso",
		"Santoso",
		"8C",
		"Ibu Sari Konselor",
		"SMP Negeri 1 Prambon",
		"081234567890",
		"budi@example.com",
		"0088776655",
		"Jl. Melati No. 12",
		"Pesan darurat internal",
	}
	for _, needle := range forbiddenLeaks {
		if strings.Contains(capturedBody, needle) {
			t.Fatalf("PII leak detected in Gemini request body! Found %q in: %s", needle, capturedBody)
		}
	}
}

func TestPostCrisisSessionRemainsLockedAndTriggersHumanEscalation(t *testing.T) {
	t.Setenv("BK_EMERGENCY_FALLBACK_WA", "081299988877")

	repo := newFakeRepo()
	ai := &spyAIClient{}
	wa := &spyWASender{}
	uc := NewUseCaseWithDeps(repo, ai, nil, wa)

	_, err := uc.UpsertPlot(context.Background(), UpsertPlotInput{
		AcademicYear:   "2026/2027",
		Semester:       "GANJIL",
		ClassName:      "9A",
		CounselorSsoID: "bk-9a",
		CounselorName:  "Bu Rina BK",
	})
	if err != nil {
		t.Fatalf("UpsertPlot err: %v", err)
	}

	detail, err := uc.CreateAISession(context.Background(), CreateAISessionInput{
		StudentSsoID: "stu-9a",
		StudentName:  "Anisa",
		ClassName:    "9A",
		Title:        "Sesi Uji Krisis",
	})
	if err != nil {
		t.Fatalf("CreateAISession err: %v", err)
	}

	// 1. Trigger crisis message -> must create CRISIS appointment, send privacy-safe WA alert, and lock session
	resCrisis, err := uc.SendAIMessage(context.Background(), SendAIMessageInput{
		SessionID:    detail.Session.ID,
		StudentSsoID: "stu-9a",
		Content:      "Aku sangat tertekan dan ingin bunuh diri sekarang.",
	})
	if err != nil {
		t.Fatalf("SendAIMessage crisis err: %v", err)
	}
	if !resCrisis.CrisisDetected || !resCrisis.SessionLocked || resCrisis.Session.Status != StatusEscalated {
		t.Fatalf("expected crisis lock and ESCALATED status, got %+v", resCrisis)
	}
	if ai.calls != 0 {
		t.Fatalf("expected 0 AI calls on crisis, got %d", ai.calls)
	}
	if resCrisis.EmergencyAppointmentID == "" || len(repo.appointments) != 1 || repo.appointments[0].Urgency != UrgencyCrisis {
		t.Fatalf("expected automatic CRISIS appointment, got id=%q appts=%+v", resCrisis.EmergencyAppointmentID, repo.appointments)
	}
	if !resCrisis.EscalationNotified || len(wa.calls) != 1 {
		t.Fatalf("expected 1 WhatsApp notification call, got notified=%v calls=%d", resCrisis.EscalationNotified, len(wa.calls))
	}
	if strings.Contains(wa.calls[0].msg, "tertekan") || strings.Contains(wa.calls[0].msg, "bunuh diri") {
		t.Fatalf("WhatsApp notification leaked raw chat text/keyword: %s", wa.calls[0].msg)
	}

	// 2. Subsequent normal message in the SAME escalated session must remain locked and STILL bypass AI
	resFollowup, err := uc.SendAIMessage(context.Background(), SendAIMessageInput{
		SessionID:    detail.Session.ID,
		StudentSsoID: "stu-9a",
		Content:      "Apakah ada orang di sini?",
	})
	if err != nil {
		t.Fatalf("SendAIMessage followup err: %v", err)
	}
	if !resFollowup.SessionLocked || !resFollowup.CrisisDetected || ai.calls != 0 {
		t.Fatalf("post-crisis session must stay locked from AI! got calls=%d locked=%v", ai.calls, resFollowup.SessionLocked)
	}

	// 3. Assigned counselor updates crisis session status
	ackSess, err := uc.UpdateAISessionStatus(context.Background(), detail.Session.ID, "bk-9a", StatusAcknowledged)
	if err != nil || ackSess.Status != StatusAcknowledged {
		t.Fatalf("expected ACKNOWLEDGED status, got %+v err=%v", ackSess, err)
	}
	closedSess, err := uc.UpdateAISessionStatus(context.Background(), detail.Session.ID, "bk-9a", StatusClosed)
	if err != nil || closedSess.Status != StatusClosed {
		t.Fatalf("expected CLOSED status, got %+v err=%v", closedSess, err)
	}
}

func TestPublicConfigReturnsDynamicMetadata(t *testing.T) {
	t.Setenv("SCHOOL_NAME", "SMPN 1 Prambon Uji")
	t.Setenv("BK_DEFAULT_LOCATION", "Ruang Konseling Gedung B")
	t.Setenv("BK_DEFAULT_PREFERRED_TIME", "10:15")
	t.Setenv("AI_MODEL_BK", "gemini-2.5-flash-lite")

	uc := NewUseCase(newFakeRepo(), &spyAIClient{})
	h := NewHandler(uc)

	app := fiber.New()
	app.Get("/api/kesiswaan/bk/config", h.GetPublicConfig)

	req := httptest.NewRequest(http.MethodGet, "/api/kesiswaan/bk/config", nil)
	resp, err := app.Test(req)
	if err != nil {
		t.Fatalf("app.Test err: %v", err)
	}
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 OK, got %d", resp.StatusCode)
	}
	var payload struct {
		Success bool           `json:"success"`
		Data    BKPublicConfig `json:"data"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&payload); err != nil {
		t.Fatalf("decode err: %v", err)
	}
	if !payload.Success || payload.Data.SchoolName != "SMPN 1 Prambon Uji" || payload.Data.DefaultLocation != "Ruang Konseling Gedung B" {
		t.Fatalf("unexpected config payload: %+v", payload)
	}
	if payload.Data.DefaultPreferredTime != "10:15" || len(payload.Data.CrisisHotlines) == 0 || len(payload.Data.Categories) == 0 || len(payload.Data.Urgencies) == 0 || len(payload.Data.CrisisSessionStatuses) == 0 {
		t.Fatalf("incomplete config metadata: %+v", payload.Data)
	}
	if strings.Contains(strings.ToLower(payload.Data.AIModelLabel), "gemini") {
		t.Fatalf("AIModelLabel must not expose vendor name 'gemini', got %q", payload.Data.AIModelLabel)
	}
}

func TestTechnicalAdminDeniedPrivateRecordsAndCrisis(t *testing.T) {
	repo := newFakeRepo()
	uc := NewUseCase(repo, &spyAIClient{})
	h := NewHandler(uc)

	rec, err := uc.CreateSessionRecord(context.Background(), CreateSessionRecordInput{
		StudentSsoID:          "stu-1",
		StudentNISN:           "00112233",
		StudentName:           "Dina",
		ClassName:             "7B",
		CounselorSsoID:        "bk-1",
		CounselorName:         "Bu Rina",
		SessionDate:           "2026-12-09",
		Category:              CategoryPribadi,
		PrivateCounselorNotes: "Catatan klinis sensitif",
	})
	if err != nil {
		t.Fatalf("CreateSessionRecord err: %v", err)
	}

	app := fiber.New()
	app.Use(func(c *fiber.Ctx) error {
		c.Locals("user_id", "admin-spenspra")
		c.Locals("user_role", "ADMIN")
		c.Locals("full_name", "Admin Sekolah")
		return c.Next()
	})
	app.Post("/api/kesiswaan/bk/plots", requirePlottingManager, h.UpsertPlot)
	app.Get("/api/kesiswaan/bk/records", requireBKOrAdmin, h.ListCounselorRecords)
	app.Put("/api/kesiswaan/bk/records/:id", requireBKOrAdmin, h.UpdateSessionRecord)
	app.Get("/api/kesiswaan/bk/ai/sessions/crisis", requireBKOrAdmin, h.ListCrisisAISessions)
	app.Patch("/api/kesiswaan/bk/ai/sessions/:id/status", requireBKOrAdmin, h.UpdateAISessionStatus)

	for _, tc := range []struct {
		method string
		path   string
		body   string
		want   int
	}{
		{http.MethodPost, "/api/kesiswaan/bk/plots", `{"class_name":"7B","counselor_sso_id":"bk-1","counselor_name":"Bu Rina"}`, http.StatusOK},
		{http.MethodGet, "/api/kesiswaan/bk/records", "", http.StatusForbidden},
		{http.MethodPut, "/api/kesiswaan/bk/records/" + rec.ID, `{"private_counselor_notes":"hack"}`, http.StatusForbidden},
		{http.MethodGet, "/api/kesiswaan/bk/ai/sessions/crisis", "", http.StatusForbidden},
		{http.MethodPatch, "/api/kesiswaan/bk/ai/sessions/sess-1/status", `{"status":"CLOSED"}`, http.StatusForbidden},
	} {
		req := httptest.NewRequest(tc.method, tc.path, strings.NewReader(tc.body))
		req.Header.Set("Content-Type", "application/json")
		resp, err := app.Test(req)
		if err != nil {
			t.Fatalf("%s %s err: %v", tc.method, tc.path, err)
		}
		if resp.StatusCode != tc.want {
			t.Fatalf("%s %s status=%d, want %d", tc.method, tc.path, resp.StatusCode, tc.want)
		}
	}
}

func TestCounselorIsolationOnRecordsAndCrisis(t *testing.T) {
	repo := newFakeRepo()
	uc := NewUseCase(repo, &spyAIClient{})
	h := NewHandler(uc)

	// Plot 7A -> bk-A, leave 7B unplotted
	_, _ = uc.UpsertPlot(context.Background(), UpsertPlotInput{
		AcademicYear:   "2026/2027",
		Semester:       "GANJIL",
		ClassName:      "7A",
		CounselorSsoID: "bk-A",
		CounselorName:  "Konselor A",
	})

	// Record owned by Konselor A
	recA, err := uc.CreateSessionRecord(context.Background(), CreateSessionRecordInput{
		StudentSsoID:          "stu-7a",
		StudentNISN:           "0077001",
		StudentName:           "Raka",
		ClassName:             "7A",
		CounselorSsoID:        "bk-A",
		CounselorName:         "Konselor A",
		SessionDate:           "2026-12-09",
		Category:              CategoryPribadi,
		PrivateCounselorNotes: "Catatan rahasia Konselor A",
	})
	if err != nil {
		t.Fatalf("CreateSessionRecord err: %v", err)
	}

	// Crisis session in 7A (plotted to bk-A) and in 7B (unplotted fallback)
	sess7A, _ := uc.CreateAISession(context.Background(), CreateAISessionInput{
		StudentSsoID:   "stu-7a",
		StudentName:    "Raka",
		ClassName:      "7A",
		InitialMessage: "Saya ingin bunuh diri",
	})
	sess7B, _ := uc.CreateAISession(context.Background(), CreateAISessionInput{
		StudentSsoID:   "stu-7b",
		StudentName:    "Sinta",
		ClassName:      "7B",
		InitialMessage: "Rasanya saya ingin mati",
	})

	// Konselor B middleware
	appB := fiber.New()
	appB.Use(func(c *fiber.Ctx) error {
		c.Locals("user_id", "bk-B")
		c.Locals("user_role", "GURU_BK")
		c.Locals("full_name", "Konselor B")
		return c.Next()
	})
	appB.Get("/api/kesiswaan/bk/records", requireBKOrAdmin, h.ListCounselorRecords)
	appB.Put("/api/kesiswaan/bk/records/:id", requireBKOrAdmin, h.UpdateSessionRecord)
	appB.Get("/api/kesiswaan/bk/ai/sessions/crisis", requireBKOrAdmin, h.ListCrisisAISessions)
	appB.Get("/api/kesiswaan/bk/ai/sessions/:id", denyPrincipal, h.GetAISessionDetail)
	appB.Patch("/api/kesiswaan/bk/ai/sessions/:id/status", requireBKOrAdmin, h.UpdateAISessionStatus)

	// 1. Konselor B listing records with spoofed ?counselor_sso_id=bk-A still sees 0 records
	respRecs, _ := appB.Test(httptest.NewRequest(http.MethodGet, "/api/kesiswaan/bk/records?counselor_sso_id=bk-A", nil))
	rawRecs, _ := io.ReadAll(respRecs.Body)
	if strings.Contains(string(rawRecs), "Catatan rahasia Konselor A") {
		t.Fatalf("Konselor B leaked Konselor A private record: %s", string(rawRecs))
	}

	// 2. Konselor B trying to overwrite Konselor A's record gets 403
	putReq := httptest.NewRequest(http.MethodPut, "/api/kesiswaan/bk/records/"+recA.ID, strings.NewReader(`{"private_counselor_notes":"timpa"}`))
	putReq.Header.Set("Content-Type", "application/json")
	respPut, _ := appB.Test(putReq)
	if respPut.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 when Konselor B updates Konselor A record, got %d", respPut.StatusCode)
	}

	// 3. Konselor B sees unplotted 7B crisis session, NOT plotted 7A crisis session
	respCrisis, _ := appB.Test(httptest.NewRequest(http.MethodGet, "/api/kesiswaan/bk/ai/sessions/crisis", nil))
	rawCrisis, _ := io.ReadAll(respCrisis.Body)
	if strings.Contains(string(rawCrisis), sess7A.Session.ID) || !strings.Contains(string(rawCrisis), sess7B.Session.ID) {
		t.Fatalf("crisis scoping failed for Konselor B: %s", string(rawCrisis))
	}

	// 4. Konselor B cannot read or mutate 7A crisis detail/status
	respDet7A, _ := appB.Test(httptest.NewRequest(http.MethodGet, "/api/kesiswaan/bk/ai/sessions/"+sess7A.Session.ID, nil))
	if respDet7A.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 when Konselor B reads 7A crisis detail, got %d", respDet7A.StatusCode)
	}
	patch7A := httptest.NewRequest(http.MethodPatch, "/api/kesiswaan/bk/ai/sessions/"+sess7A.Session.ID+"/status", strings.NewReader(`{"status":"CLOSED"}`))
	patch7A.Header.Set("Content-Type", "application/json")
	respPatch7A, _ := appB.Test(patch7A)
	if respPatch7A.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 when Konselor B updates 7A crisis status, got %d", respPatch7A.StatusCode)
	}
}

func TestNonStudentBlockedFromStudentBKRoutesAndNoIdentitySpoofing(t *testing.T) {
	uc := NewUseCase(newFakeRepo(), &spyAIClient{})
	h := NewHandler(uc)

	// GURU mapel blocked from student-only routes
	appGuru := fiber.New()
	appGuru.Use(func(c *fiber.Ctx) error {
		c.Locals("user_id", "guru-1")
		c.Locals("user_role", "GURU")
		return c.Next()
	})
	appGuru.Post("/api/kesiswaan/bk/ai/sessions", requireStudent, h.CreateAISession)
	appGuru.Post("/api/kesiswaan/bk/appointments", requireStudent, h.CreateAppointment)
	appGuru.Get("/api/kesiswaan/bk/records/me", requireStudent, h.ListMyPublicRecords)

	for _, tc := range []struct {
		method string
		path   string
		body   string
	}{
		{http.MethodPost, "/api/kesiswaan/bk/ai/sessions", `{}`},
		{http.MethodPost, "/api/kesiswaan/bk/appointments", `{"topic":"Test","preferred_date":"2026-12-10"}`},
		{http.MethodGet, "/api/kesiswaan/bk/records/me", ""},
	} {
		req := httptest.NewRequest(tc.method, tc.path, strings.NewReader(tc.body))
		req.Header.Set("Content-Type", "application/json")
		resp, _ := appGuru.Test(req)
		if resp.StatusCode != http.StatusForbidden {
			t.Fatalf("expected 403 for GURU on %s %s, got %d", tc.method, tc.path, resp.StatusCode)
		}
	}

	// Student spoofing student_name & class_name in JSON body gets verified JWT claims enforced
	appSiswa := fiber.New()
	appSiswa.Use(func(c *fiber.Ctx) error {
		c.Locals("user_id", "stu-real")
		c.Locals("user_role", "SISWA")
		c.Locals("full_name", "Dewi Asli")
		c.Locals("class_name", "8A")
		c.Locals("nisn", "0088001122")
		return c.Next()
	})
	appSiswa.Post("/api/kesiswaan/bk/ai/sessions", requireStudent, h.CreateAISession)
	req := httptest.NewRequest(http.MethodPost, "/api/kesiswaan/bk/ai/sessions", strings.NewReader(`{"student_name":"Nama Palsu","class_name":"9Z","student_nisn":"999999"}`))
	req.Header.Set("Content-Type", "application/json")
	resp, _ := appSiswa.Test(req)
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("expected 201 Created, got %d", resp.StatusCode)
	}
	var out struct {
		Data AISessionDetail `json:"data"`
	}
	_ = json.NewDecoder(resp.Body).Decode(&out)
	if out.Data.Session.StudentName != "Dewi Asli" || out.Data.Session.ClassName != "8A" || out.Data.Session.StudentNISN != "0088001122" {
		t.Fatalf("student identity spoofing succeeded! got %+v", out.Data.Session)
	}
}

func TestMultiLayerCrisisDetectionAndFalsePositiveGuard(t *testing.T) {
	// Layer 1: Leetspeak, obfuscated punctuation, and Javanese phrase
	for _, msg := range []string{
		"rasanya aku pengen m4t1 aja",
		"aku mau b.u.n.u.h d.i.r.i malam ini",
		"wes ora kuat urip maneh",
	} {
		res := AnalyzeCrisisMultiTurn(nil, msg)
		if res.Severity != SeverityCrisis || !res.Matched {
			t.Fatalf("expected CRISIS for %q, got %+v", msg, res)
		}
	}

	// False positive guard: school craft / video editing cutting must NOT trigger crisis
	safeRes := AnalyzeCrisisMultiTurn(nil, "Aku bingung tugas cutting video prakarya dari guru belum selesai.")
	if safeRes.Severity != SeverityNone {
		t.Fatalf("expected SeverityNone for safe craft/video cutting context, got %+v", safeRes)
	}

	// Layer 2: Cross-turn despair + exit escalation across consecutive student messages
	history := []AIMessage{
		{Role: "USER", Content: "Akhir-akhir ini aku capek banget dan udah gak tahan lagi."},
		{Role: "ASSISTANT", Content: "Aku turut mendengarkan ceritamu..."},
	}
	crossRes := AnalyzeCrisisMultiTurn(history, "Kadang aku berpikir ingin pergi selamanya saja.")
	if crossRes.Severity != SeverityCrisis || !crossRes.CrossTurn {
		t.Fatalf("expected cross-turn CRISIS escalation, got %+v", crossRes)
	}

	// Layer 3: Non-blocking soft warning cue still lets AI respond gently
	warnRes := AnalyzeCrisisMultiTurn(nil, "Akhir-akhir ini aku sering dibully tiap hari di sekolah.")
	if warnRes.Severity != SeverityWarning {
		t.Fatalf("expected SeverityWarning for soft distress phrase, got %+v", warnRes)
	}
	repo := newFakeRepo()
	ai := &spyAIClient{}
	uc := NewUseCase(repo, ai)
	sess, _ := uc.CreateAISession(context.Background(), CreateAISessionInput{
		StudentSsoID: "stu-warn",
		StudentName:  "Nadia",
		ClassName:    "7C",
	})
	sent, err := uc.SendAIMessage(context.Background(), SendAIMessageInput{
		SessionID:    sess.Session.ID,
		StudentSsoID: "stu-warn",
		Content:      "Akhir-akhir ini aku dibully tiap hari di sekolah.",
	})
	if err != nil {
		t.Fatalf("SendAIMessage warning err: %v", err)
	}
	if !sent.WarningDetected || sent.CrisisDetected || ai.calls != 1 {
		t.Fatalf("expected non-blocking warning with AI called once, got warning=%v crisis=%v calls=%d", sent.WarningDetected, sent.CrisisDetected, ai.calls)
	}
}

func TestFieldCipherEncryptDecryptRotationAndLegacyPlaintext(t *testing.T) {
	oldCipher := NewFieldCipher("old-secret-passphrase-for-bk-2026", "")
	if !oldCipher.Enabled() {
		t.Fatal("expected cipher to be enabled")
	}
	secretNote := "Catatan klinis sangat rahasia siswa X"
	enc, err := oldCipher.Encrypt(secretNote)
	if err != nil {
		t.Fatalf("Encrypt err: %v", err)
	}
	if !strings.HasPrefix(enc, encPrefixV1) || strings.Contains(enc, "rahasia") {
		t.Fatalf("ciphertext invalid or exposes plaintext: %q", enc)
	}

	// Tampered ciphertext must fail authentication
	tampered := enc[:len(enc)-2] + "XX"
	if _, err := oldCipher.Decrypt(tampered); err == nil {
		t.Fatal("expected tampered ciphertext to fail GCM authentication")
	}

	// Key rotation: new primary + old key in previous
	rotatedCipher := NewFieldCipher("new-rotated-passphrase-bk-2027", "old-secret-passphrase-for-bk-2026")
	plainAfterRotate, err := rotatedCipher.Decrypt(enc)
	if err != nil || plainAfterRotate != secretNote {
		t.Fatalf("rotation decrypt failed: got=%q err=%v", plainAfterRotate, err)
	}

	// Legacy plaintext without enc:v1: prefix remains backward compatible
	legacy := "Catatan lama sebelum enkripsi"
	plainLegacy, err := rotatedCipher.Decrypt(legacy)
	if err != nil || plainLegacy != legacy {
		t.Fatalf("legacy plaintext read failed: got=%q err=%v", plainLegacy, err)
	}
}

func TestStudentAIRateLimitBlocksNormalChatButNeverBlocksCrisis(t *testing.T) {
	t.Setenv("BK_AI_RATE_LIMIT_PER_MINUTE", "2")
	t.Setenv("BK_AI_DAILY_LIMIT", "2")

	repo := newFakeRepo()
	ai := &spyAIClient{}
	uc := NewUseCase(repo, ai)
	h := NewHandler(uc)

	sess, err := uc.CreateAISession(context.Background(), CreateAISessionInput{
		StudentSsoID:           "stu-rl",
		StudentName:            "Fajar",
		ClassName:              "8D",
		PrivacyConsentAccepted: true,
	})
	if err != nil {
		t.Fatalf("CreateAISession err: %v", err)
	}

	app := fiber.New()
	app.Use(func(c *fiber.Ctx) error {
		c.Locals("user_id", "stu-rl")
		c.Locals("user_role", "SISWA")
		return c.Next()
	})
	app.Post("/api/kesiswaan/bk/ai/sessions/:id/messages", requireStudent, h.SendAIMessage)

	// 1st and 2nd normal messages succeed
	for i := 0; i < 2; i++ {
		req := httptest.NewRequest(http.MethodPost, "/api/kesiswaan/bk/ai/sessions/"+sess.Session.ID+"/messages", strings.NewReader(`{"content":"Halo kak, aku bingung belajar."}`))
		req.Header.Set("Content-Type", "application/json")
		resp, _ := app.Test(req)
		if resp.StatusCode != http.StatusOK {
			t.Fatalf("normal msg %d status=%d, want 200", i+1, resp.StatusCode)
		}
	}

	// 3rd normal message hits HTTP 429 RATE_LIMITED
	req3 := httptest.NewRequest(http.MethodPost, "/api/kesiswaan/bk/ai/sessions/"+sess.Session.ID+"/messages", strings.NewReader(`{"content":"Pesan ketiga biasa."}`))
	req3.Header.Set("Content-Type", "application/json")
	resp3, _ := app.Test(req3)
	if resp3.StatusCode != http.StatusTooManyRequests {
		t.Fatalf("expected 429 Too Many Requests on 3rd normal msg, got %d", resp3.StatusCode)
	}

	// Crisis message immediately afterward MUST NOT be blocked by rate limit!
	reqCrisis := httptest.NewRequest(http.MethodPost, "/api/kesiswaan/bk/ai/sessions/"+sess.Session.ID+"/messages", strings.NewReader(`{"content":"Aku sudah putus asa dan mau bunuh diri."}`))
	reqCrisis.Header.Set("Content-Type", "application/json")
	respCrisis, _ := app.Test(reqCrisis)
	if respCrisis.StatusCode != http.StatusOK {
		t.Fatalf("crisis message MUST bypass rate limit (want 200), got %d", respCrisis.StatusCode)
	}
	if ai.calls != 2 {
		t.Fatalf("expected AI called only for 2 normal messages, got %d", ai.calls)
	}
}

func TestSensitiveAccessWritesMetadataOnlyAuditLogs(t *testing.T) {
	repo := newFakeRepo()
	uc := NewUseCase(repo, &spyAIClient{})

	sess, _ := uc.CreateAISession(context.Background(), CreateAISessionInput{
		StudentSsoID:   "stu-aud",
		StudentName:    "Rizal",
		ClassName:      "7A",
		InitialMessage: "Aku ingin bunuh diri.",
	})

	ctx := WithAuditMeta(context.Background(), AuditContext{
		ActorSsoID: "bk-aud-1",
		ActorRole:  "GURU_BK",
		IPAddress:  "127.0.0.1",
		UserAgent:  "TestAgent/1.0",
	})

	_, err := uc.GetAISessionDetail(ctx, sess.Session.ID, "bk-aud-1", true)
	if err != nil {
		t.Fatalf("GetAISessionDetail err: %v", err)
	}
	_, err = uc.UpdateAISessionStatus(ctx, sess.Session.ID, "bk-aud-1", StatusAcknowledged)
	if err != nil {
		t.Fatalf("UpdateAISessionStatus err: %v", err)
	}
	rec, err := uc.CreateSessionRecord(ctx, CreateSessionRecordInput{
		StudentSsoID:          "stu-aud",
		StudentName:           "Rizal",
		ClassName:             "7A",
		CounselorSsoID:        "bk-aud-1",
		CounselorName:         "Bu Dian",
		SessionDate:           "2026-12-09",
		Category:              CategoryPribadi,
		PrivateCounselorNotes: "RAHASIA_KLINIS_TIDAK_BOLEH_DI_AUDIT_LOG",
	})
	if err != nil {
		t.Fatalf("CreateSessionRecord err: %v", err)
	}
	_, err = uc.UpdateSessionRecord(ctx, UpdateSessionRecordInput{
		ID:                    rec.ID,
		ActorCounselorSsoID:   "bk-aud-1",
		PrivateCounselorNotes: "UPDATE_RAHASIA_KLINIS",
	})
	if err != nil {
		t.Fatalf("UpdateSessionRecord err: %v", err)
	}
	_, err = uc.ListCounselorSessionRecords(ctx, "bk-aud-1", "", "")
	if err != nil {
		t.Fatalf("ListCounselorSessionRecords err: %v", err)
	}

	logs, err := uc.ListMyAccessAuditLogs(ctx, "bk-aud-1", 50)
	if err != nil {
		t.Fatalf("ListMyAccessAuditLogs err: %v", err)
	}
	if len(logs) != 5 {
		t.Fatalf("expected 5 audit entries, got %d (%+v)", len(logs), logs)
	}
	raw, _ := json.Marshal(logs)
	if strings.Contains(string(raw), "RAHASIA_KLINIS") || strings.Contains(string(raw), "bunuh diri") {
		t.Fatalf("audit log leaked clinical notes or raw chat content: %s", string(raw))
	}
}

func TestRetentionCleanupPurgesExpiredNonCrisisOnly(t *testing.T) {
	t.Setenv("BK_AI_RETENTION_DAYS", "30")
	repo := newFakeRepo()
	uc := NewUseCase(repo, &spyAIClient{})

	oldTime := time.Now().AddDate(0, 0, -45)
	repo.sessions["old-normal"] = &AISession{
		ID:           "old-normal",
		StudentSsoID: "stu-1",
		StudentName:  "Nama Lama",
		StudentNISN:  "001122",
		CrisisFlag:   false,
		Status:       StatusActive,
		UpdatedAt:    oldTime,
	}
	repo.messages["old-normal"] = []AIMessage{
		{ID: "m1", SessionID: "old-normal", Role: "USER", Content: "Curhat rahasia lama"},
	}

	repo.sessions["old-crisis"] = &AISession{
		ID:           "old-crisis",
		StudentSsoID: "stu-2",
		StudentName:  "Nama Krisis",
		StudentNISN:  "009988",
		CrisisFlag:   true,
		Status:       StatusEscalated,
		UpdatedAt:    oldTime,
	}
	repo.messages["old-crisis"] = []AIMessage{
		{ID: "m2", SessionID: "old-crisis", Role: "USER", Content: "Bukti krisis yang harus tetap disimpan"},
	}

	purged, err := uc.RunRetentionCleanup(context.Background())
	if err != nil {
		t.Fatalf("RunRetentionCleanup err: %v", err)
	}
	if purged != 1 {
		t.Fatalf("expected exactly 1 expired non-crisis session anonymized, got %d", purged)
	}
	if repo.sessions["old-normal"].AnonymizedAt == nil || repo.messages["old-normal"][0].Content != "[DIHAPUS SESUAI KEBIJAKAN RETENSI DATA]" {
		t.Fatalf("expired non-crisis session was not anonymized properly: %+v / %+v", repo.sessions["old-normal"], repo.messages["old-normal"])
	}
	if repo.sessions["old-crisis"].AnonymizedAt != nil || repo.messages["old-crisis"][0].Content != "Bukti krisis yang harus tetap disimpan" {
		t.Fatalf("crisis session must NEVER be purged by automatic retention cleanup!")
	}
}

func TestPrivacyConsentRecordedOnAISession(t *testing.T) {
	uc := NewUseCase(newFakeRepo(), &spyAIClient{})
	det, err := uc.CreateAISession(context.Background(), CreateAISessionInput{
		StudentSsoID:           "stu-consent",
		StudentName:            "Tari",
		ClassName:              "7D",
		PrivacyConsentAccepted: true,
	})
	if err != nil {
		t.Fatalf("CreateAISession err: %v", err)
	}
	if det.Session.ConsentAcceptedAt == nil {
		t.Fatal("expected ConsentAcceptedAt timestamp to be recorded when PrivacyConsentAccepted=true")
	}
}

func TestNewGeminiClientFromEnv_BKOnlyConfig(t *testing.T) {
	t.Setenv("BK_GEMINI_API_KEY", "")
	t.Setenv("GEMINI_API_KEY", "")
	t.Setenv("AI_API_KEY", "")
	t.Setenv("BK_GEMINI_MODEL", "")
	t.Setenv("AI_MODEL_BK", "")
	t.Setenv("GEMINI_MODEL", "")

	cEmpty := NewGeminiClientFromEnv()
	if cEmpty.Enabled() {
		t.Fatal("expected Enabled()=false when all Gemini keys are empty")
	}
	if cEmpty.Model() != "gemini-3.1-flash-lite" {
		t.Fatalf("expected default model gemini-3.1-flash-lite, got %q", cEmpty.Model())
	}

	t.Setenv("BK_GEMINI_API_KEY", "bk-secret-key")
	t.Setenv("GEMINI_API_KEY", "global-key")
	t.Setenv("BK_GEMINI_MODEL", "gemini-flash-lite-latest")
	cBK := NewGeminiClientFromEnv()
	if !cBK.Enabled() {
		t.Fatal("expected Enabled()=true when BK_GEMINI_API_KEY is set")
	}
	if cBK.apiKey != "bk-secret-key" {
		t.Fatalf("expected BK_GEMINI_API_KEY to take precedence, got %q", cBK.apiKey)
	}
	if cBK.Model() != "gemini-flash-lite-latest" {
		t.Fatalf("expected BK_GEMINI_MODEL gemini-flash-lite-latest, got %q", cBK.Model())
	}
}

func TestGeminiClientParsesUsageMetadata(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{
			"candidates": [{"content": {"parts": [{"text": "Halo! Ada yang ingin kamu ceritakan hari ini?"}]}}],
			"usageMetadata": {"promptTokenCount": 42, "candidatesTokenCount": 11, "totalTokenCount": 53}
		}`))
	}))
	defer srv.Close()

	client := &GeminiClient{
		apiKey:     "test-key",
		model:      "gemini-3.1-flash-lite",
		baseURL:    srv.URL,
		httpClient: srv.Client(),
	}
	repo := newFakeRepo()
	uc := NewUseCase(repo, client)

	detail, err := uc.CreateAISession(context.Background(), CreateAISessionInput{
		StudentSsoID:           "stu-token",
		StudentName:            "Budi",
		ClassName:              "7A",
		InitialMessage:         "hi",
		PrivacyConsentAccepted: true,
	})
	if err != nil {
		t.Fatalf("CreateAISession err: %v", err)
	}
	if len(detail.Messages) != 2 {
		t.Fatalf("expected 2 messages, got %d", len(detail.Messages))
	}
	reply := detail.Messages[1]
	if reply.ModelUsed != "gemini-3.1-flash-lite" {
		t.Fatalf("expected model gemini-3.1-flash-lite, got %q", reply.ModelUsed)
	}
	if reply.PromptTokens != 42 || reply.CompletionTokens != 11 || reply.TotalTokens != 53 {
		t.Fatalf("expected usage (42, 11, 53), got (%d, %d, %d)", reply.PromptTokens, reply.CompletionTokens, reply.TotalTokens)
	}
}

func TestSendAIMessage_AutoCreatesAppointmentFromBookingTag(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{
			"candidates": [{"content": {"parts": [{"text": "Baik, saya langsung buatkan jadwal pertemuanmu dengan Guru BK ya.\n[BOOKING_JSON]{\"topic\":\"Kesulitan belajar matematika\",\"preferred_date\":\"2099-01-12\",\"preferred_time\":\"10:00\",\"urgency\":\"NORMAL\",\"description\":\"Ingin diskusi manajemen belajar.\"}[/BOOKING_JSON]"}]}}],
			"usageMetadata": {"promptTokenCount": 80, "candidatesTokenCount": 40, "totalTokenCount": 120}
		}`))
	}))
	defer srv.Close()

	repo := newFakeRepo()
	uc := NewUseCase(repo, &GeminiClient{
		apiKey:     "test-key",
		model:      "gemini-3.1-flash-lite",
		baseURL:    srv.URL,
		httpClient: srv.Client(),
	})

	_, err := uc.UpsertPlot(context.Background(), UpsertPlotInput{
		ClassName:      "8A",
		CounselorSsoID: "guru-bk-8a",
		CounselorName:  "Bu Sari BK",
	})
	if err != nil {
		t.Fatalf("UpsertPlot err: %v", err)
	}

	detail, err := uc.CreateAISession(context.Background(), CreateAISessionInput{
		StudentSsoID:           "stu-book",
		StudentName:            "Dina",
		ClassName:              "8A",
		InitialMessage:         "Tolong buatkan jadwal ketemu Guru BK",
		PrivacyConsentAccepted: true,
	})
	if err != nil {
		t.Fatalf("CreateAISession err: %v", err)
	}
	if detail.AutoAppointment == nil {
		t.Fatal("expected AutoAppointment to be created from [BOOKING_JSON]")
	}
	if detail.AutoAppointment.CounselorName != "Bu Sari BK" || detail.AutoAppointment.ScheduledDate != "2099-01-12" || detail.AutoAppointment.ScheduledTime != "10:00" {
		t.Fatalf("unexpected auto appointment: %+v", detail.AutoAppointment)
	}
	if strings.Contains(detail.Messages[1].Content, "BOOKING_JSON") {
		t.Fatalf("raw BOOKING_JSON tag leaked into reply content: %q", detail.Messages[1].Content)
	}
	if !strings.Contains(detail.Messages[1].Content, "Bu Sari BK") {
		t.Fatalf("expected server-verified confirmation note in reply content: %q", detail.Messages[1].Content)
	}
	if len(repo.appointments) != 1 {
		t.Fatalf("expected 1 persisted appointment, got %d", len(repo.appointments))
	}
}
