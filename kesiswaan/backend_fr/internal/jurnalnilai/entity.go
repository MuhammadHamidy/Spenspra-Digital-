package jurnalnilai

import (
	"context"
	"time"
)

const (
	CategoryTugas     = "TUGAS"
	CategoryPraktik   = "PRAKTIK"
	CategoryKuis      = "KUIS"
	CategoryProyek    = "PROYEK"
	CategoryDiskusi   = "DISKUSI"
	CategoryKeaktifan = "KEAKTIFAN"
	CategoryLainnya   = "LAINNYA"
)

type DailyGradeColumn struct {
	ID             string    `json:"id" gorm:"column:id;primaryKey"`
	AcademicYear   string    `json:"academic_year" gorm:"column:academic_year;index"`
	Semester       string    `json:"semester" gorm:"column:semester;index"`
	ClassName      string    `json:"class_name" gorm:"column:class_name;index"`
	SubjectCode    string    `json:"subject_code" gorm:"column:subject_code;index"`
	SubjectName    string    `json:"subject_name" gorm:"column:subject_name"`
	Title          string    `json:"title" gorm:"column:title"`
	Category       string    `json:"category" gorm:"column:category"`
	AssessmentDate string    `json:"assessment_date" gorm:"column:assessment_date;index"`
	MaxScore       float64   `json:"max_score" gorm:"column:max_score;default:100"`
	Notes          string    `json:"notes" gorm:"column:notes;type:text"`
	TeacherSsoID   string    `json:"teacher_sso_id" gorm:"column:teacher_sso_id;index"`
	TeacherName    string    `json:"teacher_name" gorm:"column:teacher_name"`
	DisplayOrder   int       `json:"display_order" gorm:"column:display_order;default:0"`
	CreatedAt      time.Time `json:"created_at" gorm:"column:created_at"`
	UpdatedAt      time.Time `json:"updated_at" gorm:"column:updated_at"`
}

func (DailyGradeColumn) TableName() string { return "daily_grade_columns" }

type DailyGradeEntry struct {
	ID              string    `json:"id" gorm:"column:id;primaryKey"`
	ColumnID        string    `json:"column_id" gorm:"column:column_id;index"`
	AcademicYear    string    `json:"academic_year" gorm:"column:academic_year;index"`
	Semester        string    `json:"semester" gorm:"column:semester;index"`
	ClassName       string    `json:"class_name" gorm:"column:class_name;index"`
	SubjectCode     string    `json:"subject_code" gorm:"column:subject_code;index"`
	SubjectName     string    `json:"subject_name" gorm:"column:subject_name"`
	StudentSsoID    string    `json:"student_sso_id" gorm:"column:student_sso_id;index"`
	StudentNISN     string    `json:"student_nisn" gorm:"column:student_nisn;index"`
	StudentName     string    `json:"student_name" gorm:"column:student_name"`
	Score           *float64  `json:"score" gorm:"column:score"`
	Note            string    `json:"note" gorm:"column:note;type:text"`
	RecordedBySsoID string    `json:"recorded_by_sso_id" gorm:"column:recorded_by_sso_id"`
	RecordedByName  string    `json:"recorded_by_name" gorm:"column:recorded_by_name"`
	CreatedAt       time.Time `json:"created_at" gorm:"column:created_at"`
	UpdatedAt       time.Time `json:"updated_at" gorm:"column:updated_at"`
}

func (DailyGradeEntry) TableName() string { return "daily_grade_entries" }

type GridFilter struct {
	AcademicYear string `json:"academic_year"`
	Semester     string `json:"semester"`
	ClassName    string `json:"class_name"`
	SubjectCode  string `json:"subject_code"`
	SubjectName  string `json:"subject_name"`
}

type SaveColumnRequest struct {
	AcademicYear   string  `json:"academic_year"`
	Semester       string  `json:"semester"`
	ClassName      string  `json:"class_name"`
	SubjectCode    string  `json:"subject_code"`
	SubjectName    string  `json:"subject_name"`
	Title          string  `json:"title"`
	Category       string  `json:"category"`
	AssessmentDate string  `json:"assessment_date"`
	MaxScore       float64 `json:"max_score"`
	Notes          string  `json:"notes"`
	DisplayOrder   int     `json:"display_order"`
}

type ScoreInput struct {
	ColumnID     string   `json:"column_id"`
	StudentSsoID string   `json:"student_sso_id"`
	StudentNISN  string   `json:"student_nisn"`
	StudentName  string   `json:"student_name"`
	Score        *float64 `json:"score"`
	Note         string   `json:"note"`
}

