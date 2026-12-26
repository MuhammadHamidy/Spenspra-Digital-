package bk

import (
	"context"
	"fmt"
	"strings"
	"time"
)

const (
	StatusActive       = "ACTIVE"
	StatusEscalated    = "ESCALATED"
	StatusAcknowledged = "ACKNOWLEDGED"
	StatusFalseAlarm   = "FALSE_ALARM"
	StatusClosed       = "CLOSED"

	SeverityNone    = "NONE"
	SeverityWarning = "WARNING"
	SeverityCrisis  = "CRISIS"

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
	ID                string     `json:"id" gorm:"column:id;primaryKey"`
	AcademicYear      string     `json:"academic_year" gorm:"column:academic_year"`
	Semester          string     `json:"semester" gorm:"column:semester"`
	StudentSsoID      string     `json:"student_sso_id" gorm:"column:student_sso_id"`
	StudentNISN       string     `json:"student_nisn" gorm:"column:student_nisn"`
	StudentName       string     `json:"student_name" gorm:"column:student_name"`
	ClassName         string     `json:"class_name" gorm:"column:class_name"`
	Title             string     `json:"title" gorm:"column:title"`
	Status            string     `json:"status" gorm:"column:status"`
	CrisisFlag        bool       `json:"crisis_flag" gorm:"column:crisis_flag"`
	CrisisKeyword     string     `json:"crisis_keyword" gorm:"column:crisis_keyword"`
	ConsentAcceptedAt *time.Time `json:"consent_accepted_at,omitempty" gorm:"column:consent_accepted_at"`
	AnonymizedAt      *time.Time `json:"anonymized_at,omitempty" gorm:"column:anonymized_at"`
	CreatedAt         time.Time  `json:"created_at" gorm:"column:created_at"`
	UpdatedAt         time.Time  `json:"updated_at" gorm:"column:updated_at"`
}

func (AISession) TableName() string { return "bk_ai_sessions" }

type AIMessage struct {
	ID                string    `json:"id" gorm:"column:id;primaryKey"`
	SessionID         string    `json:"session_id" gorm:"column:session_id"`
	Role              string    `json:"role" gorm:"column:role"` // USER | ASSISTANT | SYSTEM_CRISIS
	Content           string    `json:"content" gorm:"column:content"`
	ModelUsed         string    `json:"model_used" gorm:"column:model_used"`
	PromptTokens      int       `json:"prompt_tokens" gorm:"column:prompt_tokens;default:0"`
	CompletionTokens  int       `json:"completion_tokens" gorm:"column:completion_tokens;default:0"`
	TotalTokens       int       `json:"total_tokens" gorm:"column:total_tokens;default:0"`
	IsCrisisTriggered bool      `json:"is_crisis_triggered" gorm:"column:is_crisis_triggered"`
	CreatedAt         time.Time `json:"created_at" gorm:"column:created_at"`
}

func (AIMessage) TableName() string { return "bk_ai_messages" }

type AITokenUsage struct {
	PromptTokens     int `json:"prompt_tokens"`
	CompletionTokens int `json:"completion_tokens"`
	TotalTokens      int `json:"total_tokens"`
}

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
	AcademicYear           string `json:"academic_year"`
	Semester               string `json:"semester"`
	StudentSsoID           string `json:"-"`
	StudentNISN            string `json:"student_nisn"`
	StudentName            string `json:"student_name"`
	ClassName              string `json:"class_name"`
	Title                  string `json:"title"`
	InitialMessage         string `json:"initial_message"`
	PrivacyConsentAccepted bool   `json:"privacy_consent_accepted"`
}

type SendAIMessageInput struct {
	SessionID    string `json:"-"`
	StudentSsoID string `json:"-"`
	Content      string `json:"content"`
}

type AIBookingIntent struct {
	Topic         string `json:"topic"`
	PreferredDate string `json:"preferred_date"`
	PreferredTime string `json:"preferred_time"`
	Urgency       string `json:"urgency"`
	Description   string `json:"description"`
}

type AISessionDetail struct {
	Session         AISession      `json:"session"`
	Messages        []AIMessage    `json:"messages"`
	AutoAppointment *BKAppointment `json:"auto_appointment,omitempty"`
}

