package domain

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"sort"
	"strings"
	"time"
)

const (
	MaxTeachingPhotos = 3
)

type TeachingPhotoItem struct {
	Data    string `json:"data"`
	TakenAt string `json:"taken_at,omitempty"`
}

const (
	StatusHadir      = "HADIR"
	StatusSakit      = "SAKIT"
	StatusIzin       = "IZIN"
	StatusAlpha      = "ALPHA"
	StatusTerlambat  = "TERLAMBAT"
	StatusBolos      = "BOLOS"
	StatusDispensasi = "DISPENSASI"

	JournalStatusOpen   = "OPEN"
	JournalStatusClosed = "CLOSED"

	DeliveryStatusSelesai  = "SELESAI"
	DeliveryStatusSebagian = "SEBAGIAN"
	DeliveryStatusBelum    = "BELUM"
)

type LessonSchedule struct {
	ID           string    `json:"id" gorm:"column:id;primaryKey"`
	AcademicYear string    `json:"academic_year" gorm:"column:academic_year"`
	Semester     string    `json:"semester" gorm:"column:semester"`
	DayOfWeek    int       `json:"day_of_week" gorm:"column:day_of_week"`
	PeriodNumber int       `json:"period_number" gorm:"column:period_number"`
	StartTime    string    `json:"start_time" gorm:"column:start_time"`
	EndTime      string    `json:"end_time" gorm:"column:end_time"`
	ClassName    string    `json:"class_name" gorm:"column:class_name"`
	SubjectCode  string    `json:"subject_code" gorm:"column:subject_code"`
	SubjectName  string    `json:"subject_name" gorm:"column:subject_name"`
	TeacherSsoID string    `json:"teacher_sso_id" gorm:"column:teacher_sso_id"`
	TeacherName  string    `json:"teacher_name" gorm:"column:teacher_name"`
	RoomName     string    `json:"room_name" gorm:"column:room_name"`
	IsActive     bool      `json:"is_active" gorm:"column:is_active"`
	CreatedAt    time.Time `json:"created_at" gorm:"column:created_at"`
	UpdatedAt    time.Time `json:"updated_at" gorm:"column:updated_at"`
}

func (LessonSchedule) TableName() string { return "presensi.lesson_schedules" }

type DutyTeacherSchedule struct {
	ID           string    `json:"id" gorm:"column:id;primaryKey"`
	AcademicYear string    `json:"academic_year" gorm:"column:academic_year"`
	Semester     string    `json:"semester" gorm:"column:semester"`
	DayOfWeek    int       `json:"day_of_week" gorm:"column:day_of_week"`
	TeacherSsoID string    `json:"teacher_sso_id" gorm:"column:teacher_sso_id"`
	TeacherName  string    `json:"teacher_name" gorm:"column:teacher_name"`
	Notes        string    `json:"notes" gorm:"column:notes"`
	IsActive     bool      `json:"is_active" gorm:"column:is_active"`
	CreatedAt    time.Time `json:"created_at" gorm:"column:created_at"`
	UpdatedAt    time.Time `json:"updated_at" gorm:"column:updated_at"`
}

func (DutyTeacherSchedule) TableName() string { return "presensi.duty_teacher_schedules" }

type LessonJournal struct {
	ID                    string    `json:"id" gorm:"column:id;primaryKey"`
	ScheduleID            *string   `json:"schedule_id,omitempty" gorm:"column:schedule_id"`
	TeachingDocID         *string   `json:"teaching_doc_id,omitempty" gorm:"column:teaching_doc_id"`
	MeetingID             *string   `json:"meeting_id,omitempty" gorm:"column:meeting_id"`
	MeetingNumber         int       `json:"meeting_number" gorm:"column:meeting_number;default:0"`
	DeliveryStatus        string    `json:"delivery_status" gorm:"column:delivery_status;default:''"`
	AcademicYear          string    `json:"academic_year" gorm:"column:academic_year"`
	Semester              string    `json:"semester" gorm:"column:semester"`
	SessionDate           string    `json:"session_date" gorm:"column:session_date"`
	DayOfWeek             int       `json:"day_of_week" gorm:"column:day_of_week"`
	PeriodNumber          int        `json:"period_number" gorm:"column:period_number"`
	EndPeriodNumber       int        `json:"end_period_number" gorm:"column:end_period_number;default:0"`
	StartTime             string     `json:"start_time" gorm:"column:start_time"`
	EndTime               string     `json:"end_time" gorm:"column:end_time"`
	ClassName             string     `json:"class_name" gorm:"column:class_name"`
	SubjectCode           string     `json:"subject_code" gorm:"column:subject_code"`
	SubjectName           string     `json:"subject_name" gorm:"column:subject_name"`
	ScheduledTeacherID    string     `json:"scheduled_teacher_id" gorm:"column:scheduled_teacher_id"`
	ScheduledTeacherName  string     `json:"scheduled_teacher_name" gorm:"column:scheduled_teacher_name"`
	RecordedByTeacherID   string     `json:"recorded_by_teacher_id" gorm:"column:recorded_by_teacher_id"`
	RecordedByTeacherName string     `json:"recorded_by_teacher_name" gorm:"column:recorded_by_teacher_name"`
	IsSubstitute          bool       `json:"is_substitute" gorm:"column:is_substitute"`
	SubstituteReason      string     `json:"substitute_reason" gorm:"column:substitute_reason"`
	TopicSummary          string     `json:"topic_summary" gorm:"column:topic_summary"`
	CpTpRef               string     `json:"cp_tp_ref" gorm:"column:cp_tp_ref"`
	TeachingPhotoData     string     `json:"teaching_photo_data" gorm:"column:teaching_photo_data;type:text"`
	TeachingPhotoTakenAt  *time.Time `json:"teaching_photo_taken_at,omitempty" gorm:"column:teaching_photo_taken_at"`
	Status                string     `json:"status" gorm:"column:status"`
	CreatedAt             time.Time  `json:"created_at" gorm:"column:created_at"`
	UpdatedAt             time.Time  `json:"updated_at" gorm:"column:updated_at"`
}

