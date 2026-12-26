package postgresql

import (
	"context"
	"strings"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
	"gorm.io/gorm"
)

type repository struct {
	db *gorm.DB
}

func NewRepository(db *gorm.DB) domain.Repository {
	_ = db.Exec(`CREATE SCHEMA IF NOT EXISTS kurikulum`).Error
	_ = db.AutoMigrate(
		&domain.TeachingDocument{},
		&domain.DocumentAssignment{},
		&domain.AssignmentReminder{},
		&domain.AIUsageLog{},
		&domain.AIQuotaOverride{},
		&domain.DocumentTemplate{},
		&domain.AISession{},
		&domain.CPReference{},
		&domain.AcademicCalendarConfig{},
		&domain.DocumentMeeting{},
		&domain.DocumentVersion{},
		&domain.DocumentPackage{},
	)
	SeedDefaultCPReferences(db)
	SeedDefaultSchoolTemplates(db)
	_ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_kurikulum_docs_folder ON kurikulum.teaching_documents (academic_year, semester, subject_code, grade_level)`).Error
	_ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_kurikulum_docs_teacher ON kurikulum.teaching_documents (teacher_sso_id, academic_year, semester)`).Error
	_ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_kurikulum_docs_shared ON kurikulum.teaching_documents (status, subject_code)`).Error
	_ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_kurikulum_docs_template ON kurikulum.teaching_documents (template_id)`).Error
	_ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_kurikulum_assign_period ON kurikulum.document_assignments (academic_year, semester, is_active, due_date)`).Error
	_ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_kurikulum_reminders_assign ON kurikulum.assignment_reminders (assignment_id, sent_at DESC)`).Error
	_ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_kurikulum_reminders_teacher ON kurikulum.assignment_reminders (teacher_sso_id, read_at, sent_at DESC)`).Error
	_ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_ai_usage_log_guru_status_time ON kurikulum.ai_usage_log (guru_id, status, created_at DESC)`).Error
	_ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_ai_usage_log_sesi ON kurikulum.ai_usage_log (sesi_id)`).Error
	_ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_ai_quota_overrides_guru ON kurikulum.ai_quota_overrides (guru_id, expires_at)`).Error
	_ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_doc_templates_type_status ON kurikulum.document_templates (doc_type, status, is_default)`).Error
	_ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_doc_templates_type_subject ON kurikulum.document_templates (UPPER(doc_type), UPPER(subject_code), UPPER(status), is_default DESC)`).Error
	_ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_ai_sessions_guru_updated ON kurikulum.ai_sessions (guru_id, updated_at DESC)`).Error
	_ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_ai_sessions_doc ON kurikulum.ai_sessions (document_id)`).Error
	_ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_kurikulum_cp_ref_subject ON kurikulum.cp_references (UPPER(subject_code), UPPER(subject_name), fase, is_active)`).Error
	_ = db.Exec(`CREATE UNIQUE INDEX IF NOT EXISTS uq_kurikulum_academic_calendars_period ON kurikulum.academic_calendars (academic_year, UPPER(semester))`).Error
	_ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_kurikulum_meetings_session ON kurikulum.document_meetings (session_id, meeting_number)`).Error
	_ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_kurikulum_meetings_document ON kurikulum.document_meetings (document_id, meeting_number)`).Error
	_ = db.Exec(`CREATE UNIQUE INDEX IF NOT EXISTS uq_kurikulum_doc_versions_doc_ver ON kurikulum.document_versions (document_id, version)`).Error
	_ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_kurikulum_doc_versions_lookup ON kurikulum.document_versions (document_id, version DESC)`).Error
	_ = db.Exec(`CREATE UNIQUE INDEX IF NOT EXISTS uq_kurikulum_doc_packages_session_ver ON kurikulum.document_packages (session_id, version)`).Error
	_ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_kurikulum_doc_packages_teacher_period ON kurikulum.document_packages (teacher_id, academic_year, semester)`).Error
	_ = db.Exec(`ALTER TABLE kurikulum.document_templates ADD COLUMN IF NOT EXISTS file_format VARCHAR(16) NOT NULL DEFAULT 'docx'`).Error
	_ = db.Exec(`ALTER TABLE kurikulum.document_templates ADD COLUMN IF NOT EXISTS subject_code VARCHAR(100) NOT NULL DEFAULT ''`).Error
	return &repository{db: db}
}

func (r *repository) ListDocuments(ctx context.Context, f domain.DocumentFilter) ([]domain.TeachingDocument, error) {
	var list []domain.TeachingDocument
	q := r.db.WithContext(ctx).Model(&domain.TeachingDocument{})

	if strings.TrimSpace(f.AcademicYear) != "" {
		q = q.Where("academic_year = ?", strings.TrimSpace(f.AcademicYear))
	}
	if strings.TrimSpace(f.Semester) != "" {
		q = q.Where("UPPER(semester) = UPPER(?)", strings.TrimSpace(f.Semester))
	}
	if strings.TrimSpace(f.SubjectCode) != "" {
		q = q.Where("UPPER(subject_code) = UPPER(?)", strings.TrimSpace(f.SubjectCode))
	}
	if strings.TrimSpace(f.GradeLevel) != "" {
		q = q.Where("UPPER(grade_level) = UPPER(?)", strings.TrimSpace(f.GradeLevel))
	}
	if strings.TrimSpace(f.DocType) != "" {
		q = q.Where("UPPER(doc_type) = UPPER(?)", strings.TrimSpace(f.DocType))
	}
	if strings.TrimSpace(f.Status) != "" {
		q = q.Where("UPPER(status) = UPPER(?)", strings.TrimSpace(f.Status))
	}
	if strings.TrimSpace(f.FilterTeacherID) != "" {
		q = q.Where("teacher_sso_id = ?", strings.TrimSpace(f.FilterTeacherID))
	}

	actorRoleUp := strings.ToUpper(strings.TrimSpace(f.ActorRole))
	isReviewer := actorRoleUp == "ADMIN" || actorRoleUp == "WAKA_KURIKULUM" || actorRoleUp == "KEPALA_SEKOLAH"

	switch strings.ToLower(strings.TrimSpace(f.Scope)) {
	case "mine":
		if strings.TrimSpace(f.TeacherID) != "" {
			q = q.Where("teacher_sso_id = ?", strings.TrimSpace(f.TeacherID))
		}
	case "shared":
		q = q.Where("status = ? AND is_shared_reference = true", domain.StatusPublished)
	case "all":
		if !isReviewer && strings.TrimSpace(f.TeacherID) != "" {
			q = q.Where("(teacher_sso_id = ? OR (status = ? AND is_shared_reference = true))",
				strings.TrimSpace(f.TeacherID), domain.StatusPublished)
		}
	default:
		if !isReviewer && strings.TrimSpace(f.TeacherID) != "" {
			q = q.Where("(teacher_sso_id = ? OR (status = ? AND is_shared_reference = true))",
				strings.TrimSpace(f.TeacherID), domain.StatusPublished)
		}
	}

	if strings.TrimSpace(f.Search) != "" {
		pat := "%" + strings.TrimSpace(f.Search) + "%"
		q = q.Where("(title ILIKE ? OR subject_name ILIKE ? OR teacher_name ILIKE ?)", pat, pat, pat)
	}

	if err := q.Order("updated_at DESC, created_at DESC").Find(&list).Error; err != nil {
		return nil, err
	}
	return list, nil
}

func (r *repository) ListFolders(ctx context.Context, academicYear, semester, teacherID string) ([]domain.SubjectFolderSummary, error) {
	var folders []domain.SubjectFolderSummary
	q := r.db.WithContext(ctx).Table("kurikulum.teaching_documents").
		Select(`
			academic_year,
			semester,
			subject_code,
			MAX(subject_name) AS subject_name,
			grade_level,
			COUNT(*) AS total_docs,
			COUNT(*) FILTER (WHERE status = 'PUBLISHED') AS published_docs,
			COUNT(*) FILTER (WHERE status = 'DRAFT') AS draft_docs,
			COUNT(*) FILTER (WHERE teacher_sso_id = ?) AS my_docs,
			COUNT(*) FILTER (WHERE status = 'PUBLISHED' AND is_shared_reference = true) AS shared_docs
		`, strings.TrimSpace(teacherID))

	if strings.TrimSpace(academicYear) != "" {
		q = q.Where("academic_year = ?", strings.TrimSpace(academicYear))
	}
	if strings.TrimSpace(semester) != "" {
		q = q.Where("UPPER(semester) = UPPER(?)", strings.TrimSpace(semester))
	}
	if strings.TrimSpace(teacherID) != "" {
		q = q.Where("(teacher_sso_id = ? OR (status = 'PUBLISHED' AND is_shared_reference = true))", strings.TrimSpace(teacherID))
	}

	if err := q.Group("academic_year, semester, subject_code, grade_level").
		Order("subject_code ASC, grade_level ASC").
		Scan(&folders).Error; err != nil {
		return nil, err
	}
	return folders, nil
}

func (r *repository) GetByID(ctx context.Context, id string) (*domain.TeachingDocument, error) {
	var doc domain.TeachingDocument
	if err := r.db.WithContext(ctx).Where("id = ?", strings.TrimSpace(id)).First(&doc).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return nil, nil
		}
		return nil, err
	}
	return &doc, nil
}

func (r *repository) Create(ctx context.Context, doc *domain.TeachingDocument) error {
	return r.db.WithContext(ctx).Create(doc).Error
}

func (r *repository) Update(ctx context.Context, doc *domain.TeachingDocument) error {
	return r.db.WithContext(ctx).Save(doc).Error
}

func (r *repository) Delete(ctx context.Context, id string) error {
	return r.db.WithContext(ctx).Where("id = ?", strings.TrimSpace(id)).Delete(&domain.TeachingDocument{}).Error
}

func (r *repository) UpdateExportedFilePath(ctx context.Context, id, filePath string) error {
	return r.db.WithContext(ctx).Model(&domain.TeachingDocument{}).
		Where("id = ?", strings.TrimSpace(id)).
		Updates(map[string]interface{}{
			"exported_file_path": filePath,
			"updated_at":         time.Now(),
		}).Error
}
