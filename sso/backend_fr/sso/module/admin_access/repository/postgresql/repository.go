package postgresql

import (
	"context"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/sso/sso-be/sso/module/admin_access/domain"
	"gorm.io/gorm"
)

type Repository struct {
	db *gorm.DB
}

func NewRepository(db *gorm.DB) domain.Repository {
	_ = db.Exec(`
		CREATE TABLE IF NOT EXISTS notifications (
			id VARCHAR(64) PRIMARY KEY,
			recipient_user_id VARCHAR(64) NOT NULL,
			category VARCHAR(50) NOT NULL DEFAULT 'SYSTEM',
			title VARCHAR(255) NOT NULL,
			body TEXT NOT NULL DEFAULT '',
			link_url VARCHAR(255) NOT NULL DEFAULT '',
			is_read BOOLEAN NOT NULL DEFAULT FALSE,
			created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
		);
	`).Error
	_ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON notifications(recipient_user_id, is_read, created_at DESC);`).Error
	_ = db.Exec(`
		CREATE TABLE IF NOT EXISTS school_positions (
			id VARCHAR(64) PRIMARY KEY,
			user_id VARCHAR(64) NOT NULL,
			person_id VARCHAR(64) NOT NULL DEFAULT '',
			username VARCHAR(120) NOT NULL DEFAULT '',
			user_full_name VARCHAR(255) NOT NULL DEFAULT '',
			position_code VARCHAR(64) NOT NULL,
			position_name VARCHAR(160) NOT NULL DEFAULT '',
			scope_label VARCHAR(160) NOT NULL DEFAULT '',
			academic_year VARCHAR(32) NOT NULL DEFAULT '',
			is_active BOOLEAN NOT NULL DEFAULT TRUE,
			assigned_by VARCHAR(64) NOT NULL DEFAULT '',
			created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
			updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
		);
	`).Error
	_ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_school_positions_user ON school_positions(user_id, is_active);`).Error
	_ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_school_positions_code ON school_positions(position_code, is_active);`).Error
	return &Repository{db: db}
}

func (r *Repository) ListNotificationsByUserID(ctx context.Context, userID string, limit int) ([]*domain.Notification, error) {
	if limit <= 0 || limit > 100 {
		limit = 30
	}
	var list []*domain.Notification
	err := r.db.WithContext(ctx).
		Where("recipient_user_id = ?", strings.TrimSpace(userID)).
		Order("created_at DESC").
		Limit(limit).
		Find(&list).Error
	return list, err
}

func (r *Repository) CountUnreadNotifications(ctx context.Context, userID string) (int64, error) {
	var count int64
	err := r.db.WithContext(ctx).
		Model(&domain.Notification{}).
		Where("recipient_user_id = ? AND is_read = ?", strings.TrimSpace(userID), false).
		Count(&count).Error
	return count, err
}

func (r *Repository) MarkNotificationRead(ctx context.Context, id, userID string) error {
	return r.db.WithContext(ctx).
		Model(&domain.Notification{}).
		Where("id = ? AND recipient_user_id = ?", strings.TrimSpace(id), strings.TrimSpace(userID)).
		Update("is_read", true).Error
}

func (r *Repository) MarkAllNotificationsRead(ctx context.Context, userID string) error {
	return r.db.WithContext(ctx).
		Model(&domain.Notification{}).
		Where("recipient_user_id = ? AND is_read = ?", strings.TrimSpace(userID), false).
		Update("is_read", true).Error
}

func (r *Repository) CreateNotification(ctx context.Context, n *domain.Notification) error {
	if n.ID == "" {
		n.ID = "notif-" + uuid.NewString()[:8]
	}
	if n.CreatedAt.IsZero() {
		n.CreatedAt = time.Now()
	}
	return r.db.WithContext(ctx).Create(n).Error
}

func (r *Repository) ListSchoolPositions(ctx context.Context, academicYear, positionCode string) ([]*domain.SchoolPosition, error) {
	q := r.db.WithContext(ctx).Model(&domain.SchoolPosition{}).Where("is_active = ?", true)
	if ay := strings.TrimSpace(academicYear); ay != "" {
		q = q.Where("(academic_year = ? OR academic_year = '')", ay)
	}
	if pc := strings.ToUpper(strings.TrimSpace(positionCode)); pc != "" {
		q = q.Where("UPPER(position_code) = ?", pc)
	}
	var list []*domain.SchoolPosition
	err := q.Order("position_code ASC, user_full_name ASC, created_at DESC").Find(&list).Error
	return list, err
}

func (r *Repository) ListUserPositions(ctx context.Context, userID string) ([]*domain.SchoolPosition, error) {
	uid := strings.TrimSpace(userID)
	if uid == "" {
		return []*domain.SchoolPosition{}, nil
	}
	var list []*domain.SchoolPosition
	err := r.db.WithContext(ctx).
		Where("is_active = ? AND (user_id = ? OR (person_id <> '' AND person_id = ?))", true, uid, uid).
		Order("position_code ASC, created_at ASC").
		Find(&list).Error
	return list, err
}

func (r *Repository) CreateSchoolPosition(ctx context.Context, pos *domain.SchoolPosition) error {
	if pos == nil {
		return nil
	}
	var existing domain.SchoolPosition
	err := r.db.WithContext(ctx).
		Where("user_id = ? AND UPPER(position_code) = ? AND LOWER(scope_label) = ? AND academic_year = ? AND is_active = ?",
			pos.UserID, strings.ToUpper(pos.PositionCode), strings.ToLower(pos.ScopeLabel), pos.AcademicYear, true).
		First(&existing).Error
	if err == nil && existing.ID != "" {
		existing.PersonID = pos.PersonID
		existing.UserName = pos.UserName
		existing.UserFullName = pos.UserFullName
		existing.PositionName = pos.PositionName
		existing.ScopeLabel = pos.ScopeLabel
		existing.AssignedBy = pos.AssignedBy
		existing.UpdatedAt = time.Now()
		*pos = existing
		return r.db.WithContext(ctx).Save(&existing).Error
	}

	if pos.ID == "" {
		pos.ID = "pos-" + uuid.NewString()[:8]
	}
	now := time.Now()
	if pos.CreatedAt.IsZero() {
		pos.CreatedAt = now
	}
	pos.UpdatedAt = now
	pos.IsActive = true
	return r.db.WithContext(ctx).Create(pos).Error
}

func (r *Repository) DeleteSchoolPosition(ctx context.Context, id string) error {
	return r.db.WithContext(ctx).
		Where("id = ?", strings.TrimSpace(id)).
		Delete(&domain.SchoolPosition{}).Error
}