func (LessonJournal) TableName() string { return "presensi.lesson_journals" }

type LessonAttendance struct {
	ID           string    `json:"id" gorm:"column:id;primaryKey"`
	JournalID    string    `json:"journal_id" gorm:"column:journal_id"`
	StudentSsoID string    `json:"student_sso_id" gorm:"column:student_sso_id"`
	StudentNISN  string    `json:"student_nisn" gorm:"column:student_nisn"`
	StudentName  string    `json:"student_name" gorm:"column:student_name"`
	Status       string    `json:"status" gorm:"column:status"`
	ReasonNote   string    `json:"reason_note" gorm:"column:reason_note"`
	RecordedAt   time.Time `json:"recorded_at" gorm:"column:recorded_at"`
	UpdatedBy    string    `json:"updated_by" gorm:"column:updated_by"`
}

func (LessonAttendance) TableName() string { return "presensi.lesson_attendances" }

type StudentAccountRef struct {
	ID           string  `gorm:"column:id"`
	PersonID     *string `gorm:"column:person_id"`
	NISN         string  `gorm:"column:nisn"`
	FullName     string  `gorm:"column:full_name"`
	ClassName    string  `gorm:"column:class_name"`
	BarcodeToken string  `gorm:"column:barcode_token"`
}

type ScheduleFilter struct {
	AcademicYear string
	Semester     string
	ClassName    string
	TeacherID    string
	DayOfWeek    int
}

type SaveScheduleRequest struct {
	ID           string `json:"id"`
	AcademicYear string `json:"academic_year"`
	Semester     string `json:"semester"`
	DayOfWeek    int    `json:"day_of_week"`
	PeriodNumber int    `json:"period_number"`
	StartTime    string `json:"start_time"`
	EndTime      string `json:"end_time"`
	ClassName    string `json:"class_name"`
	SubjectCode  string `json:"subject_code"`
	SubjectName  string `json:"subject_name"`
	TeacherSsoID string `json:"teacher_sso_id"`
	TeacherName  string `json:"teacher_name"`
	RoomName     string `json:"room_name"`
}

type SaveDutyScheduleRequest struct {
	AcademicYear string `json:"academic_year"`
	Semester     string `json:"semester"`
	DayOfWeek    int    `json:"day_of_week"`
	TeacherSsoID string `json:"teacher_sso_id"`
	TeacherName  string `json:"teacher_name"`
	Notes        string `json:"notes"`
}

type TodayDutyStatus struct {
	SessionDate  string                `json:"session_date"`
	DayOfWeek    int                   `json:"day_of_week"`
	DayName      string                `json:"day_name"`
	IsDutyToday  bool                  `json:"is_duty_today"`
	DutyTeachers []DutyTeacherSchedule `json:"duty_teachers"`
}

type JournalFilter struct {
	SessionDate  string
	DateFrom     string
	DateTo       string
	ClassName    string
	SubjectCode  string
	TeacherID    string
	AcademicYear string
	Semester     string
}

type OpenJournalRequest struct {
	ScheduleID       string  `json:"schedule_id"`
	TeachingDocID    *string `json:"teaching_doc_id,omitempty"`
	MeetingID        *string `json:"meeting_id,omitempty"`
	MeetingNumber    int     `json:"meeting_number,omitempty"`
	DeliveryStatus   string  `json:"delivery_status,omitempty"`
	AcademicYear     string  `json:"academic_year"`
	Semester         string  `json:"semester"`
	SessionDate      string  `json:"session_date"`
	DayOfWeek        int     `json:"day_of_week"`
	PeriodNumber     int     `json:"period_number"`
	EndPeriodNumber  int     `json:"end_period_number,omitempty"`
	StartTime        string  `json:"start_time"`
	EndTime          string  `json:"end_time"`
	ClassName        string  `json:"class_name"`
	SubjectCode      string  `json:"subject_code"`
	SubjectName      string  `json:"subject_name"`
	TopicSummary       string  `json:"topic_summary"`
	CpTpRef            string  `json:"cp_tp_ref"`
	SkipModuleAutoFill bool    `json:"skip_module_autofill,omitempty"`
	IsSubstitute       bool    `json:"is_substitute"`
	SubstituteReason string  `json:"substitute_reason"`
}

