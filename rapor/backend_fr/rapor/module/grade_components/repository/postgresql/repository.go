package postgresql

import (
	"context"
	"strings"

	"github.com/rapor/rapor-be/rapor/module/grade_components/domain"
	gradesDomain "github.com/rapor/rapor-be/rapor/module/grades/domain"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type repository struct {
	db *gorm.DB
}

func NewRepository(db *gorm.DB) domain.Repository {
	_ = db.AutoMigrate(&domain.GradeComponentConfig{}, &domain.GradeDetail{})
	_ = db.Exec(`CREATE UNIQUE INDEX IF NOT EXISTS uq_grade_comp_cfg ON grade_component_configs (academic_year, semester, subject_code, class_name, component_code)`).Error
	_ = db.Exec(`CREATE UNIQUE INDEX IF NOT EXISTS uq_grade_details_entry ON grade_details (academic_year, semester, subject_code, class_name, student_id, component_code, item_label)`).Error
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

func (r *repository) GetConfigs(ctx context.Context, scope domain.ConfigScope) ([]domain.GradeComponentConfig, error) {
	var list []domain.GradeComponentConfig
	q := r.db.WithContext(ctx).Model(&domain.GradeComponentConfig{}).
		Where("academic_year = ? AND semester = ? AND UPPER(subject_code) = UPPER(?)",
			scope.AcademicYear, scope.Semester, scope.SubjectCode)

	if variants, _ := buildClassVariants(scope.ClassName); len(variants) > 0 {
		q = q.Where("class_name IN ?", variants)
	}

	if err := q.Order("display_order ASC, component_code ASC").Find(&list).Error; err != nil {
		return nil, err
	}
	return list, nil
}

func (r *repository) ReplaceConfigs(ctx context.Context, scope domain.ConfigScope, configs []domain.GradeComponentConfig) error {
	variants, _ := buildClassVariants(scope.ClassName)
	if len(variants) == 0 {
		variants = []string{scope.ClassName}
	}

	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Where(
			"academic_year = ? AND semester = ? AND UPPER(subject_code) = UPPER(?) AND class_name IN ?",
			scope.AcademicYear, scope.Semester, scope.SubjectCode, variants,
		).Delete(&domain.GradeComponentConfig{}).Error; err != nil {
			return err
		}

		if len(configs) > 0 {
			if err := tx.Create(&configs).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

func (r *repository) GetDetailsByScope(ctx context.Context, scope domain.ConfigScope) ([]domain.GradeDetail, error) {
	var list []domain.GradeDetail
	q := r.db.WithContext(ctx).Model(&domain.GradeDetail{}).
		Where("academic_year = ? AND semester = ? AND UPPER(subject_code) = UPPER(?)",
			scope.AcademicYear, scope.Semester, scope.SubjectCode)

	if variants, _ := buildClassVariants(scope.ClassName); len(variants) > 0 {
		q = q.Where("class_name IN ?", variants)
	}

	if err := q.Order("student_name ASC, component_code ASC, item_label ASC").Find(&list).Error; err != nil {
		return nil, err
	}
	return list, nil
}

func (r *repository) ListClassStudents(ctx context.Context, className string) ([]domain.StudentAccountRef, error) {
	variants, classIDs := buildClassVariants(className)
	if len(variants) == 0 {
		return nil, nil
	}

	var students []domain.StudentAccountRef
	err := r.db.WithContext(ctx).Table("accounts").
		Select("accounts.id, accounts.person_id, accounts.nisn, accounts.full_name, accounts.class_name").
		Joins("LEFT JOIN class_enrollments ON class_enrollments.student_id = accounts.id").
		Where("(class_enrollments.class_id IN ? OR accounts.class_name IN ?) AND accounts.role_id = ? AND accounts.is_active = true",
			classIDs, variants, "role-siswa").
		Group("accounts.id, accounts.person_id, accounts.nisn, accounts.full_name, accounts.class_name").
		Order("accounts.full_name ASC").
		Find(&students).Error
	if err != nil {
		return nil, nil
	}
	return students, nil
}

func (r *repository) UpsertDetailsAndSyncFinalGrades(
	ctx context.Context,
	details []domain.GradeDetail,
	deletes []domain.DetailDeleteKey,
	finalGrades []gradesDomain.StudentGrade,
) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		for _, del := range deletes {
			variants, _ := buildClassVariants(del.ClassName)
			if len(variants) == 0 {
				variants = []string{del.ClassName}
			}
			if err := tx.Where(
				"academic_year = ? AND semester = ? AND UPPER(subject_code) = UPPER(?) AND class_name IN ? AND student_id = ? AND UPPER(component_code) = UPPER(?) AND item_label = ?",
				del.AcademicYear, del.Semester, del.SubjectCode, variants, del.StudentID, del.ComponentCode, del.ItemLabel,
			).Delete(&domain.GradeDetail{}).Error; err != nil {
				return err
			}
		}

		if len(details) > 0 {
			if err := tx.Clauses(clause.OnConflict{
				Columns: []clause.Column{
					{Name: "academic_year"},
					{Name: "semester"},
					{Name: "subject_code"},
					{Name: "class_name"},
					{Name: "student_id"},
					{Name: "component_code"},
					{Name: "item_label"},
				},
				DoUpdates: clause.AssignmentColumns([]string{
					"score", "subject_name", "student_nisn", "student_name", "source_ref_id", "input_by", "updated_at",
				}),
			}).Create(&details).Error; err != nil {
				return err
			}
		}

		if len(finalGrades) > 0 {
			if err := tx.Clauses(clause.OnConflict{
				Columns: []clause.Column{
					{Name: "student_id"},
					{Name: "subject_code"},
					{Name: "assessment_type"},
					{Name: "academic_year"},
					{Name: "semester"},
				},
				DoUpdates: clause.AssignmentColumns([]string{
					"score", "predicate", "description", "student_name", "nisn", "person_id",
					"class_name", "subject_name", "teacher_id", "teacher_name", "updated_at",
				}),
			}).Create(&finalGrades).Error; err != nil {
				return err
			}
		}

		return nil
	})
}

func (r *repository) ResolveStudentIdentity(ctx context.Context, userID, fallbackNISN string) (*domain.StudentAccountRef, error) {
	var acc domain.StudentAccountRef
	q := r.db.WithContext(ctx).Table("accounts").
		Select("id, person_id, nisn, full_name, class_name")

	trimmedID := strings.TrimSpace(userID)
	trimmedNISN := strings.TrimSpace(fallbackNISN)

	switch {
	case trimmedID != "" && trimmedNISN != "":
		err := q.Where("id = ? OR person_id = ? OR nisn = ?", trimmedID, trimmedID, trimmedNISN).
			Order("is_active DESC").
			First(&acc).Error
		if err == nil {
			return &acc, nil
		}
	case trimmedID != "":
		err := q.Where("id = ? OR person_id = ?", trimmedID, trimmedID).
			Order("is_active DESC").
			First(&acc).Error
		if err == nil {
			return &acc, nil
		}
	case trimmedNISN != "":
		err := q.Where("nisn = ?", trimmedNISN).
			Order("is_active DESC").
			First(&acc).Error
		if err == nil {
			return &acc, nil
		}
	}

	return nil, nil
}

func (r *repository) GetDetailsByStudent(ctx context.Context, studentIDs []string, nisn, academicYear, semester string) ([]domain.GradeDetail, error) {
	var list []domain.GradeDetail
	q := r.db.WithContext(ctx).Model(&domain.GradeDetail{})

	cleanedIDs := make([]string, 0, len(studentIDs))
	for _, id := range studentIDs {
		if t := strings.TrimSpace(id); t != "" {
			cleanedIDs = append(cleanedIDs, t)
		}
	}
	trimmedNISN := strings.TrimSpace(nisn)

	switch {
	case len(cleanedIDs) > 0 && trimmedNISN != "":
		q = q.Where("(student_id IN ? OR student_nisn = ?)", cleanedIDs, trimmedNISN)
	case len(cleanedIDs) > 0:
		q = q.Where("student_id IN ?", cleanedIDs)
	case trimmedNISN != "":
		q = q.Where("student_nisn = ?", trimmedNISN)
	default:
		return list, nil
	}

	if strings.TrimSpace(academicYear) != "" {
		q = q.Where("academic_year = ?", strings.TrimSpace(academicYear))
	}
	if strings.TrimSpace(semester) != "" {
		q = q.Where("UPPER(semester) = UPPER(?)", strings.TrimSpace(semester))
	}

	if err := q.Order("subject_code ASC, component_code ASC, item_label ASC").Find(&list).Error; err != nil {
		return nil, err
	}
	return list, nil
}

func (r *repository) GetConfigsByClass(ctx context.Context, className, academicYear, semester string) ([]domain.GradeComponentConfig, error) {
	var list []domain.GradeComponentConfig
	q := r.db.WithContext(ctx).Model(&domain.GradeComponentConfig{})

	if variants, _ := buildClassVariants(className); len(variants) > 0 {
		q = q.Where("class_name IN ?", variants)
	}
	if strings.TrimSpace(academicYear) != "" {
		q = q.Where("academic_year = ?", strings.TrimSpace(academicYear))
	}
	if strings.TrimSpace(semester) != "" {
		q = q.Where("UPPER(semester) = UPPER(?)", strings.TrimSpace(semester))
	}

	if err := q.Order("subject_code ASC, display_order ASC").Find(&list).Error; err != nil {
		return nil, err
	}
	return list, nil
}

func (r *repository) GetLegacyGradesByStudent(ctx context.Context, studentIDs []string, nisn, academicYear, semester string) ([]*gradesDomain.StudentGrade, error) {
	var list []*gradesDomain.StudentGrade
	q := r.db.WithContext(ctx).Model(&gradesDomain.StudentGrade{})

	cleanedIDs := make([]string, 0, len(studentIDs))
	for _, id := range studentIDs {
		if t := strings.TrimSpace(id); t != "" {
			cleanedIDs = append(cleanedIDs, t)
		}
	}
	trimmedNISN := strings.TrimSpace(nisn)

	switch {
	case len(cleanedIDs) > 0 && trimmedNISN != "":
		q = q.Where("(student_id IN ? OR person_id IN ? OR nisn = ?)", cleanedIDs, cleanedIDs, trimmedNISN)
	case len(cleanedIDs) > 0:
		q = q.Where("(student_id IN ? OR person_id IN ?)", cleanedIDs, cleanedIDs)
	case trimmedNISN != "":
		q = q.Where("nisn = ?", trimmedNISN)
	default:
		return list, nil
	}

	if strings.TrimSpace(academicYear) != "" {
		q = q.Where("academic_year = ?", strings.TrimSpace(academicYear))
	}
	if strings.TrimSpace(semester) != "" {
		q = q.Where("UPPER(semester) = UPPER(?)", strings.TrimSpace(semester))
	}

	if err := q.Order("subject_code ASC, assessment_type ASC").Find(&list).Error; err != nil {
		return nil, err
	}
	return list, nil
}
