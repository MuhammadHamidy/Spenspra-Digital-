package ketertiban

import (
	"context"
	"fmt"
	"strings"
	"time"
	"unicode"
)

const (
	LevelRingan = "RINGAN"
	LevelSedang = "SEDANG"
	LevelBerat  = "BERAT"

	AchLevelSekolah   = "SEKOLAH"
	AchLevelKecamatan = "KECAMATAN"
	AchLevelKabupaten = "KABUPATEN"
	AchLevelProvinsi  = "PROVINSI"
	AchLevelNasional  = "NASIONAL"
)

type DisciplineCategory struct {
	ID             string    `json:"id" gorm:"column:id;primaryKey"`
	Code           string    `json:"code" gorm:"column:code;uniqueIndex"`
	CategoryName   string    `json:"category_name" gorm:"column:category_name"`
	Level          string    `json:"level" gorm:"column:level"`
	DefaultPoints  int       `json:"default_points" gorm:"column:default_points"`
	Description    string    `json:"description" gorm:"column:description"`
	ManagedBySsoID string    `json:"managed_by_sso_id" gorm:"column:managed_by_sso_id"`
	ManagedByName  string    `json:"managed_by_name" gorm:"column:managed_by_name"`
	IsActive       bool      `json:"is_active" gorm:"column:is_active"`
	CreatedAt      time.Time `json:"created_at" gorm:"column:created_at"`
	UpdatedAt      time.Time `json:"updated_at" gorm:"column:updated_at"`
}

func (DisciplineCategory) TableName() string { return "discipline_categories" }

type StudentViolation struct {
	ID              string    `json:"id" gorm:"column:id;primaryKey"`
	AcademicYear    string    `json:"academic_year" gorm:"column:academic_year"`
	Semester        string    `json:"semester" gorm:"column:semester"`
	StudentSsoID    string    `json:"student_sso_id" gorm:"column:student_sso_id"`
	StudentNISN     string    `json:"student_nisn" gorm:"column:student_nisn"`
	StudentName     string    `json:"student_name" gorm:"column:student_name"`
	ClassName       string    `json:"class_name" gorm:"column:class_name"`
	CategoryID      string    `json:"category_id" gorm:"column:category_id"`
	CategoryCode    string    `json:"category_code" gorm:"column:category_code"`
	CategoryName    string    `json:"category_name" gorm:"column:category_name"`
	Level           string    `json:"level" gorm:"column:level"`
	Points          int       `json:"points" gorm:"column:points"`
	IncidentDate    string    `json:"incident_date" gorm:"column:incident_date"`
	Description     string    `json:"description" gorm:"column:description"`
	ActionTaken     string    `json:"action_taken" gorm:"column:action_taken"`
	EvidenceURL     string    `json:"evidence_url" gorm:"column:evidence_url"`
	RecordedBySsoID string    `json:"recorded_by_sso_id" gorm:"column:recorded_by_sso_id"`
	RecordedByName  string    `json:"recorded_by_name" gorm:"column:recorded_by_name"`
	CreatedAt       time.Time `json:"created_at" gorm:"column:created_at"`
	UpdatedAt       time.Time `json:"updated_at" gorm:"column:updated_at"`
}

func (StudentViolation) TableName() string { return "student_violations" }

type StudentAchievement struct {
	ID              string    `json:"id" gorm:"column:id;primaryKey"`
	AcademicYear    string    `json:"academic_year" gorm:"column:academic_year"`
	Semester        string    `json:"semester" gorm:"column:semester"`
	StudentSsoID    string    `json:"student_sso_id" gorm:"column:student_sso_id"`
	StudentNISN     string    `json:"student_nisn" gorm:"column:student_nisn"`
	StudentName     string    `json:"student_name" gorm:"column:student_name"`
	ClassName       string    `json:"class_name" gorm:"column:class_name"`
	Title           string    `json:"title" gorm:"column:title"`
	Level           string    `json:"level" gorm:"column:level"`
	RankOrPredicate string    `json:"rank_or_predicate" gorm:"column:rank_or_predicate"`
	AchievedDate    string    `json:"achieved_date" gorm:"column:achieved_date"`
	Organizer       string    `json:"organizer" gorm:"column:organizer"`
	CertificateURL  string    `json:"certificate_url" gorm:"column:certificate_url"`
	Notes           string    `json:"notes" gorm:"column:notes"`
	VerifiedBySsoID string    `json:"verified_by_sso_id" gorm:"column:verified_by_sso_id"`
	VerifiedByName  string    `json:"verified_by_name" gorm:"column:verified_by_name"`
	CreatedAt       time.Time `json:"created_at" gorm:"column:created_at"`
	UpdatedAt       time.Time `json:"updated_at" gorm:"column:updated_at"`
}

