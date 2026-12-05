package postgresql

import (
	"context"
	"strings"

	"github.com/sso/sso-be/sso/module/academic_calendar/domain"
	"gorm.io/gorm"
)

type repository struct {
	db *gorm.DB
}

func NewRepository(db *gorm.DB) domain.Repository {
	_ = db.AutoMigrate(&domain.CalendarEvent{})
	_ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_academic_calendar_dates ON academic_calendar_events (start_date, end_date)`).Error
	_ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_academic_calendar_cat_aud ON academic_calendar_events (category, audience)`).Error
	return &repository{db: db}
}

func (r *repository) List(ctx context.Context, filter domain.EventFilter) ([]domain.CalendarEvent, error) {
	q := r.db.WithContext(ctx).Model(&domain.CalendarEvent{})
	if from := strings.TrimSpace(filter.FromDate); from != "" {
		q = q.Where("end_date >= ?", from)
	}
	if to := strings.TrimSpace(filter.ToDate); to != "" {
		q = q.Where("start_date <= ?", to)
	}
	if cat := strings.TrimSpace(filter.Category); cat != "" {
		q = q.Where("category = ?", strings.ToUpper(cat))
	}
	if len(filter.Audiences) > 0 {
		q = q.Where("audience IN ?", filter.Audiences)
	}

	var out []domain.CalendarEvent
	if err := q.Order("start_date ASC, start_time ASC, title ASC").Find(&out).Error; err != nil {
		return nil, err
	}
	return out, nil
}

func (r *repository) GetByID(ctx context.Context, id string) (*domain.CalendarEvent, error) {
	var out domain.CalendarEvent
	if err := r.db.WithContext(ctx).First(&out, "id = ?", strings.TrimSpace(id)).Error; err != nil {
		return nil, err
	}
	return &out, nil
}

func (r *repository) Create(ctx context.Context, event *domain.CalendarEvent) error {
	return r.db.WithContext(ctx).Create(event).Error
}

func (r *repository) Update(ctx context.Context, event *domain.CalendarEvent) error {
	return r.db.WithContext(ctx).Save(event).Error
}

func (r *repository) Delete(ctx context.Context, id string) error {
	res := r.db.WithContext(ctx).Delete(&domain.CalendarEvent{}, "id = ?", strings.TrimSpace(id))
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}
