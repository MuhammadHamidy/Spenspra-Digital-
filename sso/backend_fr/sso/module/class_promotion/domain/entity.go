package domain

import (
	"context"
	"io"
	"regexp"
	"strings"
	"time"
)

type PromotionBatch struct {
	ID               string     `json:"id" gorm:"primaryKey;column:id"`
	FromAcademicYear string     `json:"from_academic_year" gorm:"column:from_academic_year"`
	ToAcademicYear   string     `json:"to_academic_year" gorm:"column:to_academic_year"`
	ExecutedBySSOID  string     `json:"executed_by_sso_id" gorm:"column:executed_by_sso_id"`
	ExecutedByName   string     `json:"executed_by_name" gorm:"column:executed_by_name"`
	TotalPromoted    int        `json:"total_promoted" gorm:"column:total_promoted"`
	TotalRetained    int        `json:"total_retained" gorm:"column:total_retained"`
	TotalGraduated   int        `json:"total_graduated" gorm:"column:total_graduated"`
	TotalMutated     int        `json:"total_mutated" gorm:"column:total_mutated"`
	Status           string     `json:"status" gorm:"column:status"` // APPLIED | ROLLED_BACK
	Notes            string     `json:"notes" gorm:"column:notes"`
	RolledBackAt     *time.Time `json:"rolled_back_at" gorm:"column:rolled_back_at"`
	RolledBackBy     string     `json:"rolled_back_by" gorm:"column:rolled_back_by"`
	CreatedAt        time.Time  `json:"created_at" gorm:"column:created_at"`
}

func (PromotionBatch) TableName() string { return "promotion_batches" }

type StudentClassHistory struct {
	ID                string    `json:"id" gorm:"primaryKey;column:id"`
	BatchID           *string   `json:"batch_id" gorm:"column:batch_id"`
	StudentSSOID      string    `json:"student_sso_id" gorm:"column:student_sso_id"`
	StudentNISN       string    `json:"student_nisn" gorm:"column:student_nisn"`
	StudentName       string    `json:"student_name" gorm:"column:student_name"`
	AcademicYear      string    `json:"academic_year" gorm:"column:academic_year"`
	FromClassName     string    `json:"from_class_name" gorm:"column:from_class_name"`
	ToClassName       string    `json:"to_class_name" gorm:"column:to_class_name"`
	FromStudentStatus string    `json:"from_student_status" gorm:"column:from_student_status"`
	ToStudentStatus   string    `json:"to_student_status" gorm:"column:to_student_status"`
	Action            string    `json:"action" gorm:"column:action"` // ENROLLED | PROMOTED | RETAINED | GRADUATED | TRANSFERRED_OUT
	EffectiveDate     time.Time `json:"effective_date" gorm:"column:effective_date"`
	CreatedAt         time.Time `json:"created_at" gorm:"column:created_at"`
}

func (StudentClassHistory) TableName() string { return "student_class_history" }

type StudentCandidate struct {
	ID            string `json:"id"`
	NISN          string `json:"nisn"`
	FullName      string `json:"full_name"`
	ClassName     string `json:"class_name"`
	StudentStatus string `json:"student_status"`
	BarcodeToken  string `json:"barcode_token"`
}

type PromotionMappingItem struct {
	StudentSSOID    string `json:"student_sso_id"`
	StudentNISN     string `json:"student_nisn"`
	StudentName     string `json:"student_name"`
	FromClassName   string `json:"from_class_name"`
	ToClassName     string `json:"to_class_name"`
	Action          string `json:"action"` // PROMOTED | RETAINED | GRADUATED | TRANSFERRED_OUT
	FromStatus      string `json:"from_status,omitempty"`
	TargetStatus    string `json:"target_status,omitempty"`
	GraduationYear  *int   `json:"graduation_year,omitempty"`
	ValidationError string `json:"validation_error,omitempty"`
}

type AutoMapRequest struct {
	FromAcademicYear string `json:"from_academic_year"`
	ToAcademicYear   string `json:"to_academic_year"`
	SourceClass      string `json:"source_class"`
}

type PromotionPlanRequest struct {
	FromAcademicYear string                 `json:"from_academic_year"`
	ToAcademicYear   string                 `json:"to_academic_year"`
	GraduationYear   *int                   `json:"graduation_year"`
	Notes            string                 `json:"notes"`
	Items            []PromotionMappingItem `json:"items"`
}

type PromotionDryRunResult struct {
	FromAcademicYear  string                 `json:"from_academic_year"`
	ToAcademicYear    string                 `json:"to_academic_year"`
	TotalStudents     int                    `json:"total_students"`
	TotalPromoted     int                    `json:"total_promoted"`
	TotalRetained     int                    `json:"total_retained"`
	TotalGraduated    int                    `json:"total_graduated"`
	TotalMutated      int                    `json:"total_mutated"`
	TargetClassCounts map[string]int         `json:"target_class_counts"`
	Warnings          []string               `json:"warnings"`
	Errors            []string               `json:"errors"`
	CanExecute        bool                   `json:"can_execute"`
	Items             []PromotionMappingItem `json:"items"`
}

