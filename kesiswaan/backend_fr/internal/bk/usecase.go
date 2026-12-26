package bk

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"log"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/ssoclient"
)

var (
	ErrForbidden   = errors.New("akses ditolak")
	ErrNotFound    = errors.New("data tidak ditemukan")
	ErrInvalid     = errors.New("input tidak valid")
	ErrRateLimited = errors.New("batas pengiriman pesan AI tercapai")
)

type useCase struct {
	repo      repoIface
	ai        AIClient
	sso       *ssoclient.Client
	wa        WhatsAppSender
	rateMu    sync.Mutex
	minuteLog map[string][]time.Time
}

type repoIface = Repository

func NewUseCase(repo Repository, ai AIClient) UseCase {
	return NewUseCaseWithDeps(repo, ai, nil, nil)
}

func NewUseCaseWithDeps(repo Repository, ai AIClient, ssoClient *ssoclient.Client, waSender WhatsAppSender) UseCase {
	if ai == nil {
		ai = NewGeminiClientFromEnv()
	}
	return &useCase{
		repo:      repo,
		ai:        ai,
		sso:       ssoClient,
		wa:        waSender,
		minuteLog: make(map[string][]time.Time),
	}
}

func parsePositiveEnvInt(key string, defVal int) int {
	raw := strings.TrimSpace(os.Getenv(key))
	if raw == "" {
		return defVal
	}
	n, err := strconv.Atoi(raw)
	if err != nil || n <= 0 {
		return defVal
	}
	return n
}

func BKDailyAILimitFromEnv() int {
	return parsePositiveEnvInt("BK_AI_DAILY_LIMIT", 30)
}

func BKPerMinuteAILimitFromEnv() int {
	return parsePositiveEnvInt("BK_AI_RATE_LIMIT_PER_MINUTE", 5)
}

func BKRetentionDaysFromEnv() int {
	return parsePositiveEnvInt("BK_AI_RETENTION_DAYS", 365)
}

func newID(prefix string) string {
	b := make([]byte, 12)
	if _, err := rand.Read(b); err != nil {
		return fmt.Sprintf("%s-%d", prefix, time.Now().UnixNano())
	}
	return prefix + "-" + hex.EncodeToString(b)
}

func (u *useCase) UpsertPlot(ctx context.Context, in UpsertPlotInput) (*CounselorPlot, error) {
	className := NormalizeClassName(in.ClassName)
	if className == "" {
		return nil, fmt.Errorf("%w: nama rombel (class_name) wajib diisi", ErrInvalid)
	}
	counselorID := strings.TrimSpace(in.CounselorSsoID)
	counselorName := strings.TrimSpace(in.CounselorName)
	if counselorID == "" || counselorName == "" {
		return nil, fmt.Errorf("%w: guru BK pembina (counselor_sso_id dan counselor_name) wajib dipilih", ErrInvalid)
	}
	year, sem := DefaultPeriod(in.AcademicYear, in.Semester)
	isActive := true
	if in.IsActive != nil {
		isActive = *in.IsActive
	}
	now := time.Now()
	plot := &CounselorPlot{
		ID:              newID("bkp"),
		AcademicYear:    year,
		Semester:        sem,
		ClassName:       className,
		CounselorSsoID:  counselorID,
		CounselorName:   counselorName,
		CounselorNIP:    strings.TrimSpace(in.CounselorNIP),
		Notes:           strings.TrimSpace(in.Notes),
		IsActive:        isActive,
		AssignedBySsoID: strings.TrimSpace(in.AssignedBySsoID),
		AssignedByName:  strings.TrimSpace(in.AssignedByName),
		CreatedAt:       now,
		UpdatedAt:       now,
	}
	if err := u.repo.UpsertPlot(ctx, plot); err != nil {
		return nil, err
	}
	// Re-fetch persisted row by class so ID reflects any conflict update.
	persisted, err := u.repo.FindPlotByClass(ctx, year, sem, className)
	if err == nil && persisted != nil {
		return persisted, nil
	}
	return plot, nil
}

func (u *useCase) ListPlots(ctx context.Context, academicYear, semester string) ([]CounselorPlot, error) {
	year := strings.TrimSpace(academicYear)
	sem := strings.ToUpper(strings.TrimSpace(semester))
	return u.repo.ListPlots(ctx, year, sem)
}

func (u *useCase) FindPlotByClass(ctx context.Context, academicYear, semester, className string) (*CounselorPlot, error) {
	cn := NormalizeClassName(className)
	if cn == "" {
		return nil, nil
	}
	year, sem := DefaultPeriod(academicYear, semester)
	return u.repo.FindPlotByClass(ctx, year, sem, cn)
}

func (u *useCase) DeletePlot(ctx context.Context, id string) error {
	if strings.TrimSpace(id) == "" {
		return fmt.Errorf("%w: id plotting wajib diisi", ErrInvalid)
	}
	return u.repo.DeletePlot(ctx, strings.TrimSpace(id))
}

func (u *useCase) resolveVerifiedStudentIdentity(ctx context.Context, ssoID, fallbackName, fallbackNISN, fallbackClass string) (string, string, string) {
	name := strings.TrimSpace(fallbackName)
	nisn := strings.TrimSpace(fallbackNISN)
	className := NormalizeClassName(fallbackClass)
	if u.sso != nil && strings.TrimSpace(ssoID) != "" {
		if st, err := u.sso.FindStudent(ctx, ssoclient.AuthHeaderFromContext(ctx), strings.TrimSpace(ssoID)); err == nil && st != nil {
			if strings.TrimSpace(st.FullName) != "" {
				name = strings.TrimSpace(st.FullName)
			}
			if strings.TrimSpace(st.NISN) != "" {
				nisn = strings.TrimSpace(st.NISN)
			}
			if strings.TrimSpace(st.ClassName) != "" {
				className = NormalizeClassName(st.ClassName)
			}
		}
	}
	return name, nisn, className
}

