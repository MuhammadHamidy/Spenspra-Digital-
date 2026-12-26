package domain

import (
	"context"
	"strings"
	"time"
)

const (
	CatInformasi  = "INFORMASI"
	CatBerita     = "BERITA"
	CatKegiatan   = "KEGIATAN"
	CatPengumuman = "PENGUMUMAN"
)

type LibraryBanner struct {
	ID            string    `json:"id" gorm:"column:id;primaryKey"`
	Title         string    `json:"title" gorm:"column:title;not null"`
	Subtitle      string    `json:"subtitle" gorm:"column:subtitle"`
	Content       string    `json:"content" gorm:"column:content;type:text"`
	Category      string    `json:"category" gorm:"column:category;default:'INFORMASI'"`
	EventDate     string    `json:"event_date" gorm:"column:event_date"`
	ImageURL      string    `json:"image_url" gorm:"column:image_url"`
	IsHighlighted bool      `json:"is_highlighted" gorm:"column:is_highlighted;default:true"`
	IsActive      bool      `json:"is_active" gorm:"column:is_active;default:true"`
	SortOrder     int       `json:"sort_order" gorm:"column:sort_order;default:0"`
	AuthorSsoID   string    `json:"author_sso_id" gorm:"column:author_sso_id"`
	AuthorName    string    `json:"author_name" gorm:"column:author_name"`
	CreatedAt     time.Time `json:"created_at" gorm:"column:created_at"`
	UpdatedAt     time.Time `json:"updated_at" gorm:"column:updated_at"`
}

func (LibraryBanner) TableName() string { return "library_banners" }

type SaveInput struct {
	ID            string `json:"-"`
	ActorID       string `json:"-"`
	ActorName     string `json:"-"`
	Title         string `json:"title"`
	Subtitle      string `json:"subtitle"`
	Content       string `json:"content"`
	Category      string `json:"category"`
	EventDate     string `json:"event_date"`
	ImageURL      string `json:"image_url"`
	IsHighlighted *bool  `json:"is_highlighted"`
	IsActive      *bool  `json:"is_active"`
	SortOrder     *int   `json:"sort_order"`
}

type Filter struct {
	Category        string
	HighlightedOnly bool
	ActiveOnly      bool
}

type Repository interface {
	Create(ctx context.Context, b *LibraryBanner) error
	Update(ctx context.Context, b *LibraryBanner) error
	Delete(ctx context.Context, id string) error
	FindByID(ctx context.Context, id string) (*LibraryBanner, error)
	List(ctx context.Context, f Filter) ([]LibraryBanner, error)
}

type UseCase interface {
	Create(ctx context.Context, in SaveInput) (*LibraryBanner, error)
	Update(ctx context.Context, in SaveInput) (*LibraryBanner, error)
	Delete(ctx context.Context, id string) error
	ListPublic(ctx context.Context, highlightedOnly bool, category string) ([]LibraryBanner, error)
	ListAll(ctx context.Context) ([]LibraryBanner, error)
}

func NormalizeCategory(v string) string {
	switch strings.ToUpper(strings.TrimSpace(v)) {
	case CatBerita:
		return CatBerita
	case CatKegiatan:
		return CatKegiatan
	case CatPengumuman:
		return CatPengumuman
	default:
		return CatInformasi
	}
}

func CanManageBanners(role string) bool {
	switch strings.ToUpper(strings.TrimSpace(role)) {
	case "PUSTAKAWAN", "ADMIN_PERPUS", "ADMIN", "SUPER_ADMIN":
		return true
	default:
		return false
	}
}
