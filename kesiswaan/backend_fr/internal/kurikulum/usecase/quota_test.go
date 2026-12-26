package usecase

import (
	"context"
	"errors"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
)

type stubQuotaRepo struct {
	mu        sync.Mutex
	logs      []domain.AIUsageLog
	overrides []domain.AIQuotaOverride
}

func (r *stubQuotaRepo) resolveLimitsLocked(guruID string, defaultMonthly, defaultDaily int, now time.Time) (int, int, *domain.AIQuotaOverride) {
	for i := len(r.overrides) - 1; i >= 0; i-- {
		ov := r.overrides[i]
		if ov.GuruID != nil && *ov.GuruID == guruID && (ov.ExpiresAt == nil || ov.ExpiresAt.After(now)) {
			cp := ov
			return ov.MonthlyPoints, ov.DailyPoints, &cp
		}
	}
	for i := len(r.overrides) - 1; i >= 0; i-- {
		ov := r.overrides[i]
		if ov.GuruID == nil && (ov.ExpiresAt == nil || ov.ExpiresAt.After(now)) {
			cp := ov
			return ov.MonthlyPoints, ov.DailyPoints, &cp
		}
	}
	return defaultMonthly, defaultDaily, nil
}

func (r *stubQuotaRepo) sumSinceLocked(guruID string, since, staleCutoff time.Time) int {
	total := 0
	for _, l := range r.logs {
		if l.GuruID != guruID || l.CreatedAt.Before(since) {
			continue
		}
		if l.Status == domain.AIUsageStatusOK || (l.Status == domain.AIUsageStatusReserved && l.CreatedAt.After(staleCutoff)) {
			total += l.Poin
		}
	}
	return total
}

func (r *stubQuotaRepo) ReserveAIQuota(
	_ context.Context,
	entry *domain.AIUsageLog,
	defaultMonthly, defaultDaily int,
	monthStart, dayStart, monthReset, dayReset time.Time,
) (int, int, int, int, *domain.AIQuotaOverride, error) {
	r.mu.Lock()
	defer r.mu.Unlock()

	now := time.Now()
	staleCutoff := now.Add(-2 * time.Minute)
	effMonthly, effDaily, activeOv := r.resolveLimitsLocked(entry.GuruID, defaultMonthly, defaultDaily, now)
	usedMonthly := r.sumSinceLocked(entry.GuruID, monthStart, staleCutoff)
	usedDaily := r.sumSinceLocked(entry.GuruID, dayStart, staleCutoff)

	remDaily := remainingInt(effDaily, usedDaily)
	remMonthly := remainingInt(effMonthly, usedMonthly)

	if entry.Poin > 0 {
		if usedMonthly+entry.Poin > effMonthly {
			return effMonthly, effDaily, usedMonthly, usedDaily, activeOv, &domain.AIQuotaExceededError{
				Code:             "AI_QUOTA_EXCEEDED",
				Scope:            "monthly",
				Message:          domain.FormatQuotaExceededMessage("monthly", entry.Poin, remDaily, remMonthly, monthReset),
				RequiredPoints:   entry.Poin,
				RemainingDaily:   remDaily,
				RemainingMonthly: remMonthly,
				ResetAt:          monthReset,
			}
		}
		if usedDaily+entry.Poin > effDaily {
			return effMonthly, effDaily, usedMonthly, usedDaily, activeOv, &domain.AIQuotaExceededError{
				Code:             "AI_QUOTA_EXCEEDED",
				Scope:            "daily",
				Message:          domain.FormatQuotaExceededMessage("daily", entry.Poin, remDaily, remMonthly, dayReset),
				RequiredPoints:   entry.Poin,
				RemainingDaily:   remDaily,
				RemainingMonthly: remMonthly,
				ResetAt:          dayReset,
			}
		}
	}

	cp := *entry
	if cp.CreatedAt.IsZero() {
		cp.CreatedAt = now
	}
	if cp.Poin == 0 {
		cp.Status = domain.AIUsageStatusOK
	} else {
		cp.Status = domain.AIUsageStatusReserved
	}
	r.logs = append(r.logs, cp)
	return effMonthly, effDaily, usedMonthly + cp.Poin, usedDaily + cp.Poin, activeOv, nil
}

