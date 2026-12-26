package postgresql

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
	"github.com/spenspra/kesiswaan-be/internal/kurikulum/exporter"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// SeedDefaultSchoolTemplates menyimpan 10 template resmi bersih berpenanda secara idempotent.
// Tidak menimpa template yang sudah diganti/diedit admin (ON CONFLICT DO NOTHING).
func SeedDefaultSchoolTemplates(db *gorm.DB) {
	specs, err := exporter.BuildOfficialSchoolTemplates()
	if err != nil {
		return
	}
	now := time.Now()
	for _, spec := range specs {
		var parsed *exporter.ParsedDocxTemplate
		var pErr error
		if spec.FileFormat == domain.TemplateFormatXlsx {
			parsed, pErr = exporter.ParseXlsxTemplate(spec.Bytes, spec.DocType)
		} else {
			parsed, pErr = exporter.ParseDocxTemplate(spec.Bytes, spec.DocType)
		}
		if pErr != nil || parsed == nil {
			continue
		}
		schemaRaw, _ := json.Marshal(parsed.Schema)
		sum := sha256.Sum256(spec.Bytes)
		tpl := domain.DocumentTemplate{
			ID:              spec.ID,
			Name:            spec.Name,
			DocType:         spec.DocType,
			Description:     spec.Description,
			TemplateMode:    domain.TemplateModePlaceholder,
			FileFormat:      spec.FileFormat,
			SubjectCode:     "",
			SourceFileName:  spec.FileName,
			SourceSizeBytes: int64(len(spec.Bytes)),
			SourceSHA256:    hex.EncodeToString(sum[:]),
			SourceDocxBytes: spec.Bytes,
			SchemaJSON:      schemaRaw,
			Status:          domain.TemplateStatusPublished,
			Version:         1,
			IsDefault:       true,
			CreatedBy:       "system",
			UpdatedBy:       "system",
			CreatedAt:       now,
			UpdatedAt:       now,
		}
		_ = db.Clauses(clause.OnConflict{DoNothing: true}).Create(&tpl).Error
	}
}

func (r *repository) ListTemplates(ctx context.Context, f domain.TemplateFilter) ([]domain.DocumentTemplate, error) {
	var list []domain.DocumentTemplate
	q := r.db.WithContext(ctx).Model(&domain.DocumentTemplate{})

	if strings.TrimSpace(f.DocType) != "" {
		q = q.Where("UPPER(doc_type) = UPPER(?)", strings.TrimSpace(f.DocType))
	}
	if strings.TrimSpace(f.SubjectCode) != "" {
		cands := domain.CPSubjectCodeCandidates(f.SubjectCode)
		if len(cands) > 0 {
			q = q.Where("UPPER(subject_code) IN ?", cands)
		}
	}
	if strings.TrimSpace(f.Status) != "" {
		q = q.Where("UPPER(status) = UPPER(?)", strings.TrimSpace(f.Status))
	} else if !f.IncludeAll {
		q = q.Where("UPPER(status) = ?", domain.TemplateStatusPublished)
	}

	if err := q.Order("is_default DESC, updated_at DESC, created_at DESC").Find(&list).Error; err != nil {
		return nil, err
	}
	return list, nil
}

func (r *repository) GetTemplateByID(ctx context.Context, id string) (*domain.DocumentTemplate, error) {
	var tpl domain.DocumentTemplate
	err := r.db.WithContext(ctx).Where("id = ?", strings.TrimSpace(id)).First(&tpl).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &tpl, nil
}

func (r *repository) CreateTemplate(ctx context.Context, tpl *domain.DocumentTemplate) error {
	return r.db.WithContext(ctx).Create(tpl).Error
}

func (r *repository) UpdateTemplate(ctx context.Context, tpl *domain.DocumentTemplate) error {
	return r.db.WithContext(ctx).Save(tpl).Error
}

func (r *repository) ClearDefaultTemplateForDocType(ctx context.Context, docType, exceptID string) error {
	q := r.db.WithContext(ctx).Model(&domain.DocumentTemplate{}).
		Where("UPPER(doc_type) = UPPER(?) AND COALESCE(subject_code, '') = '' AND is_default = true", strings.TrimSpace(docType))
	if strings.TrimSpace(exceptID) != "" {
		q = q.Where("id <> ?", strings.TrimSpace(exceptID))
	}
	return q.Update("is_default", false).Error
}

func (r *repository) CountDocumentsByTemplateID(ctx context.Context, templateID string) (int64, error) {
	var cnt int64
	err := r.db.WithContext(ctx).Model(&domain.TeachingDocument{}).
		Where("template_id = ?", strings.TrimSpace(templateID)).
		Count(&cnt).Error
	return cnt, err
}

func (r *repository) DeleteTemplate(ctx context.Context, id string) error {
	return r.db.WithContext(ctx).Where("id = ?", strings.TrimSpace(id)).Delete(&domain.DocumentTemplate{}).Error
}