func (u *useCase) counselorCanHandleClass(ctx context.Context, counselorSsoID, academicYear, semester, className string) bool {
	cid := strings.TrimSpace(counselorSsoID)
	if cid == "" {
		return false
	}
	cn := NormalizeClassName(className)
	if cn == "" {
		// Unassigned class: safety fallback lets counselors handle it
		return true
	}
	plot, err := u.FindPlotByClass(ctx, academicYear, semester, cn)
	if err != nil || plot == nil || strings.TrimSpace(plot.CounselorSsoID) == "" {
		// No active counselor plot for this class: allow counselors as safety fallback
		return true
	}
	return strings.EqualFold(strings.TrimSpace(plot.CounselorSsoID), cid)
}

func (u *useCase) CreateAISession(ctx context.Context, in CreateAISessionInput) (*AISessionDetail, error) {
	if strings.TrimSpace(in.StudentSsoID) == "" {
		return nil, fmt.Errorf("%w: identitas siswa wajib ada", ErrInvalid)
	}
	year, sem := DefaultPeriod(in.AcademicYear, in.Semester)
	title := strings.TrimSpace(in.Title)
	if title == "" {
		title = "Sesi Konsultasi AI BK"
	}
	studentName, studentNISN, className := u.resolveVerifiedStudentIdentity(
		ctx, in.StudentSsoID, in.StudentName, in.StudentNISN, in.ClassName,
	)
	now := time.Now()
	var consentAt *time.Time
	if in.PrivacyConsentAccepted {
		t := now
		consentAt = &t
	}
	sess := &AISession{
		ID:                newID("bks"),
		AcademicYear:      year,
		Semester:          sem,
		StudentSsoID:      strings.TrimSpace(in.StudentSsoID),
		StudentNISN:       studentNISN,
		StudentName:       studentName,
		ClassName:         className,
		Title:             title,
		Status:            StatusActive,
		CrisisFlag:        false,
		ConsentAcceptedAt: consentAt,
		CreatedAt:         now,
		UpdatedAt:         now,
	}
	if err := u.repo.CreateAISession(ctx, sess); err != nil {
		return nil, err
	}

	detail := &AISessionDetail{
		Session:  *sess,
		Messages: []AIMessage{},
	}

	if initText := strings.TrimSpace(in.InitialMessage); initText != "" {
		sent, err := u.SendAIMessage(ctx, SendAIMessageInput{
			SessionID:    sess.ID,
			StudentSsoID: sess.StudentSsoID,
			Content:      initText,
		})
		if err != nil {
			return nil, err
		}
		detail.Session = sent.Session
		detail.Messages = []AIMessage{sent.UserMessage, sent.ReplyMessage}
		detail.AutoAppointment = sent.AutoAppointment
	}
	return detail, nil
}

func (u *useCase) ListMyAISessions(ctx context.Context, studentSsoID string) ([]AISession, error) {
	return u.repo.ListAISessionsByStudent(ctx, strings.TrimSpace(studentSsoID))
}

func (u *useCase) ListCrisisAISessions(ctx context.Context, counselorSsoID string) ([]AISession, error) {
	all, err := u.repo.ListCrisisAISessions(ctx)
	if err != nil {
		return nil, err
	}
	cid := strings.TrimSpace(counselorSsoID)
	if cid == "" {
		return []AISession{}, nil
	}
	out := make([]AISession, 0, len(all))
	for _, sess := range all {
		if u.counselorCanHandleClass(ctx, cid, sess.AcademicYear, sess.Semester, sess.ClassName) {
			out = append(out, sess)
		}
	}
	return out, nil
}

func (u *useCase) GetAISessionDetail(ctx context.Context, sessionID, actorSsoID string, canViewCrisis bool) (*AISessionDetail, error) {
	sess, err := u.repo.GetAISessionByID(ctx, strings.TrimSpace(sessionID))
	if err != nil {
		return nil, err
	}
	if sess == nil {
		return nil, ErrNotFound
	}
	isOwner := sess.StudentSsoID == strings.TrimSpace(actorSsoID)
	canCounselorView := canViewCrisis && sess.CrisisFlag && u.counselorCanHandleClass(ctx, actorSsoID, sess.AcademicYear, sess.Semester, sess.ClassName)
	if !isOwner && !canCounselorView {
		return nil, ErrForbidden
	}
	msgs, err := u.repo.ListAIMessages(ctx, sess.ID)
	if err != nil {
		return nil, err
	}
	if !isOwner && canCounselorView {
		u.recordAudit(ctx, actorSsoID, "GURU_BK", "VIEW_CRISIS_TRANSCRIPT", "AI_SESSION", sess.ID)
	}
	return &AISessionDetail{
		Session:  *sess,
		Messages: msgs,
	}, nil
}

func startOfToday(t time.Time) time.Time {
	y, m, d := t.Date()
	return time.Date(y, m, d, 0, 0, 0, 0, t.Location())
}