func (r *stubQuotaRepo) FinalizeAIUsage(_ context.Context, id, status, model string, tokenIn, tokenOut, finalPoints int) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	if status != domain.AIUsageStatusOK {
		finalPoints = 0
	}
	for i := range r.logs {
		if r.logs[i].ID == id {
			r.logs[i].Status = status
			r.logs[i].Model = model
			r.logs[i].TokenMasuk = tokenIn
			r.logs[i].TokenKeluar = tokenOut
			r.logs[i].Poin = finalPoints
			break
		}
	}
	return nil
}

func (r *stubQuotaRepo) GetAIQuotaSnapshot(
	_ context.Context,
	guruID string,
	defaultMonthly, defaultDaily int,
	monthStart, dayStart time.Time,
) (int, int, int, int, *domain.AIQuotaOverride, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	now := time.Now()
	staleCutoff := now.Add(-2 * time.Minute)
	effMonthly, effDaily, activeOv := r.resolveLimitsLocked(guruID, defaultMonthly, defaultDaily, now)
	usedMonthly := r.sumSinceLocked(guruID, monthStart, staleCutoff)
	usedDaily := r.sumSinceLocked(guruID, dayStart, staleCutoff)
	return effMonthly, effDaily, usedMonthly, usedDaily, activeOv, nil
}

func (r *stubQuotaRepo) ListQuotaOverrides(_ context.Context) ([]domain.AIQuotaOverride, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	out := make([]domain.AIQuotaOverride, len(r.overrides))
	copy(out, r.overrides)
	return out, nil
}

func (r *stubQuotaRepo) UpsertQuotaOverride(_ context.Context, ov *domain.AIQuotaOverride) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.overrides = append(r.overrides, *ov)
	return nil
}

func (r *stubQuotaRepo) DeleteQuotaOverride(_ context.Context, id string) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	filtered := r.overrides[:0]
	for _, ov := range r.overrides {
		if ov.ID != id {
			filtered = append(filtered, ov)
		}
	}
	r.overrides = filtered
	return nil
}

