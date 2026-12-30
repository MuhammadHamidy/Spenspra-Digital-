package usecase

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/presensi/domain"
)

type useCase struct {
	repo            domain.Repository
	meetingProvider domain.MeetingCatalogProvider
}

func NewUseCase(repo domain.Repository) domain.UseCase {
	return &useCase{repo: repo}
}

func NewUseCaseWithMeetingProvider(repo domain.Repository, mp domain.MeetingCatalogProvider) domain.UseCase {
	return &useCase{repo: repo, meetingProvider: mp}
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

func deriveSubjectCode(rawCode, subjectName string) string {
	c := strings.ToUpper(strings.TrimSpace(rawCode))
	if c != "" {
		return c
	}
	name := strings.ToUpper(strings.TrimSpace(subjectName))
	if name == "" {
		return ""
	}
	words := strings.Fields(name)
	if len(words) == 1 {
		if len(words[0]) > 6 {
			return words[0][:6]
		}
		return words[0]
	}
	var b strings.Builder
	for _, w := range words {
		if len(w) > 0 && b.Len() < 6 {
			b.WriteByte(w[0])
		}
	}
	return b.String()
}

func matchTeacherRef(row domain.BulkScheduleRow, teachers []domain.TeacherRef) (string, string) {
	if strings.TrimSpace(row.TeacherSsoID) != "" {
		targetID := strings.TrimSpace(row.TeacherSsoID)
		for _, t := range teachers {
			if strings.EqualFold(t.ID, targetID) {
				return t.ID, t.FullName
			}
		}
		name := strings.TrimSpace(row.TeacherName)
		if name == "" {
			name = targetID
		}
		return targetID, name
	}

	q := strings.ToLower(strings.TrimSpace(row.TeacherQuery))
	if q == "" {
		q = strings.ToLower(strings.TrimSpace(row.TeacherName))
	}
	if q == "" {
		return "", ""
	}

	// Exact match by NIP, Username, or FullName
	for _, t := range teachers {
		if (t.NIP != "" && strings.EqualFold(t.NIP, q)) ||
			(t.Username != "" && strings.EqualFold(t.Username, q)) ||
			strings.EqualFold(strings.TrimSpace(t.FullName), q) {
			return t.ID, t.FullName
		}
	}
	// Substring fallback on FullName (ignore placeholder template text)
	if !strings.Contains(q, "isi nama") {
		for _, t := range teachers {
			if strings.Contains(strings.ToLower(t.FullName), q) {
				return t.ID, t.FullName
			}
		}
	}
	return "", ""
}

func (u *useCase) ImportSchedules(ctx context.Context, req domain.BulkScheduleImportRequest) (*domain.BulkScheduleImportResponse, error) {
	if len(req.Rows) == 0 {
		return nil, errors.New("tidak ada baris jadwal yang dikirim untuk diimpor")
	}

	year := defaultYear(req.AcademicYear)
	sem := defaultSemester(req.Semester)

	teachers, _ := u.repo.ListTeachers(ctx)
	seenSlot := make(map[string]int)
	seenTeacherSlot := make(map[string]string)

	resp := &domain.BulkScheduleImportResponse{
		DryRun:    req.DryRun,
		TotalRows: len(req.Rows),
		Results:   make([]domain.BulkScheduleRowResult, 0, len(req.Rows)),
	}

	for idx, row := range req.Rows {
		rowNum := row.RowNumber
		if rowNum <= 0 {
			rowNum = idx + 1
		}
		day := row.DayOfWeek
		if day <= 0 && strings.TrimSpace(row.Day) != "" {
			day = domain.ParseDayOfWeek(row.Day)
		}
		if day < 1 || day > 6 {
			resp.ErrorCount++
			resp.Results = append(resp.Results, domain.BulkScheduleRowResult{
				RowNumber: rowNum,
				Valid:     false,
				Status:    "ERROR",
				Message:   fmt.Sprintf("Hari '%s' tidak valid (gunakan Senin–Sabtu atau angka 1–6)", row.Day),
			})
			continue
		}
		if row.PeriodNumber < 1 || row.PeriodNumber > 16 {
			resp.ErrorCount++
			resp.Results = append(resp.Results, domain.BulkScheduleRowResult{
				RowNumber: rowNum,
				Valid:     false,
				Status:    "ERROR",
				Message:   "Jam Ke (JP) minimal 1",
			})
			continue
		}
		className := strings.TrimSpace(row.ClassName)
		if className == "" {
			resp.ErrorCount++
			resp.Results = append(resp.Results, domain.BulkScheduleRowResult{
				RowNumber: rowNum,
				Valid:     false,
				Status:    "ERROR",
				Message:   "Kolom Kelas wajib diisi",
			})
			continue
		}
		subjectName := strings.TrimSpace(row.SubjectName)
		subjectCode := deriveSubjectCode(row.SubjectCode, subjectName)
		if subjectCode == "" {
			resp.ErrorCount++
			resp.Results = append(resp.Results, domain.BulkScheduleRowResult{
				RowNumber: rowNum,
				Valid:     false,
				Status:    "ERROR",
				Message:   "Kode Mapel atau Nama Mapel wajib diisi",
			})
			continue
		}
		if subjectName == "" {
			subjectName = subjectCode
		}

		teacherID, teacherName := matchTeacherRef(row, teachers)
		if teacherID == "" {
			qLabel := strings.TrimSpace(row.TeacherQuery)
			if qLabel == "" {
				qLabel = strings.TrimSpace(row.TeacherName)
			}
			msg := "Kolom Nama/NIP Guru wajib diisi sesuai data SSO"
			if qLabel != "" {
				msg = fmt.Sprintf("Guru '%s' tidak ditemukan di data SSO", qLabel)
			}
			resp.ErrorCount++
			resp.Results = append(resp.Results, domain.BulkScheduleRowResult{
				RowNumber: rowNum,
				Valid:     false,
				Status:    "ERROR",
				Message:   msg,
			})
			continue
		}

		slotKey := fmt.Sprintf("%d|%d|%s", day, row.PeriodNumber, strings.ToUpper(className))
		if prevRow, dup := seenSlot[slotKey]; dup {
			resp.ErrorCount++
			resp.Results = append(resp.Results, domain.BulkScheduleRowResult{
				RowNumber: rowNum,
				Valid:     false,
				Status:    "ERROR",
				Message:   fmt.Sprintf("Bentrok slot kelas %s (%s JP %d) dengan baris #%d", className, domain.DayNameFromNumber(day), row.PeriodNumber, prevRow),
			})
			continue
		}
		seenSlot[slotKey] = rowNum

		teacherSlotKey := fmt.Sprintf("%d|%d|%s", day, row.PeriodNumber, teacherID)
		if prevClass, conflict := seenTeacherSlot[teacherSlotKey]; conflict && !strings.EqualFold(prevClass, className) {
			resp.ErrorCount++
			resp.Results = append(resp.Results, domain.BulkScheduleRowResult{
				RowNumber: rowNum,
				Valid:     false,
				Status:    "ERROR",
				Message:   fmt.Sprintf("Bentrok jadwal guru %s (%s JP %d sudah mengajar di kelas %s)", teacherName, domain.DayNameFromNumber(day), row.PeriodNumber, prevClass),
			})
			continue
		}
		seenTeacherSlot[teacherSlotKey] = className

		startTime := strings.TrimSpace(row.StartTime)
		endTime := strings.TrimSpace(row.EndTime)
		if startTime == "" {
			startTime = "07:00"
		}
		if endTime == "" {
			endTime = "07:40"
		}

		now := time.Now()
		sched := &domain.LessonSchedule{
			ID:           newID("lsch"),
			AcademicYear: year,
			Semester:     sem,
			DayOfWeek:    day,
			PeriodNumber: row.PeriodNumber,
			StartTime:    startTime,
			EndTime:      endTime,
			ClassName:    className,
			SubjectCode:  subjectCode,
			SubjectName:  subjectName,
			TeacherSsoID: teacherID,
			TeacherName:  teacherName,
			RoomName:     strings.TrimSpace(row.RoomName),
			IsActive:     true,
			CreatedAt:    now,
			UpdatedAt:    now,
		}

		if !req.DryRun {
			if err := u.repo.UpsertSchedule(ctx, sched); err != nil {
				resp.ErrorCount++
				resp.Results = append(resp.Results, domain.BulkScheduleRowResult{
					RowNumber: rowNum,
					Valid:     false,
					Status:    "ERROR",
					Message:   "Gagal menyimpan ke database: " + err.Error(),
				})
				continue
			}
			resp.ImportedCount++
			resp.ValidCount++
			resp.Results = append(resp.Results, domain.BulkScheduleRowResult{
				RowNumber: rowNum,
				Valid:     true,
				Status:    "IMPORTED",
				Message:   fmt.Sprintf("%s JP %d · %s (%s)", domain.DayNameFromNumber(day), row.PeriodNumber, className, teacherName),
				Schedule:  sched,
			})
		} else {
			resp.ValidCount++
			resp.Results = append(resp.Results, domain.BulkScheduleRowResult{
				RowNumber: rowNum,
				Valid:     true,
				Status:    "VALID",
				Message:   fmt.Sprintf("Siap diimpor: %s JP %d · %s (%s)", domain.DayNameFromNumber(day), row.PeriodNumber, className, teacherName),
				Schedule:  sched,
			})
		}
	}

	return resp, nil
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
	periodNum, endPeriodNum := domain.NormalizePeriodRange(periodNum, req.EndPeriodNumber)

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

	normDelivery, err := domain.NormalizeDeliveryStatus(req.DeliveryStatus)
	if err != nil {
		return nil, err
	}
	var meetingPtr *string
	meetingNumber := req.MeetingNumber
	if req.MeetingID != nil && strings.TrimSpace(*req.MeetingID) != "" {
		val := strings.TrimSpace(*req.MeetingID)
		meetingPtr = &val
	}
	topicSummary := strings.TrimSpace(req.TopicSummary)
	cpTpRef := strings.TrimSpace(req.CpTpRef)

	if !req.SkipModuleAutoFill && meetingPtr == nil && topicSummary == "" && u.meetingProvider != nil {
		if sug, sErr := u.GetSuggestedMeetings(ctx, className, subjectCode, subjectName, year, sem, actorID); sErr == nil && sug != nil && sug.Suggested != nil {
			sm := sug.Suggested
			mid := sm.MeetingID
			meetingPtr = &mid
			meetingNumber = sm.MeetingNumber
			if docPtr == nil && sm.DocumentID != "" {
				did := sm.DocumentID
				docPtr = &did
			}
			if sm.Material != "" {
				topicSummary = sm.Material
			} else if sm.ATPMateri != "" {
				topicSummary = sm.ATPMateri
			} else if sm.Focus != "" {
				topicSummary = sm.Focus
			}
			if cpTpRef == "" {
				cpTpRef = fmt.Sprintf("[%s] %s — Pertemuan %d", sm.DocType, sm.DocumentTitle, sm.MeetingNumber)
				detail := sm.Objective
				if detail == "" {
					detail = sm.ATPTP
				}
				if detail == "" {
					detail = sm.ATPMateri
				}
				if detail != "" {
					cpTpRef += ": " + detail
				}
			}
		}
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
		MeetingID:             meetingPtr,
		MeetingNumber:         meetingNumber,
		DeliveryStatus:        normDelivery,
		AcademicYear:          year,
		Semester:              sem,
		SessionDate:           dateStr,
		DayOfWeek:             dayNum,
		PeriodNumber:          periodNum,
		EndPeriodNumber:       endPeriodNum,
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
		TopicSummary:          topicSummary,
		CpTpRef:               cpTpRef,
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

	normDelivery, err := domain.NormalizeDeliveryStatus(req.DeliveryStatus)
	if err != nil {
		return nil, err
	}

	photoData, err := domain.ValidateTeachingPhotoDataURL(req.TeachingPhotoData)
	if err != nil {
		return nil, err
	}

	if err := u.repo.UpdateJournalAndAttendances(
		ctx,
		journal.ID,
		strings.TrimSpace(req.TopicSummary),
		strings.TrimSpace(req.CpTpRef),
		req.TeachingDocID,
		req.MeetingID,
		req.MeetingNumber,
		normDelivery,
		items,
	); err != nil {
		return nil, err
	}

	if req.PeriodNumber > 0 || req.EndPeriodNumber > 0 || strings.TrimSpace(req.StartTime) != "" || strings.TrimSpace(req.EndTime) != "" || req.ClearTeachingPhoto || photoData != "" {
		extra := domain.JournalExtraUpdate{
			StartTime:          strings.TrimSpace(req.StartTime),
			EndTime:            strings.TrimSpace(req.EndTime),
			ClearTeachingPhoto: req.ClearTeachingPhoto,
		}
		if req.PeriodNumber > 0 || req.EndPeriodNumber > 0 {
			startP := req.PeriodNumber
			if startP <= 0 {
				startP = journal.PeriodNumber
			}
			endP := req.EndPeriodNumber
			if endP <= 0 {
				endP = startP
			}
			startP, endP = domain.NormalizePeriodRange(startP, endP)
			extra.PeriodNumber = startP
			extra.EndPeriodNumber = endP
		}
		if !req.ClearTeachingPhoto && photoData != "" {
			extra.TeachingPhotoData = photoData
			if photoData != journal.TeachingPhotoData || journal.TeachingPhotoTakenAt == nil {
				takenAt := now
				extra.TeachingPhotoTakenAt = &takenAt
			} else {
				extra.TeachingPhotoTakenAt = journal.TeachingPhotoTakenAt
			}
		}
		if err := u.repo.UpdateJournalExtra(ctx, journal.ID, extra); err != nil {
			return nil, err
		}
	}

	return u.GetJournalDetail(ctx, journal.ID)
}

func (u *useCase) GetSuggestedMeetings(
	ctx context.Context,
	className, subjectCode, subjectName, academicYear, semester, teacherID string,
) (*domain.SuggestedMeetingsResponse, error) {
	cls := strings.TrimSpace(className)
	grade := domain.ExtractGradeLevel(cls)
	sc := strings.ToUpper(strings.TrimSpace(subjectCode))
	sn := strings.TrimSpace(subjectName)

	resp := &domain.SuggestedMeetingsResponse{
		ClassName:   cls,
		GradeLevel:  grade,
		SubjectCode: sc,
		SubjectName: sn,
		Meetings:    []domain.SuggestedMeetingItem{},
	}
	if u.meetingProvider == nil || (sc == "" && sn == "") {
		return resp, nil
	}

	catalog, err := u.meetingProvider.ListApprovedModuleMeetings(ctx, sc, sn, grade, strings.TrimSpace(academicYear), strings.TrimSpace(semester), strings.TrimSpace(teacherID))
	if err != nil {
		return nil, err
	}
	if len(catalog) == 0 {
		return resp, nil
	}

	progressRows, err := u.repo.ListClassMeetingProgress(ctx, cls, sc)
	if err != nil {
		return nil, err
	}
	latestByMeeting := make(map[string]domain.MeetingProgressRow, len(progressRows))
	for _, row := range progressRows {
		mid := strings.TrimSpace(row.MeetingID)
		if mid == "" {
			continue
		}
		// Progress rows ordered newest-first; keep first seen per meeting_id.
		if _, exists := latestByMeeting[mid]; !exists {
			latestByMeeting[mid] = row
		}
	}

	docSeen := make(map[string]bool)
	var suggestedIdx = -1
	items := make([]domain.SuggestedMeetingItem, 0, len(catalog))
	for i, c := range catalog {
		docSeen[c.DocumentID] = true
		status := domain.DeliveryStatusBelum
		lastDate := ""
		lastJournal := ""
		if p, ok := latestByMeeting[c.MeetingID]; ok {
			if st := strings.ToUpper(strings.TrimSpace(p.DeliveryStatus)); st == domain.DeliveryStatusSelesai || st == domain.DeliveryStatusSebagian || st == domain.DeliveryStatusBelum {
				status = st
			}
			lastDate = p.SessionDate
			lastJournal = p.JournalID
		}
		durMinutes := c.DurationMinutes
		if durMinutes <= 0 && c.JP > 0 {
			durMinutes = c.JP * 40
		}
		item := domain.SuggestedMeetingItem{
			DocumentID:             c.DocumentID,
			DocumentTitle:          c.DocumentTitle,
			DocType:                c.DocType,
			Version:                c.Version,
			SubjectCode:            c.SubjectCode,
			SubjectName:            c.SubjectName,
			GradeLevel:             c.GradeLevel,
			TeacherName:            c.TeacherName,
			PrincipalSignatureCode: c.PrincipalSignatureCode,
			MeetingID:              c.MeetingID,
			MeetingNumber:          c.MeetingNumber,
			JP:                     c.JP,
			DurationMinutes:        durMinutes,
			ATPRowID:               c.ATPRowID,
			ATPMateri:              c.ATPMateri,
			ATPTP:                  c.ATPTP,
			Focus:                  c.Focus,
			Objective:              c.Objective,
			Material:               c.Material,
			Activities:             c.Activities,
			Pendahuluan:            c.Pendahuluan,
			IntiMemahami:           c.IntiMemahami,
			IntiMengaplikasi:       c.IntiMengaplikasi,
			IntiMerefleksi:         c.IntiMerefleksi,
			Penutup:                c.Penutup,
			Assessment:             c.Assessment,
			DeliveryStatus:         status,
			LastSessionDate:        lastDate,
			LastJournalID:          lastJournal,
		}
		if suggestedIdx == -1 && status != domain.DeliveryStatusSelesai {
			suggestedIdx = i
			item.IsRecommended = true
		}
		items = append(items, item)
	}

	resp.ApprovedModuleCount = len(docSeen)
	resp.Meetings = items
	if suggestedIdx >= 0 {
		sug := items[suggestedIdx]
		resp.Suggested = &sug
	}
	return resp, nil
}

func (u *useCase) ListCpTpOptions(ctx context.Context, subjectCode, className, academicYear, semester, teacherID string) ([]domain.TeachingDocCpTpOption, error) {
	return u.repo.ListCpTpOptions(
		ctx,
		strings.TrimSpace(subjectCode),
		strings.TrimSpace(className),
		strings.TrimSpace(academicYear),
		strings.TrimSpace(semester),
		strings.TrimSpace(teacherID),
	)
}

func (u *useCase) GetStudentLearningLog(ctx context.Context, studentID, nisn, className, academicYear, semester, sessionDate, dateFrom, dateTo string, limit int) (*domain.StudentLearningLogResponse, error) {
	if strings.TrimSpace(className) == "" {
		return &domain.StudentLearningLogResponse{
			ClassName:    "",
			AcademicYear: defaultYear(academicYear),
			Semester:     defaultSemester(semester),
			Summary:      map[string]int{"TOTAL": 0},
			Logs:         []domain.StudentLearningLogItem{},
		}, nil
	}
	return u.repo.GetStudentLearningLog(
		ctx,
		strings.TrimSpace(studentID),
		strings.TrimSpace(nisn),
		strings.TrimSpace(className),
		strings.TrimSpace(academicYear),
		strings.TrimSpace(semester),
		strings.TrimSpace(sessionDate),
		strings.TrimSpace(dateFrom),
		strings.TrimSpace(dateTo),
		limit,
	)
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
	rows := make([]*domain.StudentRaporAttendance, 0, len(recap.Suggestions))
	for _, s := range recap.Suggestions {
		rows = append(rows, &domain.StudentRaporAttendance{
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
