package qrsession

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	qrcode "github.com/skip2/go-qrcode"
	"github.com/spenspra/kesiswaan-be/internal/middleware"
	"github.com/spenspra/kesiswaan-be/internal/ssoclient"
	"gorm.io/gorm"
)

const (
	StatusPending   = "PENDING"
	StatusHadir     = "HADIR"
	StatusTerlambat = "TERLAMBAT"
	StatusSakit     = "SAKIT"
	StatusIzin      = "IZIN"
	StatusAlpha     = "ALPHA"

	SessionOpen   = "OPEN"
	SessionClosed = "CLOSED"
)

type QRSession struct {
	ID            string     `json:"id" gorm:"column:id;primaryKey;type:varchar(64)"`
	ClassID       string     `json:"class_id" gorm:"column:class_id;type:varchar(100);not null"`
	ClassName     string     `json:"class_name" gorm:"column:class_name;type:varchar(100);not null;default:''"`
	CourseID      string     `json:"course_id" gorm:"column:course_id;type:varchar(100);not null;default:''"`
	CourseName    string     `json:"course_name" gorm:"column:course_name;type:varchar(200);not null;default:''"`
	TeacherID     string     `json:"teacher_id" gorm:"column:teacher_id;type:varchar(100);not null;default:''"`
	TeacherName   string     `json:"teacher_name" gorm:"column:teacher_name;type:varchar(200);not null;default:''"`
	SessionNumber int        `json:"session_number" gorm:"column:session_number;not null;default:1"`
	Topic         string     `json:"topic" gorm:"column:topic;type:varchar(200);not null;default:''"`
	Date          string     `json:"date" gorm:"column:session_date;type:varchar(20);not null"`
	StartTime     string     `json:"start_time" gorm:"column:start_time;type:varchar(10);not null;default:''"`
	EndTime       string     `json:"end_time" gorm:"column:end_time;type:varchar(10);not null;default:''"`
	Status        string     `json:"status" gorm:"column:status;type:varchar(20);not null;default:'OPEN'"`
	SessionToken  string     `json:"session_token" gorm:"column:session_token;type:varchar(100);not null;default:''"`
	OpenedAt      *time.Time `json:"opened_at" gorm:"column:opened_at"`
	LateCutoffAt  *time.Time `json:"late_cutoff_at" gorm:"column:late_cutoff_at"`
	ClosedAt      *time.Time `json:"closed_at" gorm:"column:closed_at"`
	TotalStudents int        `json:"total_students" gorm:"column:total_students;default:0"`
	TotalPresent  int        `json:"total_present" gorm:"column:total_present;default:0"`
	TotalLate     int        `json:"total_late" gorm:"column:total_late;default:0"`
	TotalAlpha    int        `json:"total_alpha" gorm:"column:total_alpha;default:0"`
	CreatedAt     time.Time  `json:"created_at" gorm:"column:created_at;autoCreateTime"`
	UpdatedAt     time.Time  `json:"updated_at" gorm:"column:updated_at;autoUpdateTime"`
}

func (QRSession) TableName() string {
	return "presensi.qr_sessions"
}

type QRAttendance struct {
	ID           string     `json:"id" gorm:"column:id;primaryKey;type:varchar(64)"`
	SessionID    string     `json:"session_id" gorm:"column:session_id;type:varchar(64);not null"`
	StudentID    string     `json:"student_id" gorm:"column:student_id;type:varchar(100);not null"`
	NISN         string     `json:"nisn" gorm:"column:student_nisn;type:varchar(50);not null;default:''"`
	StudentName  string     `json:"student_name" gorm:"column:student_name;type:varchar(200);not null;default:''"`
	ClassName    string     `json:"class_name" gorm:"column:class_name;type:varchar(100);not null;default:''"`
	Timestamp    *time.Time `json:"timestamp" gorm:"column:timestamp"`
	Status       string     `json:"status" gorm:"column:status;type:varchar(20);not null;default:'PENDING'"`
	Method       string     `json:"method" gorm:"column:method;type:varchar(30);not null;default:'QR_CODE'"`
	IsManualEdit bool       `json:"is_manual_edit" gorm:"column:is_manual_edit;default:false"`
	EditedBy     string     `json:"edited_by" gorm:"column:edited_by;type:varchar(100);not null;default:''"`
	Notes        string     `json:"notes" gorm:"column:notes;type:text;not null;default:''"`
	CreatedAt    time.Time  `json:"created_at" gorm:"column:created_at;autoCreateTime"`
	UpdatedAt    time.Time  `json:"updated_at" gorm:"column:updated_at;autoUpdateTime"`
}

