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
		CREATE TABLE IF NOT EXISTS admin_permissions (
			id VARCHAR(64) PRIMARY KEY,
			user_id VARCHAR(64) NOT NULL,
			module_code VARCHAR(64) NOT NULL,
			can_view BOOLEAN NOT NULL DEFAULT TRUE,
			can_create BOOLEAN NOT NULL DEFAULT FALSE,
			can_edit BOOLEAN NOT NULL DEFAULT FALSE,
			can_delete BOOLEAN NOT NULL DEFAULT FALSE,
			granted_by VARCHAR(64) NOT NULL DEFAULT '',
			created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
			updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
			CONSTRAINT uq_admin_permissions_user_module UNIQUE (user_id, module_code)
		);
	`).Error
	_ = db.Exec(`CREATE INDEX IF NOT EXISTS idx_admin_permissions_user_id ON admin_permissions(user_id);`).Error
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
	return &Repository{db: db}
}

func (r *Repository) ListAllPermissions(ctx context.Context) ([]*domain.AdminPermission, error) {
	var list []*domain.AdminPermission
	err := r.db.WithContext(ctx).
		Order("user_id ASC, module_code ASC").
		Find(&list).Error
	return list, err
}

func (r *Repository) ListPermissionsByUserID(ctx context.Context, userID string) ([]*domain.AdminPermission, error) {
	var list []*domain.AdminPermission
	err := r.db.WithContext(ctx).
		Where("user_id = ?", strings.TrimSpace(userID)).
		Order("module_code ASC").
		Find(&list).Error
	return list, err
}

func (r *Repository) ReplaceUserPermissions(ctx context.Context, userID, grantedBy string, items []*domain.AdminPermission) error {
	cleanUserID := strings.TrimSpace(userID)
	now := time.Now()

	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("user_id = ?", cleanUserID).Delete(&domain.AdminPermission{}).Error; err != nil {
			return err
		}

		toInsert := make([]*domain.AdminPermission, 0, len(items))
		for _, item := range items {
			if item == nil {
				continue
			}
			canView := item.CanView || item.CanCreate || item.CanEdit || item.CanDelete
			if !canView {
				continue
			}
			toInsert = append(toInsert, &domain.AdminPermission{
				ID:         "ap-" + uuid.NewString()[:8],
				UserID:     cleanUserID,
				ModuleCode: strings.TrimSpace(item.ModuleCode),
				CanView:    true,
				CanCreate:  item.CanCreate,
				CanEdit:    item.CanEdit,
				CanDelete:  item.CanDelete,
				GrantedBy:  strings.TrimSpace(grantedBy),
				CreatedAt:  now,
				UpdatedAt:  now,
			})
		}

		if len(toInsert) > 0 {
			return tx.Create(&toInsert).Error
		}
		return nil
	})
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
