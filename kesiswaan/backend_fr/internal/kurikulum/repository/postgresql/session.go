package postgresql

import (
	"context"
	"errors"
	"strings"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
	"gorm.io/gorm"
)

func (r *repository) ListTeacherSchedules(
	ctx context.Context,
	teacherID, teacherName, academicYear, semester string,
) ([]domain.TeacherScheduleRow, error) {
	var rows []domain.TeacherScheduleRow
	q := r.db.WithContext(ctx).
		Table("presensi.lesson_schedules").
		Select("subject_code, subject_name, class_name, day_of_week, period_number, start_time, end_time, academic_year, semester").
		Where("is_active = true")

	tid := strings.TrimSpace(teacherID)
	tname := strings.TrimSpace(teacherName)
	switch {
	case tid != "" && tname != "":
		q = q.Where("(teacher_sso_id = ? OR LOWER(teacher_name) = LOWER(?))", tid, tname)
	case tid != "":
		q = q.Where("teacher_sso_id = ?", tid)
	case tname != "":
		q = q.Where("LOWER(teacher_name) = LOWER(?)", tname)
	default:
		return rows, nil
	}

	if strings.TrimSpace(academicYear) != "" {
		q = q.Where("academic_year = ?", strings.TrimSpace(academicYear))
	}
	if strings.TrimSpace(semester) != "" {
		q = q.Where("UPPER(semester) = UPPER(?)", strings.TrimSpace(semester))
	}

	if err := q.Order("day_of_week ASC, period_number ASC, class_name ASC").Scan(&rows).Error; err != nil {
		// Sumber jadwal bersifat baca-saja; bila tabel belum dimigrasi jangan gagalkan konteks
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
