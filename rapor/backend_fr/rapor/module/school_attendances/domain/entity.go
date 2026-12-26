package domain

import (
	"database/sql/driver"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"
)

// Status Presensi Siswa
const (
	StatusPending   = "PENDING"
	StatusHadir     = "HADIR"
	StatusTerlambat = "TERLAMBAT"
	StatusSakit     = "SAKIT"
	StatusIzin      = "IZIN"
	StatusAlpha     = "ALPHA"
)

// Status Sesi Kelas
const (
	SessionStatusUpcoming = "UPCOMING"
	SessionStatusOpen     = "OPEN"
	SessionStatusClosed   = "CLOSED"
)

// Metode Presensi
const (
	MethodQRCode = "QR_CODE"
	MethodManual = "MANUAL"
)

// ClassSession merepresentasikan sesi pertemuan belajar di kelas
type ClassSession struct {
	ID            string     `json:"id" gorm:"primaryKey;type:varchar(36)"`
	ClassID       string     `json:"class_id" gorm:"type:varchar(36);not null"`
	ClassName     string     `json:"class_name" gorm:"->"`
	TeacherID     *string    `json:"teacher_id" gorm:"type:varchar(36)"`
	TeacherName   string     `json:"teacher_name" gorm:"->"`
	SessionNumber int        `json:"session_number" gorm:"not null"`
	Topic         string     `json:"topic" gorm:"type:varchar(200);not null"`
	Date          string     `json:"date" gorm:"type:date;not null"`
	StartTime     string     `json:"start_time" gorm:"type:varchar(10)"`
	EndTime       string     `json:"end_time" gorm:"type:varchar(10)"`
	Status        string     `json:"status" gorm:"type:varchar(20);not null;default:'UPCOMING'"`
	SessionToken  string     `json:"session_token" gorm:"type:varchar(100)"`
	OpenedAt      *time.Time `json:"opened_at"`
	LateCutoffAt  *time.Time `json:"late_cutoff_at"`
	ClosedAt      *time.Time `json:"closed_at"`
	TotalStudents int        `json:"total_students" gorm:"default:0"`
	TotalPresent  int        `json:"total_present" gorm:"default:0"`
	TotalLate     int        `json:"total_late" gorm:"default:0"`
	TotalAlpha    int        `json:"total_alpha" gorm:"default:0"`
	CreatedAt     time.Time  `json:"created_at"`
	UpdatedAt     time.Time  `json:"updated_at"`
}

func (ClassSession) TableName() string {
	return "class_sessions"
}

// Attendance merepresentasikan catatan kehadiran per siswa di sesi tertentu
type Attendance struct {
	ID              string     `json:"id" gorm:"primaryKey;type:varchar(36)"`
	SessionID       string     `json:"session_id" gorm:"type:varchar(36);not null"`
	StudentID       string     `json:"student_id" gorm:"type:varchar(36);not null"`
	StudentName     string     `json:"student_name" gorm:"->"`
	NISN            string     `json:"nisn" gorm:"->"`
	ClassName       string     `json:"class_name" gorm:"->"`
	Timestamp       *time.Time `json:"timestamp"`
	Status          string     `json:"status" gorm:"type:varchar(20);not null;default:'PENDING'"`
	Method          string     `json:"method" gorm:"type:varchar(30);default:'QR_CODE'"`
	ConfidenceScore float64    `json:"confidence_score" gorm:"default:0.0"`
	SnapshotURL     string     `json:"snapshot_url"`
	IsManualEdit    bool       `json:"is_manual_edit" gorm:"default:false"`
	EditedBy        *string    `json:"edited_by" gorm:"type:varchar(36)"`
	Notes           string     `json:"notes"`
	CreatedAt       time.Time  `json:"created_at"`
	UpdatedAt       time.Time  `json:"updated_at"`
}

func (Attendance) TableName() string {
	return "attendances"
}

// StudentProfile representasi siswa untuk pencocokan QR & validasi kelas
type StudentProfile struct {
	ID          string `json:"id"`
	Username    string `json:"username"`
	FullName    string `json:"full_name"`
	NISN        string `json:"nisn"`
	ClassName   string `json:"class_name"`
	QRCodeToken string `json:"qr_code_token"`
	IsActive    bool   `json:"is_active"`
}

// DTOs
type OpenSessionRequest struct {
	ClassID       string `json:"class_id"`
	Topic         string `json:"topic"`
	SessionNumber int    `json:"session_number"`
}

type ScanQRRequest struct {
	SessionID   string `json:"session_id"`
	QRCodeToken string `json:"qr_code_token"`
}

type ManualOverrideRequest struct {
	Status string `json:"status"` // HADIR, TERLAMBAT, SAKIT, IZIN, ALPHA
	Notes  string `json:"notes"`
}

type SessionSummary struct {
	TotalStudents int `json:"total_students"`
	TotalHadir    int `json:"total_hadir"`
	TotalLate     int `json:"total_late"`
	TotalSakit    int `json:"total_sakit"`
	TotalIzin     int `json:"total_izin"`
	TotalAlpha    int `json:"total_alpha"`
	TotalPending  int `json:"total_pending"`
}

type SessionDetailResponse struct {
	Session     *ClassSession  `json:"session"`
	Summary     SessionSummary `json:"summary"`
	Attendances []*Attendance  `json:"attendances"`
}

type ScanResultResponse struct {
	StudentID string `json:"student_id"`
	FullName  string `json:"full_name"`
	NISN      string `json:"nisn"`
	ClassName string `json:"class_name"`
	ScanTime  string `json:"scan_time"`
	Status    string `json:"status"`
	IsLate    bool   `json:"is_late"`
	Message   string `json:"message"`
}