func (QRAttendance) TableName() string {
	return "presensi.qr_attendances"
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
	Session     *QRSession      `json:"session"`
	Summary     SessionSummary  `json:"summary"`
	Attendances []*QRAttendance `json:"attendances"`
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

type OpenSessionRequest struct {
	ClassID       string `json:"class_id"`
	ClassName     string `json:"class_name"`
	Topic         string `json:"topic"`
	SessionNumber int    `json:"session_number"`
}

type ScanQRRequest struct {
	QRCodeToken string `json:"qr_code_token"`
}

type ManualOverrideRequest struct {
	Status string `json:"status"`
	Notes  string `json:"notes"`
}

type Service struct {
	db        *gorm.DB
	ssoClient *ssoclient.Client
}

func NewService(db *gorm.DB, ssoClient *ssoclient.Client) *Service {
	_ = db.Exec(`CREATE SCHEMA IF NOT EXISTS presensi`).Error
	_ = db.AutoMigrate(&QRSession{}, &QRAttendance{})
	_ = db.Exec(`CREATE UNIQUE INDEX IF NOT EXISTS uq_presensi_qr_att ON presensi.qr_attendances (session_id, student_id)`).Error
	return &Service{db: db, ssoClient: ssoClient}
}

func summarizeAttendances(items []*QRAttendance) SessionSummary {
	s := SessionSummary{TotalStudents: len(items)}
	for _, item := range items {
		switch strings.ToUpper(strings.TrimSpace(item.Status)) {
		case StatusHadir:
			s.TotalHadir++
		case StatusTerlambat:
			s.TotalLate++
		case StatusSakit:
			s.TotalSakit++
		case StatusIzin:
			s.TotalIzin++
		case StatusAlpha:
			s.TotalAlpha++
		default:
			s.TotalPending++
		}
	}
	return s
}

func evaluateScanStatus(now time.Time, lateCutoffAt *time.Time) (status string, isLate bool) {
	if lateCutoffAt != nil && now.After(*lateCutoffAt) {
		return StatusTerlambat, true
	}
	return StatusHadir, false
}

func (s *Service) resolveClassMeta(ctx context.Context, authHeader, classID, className string) (string, string, string, string) {
	id := strings.TrimSpace(classID)
	name := strings.TrimSpace(className)
	courseID := ""
	courseName := ""
	if s.ssoClient == nil {
		if name == "" {
			name = id
		}
		return id, name, courseID, courseName
	}
	classes, err := s.ssoClient.ListClasses(ctx, authHeader)
	if err == nil {
		for _, c := range classes {
			if (id != "" && (strings.EqualFold(c.ID, id) || strings.EqualFold(c.ClassCode, id) || strings.EqualFold(c.Name, id))) ||
				(name != "" && (strings.EqualFold(c.ClassCode, name) || strings.EqualFold(c.Name, name))) {
				if id == "" {
					id = c.ID
				}
				if c.ClassCode != "" {
					name = c.ClassCode
				} else if c.Name != "" {
					name = c.Name
				}
				break
			}
		}
	}
	if name == "" {
		name = id
	}
	return id, name, courseID, courseName
}

func (s *Service) syncSessionCounters(ctx context.Context, sessionID string) (*SessionSummary, error) {
	var list []*QRAttendance
	if err := s.db.WithContext(ctx).Where("session_id = ?", sessionID).Find(&list).Error; err != nil {
		return nil, err
	}
	sum := summarizeAttendances(list)
	_ = s.db.WithContext(ctx).Model(&QRSession{}).Where("id = ?", sessionID).Updates(map[string]interface{}{
		"total_students": sum.TotalStudents,
		"total_present":  sum.TotalHadir,
		"total_late":     sum.TotalLate,
		"total_alpha":    sum.TotalAlpha,
		"updated_at":     time.Now(),
	}).Error
	return &sum, nil
}

func (s *Service) OpenSession(ctx context.Context, authHeader, teacherID, teacherName string, req OpenSessionRequest) (*QRSession, error) {
	if strings.TrimSpace(req.ClassID) == "" && strings.TrimSpace(req.ClassName) == "" {
		return nil, errors.New("class_id atau class_name wajib diisi")
	}

	classID, className, courseID, courseName := s.resolveClassMeta(ctx, authHeader, req.ClassID, req.ClassName)

	var existing QRSession
	if err := s.db.WithContext(ctx).
		Where("(class_id = ? OR class_name = ?) AND status = ?", classID, className, SessionOpen).
		First(&existing).Error; err == nil {
		return &existing, nil
	}

	now := time.Now()
	cutoff := now.Add(15 * time.Minute)
	sessionNumber := req.SessionNumber
	if sessionNumber <= 0 {
		sessionNumber = 1
	}
	topic := strings.TrimSpace(req.Topic)
	if topic == "" {
		topic = fmt.Sprintf("Pertemuan Sesi %d", sessionNumber)
	}

	sess := &QRSession{
		ID:            uuid.NewString(),
		ClassID:       classID,
		ClassName:     className,
		CourseID:      courseID,
		CourseName:    courseName,
		TeacherID:     strings.TrimSpace(teacherID),
		TeacherName:   strings.TrimSpace(teacherName),
		SessionNumber: sessionNumber,
		Topic:         topic,
		Date:          now.Format("2006-01-02"),
		StartTime:     now.Format("15:04"),
		Status:        SessionOpen,
		SessionToken:  uuid.NewString(),
		OpenedAt:      &now,
		LateCutoffAt:  &cutoff,
		CreatedAt:     now,
		UpdatedAt:     now,
	}

	if err := s.db.WithContext(ctx).Create(sess).Error; err != nil {
		return nil, err
	}

	if s.ssoClient != nil {
		rosterTarget := className
		if rosterTarget == "" {
			rosterTarget = classID
		}
		if students, err := s.ssoClient.ListStudentsByClass(ctx, authHeader, rosterTarget); err == nil && len(students) > 0 {
			rows := make([]QRAttendance, 0, len(students))
			for _, st := range students {
				rows = append(rows, QRAttendance{
					ID:          uuid.NewString(),
					SessionID:   sess.ID,
					StudentID:   st.ID,
					NISN:        st.NISN,
					StudentName: st.FullName,
					ClassName:   st.ClassName,
					Status:      StatusPending,
					Method:      "QR_CODE",
					CreatedAt:   now,
					UpdatedAt:   now,
				})
			}
			_ = s.db.WithContext(ctx).Create(&rows).Error
			sess.TotalStudents = len(rows)
			_ = s.db.WithContext(ctx).Model(&QRSession{}).Where("id = ?", sess.ID).Update("total_students", sess.TotalStudents).Error
		}
	}

	return sess, nil
}

func (s *Service) CloseSession(ctx context.Context, sessionID string) (*SessionSummary, error) {
	var sess QRSession
	if err := s.db.WithContext(ctx).Where("id = ?", sessionID).First(&sess).Error; err != nil {
		return nil, errors.New("sesi kelas tidak ditemukan")
	}

	now := time.Now()
	if sess.Status != SessionClosed {
		_ = s.db.WithContext(ctx).Model(&QRAttendance{}).
			Where("session_id = ? AND status = ?", sessionID, StatusPending).
			Updates(map[string]interface{}{"status": StatusAlpha, "updated_at": now}).Error
		_ = s.db.WithContext(ctx).Model(&QRSession{}).
			Where("id = ?", sessionID).
			Updates(map[string]interface{}{
				"status":     SessionClosed,
				"closed_at":  &now,
				"end_time":   now.Format("15:04"),
				"updated_at": now,
			}).Error
	}

	return s.syncSessionCounters(ctx, sessionID)
}

func (s *Service) GetSessionDetail(ctx context.Context, sessionID string) (*SessionDetailResponse, error) {
	var sess QRSession
	if err := s.db.WithContext(ctx).Where("id = ?", sessionID).First(&sess).Error; err != nil {
		return nil, errors.New("sesi kelas tidak ditemukan")
	}
	var list []*QRAttendance
	if err := s.db.WithContext(ctx).Where("session_id = ?", sessionID).Order("student_name ASC").Find(&list).Error; err != nil {
		return nil, err
	}
	return &SessionDetailResponse{
		Session:     &sess,
		Summary:     summarizeAttendances(list),
		Attendances: list,
	}, nil
}

func (s *Service) ListSessions(ctx context.Context, teacherID, classID, status string) ([]*QRSession, error) {
	q := s.db.WithContext(ctx).Model(&QRSession{})
	if strings.TrimSpace(teacherID) != "" {
		q = q.Where("teacher_id = ?", strings.TrimSpace(teacherID))
	}
	if strings.TrimSpace(classID) != "" {
		q = q.Where("(class_id = ? OR class_name = ?)", strings.TrimSpace(classID), strings.TrimSpace(classID))
	}
	if strings.TrimSpace(status) != "" {
		q = q.Where("UPPER(status) = UPPER(?)", strings.TrimSpace(status))
	}
	var list []*QRSession
	if err := q.Order("opened_at DESC, created_at DESC").Find(&list).Error; err != nil {
		return nil, err
	}
	return list, nil
}

func (s *Service) ScanQRCode(ctx context.Context, authHeader, sessionID, qrToken string) (*ScanResultResponse, error) {
	if strings.TrimSpace(sessionID) == "" || strings.TrimSpace(qrToken) == "" {
		return nil, errors.New("session_id dan qr_code_token wajib diisi")
	}
	var sess QRSession
	if err := s.db.WithContext(ctx).Where("id = ?", sessionID).First(&sess).Error; err != nil {
		return nil, errors.New("sesi kelas tidak ditemukan")
	}
	if sess.Status != SessionOpen {
		return nil, errors.New("sesi kelas sudah ditutup")
	}
	if s.ssoClient == nil {
		return nil, errors.New("layanan master SSO belum tersedia")
	}

	person, err := s.ssoClient.FindStudent(ctx, authHeader, qrToken)
	if err != nil || person == nil {
		person, err = s.ssoClient.ResolveBarcode(ctx, qrToken)
		if err != nil || person == nil {
			return nil, errors.New("kartu QR tidak terdaftar atau tidak aktif di SSO")
		}
	}

	var existing QRAttendance
	attErr := s.db.WithContext(ctx).Where("session_id = ? AND student_id = ?", sessionID, person.ID).First(&existing).Error
	if attErr == nil && (existing.Status == StatusHadir || existing.Status == StatusTerlambat) {
		ts := ""
		if existing.Timestamp != nil {
			ts = existing.Timestamp.Format("15:04:05")
		}
		return nil, fmt.Errorf("siswa %s sudah diabsen sebelumnya pada %s", person.FullName, ts)
	}

	now := time.Now()
	status, isLate := evaluateScanStatus(now, sess.LateCutoffAt)
	msg := fmt.Sprintf("Presensi BERHASIL dicatat: %s", person.FullName)
	if isLate {
		msg = fmt.Sprintf("Presensi dicatat TERLAMBAT (lewat batas 15 menit): %s", person.FullName)
	}

	if attErr != nil {
		row := QRAttendance{
			ID:          uuid.NewString(),
			SessionID:   sessionID,
			StudentID:   person.ID,
			NISN:        person.NISN,
			StudentName: person.FullName,
			ClassName:   person.ClassName,
			Timestamp:   &now,
			Status:      status,
			Method:      "QR_CODE",
			CreatedAt:   now,
			UpdatedAt:   now,
		}
		if err := s.db.WithContext(ctx).Create(&row).Error; err != nil {
			return nil, err
		}
	} else {
		if err := s.db.WithContext(ctx).Model(&QRAttendance{}).
			Where("session_id = ? AND student_id = ?", sessionID, person.ID).
			Updates(map[string]interface{}{
				"status":     status,
				"timestamp":  &now,
				"method":     "QR_CODE",
				"updated_at": now,
			}).Error; err != nil {
			return nil, err
		}
	}

	_, _ = s.syncSessionCounters(ctx, sessionID)

	return &ScanResultResponse{
		StudentID: person.ID,
		FullName:  person.FullName,
		NISN:      person.NISN,
		ClassName: person.ClassName,
		ScanTime:  now.Format("15:04:05 WIB"),
		Status:    status,
		IsLate:    isLate,
		Message:   msg,
	}, nil
}

func (s *Service) ManualOverride(ctx context.Context, teacherID, sessionID, studentID string, req ManualOverrideRequest) error {
	st := strings.ToUpper(strings.TrimSpace(req.Status))
	switch st {
	case StatusHadir, StatusTerlambat, StatusSakit, StatusIzin, StatusAlpha:
	default:
		return fmt.Errorf("status '%s' tidak valid", req.Status)
	}

	now := time.Now()
	res := s.db.WithContext(ctx).Model(&QRAttendance{}).
		Where("session_id = ? AND student_id = ?", sessionID, studentID).
		Updates(map[string]interface{}{
			"status":         st,
			"is_manual_edit": true,
			"edited_by":      strings.TrimSpace(teacherID),
			"notes":          strings.TrimSpace(req.Notes),
			"method":         "MANUAL",
			"updated_at":     now,
		})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return errors.New("data kehadiran siswa pada sesi ini tidak ditemukan")
	}

	_, _ = s.syncSessionCounters(ctx, sessionID)
	return nil
}