func (u *useCase) checkAndRecordStudentAIRateLimit(ctx context.Context, studentSsoID string, now time.Time) error {
	dailyLimit := BKDailyAILimitFromEnv()
	perMinLimit := BKPerMinuteAILimitFromEnv()

	usedToday, err := u.repo.CountStudentAIMessagesSince(ctx, studentSsoID, startOfToday(now))
	if err != nil {
		return err
	}
	remaining := int64(dailyLimit) - usedToday
	if remaining < 0 {
		remaining = 0
	}
	if usedToday >= int64(dailyLimit) {
		return &RateLimitError{
			Message:           fmt.Sprintf("Kuota harian chat Asisten AI (%d pesan/hari) telah tercapai. Kamu masih bisa mengajukan Booking Tatap Muka dengan Guru BK.", dailyLimit),
			RetryAfterSeconds: 3600,
			DailyLimit:        dailyLimit,
			UsedToday:         usedToday,
			RemainingToday:    0,
			PerMinuteLimit:    perMinLimit,
		}
	}

	u.rateMu.Lock()
	defer u.rateMu.Unlock()
	if u.minuteLog == nil {
		u.minuteLog = make(map[string][]time.Time)
	}
	cutoff := now.Add(-1 * time.Minute)
	recent := u.minuteLog[studentSsoID]
	kept := make([]time.Time, 0, len(recent)+1)
	for _, ts := range recent {
		if ts.After(cutoff) {
			kept = append(kept, ts)
		}
	}
	if len(kept) >= perMinLimit {
		retryAfter := int(kept[0].Add(1*time.Minute).Sub(now).Seconds()) + 1
		if retryAfter < 1 {
			retryAfter = 1
		}
		u.minuteLog[studentSsoID] = kept
		return &RateLimitError{
			Message:           fmt.Sprintf("Mohon tunggu sebentar (%d detik). Batas sementara %d pesan AI per menit tercapai.", retryAfter, perMinLimit),
			RetryAfterSeconds: retryAfter,
			DailyLimit:        dailyLimit,
			UsedToday:         usedToday,
			RemainingToday:    remaining,
			PerMinuteLimit:    perMinLimit,
		}
	}
	kept = append(kept, now)
	u.minuteLog[studentSsoID] = kept
	return nil
}

func (u *useCase) SendAIMessage(ctx context.Context, in SendAIMessageInput) (*SendAIMessageOutput, error) {
	content := strings.TrimSpace(in.Content)
	if content == "" {
		return nil, fmt.Errorf("%w: pesan tidak boleh kosong", ErrInvalid)
	}
	sess, err := u.repo.GetAISessionByID(ctx, strings.TrimSpace(in.SessionID))
	if err != nil {
		return nil, err
	}
	if sess == nil {
		return nil, ErrNotFound
	}
	if sess.StudentSsoID != strings.TrimSpace(in.StudentSsoID) {
		return nil, ErrForbidden
	}

	history, err := u.repo.ListAIMessages(ctx, sess.ID)
	if err != nil {
		return nil, err
	}

	now := time.Now()
	analysis := AnalyzeCrisisMultiTurn(history, content)
	crisisMatched := analysis.Severity == SeverityCrisis
	crisisKW := ""
	if crisisMatched {
		crisisKW = analysis.Keyword
	}
	alreadyEscalated := sess.CrisisFlag || strings.EqualFold(sess.Status, StatusEscalated)
	crisisActive := crisisMatched || alreadyEscalated
	warningDetected := !crisisActive && analysis.Severity == SeverityWarning

	// Crisis or post-crisis messages are NEVER blocked by student AI rate limits.
	if !crisisActive {
		if rlErr := u.checkAndRecordStudentAIRateLimit(ctx, sess.StudentSsoID, now); rlErr != nil {
			return nil, rlErr
		}
	}

	severityOut := SeverityNone
	if crisisActive {
		severityOut = SeverityCrisis
	} else if warningDetected {
		severityOut = SeverityWarning
	}

	userMsg := AIMessage{
		ID:                newID("bkm"),
		SessionID:         sess.ID,
		Role:              "USER",
		Content:           content,
		IsCrisisTriggered: crisisActive,
		CreatedAt:         now,
	}
	if err := u.repo.CreateAIMessage(ctx, &userMsg); err != nil {
		return nil, err
	}

	plot, _ := u.FindPlotByClass(ctx, sess.AcademicYear, sess.Semester, sess.ClassName)

	var replyText string
	var replyRole string
	var modelUsed string
	var usage AITokenUsage
	var emergencyApptID string
	var escalationNotified bool
	var autoAppt *BKAppointment

	if crisisActive {
		// STRICT ZERO-TOKEN GUARD: never invoke Gemini on crisis trigger or once a session is locked in crisis.
		replyText = BuildCrisisResponse(sess.StudentName, sess.ClassName, plot)
		replyRole = "SYSTEM_CRISIS"
		modelUsed = "zero-token-crisis-filter"

		sess.CrisisFlag = true
		if crisisMatched && strings.TrimSpace(sess.CrisisKeyword) == "" {
			sess.CrisisKeyword = crisisKW
		}
		if !strings.EqualFold(sess.Status, StatusAcknowledged) && !strings.EqualFold(sess.Status, StatusClosed) {
			sess.Status = StatusEscalated
		}

		if !alreadyEscalated && crisisMatched {
			emergencyApptID = u.ensureCrisisEmergencyAppointment(ctx, sess, plot, now)
			escalationNotified = u.notifyCrisisToHumanCounselor(ctx, sess, plot, now)
		}
	} else {
		counselorName := ""
		if plot != nil {
			counselorName = plot.CounselorName
		}
		if usageAI, ok := u.ai.(AIClientWithUsage); ok {
			replyText, modelUsed, usage, err = usageAI.GenerateCounselingReplyWithUsage(ctx, sess.StudentName, sess.ClassName, counselorName, history, content)
		} else {
			replyText, modelUsed, err = u.ai.GenerateCounselingReply(ctx, sess.StudentName, sess.ClassName, counselorName, history, content)
		}
		if err != nil {
			replyText = BuildContextualFallbackReply(sess.StudentName, sess.ClassName, counselorName, history, content)
			modelUsed = "bk-local-fallback"
			usage = AITokenUsage{}
		}
		replyRole = "ASSISTANT"

		var bookingIntent *AIBookingIntent
		replyText, bookingIntent = ExtractBookingIntent(replyText)
		if bookingIntent == nil && modelUsed == "bk-local-fallback" {
			bookingIntent = DetectBookingRequestFallback(content, sess.Title, now)
		}
		if bookingIntent != nil {
			if created := u.createAutoAppointmentFromIntent(ctx, sess, bookingIntent, now); created != nil {
				autoAppt = created
				bkRef := "Tim Guru BK"
				if strings.TrimSpace(created.CounselorName) != "" {
					bkRef = created.CounselorName
				}
				timeLabel := strings.TrimSpace(created.ScheduledTime)
				if timeLabel == "" {
					timeLabel = DefaultPreferredTimeFromEnv()
				}
				confirmNote := fmt.Sprintf(
					"Jadwal konseling sudah dibuat otomatis di sistem:\n• Topik: %s\n• Tanggal: %s\n• Waktu: %s WIB\n• Lokasi: %s\n• Guru BK: %s\n\nKamu bisa melihat atau mengubah statusnya di tab Jadwal Booking.",
					created.Topic, created.ScheduledDate, timeLabel, created.Location, bkRef,
				)
				if strings.TrimSpace(replyText) == "" {
					replyText = confirmNote
				} else {
					replyText = strings.TrimSpace(replyText) + "\n\n" + confirmNote
				}
			}
		}
	}

	replyMsg := AIMessage{
		ID:                newID("bkm"),
		SessionID:         sess.ID,
		Role:              replyRole,
		Content:           replyText,
		ModelUsed:         modelUsed,
		PromptTokens:      usage.PromptTokens,
		CompletionTokens:  usage.CompletionTokens,
		TotalTokens:       usage.TotalTokens,
		IsCrisisTriggered: crisisActive,
		CreatedAt:         time.Now(),
	}
	if err := u.repo.CreateAIMessage(ctx, &replyMsg); err != nil {
		return nil, err
	}

	sess.UpdatedAt = time.Now()
	if err := u.repo.UpdateAISession(ctx, sess); err != nil {
		return nil, err
	}

	return &SendAIMessageOutput{
		Session:                *sess,
		UserMessage:            userMsg,
		ReplyMessage:           replyMsg,
		CrisisDetected:         crisisActive,
		CrisisKeyword:          sess.CrisisKeyword,
		CrisisSeverity:         severityOut,
		WarningDetected:        warningDetected,
		AssignedPlot:           plot,
		SessionLocked:          crisisActive,
		EscalationNotified:     escalationNotified,
		EmergencyAppointmentID: emergencyApptID,
		AutoAppointment:        autoAppt,
	}, nil
}

