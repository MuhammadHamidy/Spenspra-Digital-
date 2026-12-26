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
	RawScore      *float64  `json:"raw_score,omitempty" gorm:"column:raw_score"`
	IsConverted   bool      `json:"is_converted" gorm:"column:is_converted;default:false"`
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
	StudentID     string   `json:"student_id"`
	StudentNISN   string   `json:"student_nisn"`
	StudentName   string   `json:"student_name"`
	ClassName     string   `json:"class_name,omitempty"`
	ComponentCode string   `json:"component_code"`
	ItemLabel     string   `json:"item_label"`
	Score         *float64 `json:"score"`
	RawScore      *float64 `json:"raw_score,omitempty"`
	IsConverted   *bool    `json:"is_converted,omitempty"`
	SourceRefID   string   `json:"source_ref_id"`
}

type ExternalSyncResponse struct {
	SyncedItems   int    `json:"synced_items"`
	SyncedClasses int    `json:"synced_classes"`
	SubjectCode   string `json:"subject_code"`
	SubjectName   string `json:"subject_name"`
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
	StudentID           string                   `json:"student_id"`
	PersonID            *string                  `json:"person_id,omitempty"`
	NISN                string                   `json:"nisn"`
	StudentName         string                   `json:"student_name"`
	ClassName           string                   `json:"class_name"`
	ComponentScores     map[string]*float64      `json:"component_scores"`
	RawComponentScores  map[string]*float64      `json:"raw_component_scores,omitempty"`
	ConvertedComponents map[string]bool          `json:"converted_components,omitempty"`
	ComponentItems      map[string][]GradeDetail `json:"component_items"`
	FinalScore          *float64                 `json:"final_score"`
	Predicate           string                   `json:"predicate"`
	IsPassed            bool                     `json:"is_passed"`
}

type GridResponse struct {
	Scope           ConfigScope            `json:"scope"`
	IsDefaultConfig bool                   `json:"is_default_config"`
	TotalWeight     float64                `json:"total_weight"`
	SourceDocID     *string                `json:"source_doc_id,omitempty"`
	KKM             float64                `json:"kkm"`
	Configs         []GradeComponentConfig `json:"configs"`
	UASConversion   *UASConversionConfig   `json:"uas_conversion,omitempty"`
	Rows            []StudentGridRow       `json:"rows"`
}

type UASConversionConfig struct {
	ID           string    `json:"id" gorm:"column:id;primaryKey"`
	AcademicYear string    `json:"academic_year" gorm:"column:academic_year"`
	Semester     string    `json:"semester" gorm:"column:semester"`
	SubjectCode  string    `json:"subject_code" gorm:"column:subject_code"`
	SubjectName  string    `json:"subject_name" gorm:"column:subject_name"`
	ClassName    string    `json:"class_name" gorm:"column:class_name"`
	NHMin        float64   `json:"nh_min" gorm:"column:nh_min"`
	NHMax        float64   `json:"nh_max" gorm:"column:nh_max"`
	NCMin        *float64  `json:"nc_min" gorm:"column:nc_min"`
	NCMax        *float64  `json:"nc_max" gorm:"column:nc_max"`
	IsActive     bool      `json:"is_active" gorm:"column:is_active"`
	UpdatedBy    string    `json:"updated_by" gorm:"column:updated_by"`
	CreatedAt    time.Time `json:"created_at" gorm:"column:created_at"`
	UpdatedAt    time.Time `json:"updated_at" gorm:"column:updated_at"`
}

func (UASConversionConfig) TableName() string { return "uas_conversion_configs" }

type UASRawEntryInput struct {
	StudentID   string   `json:"student_id"`
	StudentNISN string   `json:"student_nisn"`
	StudentName string   `json:"student_name"`
	RawScore    *float64 `json:"raw_score"`
	SourceRefID string   `json:"source_ref_id"`
}

type ApplyUASConversionRequest struct {
	AcademicYear  string             `json:"academic_year"`
	Semester      string             `json:"semester"`
	SubjectCode   string             `json:"subject_code"`
	SubjectName   string             `json:"subject_name"`
	ClassName     string             `json:"class_name"`
	TeacherID     string             `json:"teacher_id"`
	TeacherName   string             `json:"teacher_name"`
	KKM           float64            `json:"kkm"`
	NHMin         float64            `json:"nh_min"`
	NHMax         float64            `json:"nh_max"`
	ComponentCode string             `json:"component_code"`
	Items         []UASRawEntryInput `json:"items"`
}