type SendAIMessageOutput struct {
	Session                AISession      `json:"session"`
	UserMessage            AIMessage      `json:"user_message"`
	ReplyMessage           AIMessage      `json:"reply_message"`
	CrisisDetected         bool           `json:"crisis_detected"`
	CrisisKeyword          string         `json:"crisis_keyword,omitempty"`
	CrisisSeverity         string         `json:"crisis_severity,omitempty"`
	WarningDetected        bool           `json:"warning_detected,omitempty"`
	AssignedPlot           *CounselorPlot `json:"assigned_plot,omitempty"`
	SessionLocked          bool           `json:"session_locked,omitempty"`
	EscalationNotified     bool           `json:"escalation_notified,omitempty"`
	EmergencyAppointmentID string         `json:"emergency_appointment_id,omitempty"`
	AutoAppointment        *BKAppointment `json:"auto_appointment,omitempty"`
}

type OptionItem struct {
	Value       string `json:"value"`
	Label       string `json:"label"`
	Description string `json:"description,omitempty"`
}

type CrisisHotline struct {
	Name        string `json:"name"`
	Contact     string `json:"contact"`
	Description string `json:"description,omitempty"`
}

type BKPublicConfig struct {
	SchoolName            string          `json:"school_name"`
	AIModelLabel          string          `json:"ai_model_label"`
	AIEnabled             bool            `json:"ai_enabled"`
	DefaultLocation       string          `json:"default_location"`
	DefaultPreferredTime  string          `json:"default_preferred_time"`
	CrisisHotlines        []CrisisHotline `json:"crisis_hotlines"`
	Categories            []OptionItem    `json:"categories"`
	Urgencies             []OptionItem    `json:"urgencies"`
	AppointmentStatuses   []OptionItem    `json:"appointment_statuses"`
	CrisisSessionStatuses []OptionItem    `json:"crisis_session_statuses"`
	PrivacyNotice         string          `json:"privacy_notice"`
	PrincipalDeniedNotice string          `json:"principal_denied_notice"`
	RetentionDays         int             `json:"retention_days"`
	DailyAILimit          int             `json:"daily_ai_limit"`
	PerMinuteAILimit      int             `json:"per_minute_ai_limit"`
	EncryptionEnabled     bool            `json:"encryption_enabled"`
	ConsentStatement      string          `json:"consent_statement"`
}

// AccessAuditLog stores metadata-only access trails for sensitive BK records & crisis transcripts (never clinical notes or chat text).
type AccessAuditLog struct {
	ID           string    `json:"id" gorm:"column:id;primaryKey"`
	ActorSsoID   string    `json:"actor_sso_id" gorm:"column:actor_sso_id"`
	ActorRole    string    `json:"actor_role" gorm:"column:actor_role"`
	Action       string    `json:"action" gorm:"column:action"`
	ResourceType string    `json:"resource_type" gorm:"column:resource_type"`
	ResourceID   string    `json:"resource_id" gorm:"column:resource_id"`
	IPAddress    string    `json:"ip_address" gorm:"column:ip_address"`
	UserAgent    string    `json:"user_agent" gorm:"column:user_agent"`
	CreatedAt    time.Time `json:"created_at" gorm:"column:created_at"`
}

func (AccessAuditLog) TableName() string { return "bk_access_audit_logs" }

type AuditContext struct {
	ActorSsoID string
	ActorRole  string
	IPAddress  string
	UserAgent  string
}

type auditCtxKey struct{}

func WithAuditMeta(ctx context.Context, meta AuditContext) context.Context {
	return context.WithValue(ctx, auditCtxKey{}, meta)
}

func AuditMetaFromContext(ctx context.Context) (AuditContext, bool) {
	if ctx == nil {
		return AuditContext{}, false
	}
	v, ok := ctx.Value(auditCtxKey{}).(AuditContext)
	return v, ok
}

type StudentAIQuota struct {
	DailyLimit       int   `json:"daily_limit"`
	UsedToday        int64 `json:"used_today"`
	RemainingToday   int64 `json:"remaining_today"`
	PerMinuteLimit   int   `json:"per_minute_limit"`
	ResetDescription string `json:"reset_description"`
}

type RateLimitError struct {
	Message           string `json:"message"`
	RetryAfterSeconds int    `json:"retry_after_seconds"`
	DailyLimit        int    `json:"daily_limit"`
	UsedToday         int64  `json:"used_today"`
	RemainingToday    int64  `json:"remaining_today"`
	PerMinuteLimit    int    `json:"per_minute_limit"`
}

func (e *RateLimitError) Error() string {
	return e.Message
}

func (e *RateLimitError) Unwrap() error {
	return ErrRateLimited
}

type UpdateAISessionStatusInput struct {
	Status string `json:"status"`
}

