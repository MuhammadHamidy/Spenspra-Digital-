package domain

import (
	"context"
	"strings"
	"time"
)

const (
	CategoryKegiatan = "KEGIATAN"
	CategoryUjian    = "UJIAN"
	CategoryLibur    = "LIBUR"
	CategoryRapat    = "RAPAT"
	CategoryEkskul   = "EKSKUL"

	AudienceAll   = "ALL"
	AudienceGuru  = "GURU"
	AudienceSiswa = "SISWA"
)

type CalendarEvent struct {
	ID            string    `gorm:"column:id;type:varchar(64);primaryKey" json:"id"`
	Title         string    `gorm:"column:title;type:varchar(255);not null" json:"title"`
	Description   string    `gorm:"column:description;type:text;not null;default:''" json:"description"`
	Category      string    `gorm:"column:category;type:varchar(32);not null;default:'KEGIATAN'" json:"category"`
	Audience      string    `gorm:"column:audience;type:varchar(32);not null;default:'ALL'" json:"audience"`
	StartDate     string    `gorm:"column:start_date;type:varchar(10);not null" json:"start_date"`
	EndDate       string    `gorm:"column:end_date;type:varchar(10);not null" json:"end_date"`
	StartTime     string    `gorm:"column:start_time;type:varchar(5);not null;default:''" json:"start_time"`
	EndTime       string    `gorm:"column:end_time;type:varchar(5);not null;default:''" json:"end_time"`
	IsAllDay       bool      `gorm:"column:is_all_day;not null;default:true" json:"is_all_day"`
	IsNonEffective bool      `gorm:"column:is_non_effective;not null;default:false" json:"is_non_effective"`
	Location       string    `gorm:"column:location;type:varchar(255);not null;default:''" json:"location"`
	AcademicYear  string    `gorm:"column:academic_year;type:varchar(32);not null;default:''" json:"academic_year"`
	Semester      string    `gorm:"column:semester;type:varchar(16);not null;default:''" json:"semester"`
	CreatedByID   string    `gorm:"column:created_by_id;type:varchar(128);not null;default:''" json:"created_by_id"`
	CreatedByName string    `gorm:"column:created_by_name;type:varchar(255);not null;default:''" json:"created_by_name"`
	CreatedAt     time.Time `gorm:"column:created_at;autoCreateTime" json:"created_at"`
	UpdatedAt     time.Time `gorm:"column:updated_at;autoUpdateTime" json:"updated_at"`
}

func (CalendarEvent) TableName() string {
	return "academic_calendar_events"
}

type SaveEventRequest struct {
	Title        string `json:"title"`
	Description  string `json:"description"`
	Category     string `json:"category"`
	Audience     string `json:"audience"`
	StartDate    string `json:"start_date"`
	EndDate      string `json:"end_date"`
	StartTime    string `json:"start_time"`
	EndTime      string `json:"end_time"`
	IsAllDay       bool   `json:"is_all_day"`
	IsNonEffective *bool  `json:"is_non_effective,omitempty"`
	Location       string `json:"location"`
	AcademicYear string `json:"academic_year"`
	Semester     string `json:"semester"`
}

type EventFilter struct {
	FromDate  string
	ToDate    string
	Category  string
	Audiences []string
}

type Repository interface {
	List(ctx context.Context, filter EventFilter) ([]CalendarEvent, error)
	GetByID(ctx context.Context, id string) (*CalendarEvent, error)
	Create(ctx context.Context, event *CalendarEvent) error
	Update(ctx context.Context, event *CalendarEvent) error
	Delete(ctx context.Context, id string) error
}

type UseCase interface {
	ListEvents(ctx context.Context, role string, filter EventFilter) ([]CalendarEvent, error)
	CreateEvent(ctx context.Context, actorID, actorName string, req SaveEventRequest) (*CalendarEvent, error)
	UpdateEvent(ctx context.Context, id string, req SaveEventRequest) (*CalendarEvent, error)
	DeleteEvent(ctx context.Context, id string) error
}

func NormalizeCategory(raw string) string {
	switch strings.ToUpper(strings.TrimSpace(raw)) {
	case CategoryUjian:
		return CategoryUjian
	case CategoryLibur:
		return CategoryLibur
	case CategoryRapat:
		return CategoryRapat
	case CategoryEkskul:
		return CategoryEkskul
	default:
		return CategoryKegiatan
	}
}

// DefaultIsNonEffective mengembalikan default apakah kategori mengurangi hari efektif:
// ya (true) untuk Hari Libur & Cuti, tidak (false) untuk kategori lain.
func DefaultIsNonEffective(category string) bool {
	return NormalizeCategory(category) == CategoryLibur
}

func NormalizeAudience(raw string) string {
	switch strings.ToUpper(strings.TrimSpace(raw)) {
	case AudienceGuru:
		return AudienceGuru
	case AudienceSiswa:
		return AudienceSiswa
	default:
		return AudienceAll
	}
}

// AllowedAudiencesForRole returns the target audiences visible for a given role.
// Returning nil means all audiences are visible (e.g., Admin or Kepala Sekolah).
func AllowedAudiencesForRole(role string) []string {
	r := strings.ToUpper(strings.TrimSpace(role))
	if r == "" {
		return []string{AudienceAll}
	}
	if strings.Contains(r, "ADMIN") || strings.Contains(r, "KEPALA") {
		return nil
	}
	if strings.Contains(r, "SISWA") || strings.Contains(r, "STUDENT") {
		return []string{AudienceAll, AudienceSiswa}
	}
	return []string{AudienceAll, AudienceGuru}
}
