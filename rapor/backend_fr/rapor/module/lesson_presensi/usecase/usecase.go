package usecase

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"

	gradesDomain "github.com/rapor/rapor-be/rapor/module/grades/domain"
	"github.com/rapor/rapor-be/rapor/module/lesson_presensi/domain"
)

type useCase struct {
	repo domain.Repository
}

func NewUseCase(repo domain.Repository) domain.UseCase {
	return &useCase{repo: repo}
}

func newID(prefix string) string {
	b := make([]byte, 12)
	if _, err := rand.Read(b); err != nil {
		return fmt.Sprintf("%s-%d", prefix, time.Now().UnixNano())
	}
	return prefix + "-" + hex.EncodeToString(b)
}

func defaultYear(v string) string {
	v = strings.TrimSpace(v)
	if v == "" {
		now := time.Now()
		y := now.Year()
		if now.Month() >= time.July {
			return fmt.Sprintf("%d/%d", y, y+1)
		}
		return fmt.Sprintf("%d/%d", y-1, y)
	}
	return v
}

func defaultSemester(v string) string {
	v = strings.ToUpper(strings.TrimSpace(v))
	if v == "" {
		if time.Now().Month() >= time.July {
			return "GANJIL"
		}
		return "GENAP"
	}
	return v
}

func todayDateStr(v string) string {
	v = strings.TrimSpace(v)
	if v != "" {
		return v
	}
	return time.Now().Format("2006-01-02")
}

func clampStr(s string, maxLen int) string {
	s = strings.TrimSpace(s)
	if maxLen > 0 && len(s) > maxLen {
		return s[:maxLen]
	}
	return s
}

func countAttendanceStatuses(items []domain.LessonAttendance) map[string]int {
	counts := map[string]int{
		domain.StatusHadir:      0,
		domain.StatusSakit:      0,
		domain.StatusIzin:       0,
		domain.StatusAlpha:      0,
		domain.StatusTerlambat:  0,
		domain.StatusBolos:      0,
		domain.StatusDispensasi: 0,
		"TOTAL":                 len(items),
	}
	for _, it := range items {
		st := strings.ToUpper(strings.TrimSpace(it.Status))
		if _, ok := counts[st]; ok {
			counts[st]++
		}
	}
	return counts
}

func (u *useCase) ListSchedules(ctx context.Context, f domain.ScheduleFilter) ([]domain.LessonSchedule, error) {
	return u.repo.ListSchedules(ctx, f)
}

func (u *useCase) SaveSchedule(ctx context.Context, req domain.SaveScheduleRequest) (*domain.LessonSchedule, error) {
	if req.DayOfWeek < 1 || req.DayOfWeek > 6 {
		return nil, errors.New("day_of_week harus antara 1 (Senin) sampai 6 (Sabtu)")
	}
	if req.PeriodNumber < 1 {
		return nil, errors.New("period_number minimal jam ke-1")
	}
	className := strings.TrimSpace(req.ClassName)
	subjectCode := strings.ToUpper(strings.TrimSpace(req.SubjectCode))
	teacherID := strings.TrimSpace(req.TeacherSsoID)
	if className == "" || subjectCode == "" || teacherID == "" {
		return nil, errors.New("class_name, subject_code, dan teacher_sso_id wajib diisi")
	}

	id := strings.TrimSpace(req.ID)
	if id == "" {
		id = newID("lsch")
	}
	now := time.Now()
	s := &domain.LessonSchedule{
		ID:           id,
		AcademicYear: defaultYear(req.AcademicYear),
		Semester:     defaultSemester(req.Semester),
		DayOfWeek:    req.DayOfWeek,
		PeriodNumber: req.PeriodNumber,
		StartTime:    strings.TrimSpace(req.StartTime),
		EndTime:      strings.TrimSpace(req.EndTime),
		ClassName:    className,
		SubjectCode:  subjectCode,
		SubjectName:  strings.TrimSpace(req.SubjectName),
		TeacherSsoID: teacherID,
		TeacherName:  strings.TrimSpace(req.TeacherName),
		RoomName:     strings.TrimSpace(req.RoomName),
		IsActive:     true,
		CreatedAt:    now,
		UpdatedAt:    now,
	}
	if s.StartTime == "" {
		s.StartTime = "07:00"
	}
	if s.EndTime == "" {
		s.EndTime = "07:40"
	}
	if err := u.repo.UpsertSchedule(ctx, s); err != nil {
		return nil, err
	}
	return s, nil
}

