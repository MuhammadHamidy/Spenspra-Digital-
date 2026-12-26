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

type SchoolPosition struct {
	ID           string    `json:"id" gorm:"primaryKey;column:id"`
	UserID       string    `json:"user_id" gorm:"column:user_id"`
	PersonID     string    `json:"person_id" gorm:"column:person_id"`
	UserName     string    `json:"username" gorm:"column:username"`
	UserFullName string    `json:"user_full_name" gorm:"column:user_full_name"`
	PositionCode string    `json:"position_code" gorm:"column:position_code"`
	PositionName string    `json:"position_name" gorm:"column:position_name"`
	ScopeLabel   string    `json:"scope_label" gorm:"column:scope_label"`
	AcademicYear string    `json:"academic_year" gorm:"column:academic_year"`
	IsActive     bool      `json:"is_active" gorm:"column:is_active"`
	AssignedBy   string    `json:"assigned_by" gorm:"column:assigned_by"`
	CreatedAt    time.Time `json:"created_at" gorm:"column:created_at"`
	UpdatedAt    time.Time `json:"updated_at" gorm:"column:updated_at"`
}

func (SchoolPosition) TableName() string { return "school_positions" }

type PositionCatalogItem struct {
	Code             string `json:"code"`
	Label            string `json:"label"`
	Description      string `json:"description"`
	Category         string `json:"category"`
	NeedsScope       bool   `json:"needs_scope"`
	ScopePlaceholder string `json:"scope_placeholder,omitempty"`
}

type AssignPositionRequest struct {
	UserID       string `json:"user_id"`
	PersonID     string `json:"person_id"`
	UserName     string `json:"username"`
	UserFullName string `json:"user_full_name"`
	PositionCode string `json:"position_code"`
	ScopeLabel   string `json:"scope_label"`
	AcademicYear string `json:"academic_year"`
}

type UserAccessResponse struct {
	UserID              string                      `json:"user_id"`
	RoleName            string                      `json:"role_name"`
	IsSuperAdmin        bool                        `json:"is_super_admin"`
	IsUnifiedAdmin      bool                        `json:"is_unified_admin"`
	Permissions         []EffectiveModulePermission `json:"permissions"`
	Menus               []AdminModuleDefinition     `json:"menus"`
	Positions           []*SchoolPosition           `json:"positions"`
	UnreadNotifications int64                       `json:"unread_notifications"`
}

type Repository interface {
	ListNotificationsByUserID(ctx context.Context, userID string, limit int) ([]*Notification, error)
	CountUnreadNotifications(ctx context.Context, userID string) (int64, error)
	MarkNotificationRead(ctx context.Context, id, userID string) error
	MarkAllNotificationsRead(ctx context.Context, userID string) error
	CreateNotification(ctx context.Context, n *Notification) error
	ListSchoolPositions(ctx context.Context, academicYear, positionCode string) ([]*SchoolPosition, error)
	ListUserPositions(ctx context.Context, userID string) ([]*SchoolPosition, error)
	CreateSchoolPosition(ctx context.Context, pos *SchoolPosition) error
	DeleteSchoolPosition(ctx context.Context, id string) error
}

type UseCase interface {
	GetModuleCatalog() []AdminModuleDefinition
	GetMyAccess(ctx context.Context, userID, roleName string) (*UserAccessResponse, error)
	GetNotifications(ctx context.Context, userID string, limit int) ([]*Notification, error)
	MarkNotificationRead(ctx context.Context, id, userID string) error
	MarkAllNotificationsRead(ctx context.Context, userID string) error
	CreateNotification(ctx context.Context, n *Notification) error
	GetPositionCatalog() []PositionCatalogItem
	ListSchoolPositions(ctx context.Context, academicYear, positionCode string) ([]*SchoolPosition, error)
	ListUserPositions(ctx context.Context, userID string) ([]*SchoolPosition, error)
	AssignSchoolPosition(ctx context.Context, actorID string, req AssignPositionRequest) (*SchoolPosition, error)
	DeleteSchoolPosition(ctx context.Context, id string) error
}
