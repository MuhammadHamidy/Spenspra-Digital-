package kebiasaan

import (
	"context"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/ssoclient"
)

const (
	StatusDraft             = "DRAFT"
	StatusWaitingValidation = "MENUNGGU_VALIDASI"
	StatusValidated         = "TERVALIDASI"
	StatusNotFilled         = "BELUM_MENGISI"
)

var HabitKeys = []string{
	"bangun_pagi",
	"beribadah",
	"berolahraga",
	"makan_sehat",
	"gemar_belajar",
	"bermasyarakat",
	"tidur_cepat",
}

var DayKeys = []string{
	"senin",
	"selasa",
	"rabu",
	"kamis",
	"jumat",
	"sabtu",
	"minggu",
}

type HabitEntry struct {
	Days map[string]bool `json:"days"`
	Note string          `json:"note"`
}

type StudentHabitJournal struct {
	ID                   string                `json:"id" gorm:"column:id;primaryKey"`
	AcademicYear         string                `json:"academic_year" gorm:"column:academic_year;index"`
	Semester             string                `json:"semester" gorm:"column:semester;index"`
	Month                string                `json:"month" gorm:"column:month;index"`
	WeekOfMonth          int                   `json:"week_of_month" gorm:"column:week_of_month"`
	WeekStart            string                `json:"week_start" gorm:"column:week_start;uniqueIndex:idx_habit_student_week"`
	WeekEnd              string                `json:"week_end" gorm:"column:week_end"`
	StudentSsoID         string                `json:"student_sso_id" gorm:"column:student_sso_id;uniqueIndex:idx_habit_student_week"`
	StudentNISN          string                `json:"student_nisn" gorm:"column:student_nisn;index"`
	StudentName          string                `json:"student_name" gorm:"column:student_name"`
	ClassName            string                `json:"class_name" gorm:"column:class_name;index"`
	AbsenNumber          string                `json:"absen_number" gorm:"column:absen_number"`
	HomeroomTeacherID    string                `json:"homeroom_teacher_id" gorm:"column:homeroom_teacher_id"`
	HomeroomTeacherName  string                `json:"homeroom_teacher_name" gorm:"column:homeroom_teacher_name"`
	ParentName           string                `json:"parent_name" gorm:"column:parent_name"`
	HabitsJSON           string                `json:"-" gorm:"column:habits_json;type:text"`
	Habits               map[string]HabitEntry `json:"habits" gorm:"-"`
	TotalChecked         int                   `json:"total_checked" gorm:"column:total_checked"`
	TotalPossible        int                   `json:"total_possible" gorm:"column:total_possible;default:49"`
	CompletionPct        int                   `json:"completion_pct" gorm:"column:completion_pct"`
	ReflectionBest       string                `json:"reflection_best" gorm:"column:reflection_best;type:text"`
	ReflectionChallenge  string                `json:"reflection_challenge" gorm:"column:reflection_challenge;type:text"`
	ReflectionImprove    string                `json:"reflection_improve" gorm:"column:reflection_improve;type:text"`
	ReflectionFeeling    string                `json:"reflection_feeling" gorm:"column:reflection_feeling;type:text"`
	ParentNote           string                `json:"parent_note" gorm:"column:parent_note;type:text"`
	ParentSignatureData  string                `json:"parent_signature_data" gorm:"column:parent_signature_data;type:text"`
	ParentSignedAt       *time.Time            `json:"parent_signed_at,omitempty" gorm:"column:parent_signed_at"`
	IsParentSigned       bool                  `json:"is_parent_signed" gorm:"column:is_parent_signed"`
	TeacherNote          string                `json:"teacher_note" gorm:"column:teacher_note;type:text"`
	TeacherSignatureData string                `json:"teacher_signature_data" gorm:"column:teacher_signature_data;type:text"`
	TeacherSignedByID    string                `json:"teacher_signed_by_id" gorm:"column:teacher_signed_by_id"`
	TeacherSignedByName  string                `json:"teacher_signed_by_name" gorm:"column:teacher_signed_by_name"`
	TeacherSignedAt      *time.Time            `json:"teacher_signed_at,omitempty" gorm:"column:teacher_signed_at"`
	IsTeacherSigned      bool                  `json:"is_teacher_signed" gorm:"column:is_teacher_signed"`
	Status               string                `json:"status" gorm:"column:status;index;default:'DRAFT'"`
	CreatedAt            time.Time             `json:"created_at" gorm:"column:created_at"`
	UpdatedAt            time.Time             `json:"updated_at" gorm:"column:updated_at"`
}

func (StudentHabitJournal) TableName() string { return "student_habit_journals" }

