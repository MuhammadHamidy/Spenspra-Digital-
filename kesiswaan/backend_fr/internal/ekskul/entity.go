package ekskul

import (
	"context"
	"time"
)

const (
	StatusPending  = "PENDING"
	StatusApproved = "APPROVED"
	StatusRejected = "REJECTED"

	CoachTypeSSO    = "SSO"
	CoachTypeManual = "MANUAL"

	CalendarSourceRutin  = "RUTIN"
	CalendarSourceKhusus = "KHUSUS"
)

type Extracurricular struct {
	ID                string    `json:"id" gorm:"column:id;primaryKey"`
	Name              string    `json:"name" gorm:"column:name"`
	Category          string    `json:"category" gorm:"column:category"`
	Description       string    `json:"description" gorm:"column:description"`
	ScheduleInfo      string    `json:"schedule_info" gorm:"column:schedule_info"`
	ScheduleDays      string    `json:"schedule_days" gorm:"column:schedule_days;default:''"`
	ScheduleStartTime string    `json:"schedule_start_time" gorm:"column:schedule_start_time;default:''"`
	ScheduleEndTime   string    `json:"schedule_end_time" gorm:"column:schedule_end_time;default:''"`
	ScheduleStartDate string    `json:"schedule_start_date" gorm:"column:schedule_start_date;default:''"`
	ScheduleEndDate   string    `json:"schedule_end_date" gorm:"column:schedule_end_date;default:''"`
	Location          string    `json:"location" gorm:"column:location"`
	AdvisorSsoID      string    `json:"advisor_sso_id" gorm:"column:advisor_sso_id"`
	AdvisorName       string    `json:"advisor_name" gorm:"column:advisor_name"`
	CoachType         string    `json:"coach_type" gorm:"column:coach_type;default:'MANUAL'"`
	CoachSsoID        string    `json:"coach_sso_id" gorm:"column:coach_sso_id"`
	CoachName         string    `json:"coach_name" gorm:"column:coach_name"`
	Quota             int       `json:"quota" gorm:"column:quota"`
	IsActive          bool      `json:"is_active" gorm:"column:is_active;default:true"`
	CreatedBySsoID    string    `json:"created_by_sso_id" gorm:"column:created_by_sso_id"`
	CreatedAt         time.Time `json:"created_at" gorm:"column:created_at"`
	UpdatedAt         time.Time `json:"updated_at" gorm:"column:updated_at"`
}

func (Extracurricular) TableName() string { return "extracurriculars" }

type ExtracurricularSession struct {
	ID                  string    `json:"id" gorm:"column:id;primaryKey"`
	ExtracurricularID   string    `json:"extracurricular_id" gorm:"column:extracurricular_id;index"`
	ExtracurricularName string    `json:"extracurricular_name" gorm:"column:extracurricular_name"`
	Title               string    `json:"title" gorm:"column:title"`
	SessionDate         string    `json:"session_date" gorm:"column:session_date;index"`
	StartTime           string    `json:"start_time" gorm:"column:start_time"`
	EndTime             string    `json:"end_time" gorm:"column:end_time"`
	Location            string    `json:"location" gorm:"column:location"`
	Notes               string    `json:"notes" gorm:"column:notes"`
	IsCancelled         bool      `json:"is_cancelled" gorm:"column:is_cancelled;default:false"`
	CreatedBySsoID      string    `json:"created_by_sso_id" gorm:"column:created_by_sso_id"`
	CreatedByName       string    `json:"created_by_name" gorm:"column:created_by_name"`
	CreatedAt           time.Time `json:"created_at" gorm:"column:created_at"`
	UpdatedAt           time.Time `json:"updated_at" gorm:"column:updated_at"`
}

func (ExtracurricularSession) TableName() string { return "extracurricular_sessions" }