func (u *useCase) DeleteSchedule(ctx context.Context, id string) error {
	if strings.TrimSpace(id) == "" {
		return errors.New("id jadwal wajib diisi")
	}
	return u.repo.DeleteSchedule(ctx, strings.TrimSpace(id))
}

func (u *useCase) ListDutySchedules(ctx context.Context, academicYear, semester string, dayOfWeek int) ([]domain.DutyTeacherSchedule, error) {
	return u.repo.ListDutySchedules(ctx, defaultYear(academicYear), defaultSemester(semester), dayOfWeek)
}

func (u *useCase) GetTodayDutyStatus(ctx context.Context, sessionDate, academicYear, semester, teacherID string) (*domain.TodayDutyStatus, error) {
	dateStr := todayDateStr(sessionDate)
	dayNum := domain.DayOfWeekFromDate(dateStr)
	year := defaultYear(academicYear)
	sem := defaultSemester(semester)

	list, err := u.repo.ListDutySchedules(ctx, year, sem, dayNum)
	if err != nil {
		return nil, err
	}

	isDuty := false
	for _, item := range list {
		if teacherID != "" && strings.EqualFold(item.TeacherSsoID, teacherID) {
			isDuty = true
			break
		}
	}

	return &domain.TodayDutyStatus{
		SessionDate:  dateStr,
		DayOfWeek:    dayNum,
		DayName:      domain.DayNameFromNumber(dayNum),
		IsDutyToday:  isDuty,
		DutyTeachers: list,
	}, nil
}

func (u *useCase) SaveDutySchedule(ctx context.Context, req domain.SaveDutyScheduleRequest) (*domain.DutyTeacherSchedule, error) {
	if req.DayOfWeek < 1 || req.DayOfWeek > 6 {
		return nil, errors.New("day_of_week guru piket harus antara 1 (Senin) sampai 6 (Sabtu)")
	}
	teacherID := strings.TrimSpace(req.TeacherSsoID)
	if teacherID == "" {
		return nil, errors.New("teacher_sso_id guru piket wajib diisi")
	}

	now := time.Now()
	d := &domain.DutyTeacherSchedule{
		ID:           newID("duty"),
		AcademicYear: defaultYear(req.AcademicYear),
		Semester:     defaultSemester(req.Semester),
		DayOfWeek:    req.DayOfWeek,
		TeacherSsoID: teacherID,
		TeacherName:  strings.TrimSpace(req.TeacherName),
		Notes:        strings.TrimSpace(req.Notes),
		IsActive:     true,
		CreatedAt:    now,
		UpdatedAt:    now,
	}
	if err := u.repo.UpsertDutySchedule(ctx, d); err != nil {
		return nil, err
	}
	return d, nil
}

func (u *useCase) DeleteDutySchedule(ctx context.Context, id string) error {
	if strings.TrimSpace(id) == "" {
		return errors.New("id jadwal piket wajib diisi")
	}
	return u.repo.DeleteDutySchedule(ctx, strings.TrimSpace(id))
}

func (u *useCase) ListJournals(ctx context.Context, f domain.JournalFilter) ([]domain.LessonJournal, error) {
	return u.repo.ListJournals(ctx, f)
}

