package postgresql

import (
	"context"
	"errors"
	"strings"

	"github.com/rapor/rapor-be/rapor/module/kurikulum_ai/domain"
	"gorm.io/gorm"
)

func (r *repository) ListTemplates(ctx context.Context, f domain.TemplateFilter) ([]domain.DocumentTemplate, error) {
	var list []domain.DocumentTemplate
	q := r.db.WithContext(ctx).Model(&domain.DocumentTemplate{})

	if strings.TrimSpace(f.DocType) != "" {
		q = q.Where("UPPER(doc_type) = UPPER(?)", strings.TrimSpace(f.DocType))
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
		Where("UPPER(doc_type) = UPPER(?) AND is_default = true", strings.TrimSpace(docType))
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