func (u *useCase) createAutoAppointmentFromIntent(ctx context.Context, sess *AISession, intent *AIBookingIntent, now time.Time) *BKAppointment {
	if sess == nil || intent == nil {
		return nil
	}
	nowWIB := now.In(wibLocation)
	todayFloor := time.Date(nowWIB.Year(), nowWIB.Month(), nowWIB.Day(), 0, 0, 0, 0, wibLocation)

	prefDate := strings.TrimSpace(intent.PreferredDate)
	parsedDate, err := time.ParseInLocation("2006-01-02", prefDate, wibLocation)
	if err != nil || parsedDate.Before(todayFloor) {
		parsedDate = nextSchoolDay(nowWIB)
	}
	for parsedDate.Weekday() == time.Saturday || parsedDate.Weekday() == time.Sunday {
		parsedDate = parsedDate.AddDate(0, 0, 1)
	}
	prefDate = parsedDate.Format("2006-01-02")

	prefTime := strings.TrimSpace(intent.PreferredTime)
	if !reTimeHHMM.MatchString(prefTime) {
		prefTime = DefaultPreferredTimeFromEnv()
	} else {
		prefTime = strings.ReplaceAll(prefTime, ".", ":")
		if len(prefTime) == 4 {
			prefTime = "0" + prefTime
		}
	}

	topic := strings.TrimSpace(intent.Topic)
	if topic == "" {
		topic = strings.TrimSpace(sess.Title)
	}
	if topic == "" || strings.EqualFold(topic, "Sesi Konsultasi AI BK") {
		topic = "Konsultasi Bimbingan Konseling"
	}
	if len(topic) > 120 {
		topic = topic[:120]
	}

	desc := strings.TrimSpace(intent.Description)
	if desc == "" {
		desc = "Dijadwalkan otomatis melalui percakapan Asisten AI BK."
	}
	urgency := strings.ToUpper(strings.TrimSpace(intent.Urgency))
	if urgency != UrgencyUrgent {
		urgency = UrgencyNormal
	}

	created, createErr := u.CreateAppointment(ctx, CreateAppointmentInput{
		AcademicYear:  sess.AcademicYear,
		Semester:      sess.Semester,
		StudentSsoID:  sess.StudentSsoID,
		StudentNISN:   sess.StudentNISN,
		StudentName:   sess.StudentName,
		ClassName:     sess.ClassName,
		AISessionID:   sess.ID,
		Topic:         topic,
		Description:   desc,
		PreferredDate: prefDate,
		PreferredTime: prefTime,
		Urgency:       urgency,
	})
	if createErr != nil {
		return nil
	}
	return created
}

func (u *useCase) ensureCrisisEmergencyAppointment(ctx context.Context, sess *AISession, plot *CounselorPlot, now time.Time) string {
	existing, err := u.repo.ListAppointments(ctx, sess.StudentSsoID, "", "")
	if err == nil {
		for _, a := range existing {
			if a.AISessionID == sess.ID && strings.EqualFold(a.Urgency, UrgencyCrisis) && a.Status != ApptCancelled {
				return a.ID
			}
		}
	}

	counselorID := ""
	counselorName := ""
	if plot != nil {
		counselorID = plot.CounselorSsoID
		counselorName = plot.CounselorName
	}

	appt := &BKAppointment{
		ID:             newID("bka"),
		AcademicYear:   sess.AcademicYear,
		Semester:       sess.Semester,
		StudentSsoID:   sess.StudentSsoID,
		StudentNISN:    sess.StudentNISN,
		StudentName:    sess.StudentName,
		ClassName:      sess.ClassName,
		CounselorSsoID: counselorID,
		CounselorName:  counselorName,
		AISessionID:    sess.ID,
		Topic:          "Eskalasi Darurat Otomatis — Pendampingan Segera",
		Description:    "Jadwal darurat dibuat otomatis oleh sistem keselamatan BK. Rincian percakapan tersedia pada Panel Guru BK.",
		PreferredDate:  now.Format("2006-01-02"),
		PreferredTime:  now.Format("15:04"),
		ScheduledDate:  now.Format("2006-01-02"),
		ScheduledTime:  now.Format("15:04"),
		Location:       DefaultLocationFromEnv(),
		Status:         ApptPending,
		Urgency:        UrgencyCrisis,
		CreatedAt:      now,
		UpdatedAt:      now,
	}
	if err := u.repo.CreateAppointment(ctx, appt); err != nil {
		return ""
	}
	return appt.ID
}

