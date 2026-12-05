package postgresql

import (
	"context"
	"errors"
	"strings"

	"github.com/facerec/facerec-be/facerec/module/literary_works/domain"
	"gorm.io/gorm"
)

type literaryWorkRepository struct {
	db *gorm.DB
}

func NewRepository(db *gorm.DB) domain.Repository {
	return &literaryWorkRepository{db: db}
}

func (r *literaryWorkRepository) Create(ctx context.Context, w *LiteraryWorkAlias) error {
	return r.db.WithContext(ctx).Create(w).Error
}

type LiteraryWorkAlias = domain.LiteraryWork

func (r *literaryWorkRepository) Update(ctx context.Context, w *domain.LiteraryWork) error {
	return r.db.WithContext(ctx).Save(w).Error
}

func (r *literaryWorkRepository) Delete(ctx context.Context, id string) error {
	return r.db.WithContext(ctx).Where("id = ?", id).Delete(&domain.LiteraryWork{}).Error
}

func (r *literaryWorkRepository) FindByID(ctx context.Context, id string) (*domain.LiteraryWork, error) {
	var item domain.LiteraryWork
	err := r.db.WithContext(ctx).Where("id = ?", id).First(&item).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &item, nil
}

func (r *literaryWorkRepository) List(ctx context.Context, f domain.Filter) ([]domain.LiteraryWork, error) {
	q := r.db.WithContext(ctx).Model(&domain.LiteraryWork{})
	if s := strings.ToUpper(strings.TrimSpace(f.Status)); s != "" && s != "ALL" {
		q = q.Where("curation_status = ?", s)
	}
	if c := strings.ToUpper(strings.TrimSpace(f.Category)); c != "" && c != "ALL" {
		q = q.Where("category = ?", c)
	}
	if a := strings.TrimSpace(f.AuthorID); a != "" {
		q = q.Where("author_sso_id = ?", a)
	}
	if kw := strings.TrimSpace(f.Search); kw != "" {
		pat := "%" + strings.ToLower(kw) + "%"
		q = q.Where("(LOWER(title) LIKE ? OR LOWER(author_name) LIKE ? OR LOWER(synopsis) LIKE ?)", pat, pat, pat)
	}
	var out []domain.LiteraryWork
	err := q.Order("created_at DESC").Find(&out).Error
	return out, err
}

func (r *literaryWorkRepository) IncrementReadCount(ctx context.Context, id string) error {
	return r.db.WithContext(ctx).
		Model(&domain.LiteraryWork{}).
		Where("id = ? AND curation_status = ?", id, domain.StatusPublished).
		UpdateColumn("read_count", gorm.Expr("read_count + 1")).Error
}

func (r *literaryWorkRepository) GetSummary(ctx context.Context, latestLimit int) (*domain.Summary, error) {
	sum := &domain.Summary{}
	r.db.WithContext(ctx).Model(&domain.LiteraryWork{}).Where("curation_status = ?", domain.StatusPublished).Count(&sum.TotalPublished)
	r.db.WithContext(ctx).Model(&domain.LiteraryWork{}).Where("curation_status = ?", domain.StatusPendingCuration).Count(&sum.TotalPending)
	r.db.WithContext(ctx).Model(&domain.LiteraryWork{}).Where("curation_status = ?", domain.StatusNeedRevision).Count(&sum.TotalRevision)
	r.db.WithContext(ctx).Model(&domain.LiteraryWork{}).Where("curation_status = ?", domain.StatusRejected).Count(&sum.TotalRejected)
	r.db.WithContext(ctx).Model(&domain.LiteraryWork{}).
		Where("curation_status = ?", domain.StatusPublished).
		Select("COALESCE(SUM(read_count), 0)").
		Scan(&sum.TotalReads)

	if latestLimit <= 0 {
		latestLimit = 8
	}
	var latest []domain.LiteraryWork
	err := r.db.WithContext(ctx).
		Model(&domain.LiteraryWork{}).
		Where("curation_status = ?", domain.StatusPublished).
		Order("curated_at DESC NULLS LAST, created_at DESC").
		Limit(latestLimit).
		Find(&latest).Error
	if err != nil {
		return nil, err
	}
	sum.LatestWorks = latest
	return sum, nil
}
