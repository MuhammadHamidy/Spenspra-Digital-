package bk

import (
	"context"
	"strings"
	"time"
)

const (
	StatusActive    = "ACTIVE"
	StatusEscalated = "ESCALATED"
	StatusClosed    = "CLOSED"

	ApptPending     = "PENDING"
	ApptConfirmed   = "CONFIRMED"
	ApptCompleted   = "COMPLETED"
	ApptCancelled   = "CANCELLED"
	ApptRescheduled = "RESCHEDULED"

	UrgencyNormal = "NORMAL"
	UrgencyUrgent = "URGENT"
	UrgencyCrisis = "CRISIS"

	CategoryPribadi = "PRIBADI"
	CategorySosial  = "SOSIAL"
	CategoryBelajar = "BELAJAR"
	CategoryKarir   = "KARIR"
)

type CounselorPlot struct {
	ID              string    `json:"id" gorm:"column:id;primaryKey"`
	AcademicYear    string    `json:"academic_year" gorm:"column:academic_year"`
	Semester        string    `json:"semester" gorm:"column:semester"`
	ClassName       string    `json:"class_name" gorm:"column:class_name"`
	CounselorSsoID  string    `json:"counselor_sso_id" gorm:"column:counselor_sso_id"`
	CounselorName   string    `json:"counselor_name" gorm:"column:counselor_name"`
	CounselorNIP    string    `json:"counselor_nip" gorm:"column:counselor_nip"`
	Notes           string    `json:"notes" gorm:"column:notes"`
	IsActive        bool      `json:"is_active" gorm:"column:is_active"`
	AssignedBySsoID string    `json:"assigned_by_sso_id" gorm:"column:assigned_by_sso_id"`
	AssignedByName  string    `json:"assigned_by_name" gorm:"column:assigned_by_name"`
	CreatedAt       time.Time `json:"created_at" gorm:"column:created_at"`
	UpdatedAt       time.Time `json:"updated_at" gorm:"column:updated_at"`
}

func (CounselorPlot) TableName() string { return "bk_counselor_plots" }

type AISession struct {
	ID            string    `json:"id" gorm:"column:id;primaryKey"`
	AcademicYear  string    `json:"academic_year" gorm:"column:academic_year"`
	Semester      string    `json:"semester" gorm:"column:semester"`
	StudentSsoID  string    `json:"student_sso_id" gorm:"column:student_sso_id"`
	StudentNISN   string    `json:"student_nisn" gorm:"column:student_nisn"`
	StudentName   string    `json:"student_name" gorm:"column:student_name"`
	ClassName     string    `json:"class_name" gorm:"column:class_name"`
	Title         string    `json:"title" gorm:"column:title"`
	Status        string    `json:"status" gorm:"column:status"`
	CrisisFlag    bool      `json:"crisis_flag" gorm:"column:crisis_flag"`
	CrisisKeyword string    `json:"crisis_keyword" gorm:"column:crisis_keyword"`
	CreatedAt     time.Time `json:"created_at" gorm:"column:created_at"`
	UpdatedAt     time.Time `json:"updated_at" gorm:"column:updated_at"`
}

func (AISession) TableName() string { return "bk_ai_sessions" }

type AIMessage struct {
	ID                string    `json:"id" gorm:"column:id;primaryKey"`
	SessionID         string    `json:"session_id" gorm:"column:session_id"`
	Role              string    `json:"role" gorm:"column:role"` // USER | ASSISTANT | SYSTEM_CRISIS
	Content           string    `json:"content" gorm:"column:content"`
	ModelUsed         string    `json:"model_used" gorm:"column:model_used"`
	IsCrisisTriggered bool      `json:"is_crisis_triggered" gorm:"column:is_crisis_triggered"`
	CreatedAt         time.Time `json:"created_at" gorm:"column:created_at"`
}

func (AIMessage) TableName() string { return "bk_ai_messages" }

