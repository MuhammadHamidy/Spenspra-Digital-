package domain

import (
	"context"
	"strings"
	"time"
)

const (
	StatusDraft           = "DRAFT"
	StatusPendingCuration = "PENDING_CURATION"
	StatusNeedRevision    = "NEED_REVISION"
	StatusPublished       = "PUBLISHED"
	StatusRejected        = "REJECTED"

	CatPuisi       = "PUISI"
	CatPantun      = "PANTUN"
	CatCerpen      = "CERPEN"
	CatEsai        = "ESAI"
	CatArtikel     = "ARTIKEL"
	CatResensi     = "RESENSI"
	CatKaryaIlmiah = "KARYA_ILMIAH"
	CatPoster      = "POSTER"
	CatBuku        = "BUKU"
	CatKaryaLain   = "KARYA_LAIN"
)

type LiteraryWork struct {
	ID             string     `json:"id" gorm:"column:id;primaryKey"`
	AuthorSsoID    string     `json:"author_sso_id" gorm:"column:author_sso_id"`
	AuthorName     string     `json:"author_name" gorm:"column:author_name"`
	AuthorRole     string     `json:"author_role" gorm:"column:author_role"`
	AuthorClass    string     `json:"author_class" gorm:"column:author_class"`
	Title          string     `json:"title" gorm:"column:title"`
	Category       string     `json:"category" gorm:"column:category"`
	Synopsis       string     `json:"synopsis" gorm:"column:synopsis"`
	FileURL        string     `json:"file_url" gorm:"column:file_url"`
	ContentText    string     `json:"content_text" gorm:"column:content_text"`
	CurationStatus string     `json:"curation_status" gorm:"column:curation_status"`
	CuratorSsoID   string     `json:"curator_sso_id" gorm:"column:curator_sso_id"`
	CuratorName    string     `json:"curator_name" gorm:"column:curator_name"`
	CuratorNote    string     `json:"curator_note" gorm:"column:curator_note"`
	CuratedAt      *time.Time `json:"curated_at" gorm:"column:curated_at"`
	ReadCount      int        `json:"read_count" gorm:"column:read_count"`
	CreatedAt      time.Time  `json:"created_at" gorm:"column:created_at"`
	UpdatedAt      time.Time  `json:"updated_at" gorm:"column:updated_at"`
}

func (LiteraryWork) TableName() string { return "literary_works" }

type Summary struct {
	TotalPublished int64          `json:"total_published"`
	TotalPending   int64          `json:"total_pending"`
	TotalRevision  int64          `json:"total_need_revision"`
	TotalRejected  int64          `json:"total_rejected"`
	TotalReads     int64          `json:"total_reads"`
	LatestWorks    []LiteraryWork `json:"latest_published"`
}

type Filter struct {
	Category string
	Status   string
	AuthorID string
	Search   string
}

type CreateInput struct {
	AuthorSsoID string `json:"-"`
	ActorName   string `json:"-"`
	ActorRole   string `json:"-"`
	AuthorName  string `json:"author_name"`
	AuthorRole  string `json:"author_role"`
	AuthorClass string `json:"author_class"`
	Title       string `json:"title"`
	Category    string `json:"category"`
	Synopsis    string `json:"synopsis"`
	FileURL     string `json:"file_url"`
	ContentText string `json:"content_text"`
	SaveAsDraft bool   `json:"save_as_draft"`
	PublishNow  bool   `json:"publish_now"`
}

type UpdateInput struct {
	ID          string `json:"-"`
	ActorSsoID  string `json:"-"`
	ActorRole   string `json:"-"`
	Title       string `json:"title"`
	Category    string `json:"category"`
	Synopsis    string `json:"synopsis"`
	FileURL     string `json:"file_url"`
	ContentText string `json:"content_text"`
	Submit      bool   `json:"submit"`
}

type CurateInput struct {
	ID           string `json:"-"`
	CuratorSsoID string `json:"-"`
	CuratorName  string `json:"-"`
	CuratorRole  string `json:"-"`
	Status       string `json:"status"`
	CuratorNote  string `json:"curator_note"`
}

type Repository interface {
	Create(ctx context.Context, w *LiteraryWork) error
	Update(ctx context.Context, w *LiteraryWork) error
	Delete(ctx context.Context, id string) error
	FindByID(ctx context.Context, id string) (*LiteraryWork, error)
	List(ctx context.Context, f Filter) ([]LiteraryWork, error)
	IncrementReadCount(ctx context.Context, id string) error
	GetSummary(ctx context.Context, latestLimit int) (*Summary, error)
}

type UseCase interface {
	Create(ctx context.Context, in CreateInput) (*LiteraryWork, error)
	Update(ctx context.Context, in UpdateInput) (*LiteraryWork, error)
	Delete(ctx context.Context, id, actorSsoID, actorRole string) error
	Curate(ctx context.Context, in CurateInput) (*LiteraryWork, error)
	ListPublished(ctx context.Context, category, search string) ([]LiteraryWork, error)
	ListMine(ctx context.Context, authorSsoID string) ([]LiteraryWork, error)
	ListForCuration(ctx context.Context, status, category, search string) ([]LiteraryWork, error)
	RecordRead(ctx context.Context, id string) (*LiteraryWork, error)
	GetSummary(ctx context.Context) (*Summary, error)
}

func NormalizeCategory(v string) string {
	switch strings.ToUpper(strings.TrimSpace(v)) {
	case CatPuisi:
		return CatPuisi
	case CatPantun:
		return CatPantun
	case CatEsai:
		return CatEsai
	case CatArtikel:
		return CatArtikel
	case CatResensi:
		return CatResensi
	case CatKaryaIlmiah, "KARYA ILMIAH", "ILMIAH":
		return CatKaryaIlmiah
	case CatPoster:
		return CatPoster
	case CatBuku:
		return CatBuku
	case CatKaryaLain, "KARYA LAIN", "LAINNYA":
		return CatKaryaLain
	default:
		return CatCerpen
	}
}

func CanCurateRole(role string) bool {
	switch strings.ToUpper(strings.TrimSpace(role)) {
	case "GURU", "WALI_KELAS", "PUSTAKAWAN", "ADMIN_PERPUS", "ADMIN", "SUPER_ADMIN":
		return true
	default:
		return false
	}
}
