package ketertiban

import (
	"context"
	"strings"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type repository struct {
	db *gorm.DB
}

func NewRepository(db *gorm.DB) Repository {
	if db != nil {
		_ = db.AutoMigrate(&DisciplineSettings{}, &StudentAchievement{}, &StudentViolation{}, &DisciplineCategory{})
		_ = db.Exec("UPDATE student_achievements SET approval_status = 'APPROVED' WHERE approval_status IS NULL OR approval_status = ''").Error
		_ = db.Exec("UPDATE student_achievements SET category_type = 'NON_AKADEMIK' WHERE category_type IS NULL OR category_type = ''").Error
	}
	return &repository{db: db}
}

func (r *repository) GetSettings(ctx context.Context) (*DisciplineSettings, error) {
	var cfg DisciplineSettings
	if err := r.db.WithContext(ctx).Where("id = ?", "default").First(&cfg).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return &DisciplineSettings{
				ID:               "default",
				RedThreshold:     100,
				WarningThreshold: 50,
				IsConfigured:     false,
			}, nil
		}
		return &DisciplineSettings{
			ID:               "default",
			RedThreshold:     100,
			WarningThreshold: 50,
			IsConfigured:     false,
		}, nil
	}
	if !cfg.IsConfigured && strings.TrimSpace(cfg.UpdatedBySsoID) != "" {
		cfg.IsConfigured = true
	}
	if cfg.RedThreshold <= 0 {
		cfg.RedThreshold = 100
	}
	if cfg.WarningThreshold <= 0 || cfg.WarningThreshold >= cfg.RedThreshold {
		cfg.WarningThreshold = cfg.RedThreshold / 2
		if cfg.WarningThreshold < 1 {
			cfg.WarningThreshold = 1
		}
	}
	return &cfg, nil
}

func (r *repository) SaveSettings(ctx context.Context, cfg *DisciplineSettings) error {
	if cfg.ID == "" {
		cfg.ID = "default"
	}
	cfg.IsConfigured = true
	cfg.UpdatedAt = time.Now()
	return r.db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns: []clause.Column{{Name: "id"}},
		DoUpdates: clause.AssignmentColumns([]string{
			"red_threshold", "warning_threshold", "is_configured", "updated_by_sso_id", "updated_by_name", "updated_at",
		}),
	}).Create(cfg).Error
}

func (r *repository) ListStudentStandings(ctx context.Context, academicYear, semester string) ([]StudentDisciplineStanding, error) {
	var list []StudentDisciplineStanding
	q := r.db.WithContext(ctx).Model(&StudentViolation{}).
		Select("student_sso_id, MAX(student_nisn) AS student_nisn, MAX(student_name) AS student_name, MAX(class_name) AS class_name, COUNT(*) AS violation_count, COALESCE(SUM(points), 0) AS total_points")
	if strings.TrimSpace(academicYear) != "" {
		q = q.Where("academic_year = ?", strings.TrimSpace(academicYear))
	}
	if strings.TrimSpace(semester) != "" {
		q = q.Where("UPPER(semester) = UPPER(?)", strings.TrimSpace(semester))
	}
	if err := q.Group("student_sso_id").Order("total_points DESC, MAX(student_name) ASC").Scan(&list).Error; err != nil {
		return nil, err
	}
	return list, nil
}

func (r *repository) ListCategories(ctx context.Context, activeOnly bool) ([]DisciplineCategory, error) {
	var list []DisciplineCategory
	q := r.db.WithContext(ctx).Model(&DisciplineCategory{})
	if activeOnly {
		q = q.Where("is_active = true")
	}
	if err := q.Order("default_points ASC, category_name ASC").Find(&list).Error; err != nil {
		return nil, err
	}
	return list, nil
}

func (r *repository) GetCategoryByID(ctx context.Context, id string) (*DisciplineCategory, error) {
	var cat DisciplineCategory
	if err := r.db.WithContext(ctx).Where("id = ?", strings.TrimSpace(id)).First(&cat).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return nil, nil
		}
		return nil, err
	}
	return &cat, nil
}