func (r *stubQuotaRepo) ListDocuments(context.Context, domain.DocumentFilter) ([]domain.TeachingDocument, error) {
	return nil, nil
}
func (r *stubQuotaRepo) ListFolders(context.Context, string, string, string) ([]domain.SubjectFolderSummary, error) {
	return nil, nil
}
func (r *stubQuotaRepo) GetByID(context.Context, string) (*domain.TeachingDocument, error) {
	return nil, nil
}
func (r *stubQuotaRepo) Create(context.Context, *domain.TeachingDocument) error { return nil }
func (r *stubQuotaRepo) Update(context.Context, *domain.TeachingDocument) error { return nil }
func (r *stubQuotaRepo) Delete(context.Context, string) error                   { return nil }
func (r *stubQuotaRepo) UpdateExportedFilePath(context.Context, string, string) error {
	return nil
}
func (r *stubQuotaRepo) ListAssignments(context.Context, string, string, bool) ([]domain.DocumentAssignment, error) {
	return nil, nil
}
func (r *stubQuotaRepo) GetAssignmentByID(context.Context, string) (*domain.DocumentAssignment, error) {
	return nil, nil
}
func (r *stubQuotaRepo) CreateAssignment(context.Context, *domain.DocumentAssignment) error { return nil }
func (r *stubQuotaRepo) UpdateAssignment(context.Context, *domain.DocumentAssignment) error { return nil }
func (r *stubQuotaRepo) DeleteAssignment(context.Context, string) error                   { return nil }
func (r *stubQuotaRepo) CreateReminder(context.Context, *domain.AssignmentReminder) error { return nil }
func (r *stubQuotaRepo) ListRemindersByAssignment(context.Context, string) ([]domain.AssignmentReminder, error) {
	return nil, nil
}
func (r *stubQuotaRepo) ListRemindersForTeacher(context.Context, string, string, int) ([]domain.AssignmentReminder, error) {
	return nil, nil
}
func (r *stubQuotaRepo) MarkReminderRead(context.Context, string, string, string) error { return nil }
func (r *stubQuotaRepo) ListTemplates(context.Context, domain.TemplateFilter) ([]domain.DocumentTemplate, error) {
	return nil, nil
}
func (r *stubQuotaRepo) GetTemplateByID(context.Context, string) (*domain.DocumentTemplate, error) {
	return nil, nil
}
func (r *stubQuotaRepo) CreateTemplate(context.Context, *domain.DocumentTemplate) error { return nil }
func (r *stubQuotaRepo) UpdateTemplate(context.Context, *domain.DocumentTemplate) error { return nil }
func (r *stubQuotaRepo) ClearDefaultTemplateForDocType(context.Context, string, string) error {
	return nil
}
func (r *stubQuotaRepo) CountDocumentsByTemplateID(context.Context, string) (int64, error) {
	return 0, nil
}
func (r *stubQuotaRepo) DeleteTemplate(context.Context, string) error { return nil }
func (r *stubQuotaRepo) ListTeacherSchedules(context.Context, string, string, string, string) ([]domain.TeacherScheduleRow, error) {
	return nil, nil
}
func (r *stubQuotaRepo) ListScheduleTeachers(context.Context, string, string) ([]domain.TeacherIdentity, error) {
	return nil, nil
}
func (r *stubQuotaRepo) ListDistinctAcademicYears(context.Context) ([]string, error) {
	return nil, nil
}
func (r *stubQuotaRepo) ListAISessions(context.Context, string, string, string, int) ([]domain.AISession, error) {
	return nil, nil
}
func (r *stubQuotaRepo) GetAISessionByID(context.Context, string) (*domain.AISession, error) {
	return nil, nil
}
func (r *stubQuotaRepo) CreateAISession(context.Context, *domain.AISession) error { return nil }
func (r *stubQuotaRepo) UpdateAISession(context.Context, *domain.AISession) error { return nil }

type stubAIProvider struct {
	docModel  string
	chatModel string
	fromAI    bool
	err       error
	usage     domain.TokenUsage
	delay     time.Duration
}

func (p *stubAIProvider) ProviderInfo() (string, string, bool) {
	return "gemini", p.docModel, true
}

func (p *stubAIProvider) ModelForAction(action string) string {
	if action == domain.AIActionChatRingan && p.chatModel != "" {
		return p.chatModel
	}
	return p.docModel
}

func (p *stubAIProvider) GenerateSection(ctx context.Context, _ domain.GenerateSectionRequest) (map[string]interface{}, domain.TokenUsage, bool, string, error) {
	if p.delay > 0 {
		select {
		case <-time.After(p.delay):
		case <-ctx.Done():
			return nil, domain.TokenUsage{}, false, "", ctx.Err()
		}
	}
	return map[string]interface{}{"capaian_pembelajaran": "ok"}, p.usage, p.fromAI, "", p.err
}

func (p *stubAIProvider) ChatAssist(ctx context.Context, _ domain.ChatAssistRequest) (string, string, map[string]interface{}, domain.TokenUsage, bool, string, error) {
	if p.delay > 0 {
		select {
		case <-time.After(p.delay):
		case <-ctx.Done():
			return "", "", nil, domain.TokenUsage{}, false, "", ctx.Err()
		}
	}
	return "Halo guru!", "", map[string]interface{}{}, p.usage, p.fromAI, "", p.err
}

func (p *stubAIProvider) DetectTemplateSchema(_ context.Context, req domain.DetectTemplateSchemaRequest) (*domain.TemplateSchema, domain.TokenUsage, bool, string, error) {
	return req.BaseSchema, p.usage, p.fromAI, "", p.err
}