func (StudentAchievement) TableName() string { return "student_achievements" }

type SaveCategoryRequest struct {
	Code          string `json:"code"`
	CategoryName  string `json:"category_name"`
	Level         string `json:"level"`
	DefaultPoints int    `json:"default_points"`
	Description   string `json:"description"`
	IsActive      *bool  `json:"is_active"`
}

type ViolationFilter struct {
	AcademicYear string
	Semester     string
	ClassName    string
	StudentID    string
	NISN         string
	Level        string
}

type RecordViolationRequest struct {
	AcademicYear string `json:"academic_year"`
	Semester     string `json:"semester"`
	StudentSsoID string `json:"student_sso_id"`
	StudentNISN  string `json:"student_nisn"`
	StudentName  string `json:"student_name"`
	ClassName    string `json:"class_name"`
	CategoryID   string `json:"category_id"`
	Points       *int   `json:"points"`
	IncidentDate string `json:"incident_date"`
	Description  string `json:"description"`
	ActionTaken  string `json:"action_taken"`
	EvidenceURL  string `json:"evidence_url"`
}

type ThresholdAlert struct {
	TotalPoints  int    `json:"total_points"`
	Status       string `json:"status"`
	AlertTitle   string `json:"alert_title"`
	NotifyWalas  bool   `json:"notify_walas"`
}

type RecordViolationResponse struct {
	Violation      *StudentViolation `json:"violation"`
	ThresholdAlert ThresholdAlert    `json:"threshold_alert"`
}

type StudentViolationRecap struct {
	TotalPoints    int                `json:"total_points"`
	TotalCount     int                `json:"total_count"`
	ThresholdAlert ThresholdAlert     `json:"threshold_alert"`
	Violations     []StudentViolation `json:"violations"`
}

type AchievementFilter struct {
	AcademicYear string
	Semester     string
	ClassName    string
	StudentID    string
	NISN         string
	Level        string
}

type SaveAchievementRequest struct {
	AcademicYear    string `json:"academic_year"`
	Semester        string `json:"semester"`
	StudentSsoID    string `json:"student_sso_id"`
	StudentNISN     string `json:"student_nisn"`
	StudentName     string `json:"student_name"`
	ClassName       string `json:"class_name"`
	Title           string `json:"title"`
	Level           string `json:"level"`
	RankOrPredicate string `json:"rank_or_predicate"`
	AchievedDate    string `json:"achieved_date"`
	Organizer       string `json:"organizer"`
	CertificateURL  string `json:"certificate_url"`
	Notes           string `json:"notes"`
}

type ClassViolationStat struct {
	ClassName      string `json:"class_name"`
	ViolationCount int64  `json:"violation_count"`
	TotalPoints    int64  `json:"total_points"`
}

type DisciplineSummary struct {
	TotalCategories   int64                `json:"total_categories"`
	TotalViolations   int64                `json:"total_violations"`
	TotalPoints       int64                `json:"total_points"`
	TotalAchievements int64                `json:"total_achievements"`
	ByClass           []ClassViolationStat `json:"by_class"`
}

type Repository interface {
	ListCategories(ctx context.Context, activeOnly bool) ([]DisciplineCategory, error)
	GetCategoryByID(ctx context.Context, id string) (*DisciplineCategory, error)
	CreateCategory(ctx context.Context, cat *DisciplineCategory) error
	UpdateCategory(ctx context.Context, cat *DisciplineCategory) error
	DeleteCategory(ctx context.Context, id string) error

	ListViolations(ctx context.Context, f ViolationFilter) ([]StudentViolation, error)
	CreateViolation(ctx context.Context, v *StudentViolation) error
	DeleteViolation(ctx context.Context, id string) error
	SumStudentPoints(ctx context.Context, studentID, nisn, academicYear, semester string) (int, error)
	GetDisciplineSummary(ctx context.Context, academicYear, semester string) (*DisciplineSummary, error)

	ListAchievements(ctx context.Context, f AchievementFilter) ([]StudentAchievement, error)
	CreateAchievement(ctx context.Context, a *StudentAchievement) error
	DeleteAchievement(ctx context.Context, id string) error
}

