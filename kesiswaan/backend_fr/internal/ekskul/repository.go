package ekskul

import (
	"context"
	"strings"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type repository struct {
	db *gorm.DB
}

func NewRepository(db *gorm.DB) Repository {
	if db != nil {
		_ = db.AutoMigrate(&Extracurricular{}, &ExtracurricularEnrollment{}, &ExtracurricularSession{})
		_ = db.Exec(`CREATE UNIQUE INDEX IF NOT EXISTS uq_ekskul_enrollment ON extracurricular_enrollments (extracurricular_id, student_sso_id)`).Error
	}
	return &repository{db: db}
}

func (r *repository) ListExtracurriculars(ctx context.Context, activeOnly bool) ([]Extracurricular, error) {
	var list []Extracurricular
	q := r.db.WithContext(ctx).Model(&Extracurricular{})
	if activeOnly {
		q = q.Where("is_active = true")
	}
	if err := q.Order("name ASC").Find(&list).Error; err != nil {
		return nil, err
	}
	return list, nil
}

func (r *repository) GetExtracurricularByID(ctx context.Context, id string) (*Extracurricular, error) {
	var e Extracurricular
	if err := r.db.WithContext(ctx).Where("id = ?", strings.TrimSpace(id)).First(&e).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return nil, nil
		}
		return nil, err
	}
	return &e, nil
}

func (r *repository) CreateExtracurricular(ctx context.Context, e *Extracurricular) error {
	return r.db.WithContext(ctx).Create(e).Error
}

func (r *repository) UpdateExtracurricular(ctx context.Context, e *Extracurricular) error {
	return r.db.WithContext(ctx).Save(e).Error
}

func (r *repository) DeleteExtracurricular(ctx context.Context, id string) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		cleanID := strings.TrimSpace(id)
		if err := tx.Where("extracurricular_id = ?", cleanID).Delete(&ExtracurricularEnrollment{}).Error; err != nil {
			return err
		}
		if err := tx.Where("extracurricular_id = ?", cleanID).Delete(&ExtracurricularSession{}).Error; err != nil {
			return err
		}
		return tx.Where("id = ?", cleanID).Delete(&Extracurricular{}).Error
	})
}

func (r *repository) CountEnrollmentsByStatus(ctx context.Context, ekskulID, status string) (int64, error) {
	var cnt int64
	err := r.db.WithContext(ctx).Model(&ExtracurricularEnrollment{}).
		Where("extracurricular_id = ? AND UPPER(status) = UPPER(?)", strings.TrimSpace(ekskulID), strings.TrimSpace(status)).
		Count(&cnt).Error
	return cnt, err
}

func (r *repository) GetEnrollmentByID(ctx context.Context, id string) (*ExtracurricularEnrollment, error) {
	var en ExtracurricularEnrollment
	if err := r.db.WithContext(ctx).Where("id = ?", strings.TrimSpace(id)).First(&en).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return nil, nil
		}
		return nil, err
	}
	return &en, nil
}

func (r *repository) FindStudentEnrollment(ctx context.Context, ekskulID, studentID, nisn string) (*ExtracurricularEnrollment, error) {
	var en ExtracurricularEnrollment
	q := r.db.WithContext(ctx).Model(&ExtracurricularEnrollment{}).
		Where("extracurricular_id = ?", strings.TrimSpace(ekskulID))

	sid := strings.TrimSpace(studentID)
	n := strings.TrimSpace(nisn)
	switch {
	case sid != "" && n != "":
		q = q.Where("(student_sso_id = ? OR (student_nisn <> '' AND student_nisn = ?))", sid, n)
	case sid != "":
		q = q.Where("student_sso_id = ?", sid)
	case n != "":
		q = q.Where("student_nisn = ?", n)
	default:
		return nil, nil
	}

	if err := q.First(&en).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return nil, nil
		}
		return nil, err
	}
	return &en, nil
}