func (u *useCase) OpenJournal(
	ctx context.Context,
	actorID, actorName, actorRole string,
	req domain.OpenJournalRequest,
) (*domain.JournalDetailResponse, error) {
	dateStr := todayDateStr(req.SessionDate)
	dayNum := req.DayOfWeek
	if dayNum <= 0 {
		dayNum = domain.DayOfWeekFromDate(dateStr)
	}

	year := defaultYear(req.AcademicYear)
	sem := defaultSemester(req.Semester)
	className := strings.TrimSpace(req.ClassName)
	subjectCode := strings.ToUpper(strings.TrimSpace(req.SubjectCode))
	subjectName := strings.TrimSpace(req.SubjectName)
	periodNum := req.PeriodNumber
	startTime := strings.TrimSpace(req.StartTime)
	endTime := strings.TrimSpace(req.EndTime)
	scheduledTeacherID := ""
	scheduledTeacherName := ""

	var schedPtr *string
	if strings.TrimSpace(req.ScheduleID) != "" {
		sched, err := u.repo.GetScheduleByID(ctx, strings.TrimSpace(req.ScheduleID))
		if err != nil {
			return nil, err
		}
		if sched == nil {
			return nil, errors.New("jadwal pelajaran tidak ditemukan")
		}
		schedPtr = &sched.ID
		if sched.AcademicYear != "" {
			year = sched.AcademicYear
		}
		if sched.Semester != "" {
			sem = sched.Semester
		}
		className = sched.ClassName
		subjectCode = sched.SubjectCode
		subjectName = sched.SubjectName
		periodNum = sched.PeriodNumber
		startTime = sched.StartTime
		endTime = sched.EndTime
		scheduledTeacherID = sched.TeacherSsoID
		scheduledTeacherName = sched.TeacherName
	}

	if className == "" || subjectCode == "" {
		return nil, errors.New("class_name dan subject_code wajib diisi")
	}
	if periodNum <= 0 {
		periodNum = 1
	}

	isDutyToday, _ := u.repo.IsTeacherOnDuty(ctx, year, sem, dayNum, actorID)
	resolvedSubstitute, err := domain.ValidateJournalAccess(
		actorID, actorRole, scheduledTeacherID, isDutyToday, req.IsSubstitute, req.SubstituteReason,
	)
	if err != nil {
		return nil, err
	}

	// Jika pertemuan yang sama sudah dibuka pada tanggal tersebut, langsung kembalikan detailnya
	existing, err := u.repo.FindExistingJournal(ctx, req.ScheduleID, dateStr, className, subjectCode, periodNum)
	if err != nil {
		return nil, err
	}
	if existing != nil {
		return u.GetJournalDetail(ctx, existing.ID)
	}

	subReason := strings.TrimSpace(req.SubstituteReason)
	if resolvedSubstitute && subReason == "" && isDutyToday {
		subReason = "Dibuka oleh Guru Piket Harian"
	}

	var docPtr *string
	if req.TeachingDocID != nil && strings.TrimSpace(*req.TeachingDocID) != "" {
		val := strings.TrimSpace(*req.TeachingDocID)
		docPtr = &val
	}

	if scheduledTeacherID == "" {
		scheduledTeacherID = actorID
		scheduledTeacherName = actorName
	}

	now := time.Now()
	journal := &domain.LessonJournal{
		ID:                    newID("jrn"),
		ScheduleID:            schedPtr,
		TeachingDocID:         docPtr,
		AcademicYear:          year,
		Semester:              sem,
		SessionDate:           dateStr,
		DayOfWeek:             dayNum,
		PeriodNumber:          periodNum,
		StartTime:             startTime,
		EndTime:               endTime,
		ClassName:             className,
		SubjectCode:           subjectCode,
		SubjectName:           subjectName,
		ScheduledTeacherID:    scheduledTeacherID,
		ScheduledTeacherName:  scheduledTeacherName,
		RecordedByTeacherID:   actorID,
		RecordedByTeacherName: actorName,
		IsSubstitute:          resolvedSubstitute,
		SubstituteReason:      subReason,
		TopicSummary:          strings.TrimSpace(req.TopicSummary),
		CpTpRef:               strings.TrimSpace(req.CpTpRef),
		Status:                domain.JournalStatusOpen,
		CreatedAt:             now,
		UpdatedAt:             now,
	}

	students, err := u.repo.ListClassStudents(ctx, className)
	if err != nil {
		return nil, err
	}

	attendances := make([]domain.LessonAttendance, 0, len(students))
	for _, st := range students {
		attendances = append(attendances, domain.LessonAttendance{
			ID:           newID("att"),
			JournalID:    journal.ID,
			StudentSsoID: st.ID,
			StudentNISN:  st.NISN,
			StudentName:  st.FullName,
			Status:       domain.StatusHadir,
			ReasonNote:   "",
			RecordedAt:   now,
			UpdatedBy:    actorID,
		})
	}

	if err := u.repo.CreateJournalWithAttendances(ctx, journal, attendances); err != nil {
		return nil, err
	}

	return u.GetJournalDetail(ctx, journal.ID)
}