type JournalAttendanceInput struct {
	StudentSsoID string `json:"student_sso_id"`
	StudentNISN  string `json:"student_nisn"`
	StudentName  string `json:"student_name"`
	Status       string `json:"status"`
	ReasonNote   string `json:"reason_note"`
}

type UpdateJournalAttendancesRequest struct {
	TopicSummary       string                   `json:"topic_summary"`
	CpTpRef            string                   `json:"cp_tp_ref"`
	TeachingDocID      *string                  `json:"teaching_doc_id,omitempty"`
	MeetingID          *string                  `json:"meeting_id,omitempty"`
	MeetingNumber      int                      `json:"meeting_number,omitempty"`
	DeliveryStatus     string                   `json:"delivery_status,omitempty"`
	PeriodNumber       int                      `json:"period_number,omitempty"`
	EndPeriodNumber    int                      `json:"end_period_number,omitempty"`
	StartTime          string                   `json:"start_time,omitempty"`
	EndTime            string                   `json:"end_time,omitempty"`
	TeachingPhotoData  string                   `json:"teaching_photo_data,omitempty"`
	ClearTeachingPhoto bool                     `json:"clear_teaching_photo,omitempty"`
	Attendances        []JournalAttendanceInput `json:"attendances"`
}

type JournalExtraUpdate struct {
	PeriodNumber         int
	EndPeriodNumber      int
	StartTime            string
	EndTime              string
	TeachingPhotoData    string
	ClearTeachingPhoto   bool
	TeachingPhotoTakenAt *time.Time
}

type TeacherRef struct {
	ID       string `json:"id"`
	NIP      string `json:"nip"`
	FullName string `json:"full_name"`
	Username string `json:"username"`
}

type BulkScheduleRow struct {
	RowNumber    int    `json:"row_number"`
	Day          string `json:"day"`
	DayOfWeek    int    `json:"day_of_week"`
	PeriodNumber int    `json:"period_number"`
	StartTime    string `json:"start_time"`
	EndTime      string `json:"end_time"`
	ClassName    string `json:"class_name"`
	SubjectCode  string `json:"subject_code"`
	SubjectName  string `json:"subject_name"`
	TeacherQuery string `json:"teacher_query"`
	TeacherSsoID string `json:"teacher_sso_id"`
	TeacherName  string `json:"teacher_name"`
	RoomName     string `json:"room_name"`
}

type BulkScheduleImportRequest struct {
	AcademicYear string            `json:"academic_year"`
	Semester     string            `json:"semester"`
	DryRun       bool              `json:"dry_run"`
	Rows         []BulkScheduleRow `json:"rows"`
}

type BulkScheduleRowResult struct {
	RowNumber int             `json:"row_number"`
	Valid     bool            `json:"valid"`
	Status    string          `json:"status"`
	Message   string          `json:"message"`
	Schedule  *LessonSchedule `json:"schedule,omitempty"`
}

type BulkScheduleImportResponse struct {
	DryRun        bool                    `json:"dry_run"`
	TotalRows     int                     `json:"total_rows"`
	ValidCount    int                     `json:"valid_count"`
	ImportedCount int                     `json:"imported_count"`
	ErrorCount    int                     `json:"error_count"`
	Results       []BulkScheduleRowResult `json:"results"`
}

type TeachingDocCpTpOption struct {
	ID                  string   `json:"id"`
	Title               string   `json:"title"`
	DocType             string   `json:"doc_type"`
	SubjectCode         string   `json:"subject_code"`
	SubjectName         string   `json:"subject_name"`
	GradeLevel          string   `json:"grade_level"`
	TeacherName         string   `json:"teacher_name"`
	Status              string   `json:"status"`
	AcademicYear        string   `json:"academic_year"`
	Semester            string   `json:"semester"`
	MateriPokok         string   `json:"materi_pokok"`
	CapaianPembelajaran string   `json:"capaian_pembelajaran"`
	TujuanPembelajaran  []string `json:"tujuan_pembelajaran"`
	AlurTujuan          []string `json:"alur_tujuan"`
}

type ApprovedModuleMeetingRef struct {
	DocumentID             string
	DocumentTitle          string
	DocType                string
	Version                int
	SubjectCode            string
	SubjectName            string
	GradeLevel             string
	AcademicYear           string
	Semester               string
	TeacherID              string
	TeacherName            string
	PrincipalSignatureCode string
	MeetingID              string
	MeetingNumber          int
	JP                     int
	DurationMinutes        int
	ATPRowID               string
	ATPMateri              string
	ATPTP                  string
	Focus                  string
	Objective              string
	Material               string
	Activities             string
	Pendahuluan            string
	IntiMemahami           string
	IntiMengaplikasi       string
	IntiMerefleksi         string
	Penutup                string
	Assessment             string
}