type SaveStudentHabitRequest struct {
	AcademicYear         string                `json:"academic_year"`
	Semester             string                `json:"semester"`
	WeekStart            string                `json:"week_start"`
	StudentName          string                `json:"student_name"`
	StudentNISN          string                `json:"student_nisn"`
	ClassName            string                `json:"class_name"`
	AbsenNumber          string                `json:"absen_number"`
	HomeroomTeacherName  string                `json:"homeroom_teacher_name"`
	ParentName           string                `json:"parent_name"`
	Habits               map[string]HabitEntry `json:"habits"`
	ReflectionBest       string                `json:"reflection_best"`
	ReflectionChallenge  string                `json:"reflection_challenge"`
	ReflectionImprove    string                `json:"reflection_improve"`
	ReflectionFeeling    string                `json:"reflection_feeling"`
	ParentNote           string                `json:"parent_note"`
	ParentSignatureData  string                `json:"parent_signature_data"`
	ClearParentSignature bool                  `json:"clear_parent_signature"`
}

type ValidateHabitJournalRequest struct {
	HomeroomTeacherName   string `json:"homeroom_teacher_name"`
	TeacherNote           string `json:"teacher_note"`
	TeacherSignatureData  string `json:"teacher_signature_data"`
	ClearTeacherSignature bool   `json:"clear_teacher_signature"`
	Validated             bool   `json:"validated"`
}

type MonitoringFilter struct {
	AcademicYear string
	Semester     string
	ClassName    string
	WeekStart    string
	DateFrom     string
	DateTo       string
	Status       string
	Query        string
}

type MonitoringStudentRow struct {
	StudentSsoID    string               `json:"student_sso_id"`
	StudentNISN     string               `json:"student_nisn"`
	StudentName     string               `json:"student_name"`
	ClassName       string               `json:"class_name"`
	ParentName      string               `json:"parent_name"`
	Status          string               `json:"status"`
	TotalChecked    int                  `json:"total_checked"`
	TotalPossible   int                  `json:"total_possible"`
	CompletionPct   int                  `json:"completion_pct"`
	IsParentSigned  bool                 `json:"is_parent_signed"`
	IsTeacherSigned bool                 `json:"is_teacher_signed"`
	JournalID       string               `json:"journal_id"`
	Journal         *StudentHabitJournal `json:"journal,omitempty"`
}

type MonitoringSummary struct {
	TotalStudents         int `json:"total_students"`
	FilledCount           int `json:"filled_count"`
	NotFilledCount        int `json:"not_filled_count"`
	ParentSignedCount     int `json:"parent_signed_count"`
	TeacherValidatedCount int `json:"teacher_validated_count"`
	AvgCompletionPct      int `json:"avg_completion_pct"`
}

type MonitoringResponse struct {
	WeekStart   string                 `json:"week_start"`
	WeekEnd     string                 `json:"week_end"`
	DateFrom    string                 `json:"date_from"`
	DateTo      string                 `json:"date_to"`
	Month       string                 `json:"month"`
	WeekOfMonth int                    `json:"week_of_month"`
	ClassName   string                 `json:"class_name"`
	Summary     MonitoringSummary      `json:"summary"`
	Rows        []MonitoringStudentRow `json:"rows"`
}

type Repository interface {
	GetByID(ctx context.Context, id string) (*StudentHabitJournal, error)
	GetByStudentAndWeek(ctx context.Context, studentID, nisn, weekStart string) (*StudentHabitJournal, error)
	ListByStudent(ctx context.Context, studentID, nisn, academicYear, semester string) ([]StudentHabitJournal, error)
	ListByWeekAndClass(ctx context.Context, weekStart, className string) ([]StudentHabitJournal, error)
	ListByDateRangeAndClass(ctx context.Context, dateFrom, dateTo, className string) ([]StudentHabitJournal, error)
	Upsert(ctx context.Context, j *StudentHabitJournal) error
}

type StudentDirectory interface {
	ListStudentsByClass(ctx context.Context, authHeader, className string) ([]ssoclient.Person, error)
	ListMyPositions(ctx context.Context, authHeader string) ([]ssoclient.SchoolPosition, error)
	FindStudent(ctx context.Context, authHeader, idOrNISNOrBarcode string) (*ssoclient.Person, error)
	FindHomeroomTeacherForClass(ctx context.Context, authHeader, className string) (string, string)
}

type UseCase interface {
	GetMyJournal(ctx context.Context, authHeader, studentID, nisn, studentName, className, weekStart string) (*StudentHabitJournal, error)
	ListMyHistory(ctx context.Context, studentID, nisn, academicYear, semester string) ([]StudentHabitJournal, error)
	SaveMyJournal(ctx context.Context, authHeader, studentID, nisn, defaultName, defaultClass string, req SaveStudentHabitRequest) (*StudentHabitJournal, error)
	GetByID(ctx context.Context, authHeader, actorID, actorNISN, actorRole, actorClassName, id string) (*StudentHabitJournal, error)
	ValidateJournal(ctx context.Context, authHeader, actorID, actorName, actorRole, actorClassName, id string, req ValidateHabitJournalRequest) (*StudentHabitJournal, error)
	GetMonitoring(ctx context.Context, authHeader, actorRole, actorClassName string, filter MonitoringFilter) (*MonitoringResponse, error)
}
