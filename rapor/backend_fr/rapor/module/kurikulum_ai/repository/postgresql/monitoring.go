package postgresql

import (
	"context"
	"strings"
	"time"

	"github.com/rapor/rapor-be/rapor/module/kurikulum_ai/domain"
	"gorm.io/gorm"
)

func (r *repository) ListAssignments(ctx context.Context, academicYear, semester string, activeOnly bool) ([]domain.DocumentAssignment, error) {
	q := r.db.WithContext(ctx).Model(&domain.DocumentAssignment{})
	if ay := strings.TrimSpace(academicYear); ay != "" {
		q = q.Where("(academic_year = ? OR academic_year = '')", ay)
	}
	if sem := strings.TrimSpace(semester); sem != "" {
		q = q.Where("(semester = ? OR semester = '')", sem)
	}
	if activeOnly {
		q = q.Where("is_active = ?", true)
	}
	var out []domain.DocumentAssignment
	if err := q.Order("is_active DESC, due_date ASC, created_at DESC").Find(&out).Error; err != nil {
		return nil, err
	}
	return out, nil
}

func (r *repository) GetAssignmentByID(ctx context.Context, id string) (*domain.DocumentAssignment, error) {
	var out domain.DocumentAssignment
	if err := r.db.WithContext(ctx).First(&out, "id = ?", strings.TrimSpace(id)).Error; err != nil {
		return nil, err
	}
	return &out, nil
}

func (r *repository) CreateAssignment(ctx context.Context, a *domain.DocumentAssignment) error {
	return r.db.WithContext(ctx).Create(a).Error
}

func (r *repository) UpdateAssignment(ctx context.Context, a *domain.DocumentAssignment) error {
	return r.db.WithContext(ctx).Save(a).Error
}

func (r *repository) DeleteAssignment(ctx context.Context, id string) error {
	res := r.db.WithContext(ctx).Delete(&domain.DocumentAssignment{}, "id = ?", strings.TrimSpace(id))
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

func (r *repository) CreateReminder(ctx context.Context, rem *domain.AssignmentReminder) error {
	return r.db.WithContext(ctx).Create(rem).Error
}

func (r *repository) ListRemindersByAssignment(ctx context.Context, assignmentID string) ([]domain.AssignmentReminder, error) {
	var out []domain.AssignmentReminder
	if err := r.db.WithContext(ctx).
		Where("assignment_id = ?", strings.TrimSpace(assignmentID)).
		Order("sent_at DESC").
		Find(&out).Error; err != nil {
		return nil, err
	}
	return out, nil
}

func (r *repository) ListRemindersForTeacher(ctx context.Context, teacherID, teacherName string, limit int) ([]domain.AssignmentReminder, error) {
	if limit <= 0 {
		limit = 30
	}
	tID := strings.ToLower(strings.TrimSpace(teacherID))
	tName := domain.NormalizeTeacherKey(teacherName)

	q := r.db.WithContext(ctx).Model(&domain.AssignmentReminder{})
	switch {
	case tID != "" && tName != "":
		q = q.Where("LOWER(teacher_sso_id) = ? OR LOWER(TRIM(teacher_name)) = ?", tID, tName)
	case tID != "":
		q = q.Where("LOWER(teacher_sso_id) = ?", tID)
	case tName != "":
		q = q.Where("LOWER(TRIM(teacher_name)) = ?", tName)
	default:
		return []domain.AssignmentReminder{}, nil
	}

	var out []domain.AssignmentReminder
	if err := q.Order("sent_at DESC").Limit(limit).Find(&out).Error; err != nil {
		return nil, err
	}
	return out, nil
}

func (r *repository) MarkReminderRead(ctx context.Context, reminderID, teacherID, teacherName string) error {
	now := time.Now().UTC()
	tID := strings.ToLower(strings.TrimSpace(teacherID))
	tName := domain.NormalizeTeacherKey(teacherName)

	q := r.db.WithContext(ctx).Model(&domain.AssignmentReminder{}).Where("id = ?", strings.TrimSpace(reminderID))
	if tID != "" && tName != "" {
		q = q.Where("(LOWER(teacher_sso_id) = ? OR LOWER(TRIM(teacher_name)) = ?)", tID, tName)
	} else if tID != "" {
		q = q.Where("LOWER(teacher_sso_id) = ?", tID)
	} else if tName != "" {
		q = q.Where("LOWER(TRIM(teacher_name)) = ?", tName)
	}

	res := q.Where("read_at IS NULL").Update("read_at", now)
	return res.Error
}