// SubjectCodeAliases mengembalikan himpunan alias resmi kode mata pelajaran SMP
// agar pencarian antara presensi dan kurikulum konsisten tanpa salah cocok (mis. BI vs BIG).
func SubjectCodeAliases(code string) []string {
	norm := strings.ToUpper(strings.TrimSpace(code))
	norm = strings.ReplaceAll(norm, "-", "_")
	norm = strings.ReplaceAll(norm, " ", "_")
	if norm == "" {
		return nil
	}
	groups := [][]string{
		{"BI", "BIND", "BINDO", "B_INDO", "B.INDO", "B_INDONESIA", "BAHASA_INDONESIA"},
		{"BIG", "BING", "B_ING", "B.ING", "BINGGRIS", "B_INGGRIS", "BAHASA_INGGRIS"},
		{"MAT", "MTK", "MATEMATIKA"},
		{"PP", "PKN", "PPKN", "PANCASILA", "PENDIDIKAN_PANCASILA"},
		{"SBP", "SBK", "SBDP", "SENI", "SENI_BUDAYA", "PRAKARYA", "SENI_BUDAYA_DAN_PRAKARYA"},
		{"PAI", "PABP", "PAI_BP", "AGAMA_ISLAM", "PENDIDIKAN_AGAMA_ISLAM"},
		{"INF", "TIK", "INFORMATIKA"},
		{"PJOK", "PENJAS", "OR"},
		{"IPA", "SAINS", "ILMU_PENGETAHUAN_ALAM"},
		{"IPS", "ILMU_PENGETAHUAN_SOSIAL"},
		{"BJ", "BJAWA", "B_JAWA", "BAHASA_JAWA"},
		{"BTQ"},
	}
	rawUp := strings.ToUpper(strings.TrimSpace(code))
	seen := make(map[string]bool)
	out := make([]string, 0, 8)
	add := func(v string) {
		v = strings.ToUpper(strings.TrimSpace(v))
		if v != "" && !seen[v] {
			seen[v] = true
			out = append(out, v)
		}
	}
	add(rawUp)
	add(norm)
	for _, grp := range groups {
		matched := false
		for _, g := range grp {
			if norm == g || rawUp == g {
				matched = true
				break
			}
		}
		if matched {
			for _, g := range grp {
				add(g)
			}
			break
		}
	}
	return out
}

type MeetingCatalogProvider interface {
	ListApprovedModuleMeetings(ctx context.Context, subjectCode, subjectName, gradeLevel, academicYear, semester, teacherID string) ([]ApprovedModuleMeetingRef, error)
}

type MeetingProgressRow struct {
	MeetingID      string `gorm:"column:meeting_id"`
	MeetingNumber  int    `gorm:"column:meeting_number"`
	TeachingDocID  string `gorm:"column:teaching_doc_id"`
	DeliveryStatus string `gorm:"column:delivery_status"`
	SessionDate    string `gorm:"column:session_date"`
	PeriodNumber   int    `gorm:"column:period_number"`
	JournalID      string `gorm:"column:id"`
}

type SuggestedMeetingItem struct {
	DocumentID             string `json:"document_id"`
	DocumentTitle          string `json:"document_title"`
	DocType                string `json:"doc_type"`
	Version                int    `json:"version"`
	SubjectCode            string `json:"subject_code"`
	SubjectName            string `json:"subject_name"`
	GradeLevel             string `json:"grade_level"`
	TeacherName            string `json:"teacher_name"`
	PrincipalSignatureCode string `json:"principal_signature_code"`
	MeetingID              string `json:"meeting_id"`
	MeetingNumber          int    `json:"meeting_number"`
	JP                     int    `json:"jp"`
	DurationMinutes        int    `json:"duration_minutes"`
	ATPRowID               string `json:"atp_row_id,omitempty"`
	ATPMateri              string `json:"atp_materi,omitempty"`
	ATPTP                  string `json:"atp_tp,omitempty"`
	Focus                  string `json:"focus"`
	Objective              string `json:"objective"`
	Material               string `json:"material"`
	Activities             string `json:"activities"`
	Pendahuluan            string `json:"pendahuluan,omitempty"`
	IntiMemahami           string `json:"inti_memahami,omitempty"`
	IntiMengaplikasi       string `json:"inti_mengaplikasi,omitempty"`
	IntiMerefleksi         string `json:"inti_merefleksi,omitempty"`
	Penutup                string `json:"penutup,omitempty"`
	Assessment             string `json:"assessment"`
	DeliveryStatus         string `json:"delivery_status"` // SELESAI | SEBAGIAN | BELUM
	LastSessionDate        string `json:"last_session_date,omitempty"`
	LastJournalID          string `json:"last_journal_id,omitempty"`
	IsRecommended          bool   `json:"is_recommended"`
}

type SuggestedMeetingsResponse struct {
	ClassName           string                 `json:"class_name"`
	GradeLevel          string                 `json:"grade_level"`
	SubjectCode         string                 `json:"subject_code"`
	SubjectName         string                 `json:"subject_name"`
	ApprovedModuleCount int                    `json:"approved_module_count"`
	Suggested           *SuggestedMeetingItem  `json:"suggested,omitempty"`
	Meetings            []SuggestedMeetingItem `json:"meetings"`
}

