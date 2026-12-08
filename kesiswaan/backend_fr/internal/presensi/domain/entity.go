package domain

import (
	"context"
	"errors"
	"fmt"
	"sort"
	"strings"
	"time"
)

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
	AcademicYear          string    `json:"academic_year" gorm:"column:academic_year"`
	Semester              string    `json:"semester" gorm:"column:semester"`
	SessionDate           string    `json:"session_date" gorm:"column:session_date"`
	DayOfWeek             int       `json:"day_of_week" gorm:"column:day_of_week"`
	PeriodNumber          int       `json:"period_number" gorm:"column:period_number"`
	StartTime             string    `json:"start_time" gorm:"column:start_time"`
	EndTime               string    `json:"end_time" gorm:"column:end_time"`
	ClassName             string    `json:"class_name" gorm:"column:class_name"`
	SubjectCode           string    `json:"subject_code" gorm:"column:subject_code"`
	SubjectName           string    `json:"subject_name" gorm:"column:subject_name"`
	ScheduledTeacherID    string    `json:"scheduled_teacher_id" gorm:"column:scheduled_teacher_id"`
	ScheduledTeacherName  string    `json:"scheduled_teacher_name" gorm:"column:scheduled_teacher_name"`
	RecordedByTeacherID   string    `json:"recorded_by_teacher_id" gorm:"column:recorded_by_teacher_id"`
	RecordedByTeacherName string    `json:"recorded_by_teacher_name" gorm:"column:recorded_by_teacher_name"`
	IsSubstitute          bool      `json:"is_substitute" gorm:"column:is_substitute"`
	SubstituteReason      string    `json:"substitute_reason" gorm:"column:substitute_reason"`
	TopicSummary          string    `json:"topic_summary" gorm:"column:topic_summary"`
	CpTpRef               string    `json:"cp_tp_ref" gorm:"column:cp_tp_ref"`
	Status                string    `json:"status" gorm:"column:status"`
	CreatedAt             time.Time `json:"created_at" gorm:"column:created_at"`
	UpdatedAt             time.Time `json:"updated_at" gorm:"column:updated_at"`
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
	ClassName    string
	SubjectCode  string
	TeacherID    string
	AcademicYear string
	Semester     string
}

type OpenJournalRequest struct {
	ScheduleID       string  `json:"schedule_id"`
	TeachingDocID    *string `json:"teaching_doc_id,omitempty"`
	AcademicYear     string  `json:"academic_year"`
	Semester         string  `json:"semester"`
	SessionDate      string  `json:"session_date"`
	DayOfWeek        int     `json:"day_of_week"`
	PeriodNumber     int     `json:"period_number"`
	StartTime        string  `json:"start_time"`
	EndTime          string  `json:"end_time"`
	ClassName        string  `json:"class_name"`
	SubjectCode      string  `json:"subject_code"`
	SubjectName      string  `json:"subject_name"`
	TopicSummary     string  `json:"topic_summary"`
	CpTpRef          string  `json:"cp_tp_ref"`
	IsSubstitute     bool    `json:"is_substitute"`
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
	TopicSummary string                   `json:"topic_summary"`
	CpTpRef      string                   `json:"cp_tp_ref"`
	Attendances  []JournalAttendanceInput `json:"attendances"`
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
	UpdateJournalAndAttendances(ctx context.Context, journalID, topicSummary, cpTpRef string, items []LessonAttendance) error
	CloseJournal(ctx context.Context, journalID, actorID string) error

	ResolveStudentByScanToken(ctx context.Context, token string) (*StudentAccountRef, error)
	UpsertSingleAttendance(ctx context.Context, att *LessonAttendance) error

	GetAttendanceRecapSources(ctx context.Context, className, academicYear, semester string) ([]AttendanceRecapSource, error)
	SyncWalasAttendancesToRapor(ctx context.Context, rows []*StudentRaporAttendance) error
}

type UseCase interface {
	ListSchedules(ctx context.Context, f ScheduleFilter) ([]LessonSchedule, error)
	SaveSchedule(ctx context.Context, req SaveScheduleRequest) (*LessonSchedule, error)
	DeleteSchedule(ctx context.Context, id string) error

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

	GetWalasRecap(ctx context.Context, className, academicYear, semester string) (*WalasRecapResponse, error)
	SyncWalasRecap(ctx context.Context, className, academicYear, semester string) (*WalasRecapResponse, error)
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
