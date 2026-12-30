package kebiasaan

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/ssoclient"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type repository struct {
	db *gorm.DB
}

func NewRepository(db *gorm.DB) Repository {
	if db != nil {
		_ = db.AutoMigrate(&StudentHabitJournal{})
	}
	return &repository{db: db}
}

func hydrateJournal(j *StudentHabitJournal) {
	if j == nil {
		return
	}
	var parsed map[string]HabitEntry
	if strings.TrimSpace(j.HabitsJSON) != "" {
		_ = json.Unmarshal([]byte(j.HabitsJSON), &parsed)
	}
	habits, checked, possible, pct := NormalizeHabitsAndScore(parsed)
	j.Habits = habits
	if j.TotalPossible == 0 {
		j.TotalPossible = possible
	}
	if j.TotalChecked == 0 && checked > 0 {
		j.TotalChecked = checked
		j.CompletionPct = pct
	}
}

func serializeJournal(j *StudentHabitJournal) error {
	if j == nil {
		return nil
	}
	habits, checked, possible, pct := NormalizeHabitsAndScore(j.Habits)
	j.Habits = habits
	j.TotalChecked = checked
	j.TotalPossible = possible
	j.CompletionPct = pct
	raw, err := json.Marshal(habits)
	if err != nil {
		return err
	}
	j.HabitsJSON = string(raw)
	return nil
}

func (r *repository) GetByID(ctx context.Context, id string) (*StudentHabitJournal, error) {
	var j StudentHabitJournal
	err := r.db.WithContext(ctx).Where("id = ?", strings.TrimSpace(id)).First(&j).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	hydrateJournal(&j)
	return &j, nil
}

func (r *repository) GetByStudentAndWeek(ctx context.Context, studentID, nisn, weekStart string) (*StudentHabitJournal, error) {
	sid := strings.TrimSpace(studentID)
	n := strings.TrimSpace(nisn)
	ws := strings.TrimSpace(weekStart)
	if ws == "" || (sid == "" && n == "") {
		return nil, nil
	}

	q := r.db.WithContext(ctx).Model(&StudentHabitJournal{}).Where("week_start = ?", ws)
	switch {
	case sid != "" && n != "" && n != "-":
		q = q.Where("(student_sso_id = ? OR (student_nisn <> '' AND student_nisn = ?))", sid, n)
	case sid != "":
		q = q.Where("student_sso_id = ?", sid)
	default:
		q = q.Where("student_nisn = ?", n)
	}

	var j StudentHabitJournal
	err := q.First(&j).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	hydrateJournal(&j)
	return &j, nil
}

func (r *repository) ListByStudent(ctx context.Context, studentID, nisn, academicYear, semester string) ([]StudentHabitJournal, error) {
	sid := strings.TrimSpace(studentID)
	n := strings.TrimSpace(nisn)
	if sid == "" && n == "" {
		return []StudentHabitJournal{}, nil
	}

	q := r.db.WithContext(ctx).Model(&StudentHabitJournal{})
	switch {
	case sid != "" && n != "" && n != "-":
		q = q.Where("(student_sso_id = ? OR (student_nisn <> '' AND student_nisn = ?))", sid, n)
	case sid != "":
		q = q.Where("student_sso_id = ?", sid)
	default:
		q = q.Where("student_nisn = ?", n)
	}
	if strings.TrimSpace(academicYear) != "" {
		q = q.Where("academic_year = ?", strings.TrimSpace(academicYear))
	}
	if strings.TrimSpace(semester) != "" {
		q = q.Where("UPPER(semester) = UPPER(?)", strings.TrimSpace(semester))
	}

	var list []StudentHabitJournal
	if err := q.Order("week_start DESC").Find(&list).Error; err != nil {
		return nil, err
	}
	for i := range list {
		hydrateJournal(&list[i])
	}
	return list, nil
}

func (r *repository) ListByWeekAndClass(ctx context.Context, weekStart, className string) ([]StudentHabitJournal, error) {
	q := r.db.WithContext(ctx).Model(&StudentHabitJournal{}).Where("week_start = ?", strings.TrimSpace(weekStart))
	if cls := strings.TrimSpace(className); cls != "" {
		variants := ssoclient.BuildClassVariants(cls)
		if len(variants) > 0 {
			q = q.Where("UPPER(TRIM(class_name)) IN ?", variants)
		} else {
			q = q.Where("UPPER(TRIM(class_name)) = UPPER(TRIM(?))", cls)
		}
	}
	var list []StudentHabitJournal
	if err := q.Order("student_name ASC").Find(&list).Error; err != nil {
		return nil, err
	}
	for i := range list {
		hydrateJournal(&list[i])
	}
	return list, nil
}

func (r *repository) ListByDateRangeAndClass(ctx context.Context, dateFrom, dateTo, className string) ([]StudentHabitJournal, error) {
	q := r.db.WithContext(ctx).Model(&StudentHabitJournal{})
	if df := strings.TrimSpace(dateFrom); df != "" {
		q = q.Where("week_end >= ?", df)
	}
	if dt := strings.TrimSpace(dateTo); dt != "" {
		q = q.Where("week_start <= ?", dt)
	}
	if cls := strings.TrimSpace(className); cls != "" {
		variants := ssoclient.BuildClassVariants(cls)
		if len(variants) > 0 {
			q = q.Where("UPPER(TRIM(class_name)) IN ?", variants)
		} else {
			q = q.Where("UPPER(TRIM(class_name)) = UPPER(TRIM(?))", cls)
		}
	}
	var list []StudentHabitJournal
	if err := q.Order("week_start DESC, student_name ASC").Find(&list).Error; err != nil {
		return nil, err
	}
	for i := range list {
		hydrateJournal(&list[i])
	}
	return list, nil
}

func (r *repository) Upsert(ctx context.Context, j *StudentHabitJournal) error {
	if err := serializeJournal(j); err != nil {
		return err
	}
	now := time.Now()
	if j.CreatedAt.IsZero() {
		j.CreatedAt = now
	}
	j.UpdatedAt = now
	return r.db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns: []clause.Column{{Name: "student_sso_id"}, {Name: "week_start"}},
		DoUpdates: clause.AssignmentColumns([]string{
			"academic_year", "semester", "month", "week_of_month", "week_end",
			"student_nisn", "student_name", "class_name", "absen_number",
			"homeroom_teacher_id", "homeroom_teacher_name", "parent_name",
			"habits_json", "total_checked", "total_possible", "completion_pct",
			"reflection_best", "reflection_challenge", "reflection_improve", "reflection_feeling",
			"parent_note", "parent_signature_data", "parent_signed_at", "is_parent_signed",
			"teacher_note", "teacher_signature_data", "teacher_signed_by_id", "teacher_signed_by_name", "teacher_signed_at", "is_teacher_signed",
			"status", "updated_at",
		}),
	}).Create(j).Error
}