type StudentLearningLogItem struct {
	JournalID        string `json:"journal_id"`
	SessionDate      string `json:"session_date"`
	DayOfWeek        int    `json:"day_of_week"`
	PeriodNumber         int        `json:"period_number"`
	EndPeriodNumber      int        `json:"end_period_number"`
	StartTime            string     `json:"start_time"`
	EndTime              string     `json:"end_time"`
	ClassName            string     `json:"class_name"`
	SubjectCode          string     `json:"subject_code"`
	SubjectName          string     `json:"subject_name"`
	TeacherName          string     `json:"teacher_name"`
	CpTpRef              string     `json:"cp_tp_ref"`
	TopicSummary         string     `json:"topic_summary"`
	TeachingPhotoData    string     `json:"teaching_photo_data,omitempty"`
	TeachingPhotoTakenAt *time.Time `json:"teaching_photo_taken_at,omitempty"`
	JournalStatus        string     `json:"journal_status"`
	AttendanceStatus     string     `json:"attendance_status"`
	ReasonNote           string     `json:"reason_note"`
}

type StudentLearningLogResponse struct {
	ClassName    string                   `json:"class_name"`
	AcademicYear string                   `json:"academic_year"`
	Semester     string                   `json:"semester"`
	Summary      map[string]int           `json:"summary"`
	Logs         []StudentLearningLogItem `json:"logs"`
}

type ScanQRRequest struct {
	Token string `json:"token"`
}

type JournalDetailResponse struct {
	Journal     *LessonJournal     `json:"journal"`
	Attendances []LessonAttendance `json:"attendances"`
	Counts      map[string]int     `json:"counts"`
}

type AttendanceRecapSource struct {
	StudentSsoID string
	StudentNISN  string
	StudentName  string
	SessionDate  string
	Status       string
}

type WalasAttendanceSuggestion struct {
	StudentID    string `json:"student_id"`
	NISN         string `json:"nisn"`
	StudentName  string `json:"student_name"`
	DaysPresent  int    `json:"hadir"`
	DaysSakit    int    `json:"sakit"`
	DaysIzin     int    `json:"izin"`
	DaysAlpha    int    `json:"alfa"`
	LateJPCount  int    `json:"terlambat_jp"`
	BolosJPCount int    `json:"bolos_jp"`
	DispenJP     int    `json:"dispensasi_jp"`
	TotalDays    int    `json:"total_days"`
	TotalJP      int    `json:"total_jp"`
}

type WalasRecapResponse struct {
	ClassName    string                      `json:"class_name"`
	AcademicYear string                      `json:"academic_year"`
	Semester     string                      `json:"semester"`
	Suggestions  []WalasAttendanceSuggestion `json:"suggestions"`
}

type StudentRaporAttendance struct {
	ID           string    `json:"id"`
	ClassName    string    `json:"class_name"`
	AcademicYear string    `json:"academic_year"`
	Semester     string    `json:"semester"`
	StudentID    string    `json:"student_id"`
	NISN         string    `json:"nisn"`
	StudentName  string    `json:"student_name"`
	Hadir        int       `json:"hadir"`
	Sakit        int       `json:"sakit"`
	Izin         int       `json:"izin"`
	Alfa         int       `json:"alfa"`
	CreatedAt    time.Time `json:"created_at"`
	UpdatedAt    time.Time `json:"updated_at"`
}

type Repository interface {
	ListSchedules(ctx context.Context, f ScheduleFilter) ([]LessonSchedule, error)
	GetScheduleByID(ctx context.Context, id string) (*LessonSchedule, error)
	UpsertSchedule(ctx context.Context, s *LessonSchedule) error
	DeleteSchedule(ctx context.Context, id string) error
	ListTeachers(ctx context.Context) ([]TeacherRef, error)

	ListDutySchedules(ctx context.Context, academicYear, semester string, dayOfWeek int) ([]DutyTeacherSchedule, error)
	IsTeacherOnDuty(ctx context.Context, academicYear, semester string, dayOfWeek int, teacherID string) (bool, error)
	UpsertDutySchedule(ctx context.Context, d *DutyTeacherSchedule) error
	DeleteDutySchedule(ctx context.Context, id string) error

	FindExistingJournal(ctx context.Context, scheduleID, sessionDate, className, subjectCode string, periodNumber int) (*LessonJournal, error)
	CreateJournalWithAttendances(ctx context.Context, journal *LessonJournal, attendances []LessonAttendance) error
	ListClassStudents(ctx context.Context, className string) ([]StudentAccountRef, error)
	GetJournalByID(ctx context.Context, id string) (*LessonJournal, error)
	GetJournalAttendances(ctx context.Context, journalID string) ([]LessonAttendance, error)
	ListJournals(ctx context.Context, f JournalFilter) ([]LessonJournal, error)
	UpdateJournalAndAttendances(ctx context.Context, journalID, topicSummary, cpTpRef string, teachingDocID, meetingID *string, meetingNumber int, deliveryStatus string, items []LessonAttendance) error
	UpdateJournalExtra(ctx context.Context, journalID string, extra JournalExtraUpdate) error
	CloseJournal(ctx context.Context, journalID, actorID string) error

	ListClassMeetingProgress(ctx context.Context, className, subjectCode string) ([]MeetingProgressRow, error)
	ListCpTpOptions(ctx context.Context, subjectCode, className, academicYear, semester, teacherID string) ([]TeachingDocCpTpOption, error)
	GetStudentLearningLog(ctx context.Context, studentID, nisn, className, academicYear, semester, sessionDate, dateFrom, dateTo string, limit int) (*StudentLearningLogResponse, error)

	ResolveStudentByScanToken(ctx context.Context, token string) (*StudentAccountRef, error)
	UpsertSingleAttendance(ctx context.Context, att *LessonAttendance) error

	GetAttendanceRecapSources(ctx context.Context, className, academicYear, semester string) ([]AttendanceRecapSource, error)
	SyncWalasAttendancesToRapor(ctx context.Context, rows []*StudentRaporAttendance) error
}