type ResetUASConversionRequest struct {
	AcademicYear  string  `json:"academic_year"`
	Semester      string  `json:"semester"`
	SubjectCode   string  `json:"subject_code"`
	SubjectName   string  `json:"subject_name"`
	ClassName     string  `json:"class_name"`
	TeacherID     string  `json:"teacher_id"`
	TeacherName   string  `json:"teacher_name"`
	KKM           float64 `json:"kkm"`
	ComponentCode string  `json:"component_code"`
}

type UASConversionRow struct {
	StudentID      string   `json:"student_id"`
	NISN           string   `json:"nisn"`
	StudentName    string   `json:"student_name"`
	RawScore       *float64 `json:"raw_score"`
	ConvertedScore *float64 `json:"converted_score"`
	IsConverted    bool     `json:"is_converted"`
	ExcludedReason string   `json:"excluded_reason,omitempty"`
}

type UASConversionResponse struct {
	Scope            ConfigScope          `json:"scope"`
	Config           *UASConversionConfig `json:"config"`
	NCMin            *float64             `json:"nc_min"`
	NCMax            *float64             `json:"nc_max"`
	ParticipantCount int                  `json:"participant_count"`
	ZeroCount        int                  `json:"zero_count"`
	Rows             []UASConversionRow   `json:"rows"`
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

type SemesterProgressPoint struct {
	AcademicYear       string                `json:"academic_year"`
	Semester           string                `json:"semester"`
	ClassName          string                `json:"class_name"`
	SubjectCount       int                   `json:"subject_count"`
	GradedSubjectCount int                   `json:"graded_subject_count"`
	PassedCount        int                   `json:"passed_count"`
	AverageScore       *float64              `json:"average_score"`
	HighestScore       *float64              `json:"highest_score"`
	LowestScore        *float64              `json:"lowest_score"`
	Subjects           []StudentSubjectRecap `json:"subjects"`
}

type StudentSemesterHistoryResponse struct {
	StudentID         string                  `json:"student_id"`
	NISN              string                  `json:"nisn"`
	StudentName       string                  `json:"student_name"`
	CurrentClass      string                  `json:"current_class"`
	KKM               float64                 `json:"kkm"`
	TotalSemesters    int                     `json:"total_semesters"`
	CumulativeAverage *float64                `json:"cumulative_average"`
	Semesters         []SemesterProgressPoint `json:"semesters"`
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
	GetUASConversionConfig(ctx context.Context, scope ConfigScope) (*UASConversionConfig, error)
	UpsertUASConversionConfig(ctx context.Context, cfg *UASConversionConfig) error
	DeleteUASConversionConfig(ctx context.Context, scope ConfigScope) error
	GetLegacyGradesByScope(ctx context.Context, scope ConfigScope, assessmentType string) ([]*gradesDomain.StudentGrade, error)
}

// SyncRepositoryExt provides optional helpers for cross-service automatic grade synchronization.
type SyncRepositoryExt interface {
	ResolveCourse(ctx context.Context, codeOrID, name string) (code string, courseName string, ok bool)
	DeleteDetailsBySourceRef(ctx context.Context, sourceRefID, studentID string) ([]GradeDetail, error)
	DeleteFinalGrade(ctx context.Context, academicYear, semester, subjectCode, studentID string) error
}

// ExternalSyncUseCase provides server-to-server synchronization entry points for Kesiswaan & e-Learning.
type ExternalSyncUseCase interface {
	SyncExternalDetails(ctx context.Context, req BulkSaveDetailsRequest) (*ExternalSyncResponse, error)
	DeleteSyncedSource(ctx context.Context, sourceRefID, studentID string) (int, error)
}

type UseCase interface {
	GetConfigs(ctx context.Context, scope ConfigScope) (*ConfigResponse, error)
	SaveConfigs(ctx context.Context, req SaveConfigRequest, actorID string) (*ConfigResponse, error)
	GetGrid(ctx context.Context, scope ConfigScope, kkm float64) (*GridResponse, error)
	SaveBulkDetails(ctx context.Context, req BulkSaveDetailsRequest, actorID, actorName string) (*GridResponse, error)
	GetStudentRecap(ctx context.Context, userID, nisn, className, academicYear, semester string, kkm float64) (*StudentGradeRecapResponse, error)
	GetStudentSemesterHistory(ctx context.Context, userID, nisn, className string, kkm float64) (*StudentSemesterHistoryResponse, error)
	GetUASConversion(ctx context.Context, scope ConfigScope) (*UASConversionResponse, error)
	ApplyUASConversion(ctx context.Context, req ApplyUASConversionRequest, actorID, actorName string) (*UASConversionResponse, error)
	ResetUASConversion(ctx context.Context, req ResetUASConversionRequest, actorID, actorName string) (*UASConversionResponse, error)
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

// CalculateUASConversions menerapkan rumus konversi nilai linear min-max scaling:
//
//	NK = NH_min + ((NC_x - NC_min) / (NC_max - NC_min)) * (NH_max - NH_min)
//
// Aturan sekolah:
//   - Nilai 0 (tidak mengikuti ujian) dan nilai nil/kosong tidak ikut hitungan NC_min / NC_max.
//   - Nilai 0 tetap 0 (tidak dikonversi ke NH_min).
//   - Jika NC_max == NC_min (semua peserta ujian bernilai sama / hanya 1 peserta), nilai tetap 1 nilai asli.
//   - Hasil disimpan hingga 2 angka desimal (round2) dan di-clamp pada rentang [0, 100].
func CalculateUASConversions(
	items []UASRawEntryInput,
	nhMin float64,
	nhMax float64,
) ([]UASConversionRow, *float64, *float64, int, int, error) {
	if math.IsNaN(nhMin) || math.IsNaN(nhMax) || nhMin < 0 || nhMax > 100 || nhMin >= nhMax {
		return nil, nil, nil, 0, 0, errors.New("nilai harapan tidak valid: pastikan 0 <= NH Min < NH Maks <= 100")
	}

	var ncMinVal, ncMaxVal float64
	hasParticipant := false
	participantCount := 0
	zeroCount := 0

	for _, item := range items {
		if item.RawScore == nil {
			continue
		}
		v := *item.RawScore
		if math.IsNaN(v) || v < 0 || v > 100 {
			return nil, nil, nil, 0, 0, fmt.Errorf("nilai asli UAS '%s' harus berada di rentang 0-100", item.StudentName)
		}
		if v == 0 {
			zeroCount++
			continue
		}
		rounded := round2(v)
		participantCount++
		if !hasParticipant {
			ncMinVal = rounded
			ncMaxVal = rounded
			hasParticipant = true
		} else {
			if rounded < ncMinVal {
				ncMinVal = rounded
			}
			if rounded > ncMaxVal {
				ncMaxVal = rounded
			}
		}
	}

	var ncMinPtr, ncMaxPtr *float64
	if hasParticipant {
		minCopy := ncMinVal
		maxCopy := ncMaxVal
		ncMinPtr = &minCopy
		ncMaxPtr = &maxCopy
	}

	rows := make([]UASConversionRow, 0, len(items))
	for _, item := range items {
		row := UASConversionRow{
			StudentID:   strings.TrimSpace(item.StudentID),
			NISN:        strings.TrimSpace(item.StudentNISN),
			StudentName: strings.TrimSpace(item.StudentName),
		}

		if item.RawScore == nil {
			row.ExcludedReason = "BELUM_ADA_NILAI"
			rows = append(rows, row)
			continue
		}

		v := round2(*item.RawScore)
		row.RawScore = &v

		if v == 0 {
			zero := 0.0
			row.ConvertedScore = &zero
			row.IsConverted = false
			row.ExcludedReason = "TIDAK_UJIAN"
			rows = append(rows, row)
			continue
		}

		if !hasParticipant || ncMaxVal == ncMinVal {
			same := v
			row.ConvertedScore = &same
			row.IsConverted = false
			rows = append(rows, row)
			continue
		}

		nk := nhMin + ((v-ncMinVal)/(ncMaxVal-ncMinVal))*(nhMax-nhMin)
		nk = round2(nk)
		if nk < 0 {
			nk = 0
		} else if nk > 100 {
			nk = 100
		}
		row.ConvertedScore = &nk
		row.IsConverted = true
		rows = append(rows, row)
	}

	return rows, ncMinPtr, ncMaxPtr, participantCount, zeroCount, nil
}