func (u *useCase) notifyCrisisToHumanCounselor(ctx context.Context, sess *AISession, plot *CounselorPlot, now time.Time) bool {
	if u.wa == nil {
		return false
	}

	targetPhone := ""
	if plot != nil && strings.TrimSpace(plot.CounselorSsoID) != "" && u.sso != nil {
		if teachers, err := u.sso.ListTeachers(ctx, ssoclient.AuthHeaderFromContext(ctx)); err == nil {
			for _, t := range teachers {
				if strings.EqualFold(strings.TrimSpace(t.ID), strings.TrimSpace(plot.CounselorSsoID)) && strings.TrimSpace(t.Phone) != "" {
					targetPhone = strings.TrimSpace(t.Phone)
					break
				}
			}
		}
	}
	if targetPhone == "" {
		targetPhone = strings.TrimSpace(os.Getenv("BK_EMERGENCY_FALLBACK_WA"))
	}
	if targetPhone == "" {
		return false
	}

	classLabel := strings.TrimSpace(sess.ClassName)
	if classLabel == "" {
		classLabel = "-"
	}
	studentLabel := strings.TrimSpace(sess.StudentName)
	if studentLabel == "" {
		studentLabel = "Siswa"
	}

	// Privacy-safe alert: never include raw student chat content or crisis keywords over WhatsApp.
	alertMsg := fmt.Sprintf(
		"[DARURAT BK] Prioritas keselamatan siswa terdeteksi.\nNama: %s\nKelas: %s\nWaktu: %s WIB\n\nDemi privasi siswa, isi percakapan tidak dikirim lewat WhatsApp. Segera buka Panel Guru BK untuk meninjau sesi dan melakukan pendampingan.",
		studentLabel, classLabel, now.Format("15:04"),
	)

	sendCtx, cancel := context.WithTimeout(ctx, 8*time.Second)
	defer cancel()
	_, err := u.wa.Send(sendCtx, targetPhone, alertMsg)
	return err == nil
}

func (u *useCase) UpdateAISessionStatus(ctx context.Context, sessionID, counselorSsoID, status string) (*AISession, error) {
	sess, err := u.repo.GetAISessionByID(ctx, strings.TrimSpace(sessionID))
	if err != nil {
		return nil, err
	}
	if sess == nil {
		return nil, ErrNotFound
	}
	if !sess.CrisisFlag && !strings.EqualFold(sess.Status, StatusEscalated) {
		return nil, ErrForbidden
	}
	if !u.counselorCanHandleClass(ctx, counselorSsoID, sess.AcademicYear, sess.Semester, sess.ClassName) {
		return nil, ErrForbidden
	}
	next := strings.ToUpper(strings.TrimSpace(status))
	switch next {
	case StatusEscalated, StatusAcknowledged, StatusClosed:
		sess.Status = next
	case StatusFalseAlarm:
		sess.Status = StatusFalseAlarm
		sess.CrisisFlag = false
	default:
		return nil, fmt.Errorf("%w: status sesi tidak valid", ErrInvalid)
	}
	sess.UpdatedAt = time.Now()
	if err := u.repo.UpdateAISession(ctx, sess); err != nil {
		return nil, err
	}
	u.recordAudit(ctx, counselorSsoID, "GURU_BK", "UPDATE_CRISIS_STATUS", "AI_SESSION", sess.ID)
	return sess, nil
}

func (u *useCase) GetStudentAIQuota(ctx context.Context, studentSsoID string) (*StudentAIQuota, error) {
	sid := strings.TrimSpace(studentSsoID)
	if sid == "" {
		return nil, ErrInvalid
	}
	dailyLimit := BKDailyAILimitFromEnv()
	perMinLimit := BKPerMinuteAILimitFromEnv()
	usedToday, err := u.repo.CountStudentAIMessagesSince(ctx, sid, startOfToday(time.Now()))
	if err != nil {
		return nil, err
	}
	remaining := int64(dailyLimit) - usedToday
	if remaining < 0 {
		remaining = 0
	}
	return &StudentAIQuota{
		DailyLimit:       dailyLimit,
		UsedToday:        usedToday,
		RemainingToday:   remaining,
		PerMinuteLimit:   perMinLimit,
		ResetDescription: "Direset otomatis setiap pukul 00:00",
	}, nil
}