type UseCase interface {
	ListSchedules(ctx context.Context, f ScheduleFilter) ([]LessonSchedule, error)
	SaveSchedule(ctx context.Context, req SaveScheduleRequest) (*LessonSchedule, error)
	DeleteSchedule(ctx context.Context, id string) error
	ImportSchedules(ctx context.Context, req BulkScheduleImportRequest) (*BulkScheduleImportResponse, error)

	ListDutySchedules(ctx context.Context, academicYear, semester string, dayOfWeek int) ([]DutyTeacherSchedule, error)
	GetTodayDutyStatus(ctx context.Context, sessionDate, academicYear, semester, teacherID string) (*TodayDutyStatus, error)
	SaveDutySchedule(ctx context.Context, req SaveDutyScheduleRequest) (*DutyTeacherSchedule, error)
	DeleteDutySchedule(ctx context.Context, id string) error

	ListJournals(ctx context.Context, f JournalFilter) ([]LessonJournal, error)
	OpenJournal(ctx context.Context, actorID, actorName, actorRole string, req OpenJournalRequest) (*JournalDetailResponse, error)
	GetJournalDetail(ctx context.Context, journalID string) (*JournalDetailResponse, error)
	UpdateJournalAttendances(ctx context.Context, actorID, actorRole, journalID string, req UpdateJournalAttendancesRequest) (*JournalDetailResponse, error)
	ScanStudentQR(ctx context.Context, actorID, actorRole, journalID, token string) (*JournalDetailResponse, error)
	CloseJournal(ctx context.Context, actorID, actorRole, journalID string) (*JournalDetailResponse, error)

	ListCpTpOptions(ctx context.Context, subjectCode, className, academicYear, semester, teacherID string) ([]TeachingDocCpTpOption, error)
	GetSuggestedMeetings(ctx context.Context, className, subjectCode, subjectName, academicYear, semester, teacherID string) (*SuggestedMeetingsResponse, error)
	GetStudentLearningLog(ctx context.Context, studentID, nisn, className, academicYear, semester, sessionDate, dateFrom, dateTo string, limit int) (*StudentLearningLogResponse, error)

	GetWalasRecap(ctx context.Context, className, academicYear, semester string) (*WalasRecapResponse, error)
	SyncWalasRecap(ctx context.Context, className, academicYear, semester string) (*WalasRecapResponse, error)
}

func NormalizePeriodRange(start, end int) (int, int) {
	if start <= 0 {
		start = 1
	}
	if start > 12 {
		start = 12
	}
	if end < start {
		end = start
	}
	if end > 12 {
		end = 12
	}
	return start, end
}

func FormatPeriodLabel(start, end int) string {
	if start <= 0 {
		return "-"
	}
	if end > start {
		return fmt.Sprintf("JP %d–%d", start, end)
	}
	return fmt.Sprintf("JP %d", start)
}

func validateSingleTeachingPhotoDataURL(raw string) (string, error) {
	s := strings.TrimSpace(raw)
	if s == "" {
		return "", nil
	}
	validPrefix := strings.HasPrefix(s, "data:image/jpeg;base64,") ||
		strings.HasPrefix(s, "data:image/png;base64,") ||
		strings.HasPrefix(s, "data:image/webp;base64,")
	if !validPrefix {
		return "", errors.New("format foto bukti mengajar tidak valid (gunakan JPEG, PNG, atau WebP)")
	}
	if len(s) > 950000 {
		return "", errors.New("ukuran foto bukti mengajar terlalu besar (maksimal ~950KB)")
	}
	return s, nil
}