func (p *stubAIProvider) ConsultativeBrainstorm(_ context.Context, in domain.BrainstormInput) (domain.BrainstormOutput, domain.TokenUsage, bool, string, error) {
	return domain.BrainstormOutput{
		Reply:               "Bagaimana dengan pendekatan Problem-Based Learning?",
		Stage:               domain.SessionStageSiapSusun,
		ClarifyingQuestions: []string{"Sudah siap disusun ke template?"},
		Options:             []domain.ConsultativeOption{{ID: "pbl", Label: "PBL", Reason: "Melatih analisis masalah."}},
		SummaryDecisions:    map[string]string{"topik_utama": in.UserMessage, "model_pembelajaran": "PBL"},
		ReadyToFill:         true,
	}, p.usage, p.fromAI, "", p.err
}

func (p *stubAIProvider) FillTemplate(_ context.Context, in domain.FillTemplateInput) (domain.FillTemplateOutput, domain.TokenUsage, bool, string, error) {
	vals := map[string]interface{}{"ringkasan": "Ringkasan hasil konsultasi AI"}
	if in.Schema != nil {
		for _, sec := range in.Schema.Sections {
			for _, f := range sec.Fields {
				if mv := in.MasterDefaults[f.Source]; mv != "" {
					vals[f.Key] = mv
				}
			}
		}
	}
	return domain.FillTemplateOutput{Values: vals}, p.usage, p.fromAI, "", p.err
}

func (p *stubAIProvider) ReviseTemplateField(_ context.Context, in domain.ReviseFieldInput) (domain.ReviseFieldOutput, domain.TokenUsage, bool, string, error) {
	return domain.ReviseFieldOutput{
		Value:       "Nilai terbarui: " + in.Instruction,
		Explanation: "Kolom berhasil disesuaikan.",
	}, p.usage, p.fromAI, "", p.err
}

func (p *stubAIProvider) CheckConsistency(_ context.Context, _ domain.ConsistencyInput) (domain.ConsistencyReport, domain.TokenUsage, bool, string, error) {
	return domain.ConsistencyReport{Score: 95, Summary: "Perangkat selaras dan lengkap."}, p.usage, p.fromAI, "", p.err
}

func TestQuota_AtomicConcurrentReservation(t *testing.T) {
	t.Setenv("AI_MONTHLY_POINTS_PER_TEACHER", "400")
	t.Setenv("AI_DAILY_POINTS_PER_TEACHER", "10")
	t.Setenv("AI_POINTS_GENERATE_BAGIAN", "3")

	repo := &stubQuotaRepo{}
	prov := &stubAIProvider{
		docModel: "gemini-2.5-flash",
		fromAI:   true,
		usage:    domain.TokenUsage{InputTokens: 100, OutputTokens: 50, TotalTokens: 150},
		delay:    15 * time.Millisecond,
	}
	uc := NewUseCase(repo, prov, nil, nil, nil)

	const workers = 20
	var okCount, deniedCount int32
	var wg sync.WaitGroup
	for i := 0; i < workers; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, err := uc.GenerateSection(context.Background(), "guru-1", domain.GenerateSectionRequest{
				Section:     domain.SectionCPTP,
				SubjectCode: "INF",
			})
			if err == nil {
				atomic.AddInt32(&okCount, 1)
				return
			}
			var qErr *domain.AIQuotaExceededError
			if errors.As(err, &qErr) {
				atomic.AddInt32(&deniedCount, 1)
				return
			}
			t.Errorf("unexpected error: %v", err)
		}()
	}
	wg.Wait()

	if okCount != 3 || deniedCount != 17 {
		t.Fatalf("expected 3 succeeded and 17 denied under daily limit 10 (3 pts each), got ok=%d denied=%d", okCount, deniedCount)
	}

	q, err := uc.GetAIQuota(context.Background(), "guru-1")
	if err != nil {
		t.Fatalf("GetAIQuota failed: %v", err)
	}
	if q.Daily.UsedPoints != 9 || q.Daily.RemainingPoints != 1 {
		t.Fatalf("expected daily used=9 remaining=1, got %+v", q.Daily)
	}
}

