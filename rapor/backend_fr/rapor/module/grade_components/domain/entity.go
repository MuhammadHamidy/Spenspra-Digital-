package domain

import (
	"context"
	"errors"
	"fmt"
	"math"
	"strings"
	"time"
	"unicode"

	gradesDomain "github.com/rapor/rapor-be/rapor/module/grades/domain"
)

const (
	SourceManual = "MANUAL"
	SourceCbtUH  = "CBT_UH"
	SourceCbtUTS = "CBT_UTS"
	SourceCbtUAS = "CBT_UAS"
	SourceCbtTKA = "CBT_TKA"

	DefaultKKM       = 75.0
	DefaultItemLabel = "Nilai Utama"
)

type GradeComponentConfig struct {
	ID             string    `json:"id" gorm:"column:id;primaryKey"`
	AcademicYear   string    `json:"academic_year" gorm:"column:academic_year"`
	Semester       string    `json:"semester" gorm:"column:semester"`
	SubjectCode    string    `json:"subject_code" gorm:"column:subject_code"`
	SubjectName    string    `json:"subject_name" gorm:"column:subject_name"`
	ClassName      string    `json:"class_name" gorm:"column:class_name"`
	TeacherSsoID   string    `json:"teacher_sso_id" gorm:"column:teacher_sso_id"`
	SourceDocID    *string   `json:"source_doc_id,omitempty" gorm:"column:source_doc_id"`
	ComponentCode  string    `json:"component_code" gorm:"column:component_code"`
	ComponentLabel string    `json:"component_label" gorm:"column:component_label"`
	WeightPct      float64   `json:"weight_pct" gorm:"column:weight_pct"`
	SourceType     string    `json:"source_type" gorm:"column:source_type"`
	DisplayOrder   int       `json:"display_order" gorm:"column:display_order"`
	CreatedAt      time.Time `json:"created_at" gorm:"column:created_at"`
	UpdatedAt      time.Time `json:"updated_at" gorm:"column:updated_at"`
}

func (GradeComponentConfig) TableName() string { return "grade_component_configs" }

type GradeDetail struct {
	ID            string    `json:"id" gorm:"column:id;primaryKey"`
	AcademicYear  string    `json:"academic_year" gorm:"column:academic_year"`
	Semester      string    `json:"semester" gorm:"column:semester"`
	SubjectCode   string    `json:"subject_code" gorm:"column:subject_code"`
	SubjectName   string    `json:"subject_name" gorm:"column:subject_name"`
	ClassName     string    `json:"class_name" gorm:"column:class_name"`
	StudentID     string    `json:"student_id" gorm:"column:student_id"`
	StudentNISN   string    `json:"student_nisn" gorm:"column:student_nisn"`
	StudentName   string    `json:"student_name" gorm:"column:student_name"`
	ComponentCode string    `json:"component_code" gorm:"column:component_code"`
	ItemLabel     string    `json:"item_label" gorm:"column:item_label"`
	Score         float64   `json:"score" gorm:"column:score"`
	SourceRefID   string    `json:"source_ref_id" gorm:"column:source_ref_id"`
	InputBy       string    `json:"input_by" gorm:"column:input_by"`
	CreatedAt     time.Time `json:"created_at" gorm:"column:created_at"`
	UpdatedAt     time.Time `json:"updated_at" gorm:"column:updated_at"`
}

func (GradeDetail) TableName() string { return "grade_details" }

type ConfigScope struct {
	AcademicYear string `json:"academic_year"`
	Semester     string `json:"semester"`
	SubjectCode  string `json:"subject_code"`
	SubjectName  string `json:"subject_name"`
	ClassName    string `json:"class_name"`
}

type ConfigItemInput struct {
	ComponentCode  string  `json:"component_code"`
	ComponentLabel string  `json:"component_label"`
	WeightPct      float64 `json:"weight_pct"`
	SourceType     string  `json:"source_type"`
	DisplayOrder   int     `json:"display_order"`
}

type SaveConfigRequest struct {
	AcademicYear string            `json:"academic_year"`
	Semester     string            `json:"semester"`
	SubjectCode  string            `json:"subject_code"`
	SubjectName  string            `json:"subject_name"`
	ClassName    string            `json:"class_name"`
	TeacherSsoID string            `json:"teacher_sso_id"`
	SourceDocID  *string           `json:"source_doc_id,omitempty"`
	Components   []ConfigItemInput `json:"components"`
}