func ValidateTeachingPhotoDataURL(raw string) (string, error) {
	s := strings.TrimSpace(raw)
	if s == "" {
		return "", nil
	}
	if strings.HasPrefix(s, "[") {
		var items []TeachingPhotoItem
		if err := json.Unmarshal([]byte(s), &items); err != nil {
			var strItems []string
			if strErr := json.Unmarshal([]byte(s), &strItems); strErr != nil {
				return "", errors.New("format daftar foto bukti mengajar tidak valid")
			}
			for _, v := range strItems {
				items = append(items, TeachingPhotoItem{Data: v})
			}
		} else {
			hasData := false
			for _, it := range items {
				if strings.TrimSpace(it.Data) != "" {
					hasData = true
					break
				}
			}
			if !hasData && len(items) > 0 {
				var strItems []string
				if strErr := json.Unmarshal([]byte(s), &strItems); strErr == nil {
					items = items[:0]
					for _, v := range strItems {
						items = append(items, TeachingPhotoItem{Data: v})
					}
				}
			}
		}

		cleaned := make([]TeachingPhotoItem, 0, len(items))
		for _, it := range items {
			d, err := validateSingleTeachingPhotoDataURL(it.Data)
			if err != nil {
				return "", err
			}
			if d == "" {
				continue
			}
			cleaned = append(cleaned, TeachingPhotoItem{
				Data:    d,
				TakenAt: strings.TrimSpace(it.TakenAt),
			})
		}
		if len(cleaned) == 0 {
			return "", nil
		}
		if len(cleaned) > MaxTeachingPhotos {
			return "", fmt.Errorf("maksimal %d foto bukti mengajar per sesi pertemuan", MaxTeachingPhotos)
		}
		encoded, err := json.Marshal(cleaned)
		if err != nil {
			return "", errors.New("gagal memproses daftar foto bukti mengajar")
		}
		if len(encoded) > 2800000 {
			return "", errors.New("total ukuran foto bukti mengajar terlalu besar")
		}
		return string(encoded), nil
	}
	return validateSingleTeachingPhotoDataURL(s)
}

func CountTeachingPhotos(raw string) int {
	s := strings.TrimSpace(raw)
	if s == "" {
		return 0
	}
	if strings.HasPrefix(s, "[") {
		var items []TeachingPhotoItem
		if err := json.Unmarshal([]byte(s), &items); err == nil {
			cnt := 0
			for _, it := range items {
				if strings.TrimSpace(it.Data) != "" {
					cnt++
				}
			}
			if cnt > 0 {
				return cnt
			}
		}
		var strItems []string
		if err := json.Unmarshal([]byte(s), &strItems); err == nil {
			cnt := 0
			for _, v := range strItems {
				if strings.TrimSpace(v) != "" {
					cnt++
				}
			}
			return cnt
		}
		return 0
	}
	return 1
}

func NormalizeAttendanceStatus(raw string) (string, error) {
	s := strings.ToUpper(strings.TrimSpace(raw))
	switch s {
	case StatusHadir, StatusSakit, StatusIzin, StatusAlpha, StatusTerlambat, StatusBolos, StatusDispensasi:
		return s, nil
	case "ALFA":
		return StatusAlpha, nil
	default:
		return "", fmt.Errorf("status presensi '%s' tidak valid (gunakan HADIR, SAKIT, IZIN, ALPHA, TERLAMBAT, BOLOS, atau DISPENSASI)", raw)
	}
}

func NormalizeDeliveryStatus(raw string) (string, error) {
	s := strings.ToUpper(strings.TrimSpace(raw))
	switch s {
	case "":
		return "", nil
	case DeliveryStatusSelesai, DeliveryStatusSebagian, DeliveryStatusBelum:
		return s, nil
	default:
		return "", fmt.Errorf("status keterlaksanaan materi '%s' tidak valid (gunakan SELESAI, SEBAGIAN, atau BELUM)", raw)
	}
}

func DayNameFromNumber(day int) string {
	switch day {
	case 1:
		return "Senin"
	case 2:
		return "Selasa"
	case 3:
		return "Rabu"
	case 4:
		return "Kamis"
	case 5:
		return "Jumat"
	case 6:
		return "Sabtu"
	case 7:
		return "Minggu"
	default:
		return "Hari Sekolah"
	}
}

// ParseDayOfWeek menerima angka 1..6 atau nama hari bahasa Indonesia/Inggris (Senin..Sabtu).
func ParseDayOfWeek(raw string) int {
	s := strings.ToUpper(strings.TrimSpace(raw))
	switch s {
	case "1", "SENIN", "MONDAY", "MON":
		return 1
	case "2", "SELASA", "TUESDAY", "TUE":
		return 2
	case "3", "RABU", "WEDNESDAY", "WED":
		return 3
	case "4", "KAMIS", "THURSDAY", "THU":
		return 4
	case "5", "JUMAT", "JUM'AT", "FRIDAY", "FRI":
		return 5
	case "6", "SABTU", "SATURDAY", "SAT":
		return 6
	default:
		return 0
	}
}

// ExtractGradeLevel mengubah nama rombel seperti "VII-A", "Kelas 8B", atau "9-C" menjadi tingkat kelas ("7", "8", "9").
func ExtractGradeLevel(className string) string {
	s := strings.ToUpper(strings.TrimSpace(className))
	s = strings.TrimSpace(strings.TrimPrefix(s, "KELAS"))
	switch {
	case strings.HasPrefix(s, "VII") || strings.HasPrefix(s, "7"):
		if !strings.HasPrefix(s, "VIII") {
			return "7"
		}
		return "8"
	case strings.HasPrefix(s, "VIII") || strings.HasPrefix(s, "8"):
		return "8"
	case strings.HasPrefix(s, "IX") || strings.HasPrefix(s, "9"):
		return "9"
	default:
		return ""
	}
}

func DayOfWeekFromDate(dateStr string) int {
	if strings.TrimSpace(dateStr) != "" {
		if t, err := time.Parse("2006-01-02", strings.TrimSpace(dateStr)); err == nil {
			wd := int(t.Weekday())
			if wd == 0 {
				return 7
			}
			return wd
		}
	}
	wd := int(time.Now().Weekday())
	if wd == 0 {
		return 7
	}
	return wd
}