type UseCase interface {
	ListCategories(ctx context.Context, activeOnly bool) ([]DisciplineCategory, error)
	CreateCategory(ctx context.Context, actorID, actorName string, req SaveCategoryRequest) (*DisciplineCategory, error)
	UpdateCategory(ctx context.Context, id string, req SaveCategoryRequest) (*DisciplineCategory, error)
	DeleteCategory(ctx context.Context, id string) error

	ListViolations(ctx context.Context, f ViolationFilter) ([]StudentViolation, error)
	GetMyViolations(ctx context.Context, studentID, nisn, academicYear, semester string) (*StudentViolationRecap, error)
	RecordViolation(ctx context.Context, actorID, actorName string, req RecordViolationRequest) (*RecordViolationResponse, error)
	DeleteViolation(ctx context.Context, id string) error
	GetDisciplineSummary(ctx context.Context, academicYear, semester string) (*DisciplineSummary, error)

	ListAchievements(ctx context.Context, f AchievementFilter) ([]StudentAchievement, error)
	GetMyAchievements(ctx context.Context, studentID, nisn string) ([]StudentAchievement, error)
	RecordAchievement(ctx context.Context, actorID, actorName string, req SaveAchievementRequest) (*StudentAchievement, error)
	DeleteAchievement(ctx context.Context, id string) error
}

func NormalizeCategoryCode(raw string) string {
	trimmed := strings.ToUpper(strings.TrimSpace(raw))
	if trimmed == "" {
		return ""
	}
	var b strings.Builder
	lastUnderscore := false
	for _, r := range trimmed {
		if unicode.IsLetter(r) || unicode.IsDigit(r) {
			b.WriteRune(r)
			lastUnderscore = false
		} else if !lastUnderscore && b.Len() > 0 {
			b.WriteRune('_')
			lastUnderscore = true
		}
	}
	return strings.Trim(b.String(), "_")
}

func NormalizeViolationLevel(raw string) (string, error) {
	s := strings.ToUpper(strings.TrimSpace(raw))
	if s == "" {
		return LevelRingan, nil
	}
	switch s {
	case LevelRingan, LevelSedang, LevelBerat:
		return s, nil
	default:
		return "", fmt.Errorf("tingkat pelanggaran '%s' tidak valid (gunakan RINGAN, SEDANG, atau BERAT)", raw)
	}
}

func NormalizeAchievementLevel(raw string) (string, error) {
	s := strings.ToUpper(strings.TrimSpace(raw))
	if s == "" {
		return AchLevelSekolah, nil
	}
	switch s {
	case AchLevelSekolah, AchLevelKecamatan, AchLevelKabupaten, AchLevelProvinsi, AchLevelNasional:
		return s, nil
	default:
		return "", fmt.Errorf("tingkat prestasi '%s' tidak valid", raw)
	}
}

func EvaluatePointThreshold(totalPoints int) ThresholdAlert {
	switch {
	case totalPoints >= 75:
		return ThresholdAlert{
			TotalPoints: totalPoints,
			Status:      "TINDAK_LANJUT_KHUSUS",
			AlertTitle:  "Ambang Poin Kritis (>= 75): Segera eskalasi ke Guru BK, Wali Kelas & Orang Tua",
			NotifyWalas: true,
		}
	case totalPoints >= 50:
		return ThresholdAlert{
			TotalPoints: totalPoints,
			Status:      "PANGGILAN_ORANG_TUA",
			AlertTitle:  "Ambang Poin >= 50: Pembinaan Wali Kelas & Pemanggilan Orang Tua/Wali",
			NotifyWalas: true,
		}
	case totalPoints >= 25:
		return ThresholdAlert{
			TotalPoints: totalPoints,
			Status:      "PEMBINAAN_WALAS",
			AlertTitle:  "Ambang Poin >= 25: Notifikasi pembinaan awal kepada Wali Kelas",
			NotifyWalas: true,
		}
	default:
		return ThresholdAlert{
			TotalPoints: totalPoints,
			Status:      "AMAN",
			AlertTitle:  "Kedisiplinan dalam batas baik",
			NotifyWalas: false,
		}
	}
}
