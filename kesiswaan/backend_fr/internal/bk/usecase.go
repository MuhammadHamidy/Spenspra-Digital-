package bk

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"
)

var (
	ErrForbidden = errors.New("akses ditolak")
	ErrNotFound  = errors.New("data tidak ditemukan")
	ErrInvalid   = errors.New("input tidak valid")
)

type useCase struct {
	repo Repository
	ai   AIClient
}

func NewUseCase(repo Repository, ai AIClient) UseCase {
	if ai == nil {
		ai = NewGeminiClientFromEnv()
	}
	return &useCase{repo: repo, ai: ai}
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

func (u *useCase) CreateAISession(ctx context.Context, in CreateAISessionInput) (*AISessionDetail, error) {
	if strings.TrimSpace(in.StudentSsoID) == "" {
		return nil, fmt.Errorf("%w: identitas siswa wajib ada", ErrInvalid)
	}
	year, sem := DefaultPeriod(in.AcademicYear, in.Semester)
	title := strings.TrimSpace(in.Title)
	if title == "" {
		title = "Sesi Konsultasi AI BK"
	}
	now := time.Now()
	sess := &AISession{
		ID:           newID("bks"),
		AcademicYear: year,
		Semester:     sem,
		StudentSsoID: strings.TrimSpace(in.StudentSsoID),
		StudentNISN:  strings.TrimSpace(in.StudentNISN),
		StudentName:  strings.TrimSpace(in.StudentName),
		ClassName:    NormalizeClassName(in.ClassName),
		Title:        title,
		Status:       StatusActive,
		CrisisFlag:   false,
		CreatedAt:    now,
		UpdatedAt:    now,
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
	}
	return detail, nil
}

func (u *useCase) ListMyAISessions(ctx context.Context, studentSsoID string) ([]AISession, error) {
	return u.repo.ListAISessionsByStudent(ctx, strings.TrimSpace(studentSsoID))
}

func (u *useCase) ListCrisisAISessions(ctx context.Context) ([]AISession, error) {
	return u.repo.ListCrisisAISessions(ctx)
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
	if !isOwner && !(canViewCrisis && sess.CrisisFlag) {
		return nil, ErrForbidden
	}
	msgs, err := u.repo.ListAIMessages(ctx, sess.ID)
	if err != nil {
		return nil, err
	}
	return &AISessionDetail{
		Session:  *sess,
		Messages: msgs,
	}, nil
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
	crisisMatched, crisisKW := DetectCrisis(content)

	userMsg := AIMessage{
		ID:                newID("bkm"),
		SessionID:         sess.ID,
		Role:              "USER",
		Content:           content,
		IsCrisisTriggered: crisisMatched,
		CreatedAt:         now,
	}
	if err := u.repo.CreateAIMessage(ctx, &userMsg); err != nil {
		return nil, err
	}

	plot, _ := u.FindPlotByClass(ctx, sess.AcademicYear, sess.Semester, sess.ClassName)

	var replyText string
	var replyRole string
	var modelUsed string

	if crisisMatched {
		// STRICT ZERO-TOKEN GUARD: never invoke Gemini on crisis trigger.
		replyText = BuildCrisisResponse(sess.StudentName, sess.ClassName, plot)
		replyRole = "SYSTEM_CRISIS"
		modelUsed = "zero-token-crisis-filter"

		sess.CrisisFlag = true
		sess.CrisisKeyword = crisisKW
		sess.Status = StatusEscalated
	} else {
		counselorName := ""
		if plot != nil {
			counselorName = plot.CounselorName
		}
		replyText, modelUsed, err = u.ai.GenerateCounselingReply(ctx, sess.StudentName, sess.ClassName, counselorName, history, content)
		if err != nil {
			replyText = BuildEmpatheticFallbackReply(sess.StudentName, sess.ClassName, counselorName, content)
			modelUsed = "bk-local-fallback"
		}
		replyRole = "ASSISTANT"
	}

	replyMsg := AIMessage{
		ID:                newID("bkm"),
		SessionID:         sess.ID,
		Role:              replyRole,
		Content:           replyText,
		ModelUsed:         modelUsed,
		IsCrisisTriggered: crisisMatched,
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
		Session:        *sess,
		UserMessage:    userMsg,
		ReplyMessage:   replyMsg,
		CrisisDetected: crisisMatched,
		CrisisKeyword:  crisisKW,
		AssignedPlot:   plot,
	}, nil
}

func (u *useCase) CreateAppointment(ctx context.Context, in CreateAppointmentInput) (*BKAppointment, error) {
	if strings.TrimSpace(in.StudentSsoID) == "" || strings.TrimSpace(in.Topic) == "" || strings.TrimSpace(in.PreferredDate) == "" {
		return nil, fmt.Errorf("%w: topik dan tanggal preferensi wajib diisi", ErrInvalid)
	}
	year, sem := DefaultPeriod(in.AcademicYear, in.Semester)
	className := NormalizeClassName(in.ClassName)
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
		StudentNISN:    strings.TrimSpace(in.StudentNISN),
		StudentName:    strings.TrimSpace(in.StudentName),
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
		Location:       "Ruang BK SMPN 1 Prambon",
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
	return u.repo.ListAppointments(ctx, strings.TrimSpace(studentSsoID), strings.TrimSpace(counselorSsoID), strings.TrimSpace(status))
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
	return rec, nil
}

func (u *useCase) ListMyPublicSessionRecords(ctx context.Context, studentSsoID, studentNISN string) ([]PublicSessionRecord, error) {
	rows, err := u.repo.ListSessionRecords(ctx, strings.TrimSpace(studentSsoID), strings.TrimSpace(studentNISN), "")
	if err != nil {
		return nil, err
	}
	out := make([]PublicSessionRecord, 0, len(rows))
	for _, row := range rows {
		out = append(out, row.ToPublic())
	}
	return out, nil
}

func (u *useCase) ListCounselorSessionRecords(ctx context.Context, studentSsoID, studentNISN, counselorSsoID string) ([]BKSessionRecord, error) {
	return u.repo.ListSessionRecords(ctx, strings.TrimSpace(studentSsoID), strings.TrimSpace(studentNISN), strings.TrimSpace(counselorSsoID))
}