func (u *useCase) GetJournalDetail(ctx context.Context, journalID string) (*domain.JournalDetailResponse, error) {
	journal, err := u.repo.GetJournalByID(ctx, strings.TrimSpace(journalID))
	if err != nil {
		return nil, err
	}
	if journal == nil {
		return nil, errors.New("jurnal pertemuan tidak ditemukan")
	}

	atts, err := u.repo.GetJournalAttendances(ctx, journal.ID)
	if err != nil {
		return nil, err
	}

	return &domain.JournalDetailResponse{
		Journal:     journal,
		Attendances: atts,
		Counts:      countAttendanceStatuses(atts),
	}, nil
}

func (u *useCase) authorizeExistingJournal(ctx context.Context, actorID, actorRole, journalID string) (*domain.LessonJournal, error) {
	journal, err := u.repo.GetJournalByID(ctx, strings.TrimSpace(journalID))
	if err != nil {
		return nil, err
	}
	if journal == nil {
		return nil, errors.New("jurnal pertemuan tidak ditemukan")
	}

	isDutyToday, _ := u.repo.IsTeacherOnDuty(ctx, journal.AcademicYear, journal.Semester, journal.DayOfWeek, actorID)
	if domain.IsAdminAccessRole(actorRole) ||
		strings.EqualFold(actorID, journal.RecordedByTeacherID) ||
		strings.EqualFold(actorID, journal.ScheduledTeacherID) ||
		isDutyToday {
		return journal, nil
	}
	return nil, errors.New("akses ditolak: Anda bukan guru pengampu pertemuan ini maupun guru piket hari ini")
}

func (u *useCase) UpdateJournalAttendances(
	ctx context.Context,
	actorID, actorRole, journalID string,
	req domain.UpdateJournalAttendancesRequest,
) (*domain.JournalDetailResponse, error) {
	journal, err := u.authorizeExistingJournal(ctx, actorID, actorRole, journalID)
	if err != nil {
		return nil, err
	}

	now := time.Now()
	items := make([]domain.LessonAttendance, 0, len(req.Attendances))
	for _, in := range req.Attendances {
		sid := strings.TrimSpace(in.StudentSsoID)
		if sid == "" {
			continue
		}
		statusNorm, err := domain.NormalizeAttendanceStatus(in.Status)
		if err != nil {
			return nil, err
		}
		items = append(items, domain.LessonAttendance{
			ID:           newID("att"),
			JournalID:    journal.ID,
			StudentSsoID: sid,
			StudentNISN:  strings.TrimSpace(in.StudentNISN),
			StudentName:  strings.TrimSpace(in.StudentName),
			Status:       statusNorm,
			ReasonNote:   strings.TrimSpace(in.ReasonNote),
			RecordedAt:   now,
			UpdatedBy:    actorID,
		})
	}

	if err := u.repo.UpdateJournalAndAttendances(
		ctx,
		journal.ID,
		strings.TrimSpace(req.TopicSummary),
		strings.TrimSpace(req.CpTpRef),
		items,
	); err != nil {
		return nil, err
	}

	return u.GetJournalDetail(ctx, journal.ID)
}