func (r *repository) CreateCategory(ctx context.Context, cat *DisciplineCategory) error {
	return r.db.WithContext(ctx).Create(cat).Error
}

func (r *repository) UpdateCategory(ctx context.Context, cat *DisciplineCategory) error {
	return r.db.WithContext(ctx).Save(cat).Error
}

func (r *repository) DeleteCategory(ctx context.Context, id string) error {
	return r.db.WithContext(ctx).Where("id = ?", strings.TrimSpace(id)).Delete(&DisciplineCategory{}).Error
}

func (r *repository) ListViolations(ctx context.Context, f ViolationFilter) ([]StudentViolation, error) {
	var list []StudentViolation
	q := r.db.WithContext(ctx).Model(&StudentViolation{})

	if strings.TrimSpace(f.AcademicYear) != "" {
		q = q.Where("academic_year = ?", strings.TrimSpace(f.AcademicYear))
	}
	if strings.TrimSpace(f.Semester) != "" {
		q = q.Where("UPPER(semester) = UPPER(?)", strings.TrimSpace(f.Semester))
	}
	if strings.TrimSpace(f.ClassName) != "" {
		q = q.Where("UPPER(class_name) = UPPER(?)", strings.TrimSpace(f.ClassName))
	}
	if strings.TrimSpace(f.Level) != "" {
		q = q.Where("UPPER(level) = UPPER(?)", strings.TrimSpace(f.Level))
	}

	sid := strings.TrimSpace(f.StudentID)
	nisn := strings.TrimSpace(f.NISN)
	switch {
	case sid != "" && nisn != "":
		q = q.Where("(student_sso_id = ? OR (student_nisn <> '' AND student_nisn = ?))", sid, nisn)
	case sid != "":
		q = q.Where("student_sso_id = ?", sid)
	case nisn != "":
		q = q.Where("student_nisn = ?", nisn)
	}

	if err := q.Order("incident_date DESC, created_at DESC").Find(&list).Error; err != nil {
		return nil, err
	}
	return list, nil
}

func (r *repository) CreateViolation(ctx context.Context, v *StudentViolation) error {
	return r.db.WithContext(ctx).Create(v).Error
}

func (r *repository) DeleteViolation(ctx context.Context, id string) error {
	return r.db.WithContext(ctx).Where("id = ?", strings.TrimSpace(id)).Delete(&StudentViolation{}).Error
}

func (r *repository) SumStudentPoints(ctx context.Context, studentID, nisn, academicYear, semester string) (int, error) {
	var total int64
	q := r.db.WithContext(ctx).Model(&StudentViolation{}).Select("COALESCE(SUM(points), 0)")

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
		return 0, nil
	}

	if strings.TrimSpace(academicYear) != "" {
		q = q.Where("academic_year = ?", strings.TrimSpace(academicYear))
	}
	if strings.TrimSpace(semester) != "" {
		q = q.Where("UPPER(semester) = UPPER(?)", strings.TrimSpace(semester))
	}

	if err := q.Scan(&total).Error; err != nil {
		return 0, err
	}
	return int(total), nil
}