// GradeJPMap menyimpan alokasi JP per minggu khusus tiap tingkat SMP ("7", "8", "9").
// Jika tingkat tidak diisi atau <= 0, sistem memakai nilai default Course.SKS.
type GradeJPMap map[string]int

func (m GradeJPMap) Value() (driver.Value, error) {
	if len(m) == 0 {
		return "{}", nil
	}
	b, err := json.Marshal(m)
	if err != nil {
		return nil, err
	}
	return string(b), nil
}

func (m *GradeJPMap) Scan(src interface{}) error {
	if src == nil {
		*m = GradeJPMap{}
		return nil
	}
	var raw []byte
	switch v := src.(type) {
	case []byte:
		raw = v
	case string:
		raw = []byte(v)
	default:
		return fmt.Errorf("tipe data jp_per_grade tidak didukung: %T", src)
	}
	if len(strings.TrimSpace(string(raw))) == 0 {
		*m = GradeJPMap{}
		return nil
	}
	var out map[string]int
	if err := json.Unmarshal(raw, &out); err != nil {
		return err
	}
	if out == nil {
		out = map[string]int{}
	}
	*m = GradeJPMap(out)
	return nil
}

// NormalizeGradeKey menormalkan label tingkat/rombel menjadi "7", "8", atau "9".
func NormalizeGradeKey(grade string) string {
	up := strings.ToUpper(strings.TrimSpace(grade))
	up = strings.TrimSpace(strings.TrimPrefix(up, "KELAS"))
	switch {
	case strings.HasPrefix(up, "IX") || strings.HasPrefix(up, "9"):
		return "9"
	case strings.HasPrefix(up, "VIII") || strings.HasPrefix(up, "8"):
		return "8"
	case strings.HasPrefix(up, "VII") || strings.HasPrefix(up, "7"):
		return "7"
	default:
		return ""
	}
}

// SanitizeGradeJPMap memvalidasi JP per tingkat agar hanya berisi kunci "7"/"8"/"9" dan rentang 1..20.
func SanitizeGradeJPMap(in GradeJPMap) (GradeJPMap, error) {
	if len(in) == 0 {
		return GradeJPMap{}, nil
	}
	out := make(GradeJPMap)
	for rawKey, val := range in {
		if val <= 0 {
			continue
		}
		key := NormalizeGradeKey(rawKey)
		if key == "" {
			return nil, fmt.Errorf("tingkat '%s' pada JP per tingkat tidak valid (gunakan 7, 8, atau 9)", rawKey)
		}
		if val > 20 {
			return nil, errors.New("alokasi JP per tingkat maksimal 20 JP per minggu")
		}
		out[key] = val
	}
	return out, nil
}

// Course merepresentasikan data master mata pelajaran (Mapel)
type Course struct {
	ID          string     `json:"id" gorm:"primaryKey;type:varchar(36)"`
	Code        string     `json:"code" gorm:"type:varchar(30);not null;unique"`
	Name        string     `json:"name" gorm:"type:varchar(150);not null"`
	SKS         int        `json:"sks" gorm:"default:3"`
	JPPerGrade  GradeJPMap `json:"jp_per_grade,omitempty" gorm:"column:jp_per_grade;type:jsonb;default:'{}'"`
	Description string     `json:"description" gorm:"type:text"`
}

func (Course) TableName() string {
	return "courses"
}

// ResolveJPForGrade mengembalikan JP per minggu untuk tingkat tertentu, atau SKS default bila belum diatur.
func (c *Course) ResolveJPForGrade(grade string) int {
	if c == nil {
		return 0
	}
	if key := NormalizeGradeKey(grade); key != "" && len(c.JPPerGrade) > 0 {
		if v := c.JPPerGrade[key]; v > 0 {
			return v
		}
	}
	return c.SKS
}

type Class struct {
	ID                string `json:"id" gorm:"primaryKey;type:varchar(36)"`
	CourseID          string `json:"course_id"`
	CourseCode        string `json:"course_code"`
	CourseName        string `json:"course_name"`
	ClassCode         string `json:"class_code"`
	TeacherID         string `json:"teacher_id"`
	TeacherName       string `json:"teacher_name"`
	AcademicYear      string `json:"academic_year"`
	Room              string `json:"room"`
	ScheduleDay       string `json:"schedule_day"`
	ScheduleTime      string `json:"schedule_time"`
	ScheduleStartTime string `json:"schedule_start_time"`
	ScheduleEndTime   string `json:"schedule_end_time"`
}

func (Class) TableName() string {
	return "classes"
}

// Teacher merepresentasikan data guru pengajar, mapel yang diampu, dan penetapan wali kelas
type Teacher struct {
	ID          string   `json:"id"`
	Username    string   `json:"username"`
	FullName    string   `json:"full_name"`
	NimNip      string   `json:"nim_nip"`
	Email       string   `json:"email"`
	Phone       string   `json:"phone"`
	ClassName   string   `json:"class_name"` // Penetapan Wali Kelas (cth: "7A" atau "Kelas 7A")
	CourseIDs   []string `json:"course_ids"`
	CourseNames []string `json:"course_names"`
	ClassCodes  []string `json:"class_codes"`
}

// Student merepresentasikan data siswa aktif di sekolah
type Student struct {
	ID        string `json:"id"`
	FullName  string `json:"full_name"`
	NISN      string `json:"nisn"`
	ClassName string `json:"class_name"`
	Phone     string `json:"phone"`
	Email     string `json:"email"`
	IsActive  bool   `json:"is_active"`
}