type ConfigResponse struct {
	Scope           ConfigScope            `json:"scope"`
	IsDefaultConfig bool                   `json:"is_default_config"`
	TotalWeight     float64                `json:"total_weight"`
	SourceDocID     *string                `json:"source_doc_id,omitempty"`
	Configs         []GradeComponentConfig `json:"configs"`
}

type DetailItemInput struct {
	StudentID   string   `json:"student_id"`
	StudentNISN string   `json:"student_nisn"`
	StudentName string   `json:"student_name"`
	ComponentCode string `json:"component_code"`
	ItemLabel   string   `json:"item_label"`
	Score       *float64 `json:"score"`
	SourceRefID string   `json:"source_ref_id"`
}

type BulkSaveDetailsRequest struct {
	AcademicYear string            `json:"academic_year"`
	Semester     string            `json:"semester"`
	SubjectCode  string            `json:"subject_code"`
	SubjectName  string            `json:"subject_name"`
	ClassName    string            `json:"class_name"`
	TeacherID    string            `json:"teacher_id"`
	TeacherName  string            `json:"teacher_name"`
	KKM          float64           `json:"kkm"`
	Items        []DetailItemInput `json:"items"`
}

type StudentGridRow struct {
	StudentID       string                   `json:"student_id"`
	PersonID        *string                  `json:"person_id,omitempty"`
	NISN            string                   `json:"nisn"`
	StudentName     string                   `json:"student_name"`
	ClassName       string                   `json:"class_name"`
	ComponentScores map[string]*float64      `json:"component_scores"`
	ComponentItems  map[string][]GradeDetail `json:"component_items"`
	FinalScore      *float64                 `json:"final_score"`
	Predicate       string                   `json:"predicate"`
	IsPassed        bool                     `json:"is_passed"`
}

type GridResponse struct {
	Scope           ConfigScope            `json:"scope"`
	IsDefaultConfig bool                   `json:"is_default_config"`
	TotalWeight     float64                `json:"total_weight"`
	SourceDocID     *string                `json:"source_doc_id,omitempty"`
	KKM             float64                `json:"kkm"`
	Configs         []GradeComponentConfig `json:"configs"`
	Rows            []StudentGridRow       `json:"rows"`
}

type StudentSubjectRecap struct {
	SubjectCode  string              `json:"subject_code"`
	SubjectName  string              `json:"subject_name"`
	ClassName    string              `json:"class_name"`
	AcademicYear string              `json:"academic_year"`
	Semester     string              `json:"semester"`
	Components   map[string]*float64 `json:"components"`
	Weights      map[string]float64  `json:"weights"`
	FinalScore   *float64            `json:"final_score"`
	Predicate    string              `json:"predicate"`
	IsPassed     bool                `json:"is_passed"`
}

type TrendPoint struct {
	Key   string   `json:"key"`
	Label string   `json:"label"`
	Score *float64 `json:"score"`
	Count int      `json:"count"`
}

type StudentRecapSummary struct {
	SubjectCount       int      `json:"subject_count"`
	GradedSubjectCount int      `json:"graded_subject_count"`
	PassedCount        int      `json:"passed_count"`
	RemedialCount      int      `json:"remedial_count"`
	OverallAverage     *float64 `json:"overall_average"`
	HighestScore       *float64 `json:"highest_score"`
}

type StudentGradeRecapResponse struct {
	StudentID    string                `json:"student_id"`
	StudentNISN  string                `json:"student_nisn"`
	StudentName  string                `json:"student_name"`
	ClassName    string                `json:"class_name"`
	AcademicYear string                `json:"academic_year"`
	Semester     string                `json:"semester"`
	KKM          float64               `json:"kkm"`
	Subjects     []StudentSubjectRecap `json:"subjects"`
	Trend        []TrendPoint          `json:"trend"`
	Summary      StudentRecapSummary   `json:"summary"`
}

type StudentAccountRef struct {
	ID        string  `gorm:"column:id"`
	PersonID  *string `gorm:"column:person_id"`
	NISN      string  `gorm:"column:nisn"`
	FullName  string  `gorm:"column:full_name"`
	ClassName string  `gorm:"column:class_name"`
}

type DetailDeleteKey struct {
	AcademicYear  string
	Semester      string
	SubjectCode   string
	ClassName     string
	StudentID     string
	ComponentCode string
	ItemLabel     string
}