func (u *useCase) GetPublicConfig() BKPublicConfig {
	aiLabel := "Asisten AI BK"
	aiEnabled := false
	if gc, ok := u.ai.(*GeminiClient); ok {
		aiEnabled = gc.Enabled()
	} else if u.ai != nil {
		aiEnabled = true
	}
	schoolName := SchoolNameFromEnv()
	retentionDays := BKRetentionDaysFromEnv()
	encEnabled := false
	if pr, ok := u.repo.(*pgRepository); ok && pr.cipher != nil {
		encEnabled = pr.cipher.Enabled()
	} else if strings.TrimSpace(os.Getenv("BK_ENCRYPTION_KEY")) != "" {
		encEnabled = true
	}

	return BKPublicConfig{
		SchoolName:           schoolName,
		AIModelLabel:         aiLabel,
		AIEnabled:            aiEnabled,
		DefaultLocation:      DefaultLocationFromEnv(),
		DefaultPreferredTime: DefaultPreferredTimeFromEnv(),
		CrisisHotlines:       CrisisHotlinesFromEnv(),
		Categories: []OptionItem{
			{Value: CategoryPribadi, Label: "Pribadi"},
			{Value: CategorySosial, Label: "Sosial"},
			{Value: CategoryBelajar, Label: "Belajar"},
			{Value: CategoryKarir, Label: "Karir"},
		},
		Urgencies: []OptionItem{
			{Value: UrgencyNormal, Label: "Normal"},
			{Value: UrgencyUrgent, Label: "Segera"},
			{Value: UrgencyCrisis, Label: "Darurat"},
		},
		AppointmentStatuses: []OptionItem{
			{Value: ApptPending, Label: "Menunggu"},
			{Value: ApptConfirmed, Label: "Dikonfirmasi"},
			{Value: ApptRescheduled, Label: "Dijadwalkan Ulang"},
			{Value: ApptCompleted, Label: "Selesai"},
			{Value: ApptCancelled, Label: "Dibatalkan"},
		},
		CrisisSessionStatuses: []OptionItem{
			{Value: StatusEscalated, Label: "Eskalasi Darurat"},
			{Value: StatusAcknowledged, Label: "Sedang Ditangani"},
			{Value: StatusFalseAlarm, Label: "False Alarm"},
			{Value: StatusClosed, Label: "Selesai"},
		},
		PrivacyNotice: fmt.Sprintf(
			"Percakapanmu bersama Asisten AI BK dan Guru BK pembina kelas %s dilindungi privasi SSO. Nama lengkap, kelas, dan nomor identitasmu disamarkan sebelum diproses oleh layanan AI eksternal.",
			schoolName,
		),
		PrincipalDeniedNotice: fmt.Sprintf(
			"Sesuai kode etik kerahasiaan konseling siswa %s, akun Kepala Sekolah tidak diperkenankan membuka isi percakapan Bot AI BK, booking pribadi, maupun catatan privat konseling individu.",
			schoolName,
		),
		RetentionDays:     retentionDays,
		DailyAILimit:      BKDailyAILimitFromEnv(),
		PerMinuteAILimit:  BKPerMinuteAILimitFromEnv(),
		EncryptionEnabled: encEnabled,
		ConsentStatement: fmt.Sprintf(
			"Dengan memulai konsultasi AI BK %s, saya memahami bahwa: (1) ini adalah pendampingan awal dan bukan diagnosis medis/psikologis; (2) data identitas pribadi saya disamarkan sebelum dikirim ke layanan AI; (3) bila terdeteksi kondisi darurat keselamatan, sesi akan otomatis dieskalasikan kepada Guru BK pembina kelas saya; dan (4) percakapan non-darurat akan dianonimkan otomatis setelah %d hari.",
			schoolName, retentionDays,
		),
	}
}

func (u *useCase) CreateAppointment(ctx context.Context, in CreateAppointmentInput) (*BKAppointment, error) {
	if strings.TrimSpace(in.StudentSsoID) == "" || strings.TrimSpace(in.Topic) == "" || strings.TrimSpace(in.PreferredDate) == "" {
		return nil, fmt.Errorf("%w: topik dan tanggal preferensi wajib diisi", ErrInvalid)
	}
	year, sem := DefaultPeriod(in.AcademicYear, in.Semester)
	studentName, studentNISN, className := u.resolveVerifiedStudentIdentity(
		ctx, in.StudentSsoID, in.StudentName, in.StudentNISN, in.ClassName,
	)
	urgency := strings.ToUpper(strings.TrimSpace(in.Urgency))
	if urgency != UrgencyUrgent && urgency != UrgencyCrisis {
		urgency = UrgencyNormal
	}

	// Auto-resolve Guru BK from strict rombel plotting.
	counselorID := ""
	counselorName := ""
	if plot, err := u.FindPlotByClass(ctx, year, sem, className); err == nil && plot != nil {
		counselorID = plot.CounselorSsoID
		counselorName = plot.CounselorName
	}

	now := time.Now()
	appt := &BKAppointment{
		ID:             newID("bka"),
		AcademicYear:   year,
		Semester:       sem,
		StudentSsoID:   strings.TrimSpace(in.StudentSsoID),
		StudentNISN:    studentNISN,
		StudentName:    studentName,
		ClassName:      className,
		CounselorSsoID: counselorID,
		CounselorName:  counselorName,
		AISessionID:    strings.TrimSpace(in.AISessionID),
		Topic:          strings.TrimSpace(in.Topic),
		Description:    strings.TrimSpace(in.Description),
		PreferredDate:  strings.TrimSpace(in.PreferredDate),
		PreferredTime:  strings.TrimSpace(in.PreferredTime),
		ScheduledDate:  strings.TrimSpace(in.PreferredDate),
		ScheduledTime:  strings.TrimSpace(in.PreferredTime),
		Location:       DefaultLocationFromEnv(),
		Status:         ApptPending,
		Urgency:        urgency,
		CreatedAt:      now,
		UpdatedAt:      now,
	}
	if err := u.repo.CreateAppointment(ctx, appt); err != nil {
		return nil, err
	}
	return appt, nil
}