func IsAdminAccessRole(role string) bool {
	switch strings.ToUpper(strings.TrimSpace(role)) {
	case "ADMIN":
		return true
	default:
		return false
	}
}

// ValidateJournalAccess memverifikasi apakah guru/pengguna berhak membuka atau mengubah jurnal pertemuan:
// - Admin e-Rapor / Super Admin selalu diizinkan.
// - Guru mapel yang terjadwal di jam pelajaran tersebut selalu diizinkan.
// - Guru lain hanya diizinkan bila sedang bertugas sebagai Guru Piket hari itu ATAU membuka sebagai guru pengganti dengan alasan tertulis.
func ValidateJournalAccess(
	actorID, actorRole, scheduledTeacherID string,
	isDutyToday, isSubstitute bool,
	substituteReason string,
) (bool, error) {
	if IsAdminAccessRole(actorRole) {
		isOther := strings.TrimSpace(scheduledTeacherID) != "" &&
			!strings.EqualFold(strings.TrimSpace(actorID), strings.TrimSpace(scheduledTeacherID))
		return isSubstitute || isOther, nil
	}

	if strings.TrimSpace(scheduledTeacherID) == "" ||
		strings.EqualFold(strings.TrimSpace(actorID), strings.TrimSpace(scheduledTeacherID)) {
		return isSubstitute, nil
	}

	if isDutyToday {
		return true, nil
	}

	if isSubstitute && strings.TrimSpace(substituteReason) != "" {
		return true, nil
	}

	return false, errors.New("akses ditolak: hanya guru terjadwal, guru piket aktif hari ini, atau guru pengganti dengan alasan tertulis yang dapat membuka pertemuan ini")
}

func statusSeverity(status string) int {
	switch status {
	case StatusAlpha:
		return 7
	case StatusBolos:
		return 6
	case StatusSakit:
		return 5
	case StatusIzin:
		return 4
	case StatusTerlambat:
		return 3
	case StatusDispensasi:
		return 2
	case StatusHadir:
		return 1
	default:
		return 0
	}
}

// AggregateWalasDailySIA menggabungkan catatan presensi per jam pelajaran (JP) menjadi rekap harian S/I/A
// untuk buku Wali Kelas agar 1 siswa yang Alpha di 3 JP pada hari yang sama tetap terhitung 1 hari Alfa.
func AggregateWalasDailySIA(rows []AttendanceRecapSource) []WalasAttendanceSuggestion {
	type studentAgg struct {
		StudentID string
		NISN      string
		Name      string
		Daily     map[string]string
		LateJP    int
		BolosJP   int
		DispenJP  int
		TotalJP   int
	}

	byStudent := make(map[string]*studentAgg)

	for _, r := range rows {
		sid := strings.TrimSpace(r.StudentSsoID)
		if sid == "" {
			continue
		}
		agg, ok := byStudent[sid]
		if !ok {
			agg = &studentAgg{
				StudentID: sid,
				NISN:      strings.TrimSpace(r.StudentNISN),
				Name:      strings.TrimSpace(r.StudentName),
				Daily:     make(map[string]string),
			}
			byStudent[sid] = agg
		}
		if agg.NISN == "" && r.StudentNISN != "" {
			agg.NISN = r.StudentNISN
		}
		if agg.Name == "" && r.StudentName != "" {
			agg.Name = r.StudentName
		}

		st := strings.ToUpper(strings.TrimSpace(r.Status))
		if st == "" {
			st = StatusHadir
		}
		agg.TotalJP++
		switch st {
		case StatusTerlambat:
			agg.LateJP++
		case StatusBolos:
			agg.BolosJP++
		case StatusDispensasi:
			agg.DispenJP++
		}

		dayKey := strings.TrimSpace(r.SessionDate)
		if dayKey == "" {
			dayKey = "UNKNOWN"
		}
		prev, exists := agg.Daily[dayKey]
		if !exists || statusSeverity(st) > statusSeverity(prev) {
			agg.Daily[dayKey] = st
		}
	}

	result := make([]WalasAttendanceSuggestion, 0, len(byStudent))
	for _, agg := range byStudent {
		item := WalasAttendanceSuggestion{
			StudentID:    agg.StudentID,
			NISN:         agg.NISN,
			StudentName:  agg.Name,
			LateJPCount:  agg.LateJP,
			BolosJPCount: agg.BolosJP,
			DispenJP:     agg.DispenJP,
			TotalDays:    len(agg.Daily),
			TotalJP:      agg.TotalJP,
		}
		for _, dailyStatus := range agg.Daily {
			switch dailyStatus {
			case StatusAlpha, StatusBolos:
				item.DaysAlpha++
			case StatusSakit:
				item.DaysSakit++
			case StatusIzin:
				item.DaysIzin++
			default:
				item.DaysPresent++
			}
		}
		result = append(result, item)
	}

	sort.Slice(result, func(i, j int) bool {
		return strings.ToLower(result[i].StudentName) < strings.ToLower(result[j].StudentName)
	})

	return result
}