func (s *Service) GetLiveMonitoring(ctx context.Context) ([]*QRSession, error) {
	today := time.Now().Format("2006-01-02")
	var list []*QRSession
	if err := s.db.WithContext(ctx).
		Where("status = ? OR session_date = ?", SessionOpen, today).
		Order("opened_at DESC").
		Find(&list).Error; err != nil {
		return nil, err
	}
	return list, nil
}

type Handler struct {
	svc *Service
}

func NewHandler(db *gorm.DB, ssoClient *ssoclient.Client) *Handler {
	return &Handler{svc: NewService(db, ssoClient)}
}

func requireStaff(c *fiber.Ctx) error {
	if !middleware.IsStaffRole(middleware.ActorRole(c)) {
		return c.Status(http.StatusForbidden).JSON(middleware.FailResponse("FORBIDDEN", "akses ditolak: hanya guru atau admin yang diizinkan"))
	}
	return c.Next()
}

func (h *Handler) RegisterRoutes(app *fiber.App, authMw *middleware.AuthMiddleware) {
	app.Get("/api/kesiswaan/school/qrcode/:token", h.GetQRCodeImage)

	api := app.Group("/api/kesiswaan/school", authMw.Authenticate())
	api.Get("/courses", h.GetCourses)
	api.Get("/classes", h.GetClasses)
	api.Get("/teachers", h.GetTeachers)
	api.Post("/sessions/open", requireStaff, h.OpenSession)
	api.Post("/sessions/:id/close", requireStaff, h.CloseSession)
	api.Get("/sessions/:id", h.GetSessionDetail)
	api.Get("/sessions", h.GetSessions)
	api.Post("/sessions/:id/scan", h.ScanQRCode)
	api.Put("/sessions/:id/attendances/:student_id", requireStaff, h.ManualOverride)
	api.Get("/monitoring/live", requireStaff, h.GetLiveMonitoring)
}