func TestQuota_FallbackAndErrorDoNotDeductPoints(t *testing.T) {
	t.Setenv("AI_MONTHLY_POINTS_PER_TEACHER", "400")
	t.Setenv("AI_DAILY_POINTS_PER_TEACHER", "100")

	repo := &stubQuotaRepo{}
	prov := &stubAIProvider{
		docModel:  "gemini-2.5-flash",
		chatModel: "gemini-2.5-flash-lite",
		fromAI:    false, // fallback
		usage:     domain.TokenUsage{InputTokens: 20, OutputTokens: 10, TotalTokens: 30},
	}
	uc := NewUseCase(repo, prov, nil, nil, nil)

	res, err := uc.ChatAssist(context.Background(), "guru-2", domain.ChatAssistRequest{
		Messages: []domain.ChatAssistMessage{{Role: "user", Content: "Halo"}},
	})
	if err != nil {
		t.Fatalf("expected fallback reply without error, got %v", err)
	}
	if res.FromAI || res.PointsUsed != 0 {
		t.Fatalf("expected FromAI=false and PointsUsed=0 on fallback, got FromAI=%v PointsUsed=%d", res.FromAI, res.PointsUsed)
	}

	prov.err = errors.New("timeout upstream")
	_, err = uc.GenerateSection(context.Background(), "guru-2", domain.GenerateSectionRequest{
		Section:     domain.SectionCPTP,
		SubjectCode: "MAT",
	})
	if err == nil {
		t.Fatalf("expected upstream error to propagate")
	}

	q, _ := uc.GetAIQuota(context.Background(), "guru-2")
	if q.Monthly.UsedPoints != 0 || q.Daily.UsedPoints != 0 {
		t.Fatalf("expected 0 points deducted for fallback & error, got monthly=%d daily=%d", q.Monthly.UsedPoints, q.Daily.UsedPoints)
	}
	if len(repo.logs) != 2 || repo.logs[0].Status != domain.AIUsageStatusFallback || repo.logs[1].Status != domain.AIUsageStatusFailed {
		t.Fatalf("expected fallback and gagal logs recorded, got %+v", repo.logs)
	}
}

func TestQuota_DailyAndMonthlyLimitsAndStructuredError(t *testing.T) {
	t.Setenv("AI_MONTHLY_POINTS_PER_TEACHER", "12")
	t.Setenv("AI_DAILY_POINTS_PER_TEACHER", "9")
	t.Setenv("AI_POINTS_GENERATE_BAGIAN", "3")

	repo := &stubQuotaRepo{}
	prov := &stubAIProvider{docModel: "gemini-2.5-flash", fromAI: true}
	uc := NewUseCase(repo, prov, nil, nil, nil)

	// Use 9 pts today -> hits daily limit while monthly still has 3 pts remaining
	for i := 0; i < 3; i++ {
		if _, err := uc.GenerateSection(context.Background(), "guru-3", domain.GenerateSectionRequest{Section: domain.SectionCPTP, SubjectCode: "IPA"}); err != nil {
			t.Fatalf("call %d failed: %v", i, err)
		}
	}
	_, err := uc.GenerateSection(context.Background(), "guru-3", domain.GenerateSectionRequest{Section: domain.SectionCPTP, SubjectCode: "IPA"})
	var qErr *domain.AIQuotaExceededError
	if !errors.As(err, &qErr) || qErr.Scope != "daily" || qErr.Code != "AI_QUOTA_EXCEEDED" || qErr.ResetAt.IsZero() {
		t.Fatalf("expected daily AIQuotaExceededError, got %v (%+v)", err, qErr)
	}

	// Simulate high daily limit (20) so monthly limit (12) triggers on 5th call (12 + 3 > 12)
	_, err = uc.UpsertQuotaOverride(context.Background(), "admin-1", domain.SaveQuotaOverrideRequest{
		MonthlyPoints: 12,
		DailyPoints:   12,
		Reason:        "Uji batas bulanan",
	})
	if err != nil {
		t.Fatalf("override failed: %v", err)
	}
	if _, err := uc.GenerateSection(context.Background(), "guru-3", domain.GenerateSectionRequest{Section: domain.SectionCPTP, SubjectCode: "IPA"}); err != nil {
		t.Fatalf("4th call (reaching 12/12 monthly) should pass, got %v", err)
	}
	_, err = uc.GenerateSection(context.Background(), "guru-3", domain.GenerateSectionRequest{Section: domain.SectionCPTP, SubjectCode: "IPA"})
	var mErr *domain.AIQuotaExceededError
	if !errors.As(err, &mErr) || mErr.Scope != "monthly" {
		t.Fatalf("expected monthly AIQuotaExceededError, got %v (%+v)", err, mErr)
	}
}

