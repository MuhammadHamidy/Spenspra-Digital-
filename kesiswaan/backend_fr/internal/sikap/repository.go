package sikap

import (
	"context"
	"strings"

	"gorm.io/gorm"
)

type repository struct {
	db *gorm.DB
}

func NewRepository(db *gorm.DB) Repository {
	if db != nil {
		_ = db.AutoMigrate(&StudentAttitudeJournal{})
	}
	return &repository{db: db}
}

func (r *repository) List(ctx context.Context, filter AttitudeFilter) ([]StudentAttitudeJournal, error) {
	list := make([]StudentAttitudeJournal, 0)
	if r.db == nil {
		return list, nil
	}

	q := r.db.WithContext(ctx).Model(&StudentAttitudeJournal{})
	if v := strings.TrimSpace(filter.AcademicYear); v != "" {
		q = q.Where("academic_year = ?", v)
	}
	if v := strings.TrimSpace(filter.Semester); v != "" {
		q = q.Where("UPPER(semester) = UPPER(?)", v)
	}
	if v := strings.TrimSpace(filter.ClassName); v != "" {
		q = q.Where("UPPER(class_name) = UPPER(?)", v)
	}
	if v := strings.TrimSpace(filter.StudentID); v != "" {
		q = q.Where("student_sso_id = ?", v)
	}
	if v := strings.TrimSpace(filter.NISN); v != "" {
		q = q.Where("student_nisn = ?", v)
	}
	if v := strings.TrimSpace(filter.Aspect); v != "" {
		q = q.Where("UPPER(aspect) = UPPER(?)", v)
	}
	if v := strings.TrimSpace(filter.Predicate); v != "" {
		q = q.Where("UPPER(predicate) = UPPER(?)", v)
	}
	if v := strings.TrimSpace(filter.SubjectName); v != "" {
		q = q.Where("LOWER(subject_name) LIKE LOWER(?)", "%"+v+"%")
	}
	if v := strings.TrimSpace(filter.DateFrom); v != "" {
		q = q.Where("journal_date >= ?", v)
	}
	if v := strings.TrimSpace(filter.DateTo); v != "" {
		q = q.Where("journal_date <= ?", v)
	}
	if v := strings.TrimSpace(filter.Query); v != "" {
		like := "%" + v + "%"
		q = q.Where(
			"LOWER(student_name) LIKE LOWER(?) OR LOWER(student_nisn) LIKE LOWER(?) OR LOWER(attitude_trait) LIKE LOWER(?) OR LOWER(behavior_note) LIKE LOWER(?) OR LOWER(subject_name) LIKE LOWER(?) OR LOWER(recorded_by_name) LIKE LOWER(?)",
			like, like, like, like, like, like,
		)
	}

	if err := q.Order("journal_date DESC, created_at DESC").Find(&list).Error; err != nil {
		return nil, err
	}
	return list, nil
}

func (r *repository) ListByStudent(ctx context.Context, studentSsoID, nisn string, filter AttitudeFilter) ([]StudentAttitudeJournal, error) {
	list := make([]StudentAttitudeJournal, 0)
	sid := strings.TrimSpace(studentSsoID)
	cleanNISN := strings.TrimSpace(nisn)
	if sid == "" && cleanNISN == "" {
		return list, nil
	}
	if r.db == nil {
		return list, nil
	}

	q := r.db.WithContext(ctx).Model(&StudentAttitudeJournal{})
	if sid != "" && cleanNISN != "" {
		q = q.Where("student_sso_id = ? OR (student_nisn <> '' AND student_nisn = ?)", sid, cleanNISN)
	} else if sid != "" {
		q = q.Where("student_sso_id = ?", sid)
	} else {
		q = q.Where("student_nisn <> '' AND student_nisn = ?", cleanNISN)
	}

	if v := strings.TrimSpace(filter.AcademicYear); v != "" {
		q = q.Where("academic_year = ?", v)
	}
	if v := strings.TrimSpace(filter.Semester); v != "" {
		q = q.Where("UPPER(semester) = UPPER(?)", v)
	}
	if v := strings.TrimSpace(filter.Aspect); v != "" {
		q = q.Where("UPPER(aspect) = UPPER(?)", v)
	}
	if v := strings.TrimSpace(filter.Predicate); v != "" {
		q = q.Where("UPPER(predicate) = UPPER(?)", v)
	}

	if err := q.Order("journal_date DESC, created_at DESC").Find(&list).Error; err != nil {
		return nil, err
	}
	return list, nil
}

func (r *repository) GetByID(ctx context.Context, id string) (*StudentAttitudeJournal, error) {
	if r.db == nil {
		return nil, nil
	}
	var item StudentAttitudeJournal
	if err := r.db.WithContext(ctx).Where("id = ?", id).First(&item).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return nil, nil
		}
		return nil, err
	}
	return &item, nil
}

func (r *repository) Create(ctx context.Context, entry *StudentAttitudeJournal) error {
	return r.db.WithContext(ctx).Create(entry).Error
}

func (r *repository) Update(ctx context.Context, entry *StudentAttitudeJournal) error {
	return r.db.WithContext(ctx).Save(entry).Error
}

func (r *repository) Delete(ctx context.Context, id string) error {
	return r.db.WithContext(ctx).Where("id = ?", id).Delete(&StudentAttitudeJournal{}).Error
}