func (u *useCase) ScanStudentQR(
	ctx context.Context,
	actorID, actorRole, journalID, token string,
) (*domain.JournalDetailResponse, error) {
	journal, err := u.authorizeExistingJournal(ctx, actorID, actorRole, journalID)
	if err != nil {
		return nil, err
	}

	student, err := u.repo.ResolveStudentByScanToken(ctx, token)
	if err != nil {
		return nil, err
	}
	if student == nil {
		return nil, errors.New("QR Barcode atau NISN siswa tidak ditemukan")
	}

	att := &domain.LessonAttendance{
		ID:           newID("att"),
		JournalID:    journal.ID,
		StudentSsoID: student.ID,
		StudentNISN:  student.NISN,
		StudentName:  student.FullName,
		Status:       domain.StatusHadir,
		ReasonNote:   "Scan QR Kelas",
		RecordedAt:   time.Now(),
		UpdatedBy:    actorID,
	}
	if err := u.repo.UpsertSingleAttendance(ctx, att); err != nil {
		return nil, err
	}

	return u.GetJournalDetail(ctx, journal.ID)
}

func (u *useCase) CloseJournal(ctx context.Context, actorID, actorRole, journalID string) (*domain.JournalDetailResponse, error) {
	journal, err := u.authorizeExistingJournal(ctx, actorID, actorRole, journalID)
	if err != nil {
		return nil, err
	}

	if err := u.repo.CloseJournal(ctx, journal.ID, actorID); err != nil {
		return nil, err
	}
	return u.GetJournalDetail(ctx, journal.ID)
}

func (u *useCase) GetWalasRecap(ctx context.Context, className, academicYear, semester string) (*domain.WalasRecapResponse, error) {
	cls := strings.TrimSpace(className)
	if cls == "" {
		return nil, errors.New("class_name wajib diisi")
	}
	year := defaultYear(academicYear)
	sem := defaultSemester(semester)

	sources, err := u.repo.GetAttendanceRecapSources(ctx, cls, year, sem)
	if err != nil {
		return nil, err
	}

	suggestions := domain.AggregateWalasDailySIA(sources)
	return &domain.WalasRecapResponse{
		ClassName:    cls,
		AcademicYear: year,
		Semester:     sem,
		Suggestions:  suggestions,
	}, nil
}

func (u *useCase) SyncWalasRecap(ctx context.Context, className, academicYear, semester string) (*domain.WalasRecapResponse, error) {
	recap, err := u.GetWalasRecap(ctx, className, academicYear, semester)
	if err != nil {
		return nil, err
	}

	now := time.Now()
	rows := make([]*gradesDomain.StudentRaporAttendance, 0, len(recap.Suggestions))
	for _, s := range recap.Suggestions {
		rows = append(rows, &gradesDomain.StudentRaporAttendance{
			ID:           newID("sra"),
			ClassName:    clampStr(recap.ClassName, 32),
			AcademicYear: clampStr(recap.AcademicYear, 16),
			Semester:     clampStr(recap.Semester, 16),
			StudentID:    clampStr(s.StudentID, 64),
			NISN:         clampStr(s.NISN, 32),
			StudentName:  clampStr(s.StudentName, 255),
			Hadir:        s.DaysPresent,
			Sakit:        s.DaysSakit,
			Izin:         s.DaysIzin,
			Alfa:         s.DaysAlpha,
			CreatedAt:    now,
			UpdatedAt:    now,
		})
	}

	if err := u.repo.SyncWalasAttendancesToRapor(ctx, rows); err != nil {
		return nil, err
	}
	return recap, nil
}