type ExtracurricularEnrollment struct {
	ID                  string    `json:"id" gorm:"column:id;primaryKey"`
	ExtracurricularID   string    `json:"extracurricular_id" gorm:"column:extracurricular_id"`
	ExtracurricularName string    `json:"extracurricular_name" gorm:"column:extracurricular_name"`
	AcademicYear        string    `json:"academic_year" gorm:"column:academic_year"`
	Semester            string    `json:"semester" gorm:"column:semester"`
	StudentSsoID        string    `json:"student_sso_id" gorm:"column:student_sso_id"`
	StudentNISN         string    `json:"student_nisn" gorm:"column:student_nisn"`
	StudentName         string    `json:"student_name" gorm:"column:student_name"`
	ClassName           string    `json:"class_name" gorm:"column:class_name"`
	Status              string    `json:"status" gorm:"column:status"`
	EnrolledByRole      string    `json:"enrolled_by_role" gorm:"column:enrolled_by_role"`
	EnrolledBySsoID     string    `json:"enrolled_by_sso_id" gorm:"column:enrolled_by_sso_id"`
	EnrolledByName      string    `json:"enrolled_by_name" gorm:"column:enrolled_by_name"`
	Notes               string    `json:"notes" gorm:"column:notes"`
	ReviewedBySsoID     string    `json:"reviewed_by_sso_id" gorm:"column:reviewed_by_sso_id"`
	ReviewedByName      string    `json:"reviewed_by_name" gorm:"column:reviewed_by_name"`
	CreatedAt           time.Time `json:"created_at" gorm:"column:created_at"`
	UpdatedAt           time.Time `json:"updated_at" gorm:"column:updated_at"`
}

func (ExtracurricularEnrollment) TableName() string { return "extracurricular_enrollments" }

type ExtracurricularView struct {
	Extracurricular
	MemberCount  int64                      `json:"member_count"`
	PendingCount int64                      `json:"pending_count"`
	MyEnrollment *ExtracurricularEnrollment `json:"my_enrollment,omitempty"`
}

type SaveExtracurricularRequest struct {
	Name              string `json:"name"`
	Category          string `json:"category"`
	Description       string `json:"description"`
	ScheduleInfo      string `json:"schedule_info"`
	ScheduleDays      string `json:"schedule_days"`
	ScheduleStartTime string `json:"schedule_start_time"`
	ScheduleEndTime   string `json:"schedule_end_time"`
	ScheduleStartDate string `json:"schedule_start_date"`
	ScheduleEndDate   string `json:"schedule_end_date"`
	Location          string `json:"location"`
	AdvisorSsoID      string `json:"advisor_sso_id"`
	AdvisorName       string `json:"advisor_name"`
	CoachType         string `json:"coach_type"`
	CoachSsoID        string `json:"coach_sso_id"`
	CoachName         string `json:"coach_name"`
	Quota             int    `json:"quota"`
	IsActive          *bool  `json:"is_active"`
}

type SaveSessionRequest struct {
	ExtracurricularID string `json:"extracurricular_id"`
	Title             string `json:"title"`
	SessionDate       string `json:"session_date"`
	StartTime         string `json:"start_time"`
	EndTime           string `json:"end_time"`
	Location          string `json:"location"`
	Notes             string `json:"notes"`
	IsCancelled       bool   `json:"is_cancelled"`
}

type SessionFilter struct {
	ExtracurricularID string
	FromDate          string
	ToDate            string
}

type CalendarFilter struct {
	FromDate          string
	ToDate            string
	ExtracurricularID string
	EnrolledOnly      bool
}

type ExtracurricularCalendarEvent struct {
	ID                  string `json:"id"`
	SessionID           string `json:"session_id,omitempty"`
	ExtracurricularID   string `json:"extracurricular_id"`
	ExtracurricularName string `json:"extracurricular_name"`
	Category            string `json:"category"`
	EkskulCategory      string `json:"ekskul_category"`
	Title               string `json:"title"`
	Description         string `json:"description"`
	StartDate           string `json:"start_date"`
	EndDate             string `json:"end_date"`
	StartTime           string `json:"start_time"`
	EndTime             string `json:"end_time"`
	IsAllDay            bool   `json:"is_all_day"`
	Location            string `json:"location"`
	CoachName           string `json:"coach_name"`
	CoachType           string `json:"coach_type"`
	AdvisorName         string `json:"advisor_name"`
	SourceType          string `json:"source_type"`
	IsCancelled         bool   `json:"is_cancelled"`
	IsEnrolled          bool   `json:"is_enrolled"`
	EnrollmentStatus    string `json:"enrollment_status,omitempty"`
	Audience            string `json:"audience"`
}