func (r *repository) ListStudentEnrollments(ctx context.Context, studentID, nisn string) ([]ExtracurricularEnrollment, error) {
	var list []ExtracurricularEnrollment
	q := r.db.WithContext(ctx).Model(&ExtracurricularEnrollment{})

	sid := strings.TrimSpace(studentID)
	n := strings.TrimSpace(nisn)
	switch {
	case sid != "" && n != "":
		q = q.Where("(student_sso_id = ? OR (student_nisn <> '' AND student_nisn = ?))", sid, n)
	case sid != "":
		q = q.Where("student_sso_id = ?", sid)
	case n != "":
		q = q.Where("student_nisn = ?", n)
	default:
		return list, nil
	}

	if err := q.Order("created_at DESC").Find(&list).Error; err != nil {
		return nil, err
	}
	return list, nil
}

func (r *repository) ListEnrollments(ctx context.Context, f EnrollmentFilter) ([]ExtracurricularEnrollment, error) {
	var list []ExtracurricularEnrollment
	q := r.db.WithContext(ctx).Model(&ExtracurricularEnrollment{})
	if strings.TrimSpace(f.ExtracurricularID) != "" {
		q = q.Where("extracurricular_id = ?", strings.TrimSpace(f.ExtracurricularID))
	}
	if strings.TrimSpace(f.Status) != "" {
		q = q.Where("UPPER(status) = UPPER(?)", strings.TrimSpace(f.Status))
	}
	if strings.TrimSpace(f.ClassName) != "" {
		q = q.Where("UPPER(class_name) = UPPER(?)", strings.TrimSpace(f.ClassName))
	}
	if err := q.Order("created_at DESC").Find(&list).Error; err != nil {
		return nil, err
	}
	return list, nil
}

func (r *repository) UpsertEnrollment(ctx context.Context, en *ExtracurricularEnrollment) error {
	return r.db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns: []clause.Column{
			{Name: "extracurricular_id"},
			{Name: "student_sso_id"},
		},
		DoUpdates: clause.AssignmentColumns([]string{
			"extracurricular_name", "academic_year", "semester",
			"student_nisn", "student_name", "class_name",
			"status", "enrolled_by_role", "enrolled_by_sso_id", "enrolled_by_name",
			"notes", "reviewed_by_sso_id", "reviewed_by_name", "updated_at",
		}),
	}).Create(en).Error
}

func (r *repository) DeleteEnrollment(ctx context.Context, id string) error {
	return r.db.WithContext(ctx).Where("id = ?", strings.TrimSpace(id)).Delete(&ExtracurricularEnrollment{}).Error
}

func (r *repository) ListSessions(ctx context.Context, f SessionFilter) ([]ExtracurricularSession, error) {
	var list []ExtracurricularSession
	q := r.db.WithContext(ctx).Model(&ExtracurricularSession{})
	if id := strings.TrimSpace(f.ExtracurricularID); id != "" {
		q = q.Where("extracurricular_id = ?", id)
	}
	if from := strings.TrimSpace(f.FromDate); from != "" {
		q = q.Where("session_date >= ?", from)
	}
	if to := strings.TrimSpace(f.ToDate); to != "" {
		q = q.Where("session_date <= ?", to)
	}
	if err := q.Order("session_date ASC, start_time ASC").Find(&list).Error; err != nil {
		return nil, err
	}
	return list, nil
}

func (r *repository) GetSessionByID(ctx context.Context, id string) (*ExtracurricularSession, error) {
	var s ExtracurricularSession
	if err := r.db.WithContext(ctx).Where("id = ?", strings.TrimSpace(id)).First(&s).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return nil, nil
		}
		return nil, err
	}
	return &s, nil
}

func (r *repository) CreateSession(ctx context.Context, s *ExtracurricularSession) error {
	return r.db.WithContext(ctx).Create(s).Error
}

func (r *repository) UpdateSession(ctx context.Context, s *ExtracurricularSession) error {
	return r.db.WithContext(ctx).Save(s).Error
}

func (r *repository) DeleteSession(ctx context.Context, id string) error {
	return r.db.WithContext(ctx).Where("id = ?", strings.TrimSpace(id)).Delete(&ExtracurricularSession{}).Error
}