type WhatsAppSender interface {
	Send(ctx context.Context, phone, message string) (string, error)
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
	ActorCounselorSsoID   string `json:"-"`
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
	CountStudentAIMessagesSince(ctx context.Context, studentSsoID string, since time.Time) (int64, error)

	CreateAppointment(ctx context.Context, appt *BKAppointment) error
	GetAppointmentByID(ctx context.Context, id string) (*BKAppointment, error)
	UpdateAppointment(ctx context.Context, appt *BKAppointment) error
	ListAppointments(ctx context.Context, studentSsoID, counselorSsoID, status string) ([]BKAppointment, error)

	CreateSessionRecord(ctx context.Context, rec *BKSessionRecord) error
	GetSessionRecordByID(ctx context.Context, id string) (*BKSessionRecord, error)
	UpdateSessionRecord(ctx context.Context, rec *BKSessionRecord) error
	ListSessionRecords(ctx context.Context, studentSsoID, studentNISN, counselorSsoID string) ([]BKSessionRecord, error)

	CreateAccessAuditLog(ctx context.Context, entry *AccessAuditLog) error
	ListAccessAuditLogs(ctx context.Context, actorSsoID string, limit int) ([]AccessAuditLog, error)
	PurgeExpiredNonCrisisMessages(ctx context.Context, cutoff time.Time) (int64, error)
}

type AIClient interface {
	GenerateCounselingReply(ctx context.Context, studentName, className, counselorName string, history []AIMessage, latestUserMsg string) (reply string, modelUsed string, err error)
}

type AIClientWithUsage interface {
	AIClient
	GenerateCounselingReplyWithUsage(ctx context.Context, studentName, className, counselorName string, history []AIMessage, latestUserMsg string) (reply string, modelUsed string, usage AITokenUsage, err error)
}

type UseCase interface {
	UpsertPlot(ctx context.Context, in UpsertPlotInput) (*CounselorPlot, error)
	ListPlots(ctx context.Context, academicYear, semester string) ([]CounselorPlot, error)
	FindPlotByClass(ctx context.Context, academicYear, semester, className string) (*CounselorPlot, error)
	DeletePlot(ctx context.Context, id string) error

	CreateAISession(ctx context.Context, in CreateAISessionInput) (*AISessionDetail, error)
	ListMyAISessions(ctx context.Context, studentSsoID string) ([]AISession, error)
	ListCrisisAISessions(ctx context.Context, counselorSsoID string) ([]AISession, error)
	GetAISessionDetail(ctx context.Context, sessionID, actorSsoID string, canViewCrisis bool) (*AISessionDetail, error)
	UpdateAISessionStatus(ctx context.Context, sessionID, counselorSsoID, status string) (*AISession, error)
	SendAIMessage(ctx context.Context, in SendAIMessageInput) (*SendAIMessageOutput, error)
	GetStudentAIQuota(ctx context.Context, studentSsoID string) (*StudentAIQuota, error)
	GetPublicConfig() BKPublicConfig

	CreateAppointment(ctx context.Context, in CreateAppointmentInput) (*BKAppointment, error)
	ListAppointments(ctx context.Context, studentSsoID, counselorSsoID, status string) ([]BKAppointment, error)
	UpdateAppointment(ctx context.Context, in UpdateAppointmentInput) (*BKAppointment, error)

	CreateSessionRecord(ctx context.Context, in CreateSessionRecordInput) (*BKSessionRecord, error)
	UpdateSessionRecord(ctx context.Context, in UpdateSessionRecordInput) (*BKSessionRecord, error)
	ListMyPublicSessionRecords(ctx context.Context, studentSsoID, studentNISN string) ([]PublicSessionRecord, error)
	ListCounselorSessionRecords(ctx context.Context, actorCounselorSsoID, studentSsoID, studentNISN string) ([]BKSessionRecord, error)

	ListMyAccessAuditLogs(ctx context.Context, counselorSsoID string, limit int) ([]AccessAuditLog, error)
	RunRetentionCleanup(ctx context.Context) (int64, error)
}

func NormalizeClassName(v string) string {
	return strings.ToUpper(strings.Join(strings.Fields(strings.TrimSpace(v)), " "))
}

func DefaultPeriod(year, sem string) (string, string) {
	now := time.Now()
	y := strings.TrimSpace(year)
	if y == "" {
		yr := now.Year()
		if now.Month() >= time.July {
			y = fmt.Sprintf("%d/%d", yr, yr+1)
		} else {
			y = fmt.Sprintf("%d/%d", yr-1, yr)
		}
	}
	s := strings.ToUpper(strings.TrimSpace(sem))
	if s == "" {
		if now.Month() >= time.July {
			s = "GANJIL"
		} else {
			s = "GENAP"
		}
	} else if s != "GENAP" {
		s = "GANJIL"
	}
	return y, s
}