func (h *Handler) GetQRCodeImage(c *fiber.Ctx) error {
	size, _ := strconv.Atoi(c.Query("size", "256"))
	if size <= 0 {
		size = 256
	}
	pngBytes, err := qrcode.Encode(c.Params("token"), qrcode.Medium, size)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(middleware.FailResponse("QR_GEN_ERROR", err.Error()))
	}
	c.Set("Content-Type", "image/png")
	return c.Status(http.StatusOK).Send(pngBytes)
}

func (h *Handler) GetCourses(c *fiber.Ctx) error {
	if h.svc.ssoClient == nil {
		return c.Status(http.StatusOK).JSON(middleware.SuccessResponse([]ssoclient.Course{}, "Daftar mapel"))
	}
	courses, err := h.svc.ssoClient.ListCourses(c.Context(), c.Get("Authorization"))
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(middleware.FailResponse("COURSES_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(middleware.SuccessResponse(courses, "Daftar mata pelajaran berhasil dimuat"))
}

func (h *Handler) GetClasses(c *fiber.Ctx) error {
	if h.svc.ssoClient == nil {
		return c.Status(http.StatusOK).JSON(middleware.SuccessResponse([]ssoclient.SchoolClass{}, "Daftar kelas"))
	}
	classes, err := h.svc.ssoClient.ListClasses(c.Context(), c.Get("Authorization"))
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(middleware.FailResponse("CLASSES_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(middleware.SuccessResponse(classes, "Daftar kelas berhasil dimuat"))
}

func (h *Handler) GetTeachers(c *fiber.Ctx) error {
	if h.svc.ssoClient == nil {
		return c.Status(http.StatusOK).JSON(middleware.SuccessResponse([]ssoclient.Person{}, "Daftar guru"))
	}
	teachers, err := h.svc.ssoClient.ListTeachers(c.Context(), c.Get("Authorization"))
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(middleware.FailResponse("TEACHERS_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(middleware.SuccessResponse(teachers, "Daftar guru berhasil dimuat"))
}

func (h *Handler) OpenSession(c *fiber.Ctx) error {
	var req OpenSessionRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(middleware.FailResponse("BAD_REQUEST", err.Error()))
	}
	sess, err := h.svc.OpenSession(c.Context(), c.Get("Authorization"), middleware.ActorID(c), middleware.ActorName(c), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(middleware.FailResponse("OPEN_SESSION_ERROR", err.Error()))
	}
	return c.Status(http.StatusCreated).JSON(middleware.SuccessResponse(sess, "Sesi kelas berhasil dibuka. Timer 15 menit berjalan."))
}

func (h *Handler) CloseSession(c *fiber.Ctx) error {
	summary, err := h.svc.CloseSession(c.Context(), c.Params("id"))
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(middleware.FailResponse("CLOSE_SESSION_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(middleware.SuccessResponse(summary, "Sesi kelas resmi ditutup. Siswa tanpa keterangan telah ditandai ALPHA."))
}

func (h *Handler) GetSessionDetail(c *fiber.Ctx) error {
	detail, err := h.svc.GetSessionDetail(c.Context(), c.Params("id"))
	if err != nil {
		return c.Status(http.StatusNotFound).JSON(middleware.FailResponse("NOT_FOUND", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(middleware.SuccessResponse(detail, "Detail sesi berhasil dimuat"))
}

func (h *Handler) GetSessions(c *fiber.Ctx) error {
	list, err := h.svc.ListSessions(c.Context(), c.Query("teacher_id"), c.Query("class_id"), c.Query("status"))
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(middleware.FailResponse("SESSIONS_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(middleware.SuccessResponse(list, "Daftar sesi berhasil dimuat"))
}

func (h *Handler) ScanQRCode(c *fiber.Ctx) error {
	var req ScanQRRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(middleware.FailResponse("BAD_REQUEST", "Format request tidak valid"))
	}
	res, err := h.svc.ScanQRCode(c.Context(), c.Get("Authorization"), c.Params("id"), req.QRCodeToken)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(middleware.FailResponse("SCAN_FAILED", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(middleware.SuccessResponse(res, res.Message))
}

func (h *Handler) ManualOverride(c *fiber.Ctx) error {
	var req ManualOverrideRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(middleware.FailResponse("BAD_REQUEST", err.Error()))
	}
	if err := h.svc.ManualOverride(c.Context(), middleware.ActorID(c), c.Params("id"), c.Params("student_id"), req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(middleware.FailResponse("OVERRIDE_FAILED", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(middleware.SuccessResponse(true, "Status kehadiran siswa berhasil diubah secara manual"))
}

func (h *Handler) GetLiveMonitoring(c *fiber.Ctx) error {
	list, err := h.svc.GetLiveMonitoring(c.Context())
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(middleware.FailResponse("MONITORING_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(middleware.SuccessResponse(list, "Data monitoring kelas aktif berhasil dimuat"))
}
