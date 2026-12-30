package postgresql

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/presensi/domain"
	"github.com/spenspra/kesiswaan-be/internal/ssoclient"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type repository struct {
	db        *gorm.DB
	ssoClient *ssoclient.Client
}

func NewRepository(db *gorm.DB, ssoClient *ssoclient.Client) domain.Repository {
	_ = db.Exec(`CREATE SCHEMA IF NOT EXISTS presensi`).Error
	_ = db.AutoMigrate(
		&domain.LessonSchedule{},
		&domain.DutyTeacherSchedule{},
		&domain.LessonJournal{},
		&domain.LessonAttendance{},
	)
	_ = db.Exec(`CREATE UNIQUE INDEX IF NOT EXISTS uq_presensi_lesson_schedule ON presensi.lesson_schedules (academic_year, semester, day_of_week, period_number, class_name)`).Error
	_ = db.Exec(`CREATE UNIQUE INDEX IF NOT EXISTS uq_presensi_duty_teacher ON presensi.duty_teacher_schedules (academic_year, semester, day_of_week, teacher_sso_id)`).Error
	_ = db.Exec(`CREATE UNIQUE INDEX IF NOT EXISTS uq_presensi_lesson_att ON presensi.lesson_attendances (journal_id, student_sso_id)`).Error
	_ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_presensi_journals_delivery ON presensi.lesson_journals (class_name, subject_code, meeting_id, session_date DESC, period_number DESC)`).Error
	return &repository{db: db, ssoClient: ssoClient}
}

func buildClassVariants(className string) ([]string, []string) {
	cleaned := strings.TrimSpace(strings.TrimPrefix(strings.TrimPrefix(className, "Kelas"), "kelas"))
	cleaned = strings.TrimSpace(cleaned)
	if cleaned == "" {
		return nil, nil
	}

	variantSet := make(map[string]bool)
	addVariant := func(v string) {
		v = strings.TrimSpace(v)
		if v != "" {
			variantSet[v] = true
		}
	}

	addVariant(className)
	addVariant(cleaned)
	addVariant("Kelas " + cleaned)

	roman := cleaned
	if strings.HasPrefix(roman, "7") {
		roman = strings.Replace(roman, "7", "VII-", 1)
	} else if strings.HasPrefix(roman, "8") {
		roman = strings.Replace(roman, "8", "VIII-", 1)
	} else if strings.HasPrefix(roman, "9") {
		roman = strings.Replace(roman, "9", "IX-", 1)
	}
	addVariant(roman)
	addVariant("Kelas " + roman)
	addVariant(strings.ReplaceAll(roman, "-", " "))
	addVariant("Kelas " + strings.ReplaceAll(roman, "-", " "))

	arabic := cleaned
	if strings.HasPrefix(arabic, "VII-") {
		arabic = strings.Replace(arabic, "VII-", "7", 1)
	} else if strings.HasPrefix(arabic, "VIII-") {
		arabic = strings.Replace(arabic, "VIII-", "8", 1)
	} else if strings.HasPrefix(arabic, "IX-") {
		arabic = strings.Replace(arabic, "IX-", "9", 1)
	} else if strings.HasPrefix(arabic, "VII ") {
		arabic = strings.Replace(arabic, "VII ", "7", 1)
	} else if strings.HasPrefix(arabic, "VIII ") {
		arabic = strings.Replace(arabic, "VIII ", "8", 1)
	} else if strings.HasPrefix(arabic, "IX ") {
		arabic = strings.Replace(arabic, "IX ", "9", 1)
	}
	addVariant(arabic)
	addVariant("Kelas " + arabic)

	variants := make([]string, 0, len(variantSet))
	for k := range variantSet {
		variants = append(variants, k)
	}

	classIDs := []string{
		"class-" + strings.ToLower(cleaned),
		"class-" + strings.ToLower(strings.ReplaceAll(cleaned, " ", "-")),
		"class-" + strings.ToLower(arabic),
		"class-" + strings.ToLower(strings.TrimSpace(className)),
	}

	return variants, classIDs
}

func (r *repository) ListSchedules(ctx context.Context, f domain.ScheduleFilter) ([]domain.LessonSchedule, error) {
	var list []domain.LessonSchedule
	q := r.db.WithContext(ctx).Model(&domain.LessonSchedule{}).Where("is_active = true")

	if strings.TrimSpace(f.AcademicYear) != "" {
		q = q.Where("academic_year = ?", strings.TrimSpace(f.AcademicYear))
	}
	if strings.TrimSpace(f.Semester) != "" {
		q = q.Where("UPPER(semester) = UPPER(?)", strings.TrimSpace(f.Semester))
	}
	if strings.TrimSpace(f.ClassName) != "" {
		if variants, _ := buildClassVariants(f.ClassName); len(variants) > 0 {
			q = q.Where("class_name IN ?", variants)
		}
	}
	if strings.TrimSpace(f.TeacherID) != "" {
		q = q.Where("teacher_sso_id = ?", strings.TrimSpace(f.TeacherID))
	}
	if f.DayOfWeek > 0 {
		q = q.Where("day_of_week = ?", f.DayOfWeek)
	}

	if err := q.Order("day_of_week ASC, period_number ASC, class_name ASC").Find(&list).Error; err != nil {
		return nil, err
	}
	return list, nil
}

func (r *repository) GetScheduleByID(ctx context.Context, id string) (*domain.LessonSchedule, error) {
	var s domain.LessonSchedule
	if err := r.db.WithContext(ctx).Where("id = ?", id).First(&s).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return nil, nil
		}
		return nil, err
	}
	return &s, nil
}

func (r *repository) UpsertSchedule(ctx context.Context, s *domain.LessonSchedule) error {
	return r.db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns: []clause.Column{
			{Name: "academic_year"},
			{Name: "semester"},
			{Name: "day_of_week"},
			{Name: "period_number"},
			{Name: "class_name"},
		},
		DoUpdates: clause.AssignmentColumns([]string{
			"start_time", "end_time", "subject_code", "subject_name",
			"teacher_sso_id", "teacher_name", "room_name", "is_active", "updated_at",
		}),
	}).Create(s).Error
}

func (r *repository) DeleteSchedule(ctx context.Context, id string) error {
	return r.db.WithContext(ctx).Where("id = ?", id).Delete(&domain.LessonSchedule{}).Error
}

func (r *repository) ListTeachers(ctx context.Context) ([]domain.TeacherRef, error) {
	if r.ssoClient == nil {
		return nil, nil
	}
	people, err := r.ssoClient.ListTeachers(ctx, ssoclient.AuthHeaderFromContext(ctx))
	if err != nil {
		return nil, err
	}
	out := make([]domain.TeacherRef, 0, len(people))
	for _, p := range people {
		out = append(out, domain.TeacherRef{
			ID:       p.ID,
			NIP:      p.NIP,
			FullName: p.FullName,
			Username: p.Email,
		})
	}
	return out, nil
}

func (r *repository) ListDutySchedules(ctx context.Context, academicYear, semester string, dayOfWeek int) ([]domain.DutyTeacherSchedule, error) {
	var list []domain.DutyTeacherSchedule
	q := r.db.WithContext(ctx).Model(&domain.DutyTeacherSchedule{}).Where("is_active = true")

	if strings.TrimSpace(academicYear) != "" {
		q = q.Where("academic_year = ?", strings.TrimSpace(academicYear))
	}
	if strings.TrimSpace(semester) != "" {
		q = q.Where("UPPER(semester) = UPPER(?)", strings.TrimSpace(semester))
	}
	if dayOfWeek > 0 {
		q = q.Where("day_of_week = ?", dayOfWeek)
	}

	if err := q.Order("day_of_week ASC, teacher_name ASC").Find(&list).Error; err != nil {
		return nil, err
	}
	return list, nil
}

func (r *repository) IsTeacherOnDuty(ctx context.Context, academicYear, semester string, dayOfWeek int, teacherID string) (bool, error) {
	if strings.TrimSpace(teacherID) == "" || dayOfWeek <= 0 {
		return false, nil
	}
	var count int64
	q := r.db.WithContext(ctx).Model(&domain.DutyTeacherSchedule{}).
		Where("is_active = true AND day_of_week = ? AND teacher_sso_id = ?", dayOfWeek, strings.TrimSpace(teacherID))
	if strings.TrimSpace(academicYear) != "" {
		q = q.Where("academic_year = ?", strings.TrimSpace(academicYear))
	}
	if strings.TrimSpace(semester) != "" {
		q = q.Where("UPPER(semester) = UPPER(?)", strings.TrimSpace(semester))
	}
	if err := q.Count(&count).Error; err != nil {
		return false, err
	}
	return count > 0, nil
}

func (r *repository) UpsertDutySchedule(ctx context.Context, d *domain.DutyTeacherSchedule) error {
	return r.db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns: []clause.Column{
			{Name: "academic_year"},
			{Name: "semester"},
			{Name: "day_of_week"},
			{Name: "teacher_sso_id"},
		},
		DoUpdates: clause.AssignmentColumns([]string{"teacher_name", "notes", "is_active", "updated_at"}),
	}).Create(d).Error
}

func (r *repository) DeleteDutySchedule(ctx context.Context, id string) error {
	return r.db.WithContext(ctx).Where("id = ?", id).Delete(&domain.DutyTeacherSchedule{}).Error
}

func (r *repository) FindExistingJournal(
	ctx context.Context,
	scheduleID, sessionDate, className, subjectCode string,
	periodNumber int,
) (*domain.LessonJournal, error) {
	var j domain.LessonJournal
	if strings.TrimSpace(scheduleID) != "" {
		err := r.db.WithContext(ctx).
			Where("schedule_id = ? AND session_date = ?", strings.TrimSpace(scheduleID), strings.TrimSpace(sessionDate)).
			First(&j).Error
		if err == nil {
			return &j, nil
		}
		if err != gorm.ErrRecordNotFound {
			return nil, err
		}
	}

	if strings.TrimSpace(className) != "" && strings.TrimSpace(subjectCode) != "" && periodNumber > 0 {
		variants, _ := buildClassVariants(className)
		if len(variants) == 0 {
			variants = []string{className}
		}
		err := r.db.WithContext(ctx).
			Where("session_date = ? AND class_name IN ? AND UPPER(subject_code) = UPPER(?) AND period_number <= ? AND GREATEST(COALESCE(end_period_number, 0), period_number) >= ?",
				strings.TrimSpace(sessionDate), variants, strings.TrimSpace(subjectCode), periodNumber, periodNumber).
			First(&j).Error
		if err == nil {
			return &j, nil
		}
		if err != gorm.ErrRecordNotFound {
			return nil, err
		}
	}
	return nil, nil
}

func (r *repository) CreateJournalWithAttendances(
	ctx context.Context,
	journal *domain.LessonJournal,
	attendances []domain.LessonAttendance,
) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(journal).Error; err != nil {
			return err
		}
		if len(attendances) > 0 {
			if err := tx.Create(&attendances).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

func (r *repository) ListClassStudents(ctx context.Context, className string) ([]domain.StudentAccountRef, error) {
	if r.ssoClient == nil || strings.TrimSpace(className) == "" {
		return nil, nil
	}
	people, err := r.ssoClient.ListStudentsByClass(ctx, ssoclient.AuthHeaderFromContext(ctx), className)
	if err != nil {
		return nil, err
	}
	students := make([]domain.StudentAccountRef, 0, len(people))
	for _, p := range people {
		pid := p.ID
		students = append(students, domain.StudentAccountRef{
			ID:           p.ID,
			PersonID:     &pid,
			NISN:         p.NISN,
			FullName:     p.FullName,
			ClassName:    p.ClassName,
			BarcodeToken: p.BarcodeToken,
		})
	}
	return students, nil
}

func (r *repository) GetJournalByID(ctx context.Context, id string) (*domain.LessonJournal, error) {
	var j domain.LessonJournal
	if err := r.db.WithContext(ctx).Where("id = ?", id).First(&j).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return nil, nil
		}
		return nil, err
	}
	return &j, nil
}

func (r *repository) GetJournalAttendances(ctx context.Context, journalID string) ([]domain.LessonAttendance, error) {
	var list []domain.LessonAttendance
	if err := r.db.WithContext(ctx).
		Where("journal_id = ?", journalID).
		Order("student_name ASC").
		Find(&list).Error; err != nil {
		return nil, err
	}
	return list, nil
}

func (r *repository) ListJournals(ctx context.Context, f domain.JournalFilter) ([]domain.LessonJournal, error) {
	var list []domain.LessonJournal
	q := r.db.WithContext(ctx).Model(&domain.LessonJournal{})

	if strings.TrimSpace(f.SessionDate) != "" {
		q = q.Where("session_date = ?", strings.TrimSpace(f.SessionDate))
	}
	if strings.TrimSpace(f.DateFrom) != "" {
		q = q.Where("session_date >= ?", strings.TrimSpace(f.DateFrom))
	}
	if strings.TrimSpace(f.DateTo) != "" {
		q = q.Where("session_date <= ?", strings.TrimSpace(f.DateTo))
	}
	if strings.TrimSpace(f.ClassName) != "" {
		if variants, _ := buildClassVariants(f.ClassName); len(variants) > 0 {
			q = q.Where("class_name IN ?", variants)
		}
	}
	if strings.TrimSpace(f.SubjectCode) != "" {
		q = q.Where("UPPER(subject_code) = UPPER(?)", strings.TrimSpace(f.SubjectCode))
	}
	if strings.TrimSpace(f.TeacherID) != "" {
		tid := strings.TrimSpace(f.TeacherID)
		q = q.Where("(recorded_by_teacher_id = ? OR scheduled_teacher_id = ?)", tid, tid)
	}
	if strings.TrimSpace(f.AcademicYear) != "" {
		q = q.Where("academic_year = ?", strings.TrimSpace(f.AcademicYear))
	}
	if strings.TrimSpace(f.Semester) != "" {
		q = q.Where("UPPER(semester) = UPPER(?)", strings.TrimSpace(f.Semester))
	}

	if err := q.Order("session_date DESC, period_number ASC, created_at DESC").Find(&list).Error; err != nil {
		return nil, err
	}
	return list, nil
}

func (r *repository) UpdateJournalAndAttendances(
	ctx context.Context,
	journalID, topicSummary, cpTpRef string,
	teachingDocID, meetingID *string,
	meetingNumber int,
	deliveryStatus string,
	items []domain.LessonAttendance,
) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		updates := map[string]interface{}{
			"topic_summary": topicSummary,
			"cp_tp_ref":     cpTpRef,
			"updated_at":    time.Now(),
		}
		if teachingDocID != nil && strings.TrimSpace(*teachingDocID) != "" {
			updates["teaching_doc_id"] = strings.TrimSpace(*teachingDocID)
		}
		if meetingID != nil && strings.TrimSpace(*meetingID) != "" {
			updates["meeting_id"] = strings.TrimSpace(*meetingID)
			updates["meeting_number"] = meetingNumber
		}
		if strings.TrimSpace(deliveryStatus) != "" {
			updates["delivery_status"] = strings.ToUpper(strings.TrimSpace(deliveryStatus))
		}
		if err := tx.Model(&domain.LessonJournal{}).
			Where("id = ?", journalID).
			Updates(updates).Error; err != nil {
			return err
		}

		if len(items) > 0 {
			if err := tx.Clauses(clause.OnConflict{
				Columns: []clause.Column{
					{Name: "journal_id"},
					{Name: "student_sso_id"},
				},
				DoUpdates: clause.AssignmentColumns([]string{
					"student_nisn", "student_name", "status", "reason_note", "recorded_at", "updated_by",
				}),
			}).Create(&items).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

func (r *repository) UpdateJournalExtra(ctx context.Context, journalID string, extra domain.JournalExtraUpdate) error {
	updates := map[string]interface{}{
		"updated_at": time.Now(),
	}
	if extra.PeriodNumber > 0 {
		updates["period_number"] = extra.PeriodNumber
	}
	if extra.EndPeriodNumber > 0 {
		updates["end_period_number"] = extra.EndPeriodNumber
	}
	if strings.TrimSpace(extra.StartTime) != "" {
		updates["start_time"] = strings.TrimSpace(extra.StartTime)
	}
	if strings.TrimSpace(extra.EndTime) != "" {
		updates["end_time"] = strings.TrimSpace(extra.EndTime)
	}
	if extra.ClearTeachingPhoto {
		updates["teaching_photo_data"] = ""
		updates["teaching_photo_taken_at"] = nil
	} else if strings.TrimSpace(extra.TeachingPhotoData) != "" {
		updates["teaching_photo_data"] = strings.TrimSpace(extra.TeachingPhotoData)
		if extra.TeachingPhotoTakenAt != nil {
			updates["teaching_photo_taken_at"] = *extra.TeachingPhotoTakenAt
		}
	}
	return r.db.WithContext(ctx).Model(&domain.LessonJournal{}).
		Where("id = ?", journalID).
		Updates(updates).Error
}

func (r *repository) CloseJournal(ctx context.Context, journalID, actorID string) error {
	return r.db.WithContext(ctx).Model(&domain.LessonJournal{}).
		Where("id = ?", journalID).
		Updates(map[string]interface{}{
			"status":     domain.JournalStatusClosed,
			"updated_at": time.Now(),
		}).Error
}

func (r *repository) ResolveStudentByScanToken(ctx context.Context, rawToken string) (*domain.StudentAccountRef, error) {
	token := strings.TrimSpace(rawToken)
	if token == "" || r.ssoClient == nil {
		return nil, nil
	}
	p, err := r.ssoClient.FindStudent(ctx, ssoclient.AuthHeaderFromContext(ctx), token)
	if err != nil || p == nil {
		p, err = r.ssoClient.ResolveBarcode(ctx, token)
		if err != nil || p == nil {
			return nil, err
		}
	}
	pid := p.ID
	return &domain.StudentAccountRef{
		ID:           p.ID,
		PersonID:     &pid,
		NISN:         p.NISN,
		FullName:     p.FullName,
		ClassName:    p.ClassName,
		BarcodeToken: p.BarcodeToken,
	}, nil
}

func (r *repository) UpsertSingleAttendance(ctx context.Context, att *domain.LessonAttendance) error {
	return r.db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns: []clause.Column{
			{Name: "journal_id"},
			{Name: "student_sso_id"},
		},
		DoUpdates: clause.AssignmentColumns([]string{
			"student_nisn", "student_name", "status", "reason_note", "recorded_at", "updated_by",
		}),
	}).Create(att).Error
}

func (r *repository) GetAttendanceRecapSources(ctx context.Context, className, academicYear, semester string) ([]domain.AttendanceRecapSource, error) {
	variants, _ := buildClassVariants(className)
	if len(variants) == 0 {
		variants = []string{className}
	}

	var rows []domain.AttendanceRecapSource
	q := r.db.WithContext(ctx).Table("presensi.lesson_attendances AS la").
		Select("la.student_sso_id, la.student_nisn, la.student_name, lj.session_date, la.status").
		Joins("JOIN presensi.lesson_journals AS lj ON lj.id = la.journal_id").
		Where("lj.class_name IN ?", variants)

	if strings.TrimSpace(academicYear) != "" {
		q = q.Where("lj.academic_year = ?", strings.TrimSpace(academicYear))
	}
	if strings.TrimSpace(semester) != "" {
		q = q.Where("UPPER(lj.semester) = UPPER(?)", strings.TrimSpace(semester))
	}

	if err := q.Order("la.student_name ASC, lj.session_date ASC").Scan(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

func (r *repository) SyncWalasAttendancesToRapor(ctx context.Context, rows []*domain.StudentRaporAttendance) error {
	if len(rows) == 0 || r.ssoClient == nil {
		return nil
	}
	items := make([]ssoclient.RaporAttendanceItem, 0, len(rows))
	for _, row := range rows {
		items = append(items, ssoclient.RaporAttendanceItem{
			StudentID:  row.StudentID,
			AcademicYr: row.AcademicYear,
			Semester:   row.Semester,
			Sakit:      row.Sakit,
			Izin:       row.Izin,
			Alpha:      row.Alfa,
		})
	}
	return r.ssoClient.SaveRaporAttendances(ctx, ssoclient.AuthHeaderFromContext(ctx), items)
}

type rawTeachingDocRow struct {
	ID                 string `gorm:"column:id"`
	Title              string `gorm:"column:title"`
	DocType            string `gorm:"column:doc_type"`
	SubjectCode        string `gorm:"column:subject_code"`
	SubjectName        string `gorm:"column:subject_name"`
	GradeLevel         string `gorm:"column:grade_level"`
	TeacherSsoID       string `gorm:"column:teacher_sso_id"`
	TeacherName        string `gorm:"column:teacher_name"`
	Status             string `gorm:"column:status"`
	AcademicYear       string `gorm:"column:academic_year"`
	Semester           string `gorm:"column:semester"`
	ContentJSON        []byte `gorm:"column:content_json"`
	TemplateValuesJSON []byte `gorm:"column:template_values_json"`
}

func extractJSONStringList(val interface{}) []string {
	switch v := val.(type) {
	case []interface{}:
		out := make([]string, 0, len(v))
		for _, item := range v {
			if s, ok := item.(string); ok {
				s = strings.TrimSpace(s)
				if s != "" {
					out = append(out, s)
				}
			}
		}
		return out
	case string:
		lines := strings.Split(v, "\n")
		out := make([]string, 0, len(lines))
		for _, ln := range lines {
			ln = strings.TrimSpace(ln)
			ln = strings.TrimLeft(ln, "-•* ")
			ln = strings.TrimSpace(ln)
			if ln != "" {
				out = append(out, ln)
			}
		}
		return out
	default:
		return nil
	}
}

func extractJSONStr(m map[string]interface{}, keys ...string) string {
	for _, k := range keys {
		if raw, ok := m[k]; ok {
			if s, ok := raw.(string); ok && strings.TrimSpace(s) != "" {
				return strings.TrimSpace(s)
			}
		}
	}
	return ""
}

func (r *repository) ListClassMeetingProgress(ctx context.Context, className, subjectCode string) ([]domain.MeetingProgressRow, error) {
	variants, _ := buildClassVariants(className)
	if len(variants) == 0 && strings.TrimSpace(className) != "" {
		variants = []string{strings.TrimSpace(className)}
	}
	if len(variants) == 0 {
		return []domain.MeetingProgressRow{}, nil
	}
	q := r.db.WithContext(ctx).Table("presensi.lesson_journals").
		Select("id, meeting_id, meeting_number, COALESCE(teaching_doc_id, '') AS teaching_doc_id, COALESCE(delivery_status, '') AS delivery_status, session_date, period_number").
		Where("class_name IN ? AND meeting_id IS NOT NULL AND meeting_id <> ''", variants)
	if sc := strings.TrimSpace(subjectCode); sc != "" {
		aliases := domain.SubjectCodeAliases(sc)
		if len(aliases) > 0 {
			q = q.Where("UPPER(subject_code) IN ?", aliases)
		} else {
			q = q.Where("UPPER(subject_code) = UPPER(?)", sc)
		}
	}
	var rows []domain.MeetingProgressRow
	if err := q.Order("session_date DESC, period_number DESC, updated_at DESC").Scan(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

func (r *repository) queryCpTpDocs(ctx context.Context, subjectCode, gradeLevel, academicYear, semester, teacherID string) ([]rawTeachingDocRow, error) {
	var rows []rawTeachingDocRow
	q := r.db.WithContext(ctx).Table("kurikulum.teaching_documents").
		Select("id, title, doc_type, subject_code, subject_name, grade_level, teacher_sso_id, teacher_name, status, academic_year, semester, content_json, template_values_json").
		Where("NOT (UPPER(doc_type) IN ('MODUL_AJAR','RPP') AND COALESCE(workflow_stage,'') <> '' AND UPPER(COALESCE(principal_approval_status,'')) <> 'APPROVED')")

	if sc := strings.TrimSpace(subjectCode); sc != "" {
		aliases := domain.SubjectCodeAliases(sc)
		if len(aliases) > 0 {
			q = q.Where("UPPER(subject_code) IN ?", aliases)
		} else {
			q = q.Where("UPPER(subject_code) = UPPER(?)", sc)
		}
	}
	if strings.TrimSpace(gradeLevel) != "" {
		q = q.Where("(grade_level = ? OR grade_level = '' OR UPPER(grade_level) = 'UMUM')", strings.TrimSpace(gradeLevel))
	}
	if strings.TrimSpace(academicYear) != "" {
		q = q.Where("academic_year = ?", strings.TrimSpace(academicYear))
	}
	if strings.TrimSpace(semester) != "" {
		q = q.Where("UPPER(semester) = UPPER(?)", strings.TrimSpace(semester))
	}

	orderClause := "CASE WHEN status = 'PUBLISHED' THEN 0 ELSE 1 END, updated_at DESC"
	if strings.TrimSpace(teacherID) != "" {
		q = q.Order("CASE WHEN teacher_sso_id = '" + strings.ReplaceAll(strings.TrimSpace(teacherID), "'", "''") + "' THEN 0 ELSE 1 END, " + orderClause)
	} else {
		q = q.Order(orderClause)
	}

	if err := q.Limit(25).Scan(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

func (r *repository) ListCpTpOptions(ctx context.Context, subjectCode, className, academicYear, semester, teacherID string) ([]domain.TeachingDocCpTpOption, error) {
	gradeLevel := domain.ExtractGradeLevel(className)

	rows, err := r.queryCpTpDocs(ctx, subjectCode, gradeLevel, academicYear, semester, teacherID)
	if err != nil {
		return []domain.TeachingDocCpTpOption{}, nil
	}
	if len(rows) == 0 && gradeLevel != "" {
		if fallback, fErr := r.queryCpTpDocs(ctx, subjectCode, "", academicYear, semester, teacherID); fErr == nil {
			rows = fallback
		}
	}
	if len(rows) == 0 && (academicYear != "" || semester != "") {
		if fallback, fErr := r.queryCpTpDocs(ctx, subjectCode, gradeLevel, "", "", teacherID); fErr == nil {
			rows = fallback
		}
	}

	options := make([]domain.TeachingDocCpTpOption, 0, len(rows))
	for _, row := range rows {
		var contentMap, tplMap map[string]interface{}
		if len(row.ContentJSON) > 0 {
			_ = json.Unmarshal(row.ContentJSON, &contentMap)
		}
		if len(row.TemplateValuesJSON) > 0 {
			_ = json.Unmarshal(row.TemplateValuesJSON, &tplMap)
		}

		materi := ""
		if contentMap != nil {
			if ident, ok := contentMap["identitas"].(map[string]interface{}); ok {
				materi = extractJSONStr(ident, "materi_pokok", "elemen_topik")
			}
			if materi == "" {
				materi = extractJSONStr(contentMap, "materi_pokok", "elemen_topik")
			}
		}
		if materi == "" && tplMap != nil {
			materi = extractJSONStr(tplMap, "materi_pokok", "elemen_topik", "topik")
			if materi == "" {
				if ident, ok := tplMap["identitas"].(map[string]interface{}); ok {
					materi = extractJSONStr(ident, "topik", "materi_pokok", "elemen_topik")
				}
			}
			if materi == "" {
				if atpLink, ok := tplMap["atp_link"].(map[string]interface{}); ok {
					materi = extractJSONStr(atpLink, "atp_materi", "materi")
				}
			}
		}

		cp := ""
		if contentMap != nil {
			cp = extractJSONStr(contentMap, "capaian_pembelajaran", "cp")
		}
		if cp == "" && tplMap != nil {
			cp = extractJSONStr(tplMap, "capaian_pembelajaran", "cp")
			if cp == "" {
				if cpObj, ok := tplMap["cp"].(map[string]interface{}); ok {
					cp = extractJSONStr(cpObj, "text", "cp_text")
				}
			}
		}

		var tps []string
		if contentMap != nil {
			tps = extractJSONStringList(contentMap["tujuan_pembelajaran"])
		}
		if len(tps) == 0 && tplMap != nil {
			tps = extractJSONStringList(tplMap["tujuan_pembelajaran"])
		}

		var atps []string
		if contentMap != nil {
			atps = extractJSONStringList(contentMap["alur_tujuan"])
		}
		if len(atps) == 0 && tplMap != nil {
			atps = extractJSONStringList(tplMap["alur_tujuan"])
		}

		// Parse Fase 4-6 DraftRancangan (atp_link, atp_rows, skl_rows) dari template_values_json.
		if tplMap != nil {
			if atpLink, ok := tplMap["atp_link"].(map[string]interface{}); ok {
				if tp := extractJSONStr(atpLink, "atp_tp", "tp"); tp != "" {
					tps = append(tps, tp)
				}
				if mat := extractJSONStr(atpLink, "atp_materi", "materi"); mat != "" {
					atps = append(atps, mat)
				}
			}
			if rawATPRows, ok := tplMap["atp_rows"].([]interface{}); ok && len(rawATPRows) > 0 {
				topMaterials := make([]string, 0, len(rawATPRows))
				for _, item := range rawATPRows {
					rowMap, ok := item.(map[string]interface{})
					if !ok {
						continue
					}
					if tp := extractJSONStr(rowMap, "tp"); tp != "" {
						tps = append(tps, tp)
					}
					mat := extractJSONStr(rowMap, "materi")
					if mat != "" {
						topMaterials = append(topMaterials, mat)
						label := mat
						if rawJP, ok := rowMap["total_jp"].(float64); ok && int(rawJP) > 0 {
							label = fmt.Sprintf("%s (%d JP)", mat, int(rawJP))
						}
						atps = append(atps, label)
					}
				}
				if materi == "" && len(topMaterials) > 0 {
					if len(topMaterials) > 3 {
						materi = strings.Join(topMaterials[:3], ", ")
					} else {
						materi = strings.Join(topMaterials, ", ")
					}
				}
			}
			if len(tps) == 0 {
				if rawSKLRows, ok := tplMap["skl_rows"].([]interface{}); ok {
					for _, item := range rawSKLRows {
						rowMap, ok := item.(map[string]interface{})
						if !ok {
							continue
						}
						if tp := extractJSONStr(rowMap, "tp"); tp != "" {
							tps = append(tps, tp)
						}
					}
				}
			}
		}

		dedup := func(in []string) []string {
			seen := make(map[string]bool, len(in))
			out := make([]string, 0, len(in))
			for _, s := range in {
				s = strings.TrimSpace(s)
				if s == "" || seen[s] {
					continue
				}
				seen[s] = true
				out = append(out, s)
			}
			return out
		}
		tps = dedup(tps)
		atps = dedup(atps)

		options = append(options, domain.TeachingDocCpTpOption{
			ID:                  row.ID,
			Title:               row.Title,
			DocType:             row.DocType,
			SubjectCode:         row.SubjectCode,
			SubjectName:         row.SubjectName,
			GradeLevel:          row.GradeLevel,
			TeacherName:         row.TeacherName,
			Status:              row.Status,
			AcademicYear:        row.AcademicYear,
			Semester:            row.Semester,
			MateriPokok:         materi,
			CapaianPembelajaran: cp,
			TujuanPembelajaran:  tps,
			AlurTujuan:          atps,
		})
	}
	return options, nil
}

func (r *repository) GetStudentLearningLog(ctx context.Context, studentID, nisn, className, academicYear, semester, sessionDate, dateFrom, dateTo string, limit int) (*domain.StudentLearningLogResponse, error) {
	if limit <= 0 || limit > 200 {
		limit = 60
	}
	variants, _ := buildClassVariants(className)
	if len(variants) == 0 && strings.TrimSpace(className) != "" {
		variants = []string{strings.TrimSpace(className)}
	}

	var journals []domain.LessonJournal
	q := r.db.WithContext(ctx).Model(&domain.LessonJournal{})
	if len(variants) > 0 {
		q = q.Where("class_name IN ?", variants)
	}
	if strings.TrimSpace(academicYear) != "" {
		q = q.Where("academic_year = ?", strings.TrimSpace(academicYear))
	}
	if strings.TrimSpace(semester) != "" {
		q = q.Where("UPPER(semester) = UPPER(?)", strings.TrimSpace(semester))
	}
	if strings.TrimSpace(sessionDate) != "" {
		q = q.Where("session_date = ?", strings.TrimSpace(sessionDate))
	}
	if strings.TrimSpace(dateFrom) != "" {
		q = q.Where("session_date >= ?", strings.TrimSpace(dateFrom))
	}
	if strings.TrimSpace(dateTo) != "" {
		q = q.Where("session_date <= ?", strings.TrimSpace(dateTo))
	}
	if err := q.Order("session_date DESC, period_number ASC, created_at DESC").Limit(limit).Find(&journals).Error; err != nil {
		return nil, err
	}

	attMap := make(map[string]domain.LessonAttendance)
	if len(journals) > 0 && (strings.TrimSpace(studentID) != "" || strings.TrimSpace(nisn) != "") {
		jIDs := make([]string, 0, len(journals))
		for _, j := range journals {
			jIDs = append(jIDs, j.ID)
		}
		var atts []domain.LessonAttendance
		aq := r.db.WithContext(ctx).Model(&domain.LessonAttendance{}).Where("journal_id IN ?", jIDs)
		sid := strings.TrimSpace(studentID)
		n := strings.TrimSpace(nisn)
		switch {
		case sid != "" && n != "":
			aq = aq.Where("(student_sso_id = ? OR (student_nisn <> '' AND student_nisn = ?))", sid, n)
		case sid != "":
			aq = aq.Where("student_sso_id = ?", sid)
		case n != "":
			aq = aq.Where("student_nisn = ?", n)
		}
		if err := aq.Find(&atts).Error; err == nil {
			for _, a := range atts {
				attMap[a.JournalID] = a
			}
		}
	}

	summary := map[string]int{
		domain.StatusHadir:      0,
		domain.StatusSakit:      0,
		domain.StatusIzin:       0,
		domain.StatusAlpha:      0,
		domain.StatusTerlambat:  0,
		domain.StatusBolos:      0,
		domain.StatusDispensasi: 0,
		"TOTAL":                 0,
	}

	logs := make([]domain.StudentLearningLogItem, 0, len(journals))
	for _, j := range journals {
		teacherName := strings.TrimSpace(j.ScheduledTeacherName)
		if teacherName == "" || j.IsSubstitute {
			if strings.TrimSpace(j.RecordedByTeacherName) != "" {
				teacherName = j.RecordedByTeacherName
			}
		}
		attStatus := ""
		reasonNote := ""
		if a, ok := attMap[j.ID]; ok {
			attStatus = a.Status
			reasonNote = a.ReasonNote
			summary["TOTAL"]++
			if _, exists := summary[a.Status]; exists {
				summary[a.Status]++
			}
		}
		logs = append(logs, domain.StudentLearningLogItem{
			JournalID:            j.ID,
			SessionDate:          j.SessionDate,
			DayOfWeek:            j.DayOfWeek,
			PeriodNumber:         j.PeriodNumber,
			EndPeriodNumber:      j.EndPeriodNumber,
			StartTime:            j.StartTime,
			EndTime:              j.EndTime,
			ClassName:            j.ClassName,
			SubjectCode:          j.SubjectCode,
			SubjectName:          j.SubjectName,
			TeacherName:          teacherName,
			CpTpRef:              j.CpTpRef,
			TopicSummary:         j.TopicSummary,
			TeachingPhotoData:    j.TeachingPhotoData,
			TeachingPhotoTakenAt: j.TeachingPhotoTakenAt,
			JournalStatus:        j.Status,
			AttendanceStatus:     attStatus,
			ReasonNote:           reasonNote,
		})
	}

	return &domain.StudentLearningLogResponse{
		ClassName:    strings.TrimSpace(className),
		AcademicYear: strings.TrimSpace(academicYear),
		Semester:     strings.TrimSpace(semester),
		Summary:      summary,
		Logs:         logs,
	}, nil
}