func TestQuota_OverridePerTeacherAndGlobal(t *testing.T) {
	t.Setenv("AI_MONTHLY_POINTS_PER_TEACHER", "400")
	t.Setenv("AI_DAILY_POINTS_PER_TEACHER", "100")

	repo := &stubQuotaRepo{}
	prov := &stubAIProvider{docModel: "gemini-2.5-flash", chatModel: "gemini-2.5-flash-lite", fromAI: true}
	uc := NewUseCase(repo, prov, nil, nil, nil)

	// Global planning season override: 800 monthly, 200 daily
	if _, err := uc.UpsertQuotaOverride(context.Background(), "wakakur", domain.SaveQuotaOverrideRequest{
		MonthlyPoints: 800,
		DailyPoints:   200,
		Reason:        "Musim awal semester",
	}); err != nil {
		t.Fatalf("global override failed: %v", err)
	}

	qA, _ := uc.GetAIQuota(context.Background(), "guru-A")
	if qA.Monthly.LimitPoints != 800 || qA.Daily.LimitPoints != 200 {
		t.Fatalf("expected global override limits 800/200, got %+v / %+v", qA.Monthly, qA.Daily)
	}

	// Teacher-specific override takes precedence
	guruB := "guru-B"
	if _, err := uc.UpsertQuotaOverride(context.Background(), "admin", domain.SaveQuotaOverrideRequest{
		GuruID:        &guruB,
		MonthlyPoints: 1000,
		DailyPoints:   250,
		Reason:        "Koordinator MGMP",
	}); err != nil {
		t.Fatalf("teacher override failed: %v", err)
	}

	qB, _ := uc.GetAIQuota(context.Background(), "guru-B")
	if qB.Monthly.LimitPoints != 1000 || qB.Daily.LimitPoints != 250 {
		t.Fatalf("expected teacher override limits 1000/250, got %+v / %+v", qB.Monthly, qB.Daily)
	}
}

func TestQuota_LegacyEnvDoesNotFailAndAdminActionCostsZero(t *testing.T) {
	t.Setenv("AI_DAILY_QUOTA_PER_TEACHER", "20")
	t.Setenv("AI_MONTHLY_POINTS_PER_TEACHER", "")
	t.Setenv("AI_DAILY_POINTS_PER_TEACHER", "")

	cfg := domain.LoadAIQuotaConfigFromEnv()
	if !cfg.LegacyQuotaDetected || cfg.LegacyDailyLimit != 20 {
		t.Fatalf("expected LegacyQuotaDetected=true with 20, got %+v", cfg)
	}
	if cfg.MonthlyPoints != domain.DefaultMonthlyPoints || cfg.DailyPoints != domain.DefaultDailyPoints {
		t.Fatalf("expected safe default weighted points (400/100), got %+v", cfg)
	}
	if pts := cfg.PointsForAction(domain.AIActionAdminTemplate); pts != 0 {
		t.Fatalf("expected admin action to cost 0 points, got %d", pts)
	}
}