type BKAppointment struct {
	ID             string    `json:"id" gorm:"column:id;primaryKey"`
	AcademicYear   string    `json:"academic_year" gorm:"column:academic_year"`
	Semester       string    `json:"semester" gorm:"column:semester"`
	StudentSsoID   string    `json:"student_sso_id" gorm:"column:student_sso_id"`
	StudentNISN    string    `json:"student_nisn" gorm:"column:student_nisn"`
	StudentName    string    `json:"student_name" gorm:"column:student_name"`
	ClassName      string    `json:"class_name" gorm:"column:class_name"`
	CounselorSsoID string    `json:"counselor_sso_id" gorm:"column:counselor_sso_id"`
	CounselorName  string    `json:"counselor_name" gorm:"column:counselor_name"`
	AISessionID    string    `json:"ai_session_id" gorm:"column:ai_session_id"`
	Topic          string    `json:"topic" gorm:"column:topic"`
	Description    string    `json:"description" gorm:"column:description"`
	PreferredDate  string    `json:"preferred_date" gorm:"column:preferred_date"`
	PreferredTime  string    `json:"preferred_time" gorm:"column:preferred_time"`
	ScheduledDate  string    `json:"scheduled_date" gorm:"column:scheduled_date"`
	ScheduledTime  string    `json:"scheduled_time" gorm:"column:scheduled_time"`
	Location       string    `json:"location" gorm:"column:location"`
	Status         string    `json:"status" gorm:"column:status"`
	Urgency        string    `json:"urgency" gorm:"column:urgency"`
	CounselorReply string    `json:"counselor_reply" gorm:"column:counselor_reply"`
	CreatedAt      time.Time `json:"created_at" gorm:"column:created_at"`
	UpdatedAt      time.Time `json:"updated_at" gorm:"column:updated_at"`
}

func (BKAppointment) TableName() string { return "bk_appointments" }

type BKSessionRecord struct {
	ID                    string    `json:"id" gorm:"column:id;primaryKey"`
	AppointmentID         string    `json:"appointment_id" gorm:"column:appointment_id"`
	AcademicYear          string    `json:"academic_year" gorm:"column:academic_year"`
	Semester              string    `json:"semester" gorm:"column:semester"`
	StudentSsoID          string    `json:"student_sso_id" gorm:"column:student_sso_id"`
	StudentNISN           string    `json:"student_nisn" gorm:"column:student_nisn"`
	StudentName           string    `json:"student_name" gorm:"column:student_name"`
	ClassName             string    `json:"class_name" gorm:"column:class_name"`
	CounselorSsoID        string    `json:"counselor_sso_id" gorm:"column:counselor_sso_id"`
	CounselorName         string    `json:"counselor_name" gorm:"column:counselor_name"`
	SessionDate           string    `json:"session_date" gorm:"column:session_date"`
	Category              string    `json:"category" gorm:"column:category"`
	PrivateCounselorNotes string    `json:"private_counselor_notes" gorm:"column:private_counselor_notes"`
	StudentResume         string    `json:"student_resume" gorm:"column:student_resume"`
	StudentFeedback       string    `json:"student_feedback" gorm:"column:student_feedback"`
	FollowUpPlan          string    `json:"follow_up_plan" gorm:"column:follow_up_plan"`
	CreatedAt             time.Time `json:"created_at" gorm:"column:created_at"`
	UpdatedAt             time.Time `json:"updated_at" gorm:"column:updated_at"`
}

func (BKSessionRecord) TableName() string { return "bk_session_records" }

// PublicSessionRecord is exposed to students so private_counselor_notes are NEVER sent across the wire.
type PublicSessionRecord struct {
	ID              string    `json:"id"`
	AppointmentID   string    `json:"appointment_id"`
	AcademicYear    string    `json:"academic_year"`
	Semester        string    `json:"semester"`
	StudentSsoID    string    `json:"student_sso_id"`
	StudentNISN     string    `json:"student_nisn"`
	StudentName     string    `json:"student_name"`
	ClassName       string    `json:"class_name"`
	CounselorSsoID  string    `json:"counselor_sso_id"`
	CounselorName   string    `json:"counselor_name"`
	SessionDate     string    `json:"session_date"`
	Category        string    `json:"category"`
	StudentResume   string    `json:"student_resume"`
	StudentFeedback string    `json:"student_feedback"`
	FollowUpPlan    string    `json:"follow_up_plan"`
	CreatedAt       time.Time `json:"created_at"`
	UpdatedAt       time.Time `json:"updated_at"`
}

