package domain

import (
	"context"
	"fmt"
	"sort"
	"strings"
	"time"
)

const (
	StatusQueued  = "QUEUED"
	StatusSent    = "SENT"
	StatusFailed  = "FAILED"
	StatusNoPhone = "NO_PHONE"
)

type ParentWASchedule struct {
	DayOfWeek     int       `json:"day_of_week" gorm:"column:day_of_week;primaryKey"`
	DayName       string    `json:"day_name" gorm:"-"`
	DismissalTime string    `json:"dismissal_time" gorm:"column:dismissal_time"`
	IsEnabled     bool      `json:"is_enabled" gorm:"column:is_enabled"`
	UpdatedBy     string    `json:"updated_by" gorm:"column:updated_by"`
	UpdatedAt     time.Time `json:"updated_at" gorm:"column:updated_at"`
}

func (ParentWASchedule) TableName() string { return "presensi.parent_wa_schedules" }

type ParentWALog struct {
	ID              string     `json:"id" gorm:"column:id;primaryKey"`
	StudentSsoID    string     `json:"student_sso_id" gorm:"column:student_sso_id"`
	StudentNISN     string     `json:"student_nisn" gorm:"column:student_nisn"`
	StudentName     string     `json:"student_name" gorm:"column:student_name"`
	ClassName       string     `json:"class_name" gorm:"column:class_name"`
	ReportDate      string     `json:"report_date" gorm:"column:report_date"`
	ParentName      string     `json:"parent_name" gorm:"column:parent_name"`
	ParentPhone     string     `json:"parent_phone" gorm:"column:parent_phone"`
	SummaryPayload  string     `json:"summary_payload" gorm:"column:summary_payload;type:jsonb"`
	MessageText     string     `json:"message_text" gorm:"column:message_text"`
	HasAbsenceAlert bool       `json:"has_absence_alert" gorm:"column:has_absence_alert"`
	Status          string     `json:"status" gorm:"column:status"`
	ErrorMessage    string     `json:"error_message" gorm:"column:error_message"`
	Provider        string     `json:"provider" gorm:"column:provider"`
	RetryCount      int        `json:"retry_count" gorm:"column:retry_count"`
	SentAt          *time.Time `json:"sent_at,omitempty" gorm:"column:sent_at"`
	CreatedAt       time.Time  `json:"created_at" gorm:"column:created_at"`
	UpdatedAt       time.Time  `json:"updated_at" gorm:"column:updated_at"`
}

func (ParentWALog) TableName() string { return "presensi.parent_wa_logs" }

type PeriodAttendanceEntry struct {
	PeriodNumber int    `json:"period_number"`
	StartTime    string `json:"start_time"`
	EndTime      string `json:"end_time"`
	SubjectCode  string `json:"subject_code"`
	SubjectName  string `json:"subject_name"`
	Status       string `json:"status"`
	ReasonNote   string `json:"reason_note"`
	TeacherName  string `json:"teacher_name"`
}

type DailyAttendanceRow struct {
	StudentSsoID string
	StudentNISN  string
	StudentName  string
	ClassName    string
	ReportDate   string
	ParentName   string
	ParentPhone  string
	PeriodNumber int
	StartTime    string
	EndTime      string
	SubjectCode  string
	SubjectName  string
	Status       string
	ReasonNote   string
	TeacherName  string
}

type StudentDailyReportPreview struct {
	StudentSsoID    string                  `json:"student_sso_id"`
	StudentNISN     string                  `json:"student_nisn"`
	StudentName     string                  `json:"student_name"`
	ClassName       string                  `json:"class_name"`
	ReportDate      string                  `json:"report_date"`
	ParentName      string                  `json:"parent_name"`
	ParentPhone     string                  `json:"parent_phone"`
	NormalizedPhone string                  `json:"normalized_phone"`
	HasAbsenceAlert bool                    `json:"has_absence_alert"`
	Entries         []PeriodAttendanceEntry `json:"entries"`
	MessageText     string                  `json:"message_text"`
}

type DispatchRequest struct {
	ReportDate string `json:"report_date"`
	ClassName  string `json:"class_name"`
	OnlyAlert  bool   `json:"only_alert"`
}

type DispatchResult struct {
	ReportDate  string `json:"report_date"`
	TotalCount  int    `json:"total_count"`
	QueuedCount int    `json:"queued_count"`
	NoPhone     int    `json:"no_phone_count"`
	SentCount   int    `json:"sent_count"`
	FailedCount int    `json:"failed_count"`
}

type LogFilter struct {
	ReportDate string
	ClassName  string
	Status     string
}

type LogSummary struct {
	Total   int `json:"total"`
	Sent    int `json:"sent"`
	Queued  int `json:"queued"`
	Failed  int `json:"failed"`
	NoPhone int `json:"no_phone"`
}

type LogsResponse struct {
	Logs    []ParentWALog `json:"logs"`
	Summary LogSummary    `json:"summary"`
}

type SaveScheduleItem struct {
	DayOfWeek     int    `json:"day_of_week"`
	DismissalTime string `json:"dismissal_time"`
	IsEnabled     bool   `json:"is_enabled"`
}

type WhatsAppGateway interface {
	Send(ctx context.Context, phone, message string) (provider string, err error)
}