type EnrollSelfRequest struct {
	ExtracurricularID string `json:"extracurricular_id"`
	AcademicYear      string `json:"academic_year"`
	Semester          string `json:"semester"`
	StudentNISN       string `json:"student_nisn"`
	StudentName       string `json:"student_name"`
	ClassName         string `json:"class_name"`
	Notes             string `json:"notes"`
}

type EnrollByStaffRequest struct {
	ExtracurricularID string `json:"extracurricular_id"`
	AcademicYear      string `json:"academic_year"`
	Semester          string `json:"semester"`
	StudentSsoID      string `json:"student_sso_id"`
	StudentNISN       string `json:"student_nisn"`
	StudentName       string `json:"student_name"`
	ClassName         string `json:"class_name"`
	Notes             string `json:"notes"`
}

type ReviewEnrollmentRequest struct {
	Status string `json:"status"`
	Notes  string `json:"notes"`
}

type EnrollmentFilter struct {
	ExtracurricularID string
	Status            string
	ClassName         string
}

type Repository interface {
	ListExtracurriculars(ctx context.Context, activeOnly bool) ([]Extracurricular, error)
	GetExtracurricularByID(ctx context.Context, id string) (*Extracurricular, error)
	CreateExtracurricular(ctx context.Context, e *Extracurricular) error
	UpdateExtracurricular(ctx context.Context, e *Extracurricular) error
	DeleteExtracurricular(ctx context.Context, id string) error

	CountEnrollmentsByStatus(ctx context.Context, ekskulID, status string) (int64, error)
	GetEnrollmentByID(ctx context.Context, id string) (*ExtracurricularEnrollment, error)
	FindStudentEnrollment(ctx context.Context, ekskulID, studentID, nisn string) (*ExtracurricularEnrollment, error)
	ListStudentEnrollments(ctx context.Context, studentID, nisn string) ([]ExtracurricularEnrollment, error)
	ListEnrollments(ctx context.Context, f EnrollmentFilter) ([]ExtracurricularEnrollment, error)
	UpsertEnrollment(ctx context.Context, en *ExtracurricularEnrollment) error
	DeleteEnrollment(ctx context.Context, id string) error

	ListSessions(ctx context.Context, f SessionFilter) ([]ExtracurricularSession, error)
	GetSessionByID(ctx context.Context, id string) (*ExtracurricularSession, error)
	CreateSession(ctx context.Context, s *ExtracurricularSession) error
	UpdateSession(ctx context.Context, s *ExtracurricularSession) error
	DeleteSession(ctx context.Context, id string) error
}

type UseCase interface {
	ListExtracurriculars(ctx context.Context, studentID, nisn string, activeOnly bool) ([]ExtracurricularView, error)
	CreateExtracurricular(ctx context.Context, actorID string, req SaveExtracurricularRequest) (*Extracurricular, error)
	UpdateExtracurricular(ctx context.Context, id string, req SaveExtracurricularRequest) (*Extracurricular, error)
	DeleteExtracurricular(ctx context.Context, id string) error

	ListMyEnrollments(ctx context.Context, studentID, nisn string) ([]ExtracurricularEnrollment, error)
	ListEnrollments(ctx context.Context, f EnrollmentFilter) ([]ExtracurricularEnrollment, error)
	EnrollStudentSelf(ctx context.Context, actorID, actorName, actorNISN, actorClass string, req EnrollSelfRequest) (*ExtracurricularEnrollment, error)
	EnrollStudentByStaff(ctx context.Context, actorID, actorName string, req EnrollByStaffRequest) (*ExtracurricularEnrollment, error)
	ReviewEnrollment(ctx context.Context, actorID, actorName, id string, req ReviewEnrollmentRequest) (*ExtracurricularEnrollment, error)
	RemoveEnrollment(ctx context.Context, actorID, actorRole, id string) error

	ListCalendarEvents(ctx context.Context, studentID, nisn string, f CalendarFilter) ([]ExtracurricularCalendarEvent, error)
	ListSessions(ctx context.Context, f SessionFilter) ([]ExtracurricularSession, error)
	CreateSession(ctx context.Context, actorID, actorName string, req SaveSessionRequest) (*ExtracurricularSession, error)
	UpdateSession(ctx context.Context, id string, req SaveSessionRequest) (*ExtracurricularSession, error)
	DeleteSession(ctx context.Context, id string) error
}