func (r BKSessionRecord) ToPublic() PublicSessionRecord {
	return PublicSessionRecord{
		ID:              r.ID,
		AppointmentID:   r.AppointmentID,
		AcademicYear:    r.AcademicYear,
		Semester:        r.Semester,
		StudentSsoID:    r.StudentSsoID,
		StudentNISN:     r.StudentNISN,
		StudentName:     r.StudentName,
		ClassName:       r.ClassName,
		CounselorSsoID:  r.CounselorSsoID,
		CounselorName:   r.CounselorName,
		SessionDate:     r.SessionDate,
		Category:        r.Category,
		StudentResume:   r.StudentResume,
		StudentFeedback: r.StudentFeedback,
		FollowUpPlan:    r.FollowUpPlan,
		CreatedAt:       r.CreatedAt,
		UpdatedAt:       r.UpdatedAt,
	}
}

type UpsertPlotInput struct {
	AcademicYear    string `json:"academic_year"`
	Semester        string `json:"semester"`
	ClassName       string `json:"class_name"`
	CounselorSsoID  string `json:"counselor_sso_id"`
	CounselorName   string `json:"counselor_name"`
	CounselorNIP    string `json:"counselor_nip"`
	Notes           string `json:"notes"`
	IsActive        *bool  `json:"is_active"`
	AssignedBySsoID string `json:"-"`
	AssignedByName  string `json:"-"`
}

type CreateAISessionInput struct {
	AcademicYear   string `json:"academic_year"`
	Semester       string `json:"semester"`
	StudentSsoID   string `json:"-"`
	StudentNISN    string `json:"student_nisn"`
	StudentName    string `json:"student_name"`
	ClassName      string `json:"class_name"`
	Title          string `json:"title"`
	InitialMessage string `json:"initial_message"`
}

type SendAIMessageInput struct {
	SessionID    string `json:"-"`
	StudentSsoID string `json:"-"`
	Content      string `json:"content"`
}

type AISessionDetail struct {
	Session  AISession   `json:"session"`
	Messages []AIMessage `json:"messages"`
}

type SendAIMessageOutput struct {
	Session        AISession      `json:"session"`
	UserMessage    AIMessage      `json:"user_message"`
	ReplyMessage   AIMessage      `json:"reply_message"`
	CrisisDetected bool           `json:"crisis_detected"`
	CrisisKeyword  string         `json:"crisis_keyword,omitempty"`
	AssignedPlot   *CounselorPlot `json:"assigned_plot,omitempty"`
}

type CreateAppointmentInput struct {
	AcademicYear  string `json:"academic_year"`
	Semester      string `json:"semester"`
	StudentSsoID  string `json:"-"`
	StudentNISN   string `json:"student_nisn"`
	StudentName   string `json:"student_name"`
	ClassName     string `json:"class_name"`
	AISessionID   string `json:"ai_session_id"`
	Topic         string `json:"topic"`
	Description   string `json:"description"`
	PreferredDate string `json:"preferred_date"`
	PreferredTime string `json:"preferred_time"`
	Urgency       string `json:"urgency"`
}

type UpdateAppointmentInput struct {
	ID             string `json:"-"`
	ActorSsoID     string `json:"-"`
	ActorRole      string `json:"-"`
	Status         string `json:"status"`
	ScheduledDate  string `json:"scheduled_date"`
	ScheduledTime  string `json:"scheduled_time"`
	Location       string `json:"location"`
	CounselorReply string `json:"counselor_reply"`
}

type CreateSessionRecordInput struct {
	AppointmentID         string `json:"appointment_id"`
	AcademicYear          string `json:"academic_year"`
	Semester              string `json:"semester"`
	StudentSsoID          string `json:"student_sso_id"`
	StudentNISN           string `json:"student_nisn"`
	StudentName           string `json:"student_name"`
	ClassName             string `json:"class_name"`
	CounselorSsoID        string `json:"-"`
	CounselorName         string `json:"-"`
	SessionDate           string `json:"session_date"`
	Category              string `json:"category"`
	PrivateCounselorNotes string `json:"private_counselor_notes"`
	StudentResume         string `json:"student_resume"`
	StudentFeedback       string `json:"student_feedback"`
	FollowUpPlan          string `json:"follow_up_plan"`
}