func (r *repository) GetDisciplineSummary(ctx context.Context, academicYear, semester string) (*DisciplineSummary, error) {
	sum := &DisciplineSummary{}
	r.db.WithContext(ctx).Model(&DisciplineCategory{}).Where("is_active = true").Count(&sum.TotalCategories)

	vq := r.db.WithContext(ctx).Model(&StudentViolation{})
	if strings.TrimSpace(academicYear) != "" {
		vq = vq.Where("academic_year = ?", strings.TrimSpace(academicYear))
	}
	if strings.TrimSpace(semester) != "" {
		vq = vq.Where("UPPER(semester) = UPPER(?)", strings.TrimSpace(semester))
	}
	vq.Count(&sum.TotalViolations)
	vq.Select("COALESCE(SUM(points), 0)").Scan(&sum.TotalPoints)

	r.db.WithContext(ctx).Model(&StudentAchievement{}).Count(&sum.TotalAchievements)

	cq := r.db.WithContext(ctx).Model(&StudentViolation{}).
		Select("class_name, COUNT(*) AS violation_count, COALESCE(SUM(points), 0) AS total_points")
	if strings.TrimSpace(academicYear) != "" {
		cq = cq.Where("academic_year = ?", strings.TrimSpace(academicYear))
	}
	if strings.TrimSpace(semester) != "" {
		cq = cq.Where("UPPER(semester) = UPPER(?)", strings.TrimSpace(semester))
	}
	_ = cq.Group("class_name").Order("total_points DESC").Scan(&sum.ByClass).Error

	return sum, nil
}

func (r *repository) ListAchievements(ctx context.Context, f AchievementFilter) ([]StudentAchievement, error) {
	var list []StudentAchievement
	q := r.db.WithContext(ctx).Model(&StudentAchievement{})

	if strings.TrimSpace(f.AcademicYear) != "" {
		q = q.Where("academic_year = ?", strings.TrimSpace(f.AcademicYear))
	}
	if strings.TrimSpace(f.Semester) != "" {
		q = q.Where("UPPER(semester) = UPPER(?)", strings.TrimSpace(f.Semester))
	}
	if strings.TrimSpace(f.ClassName) != "" {
		q = q.Where("UPPER(class_name) = UPPER(?)", strings.TrimSpace(f.ClassName))
	}
	if strings.TrimSpace(f.Level) != "" {
		q = q.Where("UPPER(level) = UPPER(?)", strings.TrimSpace(f.Level))
	}
	if strings.TrimSpace(f.ApprovalStatus) != "" {
		q = q.Where("UPPER(COALESCE(NULLIF(approval_status, ''), 'APPROVED')) = UPPER(?)", strings.TrimSpace(f.ApprovalStatus))
	}
	if strings.TrimSpace(f.CategoryType) != "" {
		q = q.Where("UPPER(COALESCE(NULLIF(category_type, ''), 'NON_AKADEMIK')) = UPPER(?)", strings.TrimSpace(f.CategoryType))
	}
	if strings.TrimSpace(f.TargetApproverID) != "" {
		tid := strings.TrimSpace(f.TargetApproverID)
		q = q.Where("(target_approver_sso_id = ? OR target_approver_sso_id = '' OR target_approver_sso_id IS NULL)", tid)
	}

	sid := strings.TrimSpace(f.StudentID)
	nisn := strings.TrimSpace(f.NISN)
	switch {
	case sid != "" && nisn != "":
		q = q.Where("(student_sso_id = ? OR (student_nisn <> '' AND student_nisn = ?))", sid, nisn)
	case sid != "":
		q = q.Where("student_sso_id = ?", sid)
	case nisn != "":
		q = q.Where("student_nisn = ?", nisn)
	}

	if err := q.Order("achieved_date DESC, created_at DESC").Find(&list).Error; err != nil {
		return nil, err
	}
	return list, nil
}

func (r *repository) GetAchievementByID(ctx context.Context, id string) (*StudentAchievement, error) {
	var a StudentAchievement
	if err := r.db.WithContext(ctx).Where("id = ?", strings.TrimSpace(id)).First(&a).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return nil, nil
		}
		return nil, err
	}
	return &a, nil
}

func (r *repository) CreateAchievement(ctx context.Context, a *StudentAchievement) error {
	return r.db.WithContext(ctx).Create(a).Error
}

func (r *repository) UpdateAchievement(ctx context.Context, a *StudentAchievement) error {
	return r.db.WithContext(ctx).Save(a).Error
}

func (r *repository) DeleteAchievement(ctx context.Context, id string) error {
	return r.db.WithContext(ctx).Where("id = ?", strings.TrimSpace(id)).Delete(&StudentAchievement{}).Error
}