func (u *useCase) ListAppointments(ctx context.Context, studentSsoID, counselorSsoID, status string) ([]BKAppointment, error) {
	sid := strings.TrimSpace(studentSsoID)
	cid := strings.TrimSpace(counselorSsoID)
	st := strings.TrimSpace(status)
	if sid != "" {
		return u.repo.ListAppointments(ctx, sid, cid, st)
	}
	if cid == "" {
		return []BKAppointment{}, nil
	}
	all, err := u.repo.ListAppointments(ctx, "", "", st)
	if err != nil {
		return nil, err
	}
	out := make([]BKAppointment, 0, len(all))
	for _, a := range all {
		if strings.EqualFold(strings.TrimSpace(a.CounselorSsoID), cid) {
			out = append(out, a)
		} else if strings.TrimSpace(a.CounselorSsoID) == "" && u.counselorCanHandleClass(ctx, cid, a.AcademicYear, a.Semester, a.ClassName) {
			out = append(out, a)
		}
	}
	return out, nil
}

func (u *useCase) UpdateAppointment(ctx context.Context, in UpdateAppointmentInput) (*BKAppointment, error) {
	appt, err := u.repo.GetAppointmentByID(ctx, strings.TrimSpace(in.ID))
	if err != nil {
		return nil, err
	}
	if appt == nil {
		return nil, ErrNotFound
	}

	nextStatus := strings.ToUpper(strings.TrimSpace(in.Status))
	role := strings.ToUpper(strings.TrimSpace(in.ActorRole))

	// Student can only cancel their own appointment
	if role == "SISWA" || role == "STUDENT" || role == "MURID" {
		if appt.StudentSsoID != strings.TrimSpace(in.ActorSsoID) {
			return nil, ErrForbidden
		}
		if nextStatus != ApptCancelled {
			return nil, ErrForbidden
		}
		appt.Status = ApptCancelled
		appt.UpdatedAt = time.Now()
		if err := u.repo.UpdateAppointment(ctx, appt); err != nil {
			return nil, err
		}
		return appt, nil
	}

	if strings.TrimSpace(appt.CounselorSsoID) != "" {
		if !strings.EqualFold(strings.TrimSpace(appt.CounselorSsoID), strings.TrimSpace(in.ActorSsoID)) {
			return nil, ErrForbidden
		}
	} else {
		if !u.counselorCanHandleClass(ctx, in.ActorSsoID, appt.AcademicYear, appt.Semester, appt.ClassName) {
			return nil, ErrForbidden
		}
		appt.CounselorSsoID = strings.TrimSpace(in.ActorSsoID)
	}

	switch nextStatus {
	case ApptPending, ApptConfirmed, ApptCompleted, ApptCancelled, ApptRescheduled:
		appt.Status = nextStatus
	case "":
	default:
		return nil, fmt.Errorf("%w: status appointment tidak dikenali", ErrInvalid)
	}

	if d := strings.TrimSpace(in.ScheduledDate); d != "" {
		appt.ScheduledDate = d
	}
	if t := strings.TrimSpace(in.ScheduledTime); t != "" {
		appt.ScheduledTime = t
	}
	if loc := strings.TrimSpace(in.Location); loc != "" {
		appt.Location = loc
	}
	if reply := strings.TrimSpace(in.CounselorReply); reply != "" {
		appt.CounselorReply = reply
	}
	appt.UpdatedAt = time.Now()

	if err := u.repo.UpdateAppointment(ctx, appt); err != nil {
		return nil, err
	}
	return appt, nil
}

func normalizeCategory(v string) string {
	switch strings.ToUpper(strings.TrimSpace(v)) {
	case CategorySosial:
		return CategorySosial
	case CategoryBelajar:
		return CategoryBelajar
	case CategoryKarir:
		return CategoryKarir
	default:
		return CategoryPribadi
	}
}

func (u *useCase) CreateSessionRecord(ctx context.Context, in CreateSessionRecordInput) (*BKSessionRecord, error) {
	if strings.TrimSpace(in.StudentName) == "" || (strings.TrimSpace(in.StudentSsoID) == "" && strings.TrimSpace(in.StudentNISN) == "") {
		return nil, fmt.Errorf("%w: identitas siswa wajib diisi", ErrInvalid)
	}
	year, sem := DefaultPeriod(in.AcademicYear, in.Semester)
	sessionDate := strings.TrimSpace(in.SessionDate)
	if sessionDate == "" {
		sessionDate = time.Now().Format("2006-01-02")
	}
	now := time.Now()
	rec := &BKSessionRecord{
		ID:                    newID("bkr"),
		AppointmentID:         strings.TrimSpace(in.AppointmentID),
		AcademicYear:          year,
		Semester:              sem,
		StudentSsoID:          strings.TrimSpace(in.StudentSsoID),
		StudentNISN:           strings.TrimSpace(in.StudentNISN),
		StudentName:           strings.TrimSpace(in.StudentName),
		ClassName:             NormalizeClassName(in.ClassName),
		CounselorSsoID:        strings.TrimSpace(in.CounselorSsoID),
		CounselorName:         strings.TrimSpace(in.CounselorName),
		SessionDate:           sessionDate,
		Category:              normalizeCategory(in.Category),
		PrivateCounselorNotes: strings.TrimSpace(in.PrivateCounselorNotes),
		StudentResume:         strings.TrimSpace(in.StudentResume),
		StudentFeedback:       strings.TrimSpace(in.StudentFeedback),
		FollowUpPlan:          strings.TrimSpace(in.FollowUpPlan),
		CreatedAt:             now,
		UpdatedAt:             now,
	}
	if err := u.repo.CreateSessionRecord(ctx, rec); err != nil {
		return nil, err
	}

	// If linked to an appointment, mark appointment COMPLETED cleanly.
	if rec.AppointmentID != "" {
		if appt, err := u.repo.GetAppointmentByID(ctx, rec.AppointmentID); err == nil && appt != nil {
			appt.Status = ApptCompleted
			appt.UpdatedAt = time.Now()
			_ = u.repo.UpdateAppointment(ctx, appt)
		}
	}
	u.recordAudit(ctx, rec.CounselorSsoID, "GURU_BK", "CREATE_SESSION_RECORD", "SESSION_RECORD", rec.ID)

	return rec, nil
}

