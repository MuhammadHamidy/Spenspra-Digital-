package postgresql

import (
	"context"
	"errors"
	"strings"

	"github.com/rapor/rapor-be/rapor/module/kurikulum_ai/domain"
	"gorm.io/gorm"
)

func (r *repository) ListTeacherSchedules(
	ctx context.Context,
	teacherID, teacherName, academicYear, semester string,
) ([]domain.TeacherScheduleRow, error) {
	var rows []domain.TeacherScheduleRow
	q := r.db.WithContext(ctx).
		Table("teaching_assignments ta").
		Select("COALESCE(s.code, '') AS subject_code, COALESCE(s.name, '') AS subject_name, COALESCE(c.name, '') AS class_name, 0 AS day_of_week, 0 AS period_number, '' AS start_time, '' AS end_time, COALESCE(ta.academic_year, '') AS academic_year, COALESCE(ta.semester, '') AS semester").
		Joins("LEFT JOIN subjects s ON s.id = ta.subject_id").
		Joins("LEFT JOIN classes c ON c.id = ta.class_id")

	tid := strings.TrimSpace(teacherID)
	tname := strings.TrimSpace(teacherName)
	switch {
	case tid != "" && tname != "":
		q = q.Where("(ta.teacher_id = ? OR LOWER(ta.teacher_name) = LOWER(?))", tid, tname)
	case tid != "":
		q = q.Where("ta.teacher_id = ?", tid)
	case tname != "":
		q = q.Where("LOWER(ta.teacher_name) = LOWER(?)", tname)
	default:
		return rows, nil
	}
	if strings.TrimSpace(academicYear) != "" {
		q = q.Where("ta.academic_year = ?", strings.TrimSpace(academicYear))
	}
	if strings.TrimSpace(semester) != "" {
		q = q.Where("UPPER(ta.semester) = UPPER(?)", strings.TrimSpace(semester))
	}
	if err := q.Scan(&rows).Error; err != nil {
		return []domain.TeacherScheduleRow{}, nil
	}
	return rows, nil
}

func (r *repository) ListAISessions(ctx context.Context, guruID, documentID, templateID string, limit int) ([]domain.AISession, error) {
	if limit <= 0 || limit > 100 {
		limit = 30
	}
	var list []domain.AISession
	q := r.db.WithContext(ctx).Model(&domain.AISession{})
	if strings.TrimSpace(guruID) != "" {
		q = q.Where("guru_id = ?", strings.TrimSpace(guruID))
	}
	if strings.TrimSpace(documentID) != "" {
		q = q.Where("document_id = ?", strings.TrimSpace(documentID))
	}
	if strings.TrimSpace(templateID) != "" {
		q = q.Where("template_id = ?", strings.TrimSpace(templateID))
	}
	if err := q.Order("updated_at DESC").Limit(limit).Find(&list).Error; err != nil {
		return nil, err
	}
	return list, nil
}

func (r *repository) GetAISessionByID(ctx context.Context, id string) (*domain.AISession, error) {
	var sess domain.AISession
	err := r.db.WithContext(ctx).Where("id = ?", strings.TrimSpace(id)).First(&sess).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &sess, nil
}

func (r *repository) CreateAISession(ctx context.Context, s *domain.AISession) error {
	return r.db.WithContext(ctx).Create(s).Error
}

func (r *repository) UpdateAISession(ctx context.Context, s *domain.AISession) error {
	return r.db.WithContext(ctx).Save(s).Error
}
