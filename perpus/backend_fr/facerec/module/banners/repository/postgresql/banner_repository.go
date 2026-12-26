package postgresql

import (
	"context"
	"errors"
	"strings"

	"github.com/facerec/facerec-be/facerec/module/banners/domain"
	"gorm.io/gorm"
)

type bannerRepository struct {
	db *gorm.DB
}

func NewRepository(db *gorm.DB) domain.Repository {
	_ = db.AutoMigrate(&domain.LibraryBanner{})
	return &bannerRepository{db: db}
}

func (r *bannerRepository) Create(ctx context.Context, b *domain.LibraryBanner) error {
	return r.db.WithContext(ctx).Create(b).Error
}

func (r *bannerRepository) Update(ctx context.Context, b *domain.LibraryBanner) error {
	return r.db.WithContext(ctx).Save(b).Error
}

func (r *bannerRepository) Delete(ctx context.Context, id string) error {
	return r.db.WithContext(ctx).Where("id = ?", id).Delete(&domain.LibraryBanner{}).Error
}

func (r *bannerRepository) FindByID(ctx context.Context, id string) (*domain.LibraryBanner, error) {
	var item domain.LibraryBanner
	err := r.db.WithContext(ctx).Where("id = ?", id).First(&item).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &item, nil
}

func (r *bannerRepository) List(ctx context.Context, f domain.Filter) ([]domain.LibraryBanner, error) {
	q := r.db.WithContext(ctx).Model(&domain.LibraryBanner{})
	if f.ActiveOnly {
		q = q.Where("is_active = ?", true)
	}
	if f.HighlightedOnly {
		q = q.Where("is_highlighted = ?", true)
	}
	if cat := strings.TrimSpace(f.Category); cat != "" {
		q = q.Where("category = ?", domain.NormalizeCategory(cat))
	}

	var items []domain.LibraryBanner
	if err := q.Order("sort_order ASC, created_at DESC").Find(&items).Error; err != nil {
		return nil, err
	}
	return items, nil
}
