package jurnalnilai

import (
	"context"
	"strings"
	"time"

	"gorm.io/gorm"
)

type repository struct {
	db *gorm.DB
}

func NewRepository(db *gorm.DB) Repository {
	if db != nil {
		_ = db.AutoMigrate(&DailyGradeColumn{}, &DailyGradeEntry{})
	}
	return &repository{db: db}
}

func (r *repository) ListColumns(ctx context.Context, filter GridFilter) ([]DailyGradeColumn, error) {
	out := make([]DailyGradeColumn, 0)
	if r.db == nil {
		return out, nil
	}
	q := r.db.WithContext(ctx).Model(&DailyGradeColumn{})
	if v := strings.TrimSpace(filter.AcademicYear); v != "" {
		q = q.Where("academic_year = ?", v)
	}
	if v := strings.TrimSpace(filter.Semester); v != "" {
		q = q.Where("UPPER(semester) = UPPER(?)", v)
	}
	if v := strings.TrimSpace(filter.ClassName); v != "" {
		q = q.Where("UPPER(class_name) = UPPER(?)", v)
	}
	if v := strings.TrimSpace(filter.SubjectCode); v != "" {
		q = q.Where("UPPER(subject_code) = UPPER(?)", v)
	} else if v := strings.TrimSpace(filter.SubjectName); v != "" {
		q = q.Where("LOWER(subject_name) = LOWER(?)", v)
	}
	if err := q.Order("display_order ASC, assessment_date ASC, created_at ASC").Find(&out).Error; err != nil {
		return nil, err
	}
	return out, nil
}

func (r *repository) GetColumnByID(ctx context.Context, id string) (*DailyGradeColumn, error) {
	if r.db == nil {
		return nil, nil
	}
	var col DailyGradeColumn
	if err := r.db.WithContext(ctx).Where("id = ?", id).First(&col).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return nil, nil
		}
		return nil, err
	}
	return &col, nil
}

func (r *repository) CreateColumn(ctx context.Context, col *DailyGradeColumn) error {
	return r.db.WithContext(ctx).Create(col).Error
}

func (r *repository) UpdateColumn(ctx context.Context, col *DailyGradeColumn) error {
	return r.db.WithContext(ctx).Save(col).Error
}

func (r *repository) DeleteColumnWithEntries(ctx context.Context, id string) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("column_id = ?", id).Delete(&DailyGradeEntry{}).Error; err != nil {
			return err
		}
		return tx.Where("id = ?", id).Delete(&DailyGradeColumn{}).Error
	})
}

func (r *repository) ListEntriesByColumnIDs(ctx context.Context, colIDs []string) ([]DailyGradeEntry, error) {
	out := make([]DailyGradeEntry, 0)
	if r.db == nil || len(colIDs) == 0 {
		return out, nil
	}
	if err := r.db.WithContext(ctx).Where("column_id IN ?", colIDs).Order("student_name ASC").Find(&out).Error; err != nil {
		return nil, err
	}
	return out, nil
}

func (r *repository) UpsertEntries(ctx context.Context, entries []*DailyGradeEntry) error {
	if r.db == nil || len(entries) == 0 {
		return nil
	}
	now := time.Now()
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		for _, e := range entries {
			sid := strings.TrimSpace(e.StudentSsoID)
			nisn := strings.TrimSpace(e.StudentNISN)

			q := tx.Model(&DailyGradeEntry{}).Where("column_id = ?", e.ColumnID)
			if sid != "" {
				q = q.Where("student_sso_id = ?", sid)
			} else if nisn != "" {
				q = q.Where("student_nisn = ?", nisn)
			} else {
				continue
			}

			if e.Score == nil && strings.TrimSpace(e.Note) == "" {
				if err := q.Delete(&DailyGradeEntry{}).Error; err != nil {
					return err
				}
				continue
			}

			var existing DailyGradeEntry
			err := q.First(&existing).Error
			if err == gorm.ErrRecordNotFound {
				e.CreatedAt = now
				e.UpdatedAt = now
				if err := tx.Create(e).Error; err != nil {
					return err
				}
			} else if err != nil {
				return err
			} else {
				existing.StudentName = e.StudentName
				existing.StudentNISN = e.StudentNISN
				existing.StudentSsoID = e.StudentSsoID
				existing.Score = e.Score
				existing.Note = e.Note
				existing.RecordedBySsoID = e.RecordedBySsoID
				existing.RecordedByName = e.RecordedByName
				existing.UpdatedAt = now
				if err := tx.Save(&existing).Error; err != nil {
					return err
				}
			}
		}
		return nil
	})
}

func (r *repository) ListStudentItems(ctx context.Context, studentSsoID, nisn, academicYear, semester string) ([]StudentDailyGradeItem, error) {
	out := make([]StudentDailyGradeItem, 0)
	sid := strings.TrimSpace(studentSsoID)
	cleanNISN := strings.TrimSpace(nisn)
	if (sid == "" && cleanNISN == "") || r.db == nil {
		return out, nil
	}

	q := r.db.WithContext(ctx).
		Table("daily_grade_entries AS e").
		Select(`
			e.id AS entry_id,
			e.column_id AS column_id,
			c.academic_year AS academic_year,
			c.semester AS semester,
			c.class_name AS class_name,
			c.subject_code AS subject_code,
			c.subject_name AS subject_name,
			c.title AS title,
			c.category AS category,
			c.assessment_date AS assessment_date,
			e.score AS score,
			c.max_score AS max_score,
			e.note AS note,
			COALESCE(NULLIF(e.recorded_by_name, ''), c.teacher_name) AS teacher_name
		`).
		Joins("INNER JOIN daily_grade_columns AS c ON c.id = e.column_id").
		Where("e.score IS NOT NULL")

	if sid != "" && cleanNISN != "" {
		q = q.Where("(e.student_sso_id = ? OR (e.student_nisn <> '' AND e.student_nisn = ?))", sid, cleanNISN)
	} else if sid != "" {
		q = q.Where("e.student_sso_id = ?", sid)
	} else {
		q = q.Where("(e.student_nisn <> '' AND e.student_nisn = ?)", cleanNISN)
	}

	if v := strings.TrimSpace(academicYear); v != "" {
		q = q.Where("c.academic_year = ?", v)
	}
	if v := strings.TrimSpace(semester); v != "" {
		q = q.Where("UPPER(c.semester) = UPPER(?)", v)
	}

	if err := q.Order("c.assessment_date DESC, c.created_at DESC").Scan(&out).Error; err != nil {
		return nil, err
	}
	return out, nil
}