func (u *useCase) UpdateSessionRecord(ctx context.Context, in UpdateSessionRecordInput) (*BKSessionRecord, error) {
	rec, err := u.repo.GetSessionRecordByID(ctx, strings.TrimSpace(in.ID))
	if err != nil {
		return nil, err
	}
	if rec == nil {
		return nil, ErrNotFound
	}
	if !strings.EqualFold(strings.TrimSpace(rec.CounselorSsoID), strings.TrimSpace(in.ActorCounselorSsoID)) {
		return nil, ErrForbidden
	}
	if strings.TrimSpace(in.Category) != "" {
		rec.Category = normalizeCategory(in.Category)
	}
	if strings.TrimSpace(in.SessionDate) != "" {
		rec.SessionDate = strings.TrimSpace(in.SessionDate)
	}
	rec.PrivateCounselorNotes = strings.TrimSpace(in.PrivateCounselorNotes)
	rec.StudentResume = strings.TrimSpace(in.StudentResume)
	rec.StudentFeedback = strings.TrimSpace(in.StudentFeedback)
	rec.FollowUpPlan = strings.TrimSpace(in.FollowUpPlan)
	rec.UpdatedAt = time.Now()

	if err := u.repo.UpdateSessionRecord(ctx, rec); err != nil {
		return nil, err
	}
	u.recordAudit(ctx, in.ActorCounselorSsoID, "GURU_BK", "UPDATE_SESSION_RECORD", "SESSION_RECORD", rec.ID)
	return rec, nil
}

func (u *useCase) ListMyPublicSessionRecords(ctx context.Context, studentSsoID, studentNISN string) ([]PublicSessionRecord, error) {
	id := strings.TrimSpace(studentSsoID)
	nisn := strings.TrimSpace(studentNISN)
	if nisn == "" && id != "" && u.sso != nil {
		if st, err := u.sso.FindStudent(ctx, ssoclient.AuthHeaderFromContext(ctx), id); err == nil && st != nil {
			nisn = strings.TrimSpace(st.NISN)
		}
	}
	rows, err := u.repo.ListSessionRecords(ctx, id, nisn, "")
	if err != nil {
		return nil, err
	}
	out := make([]PublicSessionRecord, 0, len(rows))
	for _, row := range rows {
		out = append(out, row.ToPublic())
	}
	return out, nil
}

func (u *useCase) ListCounselorSessionRecords(ctx context.Context, actorCounselorSsoID, studentSsoID, studentNISN string) ([]BKSessionRecord, error) {
	cid := strings.TrimSpace(actorCounselorSsoID)
	if cid == "" {
		return nil, ErrForbidden
	}
	rows, err := u.repo.ListSessionRecords(ctx, strings.TrimSpace(studentSsoID), strings.TrimSpace(studentNISN), cid)
	if err != nil {
		return nil, err
	}
	u.recordAudit(ctx, cid, "GURU_BK", "LIST_COUNSELOR_RECORDS", "SESSION_RECORD", "")
	return rows, nil
}

func (u *useCase) recordAudit(ctx context.Context, fallbackActorID, fallbackRole, action, resourceType, resourceID string) {
	actorID := strings.TrimSpace(fallbackActorID)
	actorRole := strings.TrimSpace(fallbackRole)
	ipAddr := ""
	userAgent := ""
	if meta, ok := AuditMetaFromContext(ctx); ok {
		if strings.TrimSpace(meta.ActorSsoID) != "" {
			actorID = strings.TrimSpace(meta.ActorSsoID)
		}
		if strings.TrimSpace(meta.ActorRole) != "" {
			actorRole = strings.TrimSpace(meta.ActorRole)
		}
		ipAddr = strings.TrimSpace(meta.IPAddress)
		userAgent = strings.TrimSpace(meta.UserAgent)
	}
	if len(userAgent) > 250 {
		userAgent = userAgent[:250]
	}
	if actorID == "" {
		return
	}
	_ = u.repo.CreateAccessAuditLog(ctx, &AccessAuditLog{
		ID:           newID("bkaud"),
		ActorSsoID:   actorID,
		ActorRole:    actorRole,
		Action:       action,
		ResourceType: resourceType,
		ResourceID:   resourceID,
		IPAddress:    ipAddr,
		UserAgent:    userAgent,
		CreatedAt:    time.Now(),
	})
}

func (u *useCase) ListMyAccessAuditLogs(ctx context.Context, counselorSsoID string, limit int) ([]AccessAuditLog, error) {
	cid := strings.TrimSpace(counselorSsoID)
	if cid == "" {
		return nil, ErrForbidden
	}
	return u.repo.ListAccessAuditLogs(ctx, cid, limit)
}

func (u *useCase) RunRetentionCleanup(ctx context.Context) (int64, error) {
	days := BKRetentionDaysFromEnv()
	cutoff := time.Now().AddDate(0, 0, -days)
	return u.repo.PurgeExpiredNonCrisisMessages(ctx, cutoff)
}

// StartRetentionWorker periodically anonymizes expired non-crisis BK chat sessions per BK_AI_RETENTION_DAYS.
func StartRetentionWorker(ctx context.Context, uc UseCase) {
	if uc == nil {
		return
	}
	go func() {
		select {
		case <-ctx.Done():
			return
		case <-time.After(30 * time.Second):
		}
		if count, err := uc.RunRetentionCleanup(ctx); err != nil {
			log.Printf("bk retention cleanup error: %v", err)
		} else if count > 0 {
			log.Printf("bk retention cleanup anonymized %d expired non-crisis sessions", count)
		}

		ticker := time.NewTicker(24 * time.Hour)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				if count, err := uc.RunRetentionCleanup(ctx); err != nil {
					log.Printf("bk retention cleanup error: %v", err)
				} else if count > 0 {
					log.Printf("bk retention cleanup anonymized %d expired non-crisis sessions", count)
				}
			}
		}
	}()
}
