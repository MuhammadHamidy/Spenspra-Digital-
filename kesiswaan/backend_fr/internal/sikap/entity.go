package sikap

import (
	"context"
	"time"
)

const (
	AspectSpiritual = "SPIRITUAL"
	AspectSosial    = "SOSIAL"

	PredicateSangatBaik     = "SANGAT_BAIK"
	PredicateBaik           = "BAIK"
	PredicatePerluBimbingan = "PERLU_BIMBINGAN"
)

type StudentAttitudeJournal struct {
	ID              string    `json:"id" gorm:"column:id;primaryKey"`
	AcademicYear    string    `json:"academic_year" gorm:"column:academic_year;index"`
	Semester        string    `json:"semester" gorm:"column:semester;index"`
	JournalDate     string    `json:"journal_date" gorm:"column:journal_date;index"`
	LessonTime      string    `json:"lesson_time" gorm:"column:lesson_time"`
	LessonJournalID string    `json:"lesson_journal_id" gorm:"column:lesson_journal_id;index"`
	StudentSsoID    string    `json:"student_sso_id" gorm:"column:student_sso_id;index"`
	StudentNISN     string    `json:"student_nisn" gorm:"column:student_nisn;index"`
	StudentName     string    `json:"student_name" gorm:"column:student_name"`
	ClassName       string    `json:"class_name" gorm:"column:class_name;index"`
	SubjectCode     string    `json:"subject_code" gorm:"column:subject_code"`
	SubjectName     string    `json:"subject_name" gorm:"column:subject_name"`
	Aspect          string    `json:"aspect" gorm:"column:aspect;index"`
	AttitudeTrait   string    `json:"attitude_trait" gorm:"column:attitude_trait"`
	Predicate       string    `json:"predicate" gorm:"column:predicate;index"`
	BehaviorNote    string    `json:"behavior_note" gorm:"column:behavior_note;type:text"`
	FollowUp        string    `json:"follow_up" gorm:"column:follow_up;type:text"`
	RecordedBySsoID string    `json:"recorded_by_sso_id" gorm:"column:recorded_by_sso_id;index"`
	RecordedByName  string    `json:"recorded_by_name" gorm:"column:recorded_by_name"`
	RecordedByRole  string    `json:"recorded_by_role" gorm:"column:recorded_by_role"`
	CreatedAt       time.Time `json:"created_at" gorm:"column:created_at"`
	UpdatedAt       time.Time `json:"updated_at" gorm:"column:updated_at"`
}

func (StudentAttitudeJournal) TableName() string { return "student_attitude_journals" }

type AttitudeFilter struct {
	AcademicYear string
	Semester     string
	ClassName    string
	StudentID    string
	NISN         string
	Aspect       string
	Predicate    string
	SubjectName  string
	DateFrom     string
	DateTo       string
	Query        string
}

type SaveAttitudeJournalRequest struct {
	AcademicYear    string `json:"academic_year"`
	Semester        string `json:"semester"`
	JournalDate     string `json:"journal_date"`
	LessonTime      string `json:"lesson_time"`
	LessonJournalID string `json:"lesson_journal_id"`
	StudentSsoID    string `json:"student_sso_id"`
	StudentNISN   string `json:"student_nisn"`
	StudentName   string `json:"student_name"`
	ClassName     string `json:"class_name"`
	SubjectCode   string `json:"subject_code"`
	SubjectName   string `json:"subject_name"`
	Aspect        string `json:"aspect"`
	AttitudeTrait string `json:"attitude_trait"`
	Predicate     string `json:"predicate"`
	BehaviorNote  string `json:"behavior_note"`
	FollowUp      string `json:"follow_up"`
}

type AttitudeSummary struct {
	Total          int `json:"total"`
	SangatBaik     int `json:"sangat_baik"`
	Baik           int `json:"baik"`
	PerluBimbingan int `json:"perlu_bimbingan"`
	Spiritual      int `json:"spiritual"`
	Sosial         int `json:"sosial"`
}

type AttitudeJournalListResponse struct {
	Summary AttitudeSummary          `json:"summary"`
	Entries []StudentAttitudeJournal `json:"entries"`
}

type Repository interface {
	List(ctx context.Context, filter AttitudeFilter) ([]StudentAttitudeJournal, error)
	ListByStudent(ctx context.Context, studentSsoID, nisn string, filter AttitudeFilter) ([]StudentAttitudeJournal, error)
	GetByID(ctx context.Context, id string) (*StudentAttitudeJournal, error)
	Create(ctx context.Context, entry *StudentAttitudeJournal) error
	Update(ctx context.Context, entry *StudentAttitudeJournal) error
	Delete(ctx context.Context, id string) error
}

type UseCase interface {
	List(ctx context.Context, filter AttitudeFilter) (*AttitudeJournalListResponse, error)
	GetMyRecap(ctx context.Context, studentSsoID, nisn string, filter AttitudeFilter) (*AttitudeJournalListResponse, error)
	Create(ctx context.Context, actorID, actorName, actorRole string, req SaveAttitudeJournalRequest) (*StudentAttitudeJournal, error)
	Update(ctx context.Context, actorID, actorName, actorRole, id string, req SaveAttitudeJournalRequest) (*StudentAttitudeJournal, error)
	Delete(ctx context.Context, actorID, actorRole, id string) error
}