type Repository interface {
	GetConfigs(ctx context.Context, scope ConfigScope) ([]GradeComponentConfig, error)
	ReplaceConfigs(ctx context.Context, scope ConfigScope, configs []GradeComponentConfig) error
	GetDetailsByScope(ctx context.Context, scope ConfigScope) ([]GradeDetail, error)
	ListClassStudents(ctx context.Context, className string) ([]StudentAccountRef, error)
	UpsertDetailsAndSyncFinalGrades(ctx context.Context, details []GradeDetail, deletes []DetailDeleteKey, finalGrades []gradesDomain.StudentGrade) error
	ResolveStudentIdentity(ctx context.Context, userID, fallbackNISN string) (*StudentAccountRef, error)
	GetDetailsByStudent(ctx context.Context, studentIDs []string, nisn, academicYear, semester string) ([]GradeDetail, error)
	GetConfigsByClass(ctx context.Context, className, academicYear, semester string) ([]GradeComponentConfig, error)
	GetLegacyGradesByStudent(ctx context.Context, studentIDs []string, nisn, academicYear, semester string) ([]*gradesDomain.StudentGrade, error)
}

type UseCase interface {
	GetConfigs(ctx context.Context, scope ConfigScope) (*ConfigResponse, error)
	SaveConfigs(ctx context.Context, req SaveConfigRequest, actorID string) (*ConfigResponse, error)
	GetGrid(ctx context.Context, scope ConfigScope, kkm float64) (*GridResponse, error)
	SaveBulkDetails(ctx context.Context, req BulkSaveDetailsRequest, actorID, actorName string) (*GridResponse, error)
	GetStudentRecap(ctx context.Context, userID, nisn, className, academicYear, semester string, kkm float64) (*StudentGradeRecapResponse, error)
}

func NormalizeComponentCode(code string) string {
	trimmed := strings.ToUpper(strings.TrimSpace(code))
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
	out := strings.Trim(b.String(), "_")
	if len(out) > 40 {
		out = out[:40]
	}
	return out
}

func NormalizeSourceType(raw string) string {
	switch strings.ToUpper(strings.TrimSpace(raw)) {
	case SourceCbtUH:
		return SourceCbtUH
	case SourceCbtUTS:
		return SourceCbtUTS
	case SourceCbtUAS:
		return SourceCbtUAS
	case SourceCbtTKA:
		return SourceCbtTKA
	default:
		return SourceManual
	}
}

func IsValidSourceType(raw string) bool {
	if strings.TrimSpace(raw) == "" {
		return true
	}
	switch strings.ToUpper(strings.TrimSpace(raw)) {
	case SourceManual, SourceCbtUH, SourceCbtUTS, SourceCbtUAS, SourceCbtTKA:
		return true
	default:
		return false
	}
}

func DefaultComponentConfigs(scope ConfigScope) []GradeComponentConfig {
	return []GradeComponentConfig{
		{
			ID:             "default-tugas",
			AcademicYear:   scope.AcademicYear,
			Semester:       scope.Semester,
			SubjectCode:    scope.SubjectCode,
			SubjectName:    scope.SubjectName,
			ClassName:      scope.ClassName,
			ComponentCode:  "TUGAS",
			ComponentLabel: "Tugas Harian & Proyek",
			WeightPct:      20,
			SourceType:     SourceManual,
			DisplayOrder:   1,
		},
		{
			ID:             "default-keaktifan",
			AcademicYear:   scope.AcademicYear,
			Semester:       scope.Semester,
			SubjectCode:    scope.SubjectCode,
			SubjectName:    scope.SubjectName,
			ClassName:      scope.ClassName,
			ComponentCode:  "KEAKTIFAN",
			ComponentLabel: "Keaktifan & Sikap Belajar",
			WeightPct:      10,
			SourceType:     SourceManual,
			DisplayOrder:   2,
		},
		{
			ID:             "default-uh",
			AcademicYear:   scope.AcademicYear,
			Semester:       scope.Semester,
			SubjectCode:    scope.SubjectCode,
			SubjectName:    scope.SubjectName,
			ClassName:      scope.ClassName,
			ComponentCode:  "UH",
			ComponentLabel: "Ulangan Harian (UH)",
			WeightPct:      20,
			SourceType:     SourceCbtUH,
			DisplayOrder:   3,
		},
		{
			ID:             "default-uts",
			AcademicYear:   scope.AcademicYear,
			Semester:       scope.Semester,
			SubjectCode:    scope.SubjectCode,
			SubjectName:    scope.SubjectName,
			ClassName:      scope.ClassName,
			ComponentCode:  "UTS",
			ComponentLabel: "UTS / ASTS",
			WeightPct:      20,
			SourceType:     SourceCbtUTS,
			DisplayOrder:   4,
		},
		{
			ID:             "default-uas",
			AcademicYear:   scope.AcademicYear,
			Semester:       scope.Semester,
			SubjectCode:    scope.SubjectCode,
			SubjectName:    scope.SubjectName,
			ClassName:      scope.ClassName,
			ComponentCode:  "UAS",
			ComponentLabel: "UAS / ASAS",
			WeightPct:      30,
			SourceType:     SourceCbtUAS,
			DisplayOrder:   5,
		},
	}
}