type ExcelParseResult struct {
	Items    []PromotionMappingItem `json:"items"`
	Warnings []string               `json:"warnings"`
}

type PromotionBatchDetail struct {
	Batch   *PromotionBatch       `json:"batch"`
	History []StudentClassHistory `json:"history"`
}

var (
	classPrefixRe = regexp.MustCompile(`(?i)^\s*(kelas|rombel)\s+`)
	romanClassRe  = regexp.MustCompile(`(?i)^\s*(IX|VIII|VII)([\s\-_]*)(.*)$`)
	arabClassRe   = regexp.MustCompile(`(?i)^\s*(7|8|9)([\s\-_]*)(.*)$`)
)

type ctxKeyAuthHeader struct{}

// WithAuthHeader stores the incoming Authorization header so async downstream sync calls can reuse it.
func WithAuthHeader(ctx context.Context, authHeader string) context.Context {
	if strings.TrimSpace(authHeader) == "" {
		return ctx
	}
	return context.WithValue(ctx, ctxKeyAuthHeader{}, strings.TrimSpace(authHeader))
}

// AuthHeaderFromContext extracts a previously stored Authorization header from ctx.
func AuthHeaderFromContext(ctx context.Context) string {
	if ctx == nil {
		return ""
	}
	v, _ := ctx.Value(ctxKeyAuthHeader{}).(string)
	return strings.TrimSpace(v)
}

// ComputeNextClassCode memetakan kode kelas saat ini menjadi kelas tujuan dan aksi default.
// Mendukung format Romawi (VII-A -> VIII-A, VIII-B -> IX-B, IX-C -> GRADUATED) maupun Arab (7A -> 8A).
func ComputeNextClassCode(currentClass string) (nextClass string, action string) {
	trimmed := strings.TrimSpace(currentClass)
	trimmed = strings.TrimSpace(classPrefixRe.ReplaceAllString(trimmed, ""))
	if trimmed == "" {
		return "", "PROMOTED"
	}

	if m := romanClassRe.FindStringSubmatch(trimmed); len(m) == 4 {
		prefixUpper := strings.ToUpper(m[1])
		sep := m[2]
		suffix := strings.TrimSpace(m[3])
		switch prefixUpper {
		case "VII":
			return "VIII" + sep + suffix, "PROMOTED"
		case "VIII":
			return "IX" + sep + suffix, "PROMOTED"
		case "IX":
			return "", "GRADUATED"
		}
	}

	if m := arabClassRe.FindStringSubmatch(trimmed); len(m) == 4 {
		digit := m[1]
		sep := m[2]
		suffix := strings.TrimSpace(m[3])
		switch digit {
		case "7":
			return "8" + sep + suffix, "PROMOTED"
		case "8":
			return "9" + sep + suffix, "PROMOTED"
		case "9":
			return "", "GRADUATED"
		}
	}

	return trimmed, "PROMOTED"
}

type Repository interface {
	ListActiveStudents(ctx context.Context, sourceClass string) ([]StudentCandidate, error)
	FindStudentsByIDsOrNISNs(ctx context.Context, ids []string, nisns []string) ([]StudentCandidate, error)
	ExecutePromotionBatch(ctx context.Context, batch *PromotionBatch, histories []StudentClassHistory, items []PromotionMappingItem) error
	RollbackPromotionBatch(ctx context.Context, batchID, actorID string) (*PromotionBatch, error)
	ListBatches(ctx context.Context) ([]PromotionBatch, error)
	GetBatchDetail(ctx context.Context, batchID string) (*PromotionBatchDetail, error)
	GetStudentHistory(ctx context.Context, studentID string) ([]StudentClassHistory, error)
	HasIdentityWritePermission(ctx context.Context, userID string) (bool, error)
}

type UseCase interface {
	BuildAutoMap(ctx context.Context, req AutoMapRequest) ([]PromotionMappingItem, error)
	ParseExcelMapping(ctx context.Context, fileReader io.Reader) (*ExcelParseResult, error)
	GenerateTemplateExcel(ctx context.Context, fromYear, toYear string) ([]byte, error)
	DryRun(ctx context.Context, req PromotionPlanRequest) (*PromotionDryRunResult, error)
	Execute(ctx context.Context, actorID, actorName string, req PromotionPlanRequest) (*PromotionBatch, error)
	Rollback(ctx context.Context, batchID, actorID string) (*PromotionBatch, error)
	ListBatches(ctx context.Context) ([]PromotionBatch, error)
	GetBatchDetail(ctx context.Context, batchID string) (*PromotionBatchDetail, error)
	GetStudentHistory(ctx context.Context, studentID string) ([]StudentClassHistory, error)
	CanManagePromotion(ctx context.Context, userID, roleName string) (bool, error)
}