type UpdateSessionRecordInput struct {
	ID                    string `json:"-"`
	Category              string `json:"category"`
	SessionDate           string `json:"session_date"`
	PrivateCounselorNotes string `json:"private_counselor_notes"`
	StudentResume         string `json:"student_resume"`
	StudentFeedback       string `json:"student_feedback"`
	FollowUpPlan          string `json:"follow_up_plan"`
}

type Repository interface {
	UpsertPlot(ctx context.Context, plot *CounselorPlot) error
	ListPlots(ctx context.Context, academicYear, semester string) ([]CounselorPlot, error)
	FindPlotByClass(ctx context.Context, academicYear, semester, className string) (*CounselorPlot, error)
	DeletePlot(ctx context.Context, id string) error

	CreateAISession(ctx context.Context, sess *AISession) error
	UpdateAISession(ctx context.Context, sess *AISession) error
	GetAISessionByID(ctx context.Context, id string) (*AISession, error)
	ListAISessionsByStudent(ctx context.Context, studentSsoID string) ([]AISession, error)
	ListCrisisAISessions(ctx context.Context) ([]AISession, error)
	CreateAIMessage(ctx context.Context, msg *AIMessage) error
	ListAIMessages(ctx context.Context, sessionID string) ([]AIMessage, error)

	CreateAppointment(ctx context.Context, appt *BKAppointment) error
	GetAppointmentByID(ctx context.Context, id string) (*BKAppointment, error)
	UpdateAppointment(ctx context.Context, appt *BKAppointment) error
	ListAppointments(ctx context.Context, studentSsoID, counselorSsoID, status string) ([]BKAppointment, error)

	CreateSessionRecord(ctx context.Context, rec *BKSessionRecord) error
	GetSessionRecordByID(ctx context.Context, id string) (*BKSessionRecord, error)
	UpdateSessionRecord(ctx context.Context, rec *BKSessionRecord) error
	ListSessionRecords(ctx context.Context, studentSsoID, studentNISN, counselorSsoID string) ([]BKSessionRecord, error)
}

type AIClient interface {
	GenerateCounselingReply(ctx context.Context, studentName, className, counselorName string, history []AIMessage, latestUserMsg string) (reply string, modelUsed string, err error)
}

type UseCase interface {
	UpsertPlot(ctx context.Context, in UpsertPlotInput) (*CounselorPlot, error)
	ListPlots(ctx context.Context, academicYear, semester string) ([]CounselorPlot, error)
	FindPlotByClass(ctx context.Context, academicYear, semester, className string) (*CounselorPlot, error)
	DeletePlot(ctx context.Context, id string) error

	CreateAISession(ctx context.Context, in CreateAISessionInput) (*AISessionDetail, error)
	ListMyAISessions(ctx context.Context, studentSsoID string) ([]AISession, error)
	ListCrisisAISessions(ctx context.Context) ([]AISession, error)
	GetAISessionDetail(ctx context.Context, sessionID, actorSsoID string, canViewCrisis bool) (*AISessionDetail, error)
	SendAIMessage(ctx context.Context, in SendAIMessageInput) (*SendAIMessageOutput, error)

	CreateAppointment(ctx context.Context, in CreateAppointmentInput) (*BKAppointment, error)
	ListAppointments(ctx context.Context, studentSsoID, counselorSsoID, status string) ([]BKAppointment, error)
	UpdateAppointment(ctx context.Context, in UpdateAppointmentInput) (*BKAppointment, error)

	CreateSessionRecord(ctx context.Context, in CreateSessionRecordInput) (*BKSessionRecord, error)
	UpdateSessionRecord(ctx context.Context, in UpdateSessionRecordInput) (*BKSessionRecord, error)
	ListMyPublicSessionRecords(ctx context.Context, studentSsoID, studentNISN string) ([]PublicSessionRecord, error)
	ListCounselorSessionRecords(ctx context.Context, studentSsoID, studentNISN, counselorSsoID string) ([]BKSessionRecord, error)
}

func NormalizeClassName(v string) string {
	return strings.ToUpper(strings.Join(strings.Fields(strings.TrimSpace(v)), " "))
}

func DefaultPeriod(year, sem string) (string, string) {
	y := strings.TrimSpace(year)
	if y == "" {
		y = "2026/2027"
	}
	s := strings.ToUpper(strings.TrimSpace(sem))
	if s != "GENAP" {
		s = "GANJIL"
	}
	return y, s
}