type Repository interface {
	ListSchedules(ctx context.Context) ([]ParentWASchedule, error)
	GetScheduleByDay(ctx context.Context, dayOfWeek int) (*ParentWASchedule, error)
	SaveSchedules(ctx context.Context, items []ParentWASchedule) error
	GetDailyStudentAttendances(ctx context.Context, reportDate, className string) ([]DailyAttendanceRow, error)
	UpsertWALog(ctx context.Context, log *ParentWALog) error
	UpdateWALogStatus(ctx context.Context, id, status, errorMsg, provider string, sentAt *time.Time, incRetry bool) error
	GetWALogByID(ctx context.Context, id string) (*ParentWALog, error)
	ListWALogs(ctx context.Context, f LogFilter) ([]ParentWALog, error)
}

type UseCase interface {
	ListSchedules(ctx context.Context) ([]ParentWASchedule, error)
	SaveSchedules(ctx context.Context, items []SaveScheduleItem, actorID string) ([]ParentWASchedule, error)
	PreviewDailyReports(ctx context.Context, reportDate, className string) ([]StudentDailyReportPreview, error)
	DispatchDailyReports(ctx context.Context, req DispatchRequest) (*DispatchResult, error)
	ListLogs(ctx context.Context, f LogFilter) (*LogsResponse, error)
	RetryLog(ctx context.Context, logID string) (*ParentWALog, error)
	ProcessLogID(ctx context.Context, logID string) error
	GetScheduleByDay(ctx context.Context, dayOfWeek int) (*ParentWASchedule, error)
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
	default:
		return "Minggu"
	}
}

func NormalizeIndonesianPhone(raw string) string {
	var digits strings.Builder
	for _, r := range raw {
		if r >= '0' && r <= '9' {
			digits.WriteRune(r)
		}
	}
	num := digits.String()
	if num == "" {
		return ""
	}
	if strings.HasPrefix(num, "0") {
		num = "62" + num[1:]
	} else if strings.HasPrefix(num, "8") {
		num = "62" + num
	}
	if !strings.HasPrefix(num, "62") || len(num) < 10 || len(num) > 16 {
		return ""
	}
	return num
}

func IsAbsenceAlertStatus(status string) bool {
	switch strings.ToUpper(strings.TrimSpace(status)) {
	case "ALPHA", "ALFA", "BOLOS", "SAKIT", "IZIN", "TERLAMBAT":
		return true
	default:
		return false
	}
}

func FormatDailyParentWAMessage(
	reportDate, studentName, className, parentName string,
	entries []PeriodAttendanceEntry,
) (string, bool) {
	sorted := append([]PeriodAttendanceEntry{}, entries...)
	sort.Slice(sorted, func(i, j int) bool {
		return sorted[i].PeriodNumber < sorted[j].PeriodNumber
	})

	greeting := "Yth. Bapak/Ibu Orang Tua/Wali,"
	if strings.TrimSpace(parentName) != "" {
		greeting = fmt.Sprintf("Yth. Bapak/Ibu %s,", strings.TrimSpace(parentName))
	}

	var b strings.Builder
	b.WriteString("*[SMP NEGERI 1 PRAMBON — LAPORAN KEHADIRAN HARIAN]*\n")
	b.WriteString(greeting + "\n\n")
	b.WriteString(fmt.Sprintf("Berikut ringkasan kehadiran ananda *%s* (Kelas %s) pada tanggal *%s*:\n\n",
		strings.TrimSpace(studentName), strings.TrimSpace(className), strings.TrimSpace(reportDate)))

	hasAlert := false
	for _, e := range sorted {
		subj := strings.TrimSpace(e.SubjectName)
		if subj == "" {
			subj = strings.TrimSpace(e.SubjectCode)
		}
		st := strings.ToUpper(strings.TrimSpace(e.Status))
		if st == "ALFA" {
			st = "ALPHA"
		}
		note := strings.TrimSpace(e.ReasonNote)

		if IsAbsenceAlertStatus(st) {
			hasAlert = true
			if st == "TERLAMBAT" {
				if note != "" {
					b.WriteString(fmt.Sprintf("[!] TERLAMBAT — Jam ke-%d (%s) — Keterangan: %s\n", e.PeriodNumber, subj, note))
				} else {
					b.WriteString(fmt.Sprintf("[!] TERLAMBAT — Jam ke-%d (%s)\n", e.PeriodNumber, subj))
				}
			} else {
				if note != "" {
					b.WriteString(fmt.Sprintf("[!] TIDAK HADIR — Jam ke-%d (%s): %s — Keterangan: %s\n", e.PeriodNumber, subj, st, note))
				} else {
					b.WriteString(fmt.Sprintf("[!] TIDAK HADIR — Jam ke-%d (%s): %s\n", e.PeriodNumber, subj, st))
				}
			}
		} else {
			if st == "" {
				st = "HADIR"
			}
			b.WriteString(fmt.Sprintf("- Jam ke-%d (%s): %s\n", e.PeriodNumber, subj, st))
		}
	}

	b.WriteString("\n")
	if hasAlert {
		b.WriteString("Mohon perhatian Bapak/Ibu terhadap catatan ketidakhadiran/keterlambatan di atas. Terima kasih atas kerja sama dan pendampingan keluarga.")
	} else {
		b.WriteString("Alhamdulillah, ananda mengikuti seluruh jam pelajaran hari ini dengan tertib. Terima kasih.")
	}

	return b.String(), hasAlert
}

func ShouldTriggerDismissalNow(nowWIB time.Time, sched *ParentWASchedule) bool {
	if sched == nil || !sched.IsEnabled {
		return false
	}
	target := strings.TrimSpace(sched.DismissalTime)
	if target == "" {
		return false
	}
	return nowWIB.Format("15:04") == target
}
