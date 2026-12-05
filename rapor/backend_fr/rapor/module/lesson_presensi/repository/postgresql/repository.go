package postgresql

import (
	"context"
	"strings"
	"time"

	gradesDomain "github.com/rapor/rapor-be/rapor/module/grades/domain"
	"github.com/rapor/rapor-be/rapor/module/lesson_presensi/domain"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type repository struct {
	db *gorm.DB
}

func NewRepository(db *gorm.DB) domain.Repository {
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
	return &repository{db: db}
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
			Where("session_date = ? AND class_name IN ? AND UPPER(subject_code) = UPPER(?) AND period_number = ?",
				strings.TrimSpace(sessionDate), variants, strings.TrimSpace(subjectCode), periodNumber).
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
	variants, classIDs := buildClassVariants(className)
	if len(variants) == 0 {
		return nil, nil
	}

	var students []domain.StudentAccountRef
	err := r.db.WithContext(ctx).Table("accounts").
		Select("accounts.id, accounts.person_id, accounts.nisn, accounts.full_name, accounts.class_name, COALESCE(accounts.barcode_token, '') AS barcode_token").
		Joins("LEFT JOIN class_enrollments ON class_enrollments.student_id = accounts.id").
		Where("(class_enrollments.class_id IN ? OR accounts.class_name IN ?) AND accounts.role_id = ? AND accounts.is_active = true",
			classIDs, variants, "role-siswa").
		Group("accounts.id, accounts.person_id, accounts.nisn, accounts.full_name, accounts.class_name, accounts.barcode_token").
		Order("accounts.full_name ASC").
		Find(&students).Error
	if err != nil {
		return nil, nil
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
	items []domain.LessonAttendance,
) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&domain.LessonJournal{}).
			Where("id = ?", journalID).
			Updates(map[string]interface{}{
				"topic_summary": topicSummary,
				"cp_tp_ref":     cpTpRef,
				"updated_at":    time.Now(),
			}).Error; err != nil {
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
	if token == "" {
		return nil, nil
	}
	var acc domain.StudentAccountRef
	err := r.db.WithContext(ctx).Table("accounts").
		Select("id, person_id, nisn, full_name, class_name, COALESCE(barcode_token, '') AS barcode_token").
		Where("(barcode_token = ? OR nisn = ? OR id = ? OR person_id = ?) AND role_id = ?",
			token, token, token, token, "role-siswa").
		First(&acc).Error
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			return nil, nil
		}
		return nil, err
	}
	return &acc, nil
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

func (r *repository) SyncWalasAttendancesToRapor(ctx context.Context, rows []*gradesDomain.StudentRaporAttendance) error {
	if len(rows) == 0 {
		return nil
	}
	return r.db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns: []clause.Column{
			{Name: "class_name"},
			{Name: "academic_year"},
			{Name: "semester"},
			{Name: "student_id"},
		},
		DoUpdates: clause.AssignmentColumns([]string{
			"nisn", "student_name", "hadir", "sakit", "izin", "alfa", "updated_at",
		}),
	}).Create(&rows).Error
}