func ValidateComponentConfigs(items []ConfigItemInput) error {
	if len(items) == 0 {
		return errors.New("minimal harus ada 1 komponen penilaian")
	}

	seen := make(map[string]bool, len(items))
	totalWeight := 0.0

	for idx, item := range items {
		code := NormalizeComponentCode(item.ComponentCode)
		if code == "" {
			return fmt.Errorf("kode komponen baris ke-%d wajib diisi", idx+1)
		}
		if seen[code] {
			return fmt.Errorf("kode komponen '%s' tidak boleh duplikat", code)
		}
		seen[code] = true

		if strings.TrimSpace(item.ComponentLabel) == "" {
			return fmt.Errorf("label komponen '%s' wajib diisi", code)
		}
		if item.WeightPct < 0 || item.WeightPct > 100 || math.IsNaN(item.WeightPct) {
			return fmt.Errorf("bobot komponen '%s' harus berada di antara 0 dan 100", code)
		}
		if !IsValidSourceType(item.SourceType) {
			return fmt.Errorf("sumber nilai '%s' pada komponen '%s' tidak valid", item.SourceType, code)
		}
		totalWeight += item.WeightPct
	}

	if math.Abs(totalWeight-100.0) > 0.01 {
		return fmt.Errorf("total bobot seluruh komponen harus 100%% (saat ini %.2f%%)", totalWeight)
	}

	return nil
}

func CalculatePredicate(score float64) string {
	switch {
	case score < 0:
		return "-"
	case score >= 86:
		return "A"
	case score >= 76:
		return "B"
	case score >= 66:
		return "C"
	default:
		return "D"
	}
}

func round2(v float64) float64 {
	return math.Round(v*100) / 100
}

// CalculateWeightedFinalScore menghitung rata-rata tiap komponen penilaian lalu menjumlahkan
// kontribusi berbobot (avg * weight_pct / 100) untuk menghasilkan Nilai Akhir skala 0-100.
func CalculateWeightedFinalScore(
	configs []GradeComponentConfig,
	details []GradeDetail,
	kkm float64,
) (*float64, map[string]*float64, string, bool) {
	if kkm <= 0 {
		kkm = DefaultKKM
	}

	buckets := make(map[string][]float64)
	for _, d := range details {
		if d.Score < 0 || math.IsNaN(d.Score) {
			continue
		}
		code := NormalizeComponentCode(d.ComponentCode)
		if code == "" {
			continue
		}
		buckets[code] = append(buckets[code], d.Score)
	}

	compAverages := make(map[string]*float64)
	for code, vals := range buckets {
		if len(vals) == 0 {
			continue
		}
		sum := 0.0
		for _, v := range vals {
			sum += v
		}
		avg := round2(sum / float64(len(vals)))
		compAverages[code] = &avg
	}

	weightedSum := 0.0
	hasAnyScore := false
	for _, cfg := range configs {
		code := NormalizeComponentCode(cfg.ComponentCode)
		avgPtr, ok := compAverages[code]
		if !ok || avgPtr == nil {
			continue
		}
		hasAnyScore = true
		weightedSum += (*avgPtr) * (cfg.WeightPct / 100.0)
	}

	if !hasAnyScore {
		return nil, compAverages, "-", false
	}

	finalVal := round2(weightedSum)
	predicate := CalculatePredicate(finalVal)
	return &finalVal, compAverages, predicate, finalVal >= kkm
}
