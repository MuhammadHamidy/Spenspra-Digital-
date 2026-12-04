package domain

import (
	"context"
	"time"
)

type AdminPermission struct {
	ID         string    `json:"id" gorm:"primaryKey;column:id"`
	UserID     string    `json:"user_id" gorm:"column:user_id"`
	ModuleCode string    `json:"module_code" gorm:"column:module_code"`
	CanView    bool      `json:"can_view" gorm:"column:can_view"`
	CanCreate  bool      `json:"can_create" gorm:"column:can_create"`
	CanEdit    bool      `json:"can_edit" gorm:"column:can_edit"`
	CanDelete  bool      `json:"can_delete" gorm:"column:can_delete"`
	GrantedBy  string    `json:"granted_by" gorm:"column:granted_by"`
	CreatedAt  time.Time `json:"created_at" gorm:"column:created_at"`
	UpdatedAt  time.Time `json:"updated_at" gorm:"column:updated_at"`
}

func (AdminPermission) TableName() string { return "admin_permissions" }

type Notification struct {
	ID              string    `json:"id" gorm:"primaryKey;column:id"`
	RecipientUserID string    `json:"recipient_user_id" gorm:"column:recipient_user_id"`
	Category        string    `json:"category" gorm:"column:category"`
	Title           string    `json:"title" gorm:"column:title"`
	Body            string    `json:"body" gorm:"column:body"`
	LinkURL         string    `json:"link_url" gorm:"column:link_url"`
	IsRead          bool      `json:"is_read" gorm:"column:is_read"`
	CreatedAt       time.Time `json:"created_at" gorm:"column:created_at"`
}

func (Notification) TableName() string { return "notifications" }

type AdminSubMenuItem struct {
	Code      string `json:"code"`
	Label     string `json:"label"`
	Href      string `json:"href"`
	TargetApp string `json:"target_app"`
	Badge     string `json:"badge,omitempty"`
}

type AdminModuleDefinition struct {
	Code        string             `json:"code"`
	Label       string             `json:"label"`
	Description string             `json:"description"`
	Category    string             `json:"category"`
	Tone        string             `json:"tone"`
	SubMenus    []AdminSubMenuItem `json:"sub_menus"`
}

type EffectiveModulePermission struct {
	ModuleCode string `json:"module_code"`
	CanView    bool   `json:"can_view"`
	CanCreate  bool   `json:"can_create"`
	CanEdit    bool   `json:"can_edit"`
	CanDelete  bool   `json:"can_delete"`
	Source     string `json:"source"`
}

type UserAccessResponse struct {
	UserID              string                      `json:"user_id"`
	RoleName            string                      `json:"role_name"`
	IsSuperAdmin        bool                        `json:"is_super_admin"`
	IsUnifiedAdmin      bool                        `json:"is_unified_admin"`
	Permissions         []EffectiveModulePermission `json:"permissions"`
	Menus               []AdminModuleDefinition     `json:"menus"`
	UnreadNotifications int64                       `json:"unread_notifications"`
}

type PermissionInput struct {
	ModuleCode string `json:"module_code"`
	CanView    bool   `json:"can_view"`
	CanCreate  bool   `json:"can_create"`
	CanEdit    bool   `json:"can_edit"`
	CanDelete  bool   `json:"can_delete"`
}

type UpdateUserPermissionsRequest struct {
	Permissions []PermissionInput `json:"permissions"`
}

type Repository interface {
	ListAllPermissions(ctx context.Context) ([]*AdminPermission, error)
	ListPermissionsByUserID(ctx context.Context, userID string) ([]*AdminPermission, error)
	ReplaceUserPermissions(ctx context.Context, userID, grantedBy string, items []*AdminPermission) error
	ListNotificationsByUserID(ctx context.Context, userID string, limit int) ([]*Notification, error)
	CountUnreadNotifications(ctx context.Context, userID string) (int64, error)
	MarkNotificationRead(ctx context.Context, id, userID string) error
	MarkAllNotificationsRead(ctx context.Context, userID string) error
	CreateNotification(ctx context.Context, n *Notification) error
}

type UseCase interface {
	GetModuleCatalog() []AdminModuleDefinition
	GetMyAccess(ctx context.Context, userID, roleName string) (*UserAccessResponse, error)
	ListAllPermissions(ctx context.Context) ([]*AdminPermission, error)
	GetUserPermissions(ctx context.Context, userID string) ([]*AdminPermission, error)
	UpdateUserPermissions(ctx context.Context, userID, grantedBy string, items []PermissionInput) ([]*AdminPermission, error)
	GetNotifications(ctx context.Context, userID string, limit int) ([]*Notification, error)
	MarkNotificationRead(ctx context.Context, id, userID string) error
	MarkAllNotificationsRead(ctx context.Context, userID string) error
	CreateNotification(ctx context.Context, n *Notification) error
}