type BulkSaveScoresRequest struct {
	AcademicYear string       `json:"academic_year"`
	Semester     string       `json:"semester"`
	ClassName    string       `json:"class_name"`
	SubjectCode  string       `json:"subject_code"`
	SubjectName  string       `json:"subject_name"`
	Items        []ScoreInput `json:"items"`
}

type StudentDailyGradeRow struct {
	StudentSsoID string              `json:"student_sso_id"`
	StudentNISN  string              `json:"student_nisn"`
	StudentName  string              `json:"student_name"`
	ClassName    string              `json:"class_name"`
	Scores       map[string]*float64 `json:"scores"`
	Notes        map[string]string   `json:"notes"`
	Average      *float64            `json:"average"`
	GradedCount  int                 `json:"graded_count"`
}

type DailyGradeGridResponse struct {
	Scope          GridFilter             `json:"scope"`
	Columns        []DailyGradeColumn     `json:"columns"`
	Rows           []StudentDailyGradeRow `json:"rows"`
	RaporSynced    bool                   `json:"rapor_synced,omitempty"`
	RaporSyncError string                 `json:"rapor_sync_error,omitempty"`
}

type RaporSyncItem struct {
	StudentID     string   `json:"student_id"`
	StudentNISN   string   `json:"student_nisn"`
	StudentName   string   `json:"student_name"`
	ClassName     string   `json:"class_name,omitempty"`
	ComponentCode string   `json:"component_code"`
	ItemLabel     string   `json:"item_label"`
	Score         *float64 `json:"score"`
	SourceRefID   string   `json:"source_ref_id"`
}

type RaporSyncPayload struct {
	AcademicYear string          `json:"academic_year"`
	Semester     string          `json:"semester"`
	SubjectCode  string          `json:"subject_code"`
	SubjectName  string          `json:"subject_name"`
	ClassName    string          `json:"class_name"`
	TeacherID    string          `json:"teacher_id"`
	TeacherName  string          `json:"teacher_name"`
	Items        []RaporSyncItem `json:"items"`
}

type RaporSyncer interface {
	SyncGradeDetails(ctx context.Context, payload RaporSyncPayload) error
	DeleteSyncedGradeSource(ctx context.Context, sourceRefID, studentID string) error
}

type StudentDailyGradeItem struct {
	EntryID        string   `json:"entry_id"`
	ColumnID       string   `json:"column_id"`
	AcademicYear   string   `json:"academic_year"`
	Semester       string   `json:"semester"`
	ClassName      string   `json:"class_name"`
	SubjectCode    string   `json:"subject_code"`
	SubjectName    string   `json:"subject_name"`
	Title          string   `json:"title"`
	Category       string   `json:"category"`
	AssessmentDate string   `json:"assessment_date"`
	Score          *float64 `json:"score"`
	MaxScore       float64  `json:"max_score"`
	Note           string   `json:"note"`
	TeacherName    string   `json:"teacher_name"`
}

type StudentMyDailyGradesResponse struct {
	Total   int                     `json:"total"`
	Average *float64                `json:"average"`
	Items   []StudentDailyGradeItem `json:"items"`
}

type Repository interface {
	ListColumns(ctx context.Context, filter GridFilter) ([]DailyGradeColumn, error)
	GetColumnByID(ctx context.Context, id string) (*DailyGradeColumn, error)
	CreateColumn(ctx context.Context, col *DailyGradeColumn) error
	UpdateColumn(ctx context.Context, col *DailyGradeColumn) error
	DeleteColumnWithEntries(ctx context.Context, id string) error
	ListEntriesByColumnIDs(ctx context.Context, colIDs []string) ([]DailyGradeEntry, error)
	UpsertEntries(ctx context.Context, entries []*DailyGradeEntry) error
	ListStudentItems(ctx context.Context, studentSsoID, nisn, academicYear, semester string) ([]StudentDailyGradeItem, error)
}

type UseCase interface {
	GetGrid(ctx context.Context, filter GridFilter) (*DailyGradeGridResponse, error)
	CreateColumn(ctx context.Context, actorID, actorName, actorRole string, req SaveColumnRequest) (*DailyGradeColumn, error)
	UpdateColumn(ctx context.Context, actorID, actorRole, id string, req SaveColumnRequest) (*DailyGradeColumn, error)
	DeleteColumn(ctx context.Context, actorID, actorRole, id string) error
	BulkSaveScores(ctx context.Context, actorID, actorName string, req BulkSaveScoresRequest) (*DailyGradeGridResponse, error)
	GetMyDailyGrades(ctx context.Context, studentSsoID, nisn, academicYear, semester string) (*StudentMyDailyGradesResponse, error)
}

type RaporSyncUseCase interface {
	SyncGridToRapor(ctx context.Context, actorID, actorName string, filter GridFilter) (int, error)
}
