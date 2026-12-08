package http

import (
	"net/http"
	"strconv"
	"strings"

	"github.com/gofiber/fiber/v2"
	"github.com/spenspra/kesiswaan-be/internal/middleware"
	"github.com/spenspra/kesiswaan-be/internal/presensi/domain"
	"github.com/spenspra/kesiswaan-be/internal/ssoclient"
)

type LessonPresensiHandler struct {
	useCase domain.UseCase
}

func NewLessonPresensiHandler(useCase domain.UseCase) *LessonPresensiHandler {
	return &LessonPresensiHandler{useCase: useCase}
}

func actorID(c *fiber.Ctx) string {
	if v, ok := c.Locals("user_id").(string); ok && strings.TrimSpace(v) != "" {
		return strings.Clone(strings.TrimSpace(v))
	}
	return ""
}

func actorRole(c *fiber.Ctx) string {
	if v, ok := c.Locals("user_role").(string); ok && strings.TrimSpace(v) != "" {
		return strings.Clone(strings.ToUpper(strings.TrimSpace(v)))
	}
	return ""
}

func actorName(c *fiber.Ctx) string {
	if v, ok := c.Locals("full_name").(string); ok && strings.TrimSpace(v) != "" {
		return strings.Clone(strings.TrimSpace(v))
	}
	return ""
}

func isStaffRole(role string) bool {
	r := strings.ToUpper(strings.TrimSpace(role))
	return r != "" && r != "SISWA" && r != "STUDENT"
}

func requireStaff(c *fiber.Ctx) error {
	if !isStaffRole(actorRole(c)) {
		return c.Status(http.StatusForbidden).JSON(middleware.FailResponse("FORBIDDEN", "akses ditolak: hanya guru, wali kelas, guru piket, atau admin e-Rapor yang diizinkan"))
	}
	return c.Next()
}

func queryStr(c *fiber.Ctx, key string) string {
	return strings.Clone(strings.TrimSpace(c.Query(key)))
}

func paramStr(c *fiber.Ctx, key string) string {
	return strings.Clone(strings.TrimSpace(c.Params(key)))
}

func queryInt(c *fiber.Ctx, key string) int {
	raw := queryStr(c, key)
	if raw == "" {
		return 0
	}
	v, err := strconv.Atoi(raw)
	if err != nil {
		return 0
	}
	return v
}

func (h *LessonPresensiHandler) RegisterRoutes(app *fiber.App, authMw *middleware.AuthMiddleware) {
	if authMw != nil {
		api := app.Group("/api/kesiswaan/presensi", authMw.Authenticate())
		api.Get("/schedules", h.ListSchedules)
		api.Post("/schedules", requireStaff, h.SaveSchedule)
		api.Delete("/schedules/:id", requireStaff, h.DeleteSchedule)

		api.Get("/duty-schedules", h.ListDutySchedules)
		api.Get("/duty-schedules/today", h.GetTodayDutyStatus)
		api.Post("/duty-schedules", requireStaff, h.SaveDutySchedule)
		api.Delete("/duty-schedules/:id", requireStaff, h.DeleteDutySchedule)

		api.Get("/journals", requireStaff, h.ListJournals)
		api.Post("/journals/open", requireStaff, h.OpenJournal)
		api.Get("/journals/:id", requireStaff, h.GetJournalDetail)
		api.Put("/journals/:id/attendances", requireStaff, h.UpdateJournalAttendances)
		api.Post("/journals/:id/scan", requireStaff, h.ScanStudentQR)
		api.Post("/journals/:id/close", requireStaff, h.CloseJournal)

		api.Get("/walas-recap", requireStaff, h.GetWalasRecap)
		api.Post("/walas-sync", requireStaff, h.SyncWalasRecap)
	} else {
		app.Get("/api/presensi/schedules", h.ListSchedules)
		app.Post("/api/presensi/schedules", h.SaveSchedule)
		app.Delete("/api/presensi/schedules/:id", h.DeleteSchedule)
		app.Get("/api/presensi/duty-schedules", h.ListDutySchedules)
		app.Get("/api/presensi/duty-schedules/today", h.GetTodayDutyStatus)
		app.Post("/api/presensi/duty-schedules", h.SaveDutySchedule)
		app.Delete("/api/presensi/duty-schedules/:id", h.DeleteDutySchedule)
		app.Get("/api/presensi/journals", h.ListJournals)
		app.Post("/api/presensi/journals/open", h.OpenJournal)
		app.Get("/api/presensi/journals/:id", h.GetJournalDetail)
		app.Put("/api/presensi/journals/:id/attendances", h.UpdateJournalAttendances)
		app.Post("/api/presensi/journals/:id/scan", h.ScanStudentQR)
		app.Post("/api/presensi/journals/:id/close", h.CloseJournal)
		app.Get("/api/presensi/walas-recap", h.GetWalasRecap)
		app.Post("/api/presensi/walas-sync", h.SyncWalasRecap)
	}
}

func (h *LessonPresensiHandler) ListSchedules(c *fiber.Ctx) error {
	list, err := h.useCase.ListSchedules(ssoclient.WithAuthHeader(c.Context(), c.Get("Authorization")), domain.ScheduleFilter{
		AcademicYear: queryStr(c, "academic_year"),
		Semester:     queryStr(c, "semester"),
		ClassName:    queryStr(c, "class_name"),
		TeacherID:    queryStr(c, "teacher_id"),
		DayOfWeek:    queryInt(c, "day_of_week"),
	})
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(middleware.FailResponse("SCHEDULE_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(middleware.SuccessResponse(list, "Jadwal pelajaran berhasil dimuat"))
}

func (h *LessonPresensiHandler) SaveSchedule(c *fiber.Ctx) error {
	var req domain.SaveScheduleRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(middleware.FailResponse("BAD_REQUEST", err.Error()))
	}
	res, err := h.useCase.SaveSchedule(ssoclient.WithAuthHeader(c.Context(), c.Get("Authorization")), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(middleware.FailResponse("SAVE_SCHEDULE_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(middleware.SuccessResponse(res, "Jadwal pelajaran berhasil disimpan"))
}

func (h *LessonPresensiHandler) DeleteSchedule(c *fiber.Ctx) error {
	if err := h.useCase.DeleteSchedule(ssoclient.WithAuthHeader(c.Context(), c.Get("Authorization")), paramStr(c, "id")); err != nil {
		return c.Status(http.StatusBadRequest).JSON(middleware.FailResponse("DELETE_SCHEDULE_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(middleware.SuccessResponse(nil, "Jadwal pelajaran berhasil dihapus"))
}

func (h *LessonPresensiHandler) ListDutySchedules(c *fiber.Ctx) error {
	list, err := h.useCase.ListDutySchedules(
		ssoclient.WithAuthHeader(c.Context(), c.Get("Authorization")),
		queryStr(c, "academic_year"),
		queryStr(c, "semester"),
		queryInt(c, "day_of_week"),
	)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(middleware.FailResponse("DUTY_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(middleware.SuccessResponse(list, "Jadwal guru piket berhasil dimuat"))
}

func (h *LessonPresensiHandler) GetTodayDutyStatus(c *fiber.Ctx) error {
	res, err := h.useCase.GetTodayDutyStatus(
		ssoclient.WithAuthHeader(c.Context(), c.Get("Authorization")),
		queryStr(c, "session_date"),
		queryStr(c, "academic_year"),
		queryStr(c, "semester"),
		actorID(c),
	)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(middleware.FailResponse("DUTY_TODAY_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(middleware.SuccessResponse(res, "Status piket hari ini berhasil dimuat"))
}

func (h *LessonPresensiHandler) SaveDutySchedule(c *fiber.Ctx) error {
	var req domain.SaveDutyScheduleRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(middleware.FailResponse("BAD_REQUEST", err.Error()))
	}
	res, err := h.useCase.SaveDutySchedule(ssoclient.WithAuthHeader(c.Context(), c.Get("Authorization")), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(middleware.FailResponse("SAVE_DUTY_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(middleware.SuccessResponse(res, "Jadwal guru piket berhasil disimpan"))
}

func (h *LessonPresensiHandler) DeleteDutySchedule(c *fiber.Ctx) error {
	if err := h.useCase.DeleteDutySchedule(ssoclient.WithAuthHeader(c.Context(), c.Get("Authorization")), paramStr(c, "id")); err != nil {
		return c.Status(http.StatusBadRequest).JSON(middleware.FailResponse("DELETE_DUTY_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(middleware.SuccessResponse(nil, "Jadwal guru piket berhasil dihapus"))
}

func (h *LessonPresensiHandler) ListJournals(c *fiber.Ctx) error {
	list, err := h.useCase.ListJournals(ssoclient.WithAuthHeader(c.Context(), c.Get("Authorization")), domain.JournalFilter{
		SessionDate:  queryStr(c, "session_date"),
		ClassName:    queryStr(c, "class_name"),
		SubjectCode:  queryStr(c, "subject_code"),
		TeacherID:    queryStr(c, "teacher_id"),
		AcademicYear: queryStr(c, "academic_year"),
		Semester:     queryStr(c, "semester"),
	})
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(middleware.FailResponse("JOURNAL_LIST_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(middleware.SuccessResponse(list, "Daftar jurnal pertemuan berhasil dimuat"))
}

func (h *LessonPresensiHandler) OpenJournal(c *fiber.Ctx) error {
	var req domain.OpenJournalRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(middleware.FailResponse("BAD_REQUEST", err.Error()))
	}
	res, err := h.useCase.OpenJournal(ssoclient.WithAuthHeader(c.Context(), c.Get("Authorization")), actorID(c), actorName(c), actorRole(c), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(middleware.FailResponse("OPEN_JOURNAL_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(middleware.SuccessResponse(res, "Pertemuan & jurnal mengajar berhasil dibuka"))
}

func (h *LessonPresensiHandler) GetJournalDetail(c *fiber.Ctx) error {
	res, err := h.useCase.GetJournalDetail(ssoclient.WithAuthHeader(c.Context(), c.Get("Authorization")), paramStr(c, "id"))
	if err != nil {
		return c.Status(http.StatusNotFound).JSON(middleware.FailResponse("JOURNAL_NOT_FOUND", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(middleware.SuccessResponse(res, "Detail jurnal pertemuan berhasil dimuat"))
}

func (h *LessonPresensiHandler) UpdateJournalAttendances(c *fiber.Ctx) error {
	var req domain.UpdateJournalAttendancesRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(middleware.FailResponse("BAD_REQUEST", err.Error()))
	}
	res, err := h.useCase.UpdateJournalAttendances(ssoclient.WithAuthHeader(c.Context(), c.Get("Authorization")), actorID(c), actorRole(c), paramStr(c, "id"), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(middleware.FailResponse("UPDATE_ATTENDANCE_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(middleware.SuccessResponse(res, "Presensi & jurnal mengajar berhasil disimpan"))
}

func (h *LessonPresensiHandler) ScanStudentQR(c *fiber.Ctx) error {
	var req domain.ScanQRRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(middleware.FailResponse("BAD_REQUEST", err.Error()))
	}
	res, err := h.useCase.ScanStudentQR(ssoclient.WithAuthHeader(c.Context(), c.Get("Authorization")), actorID(c), actorRole(c), paramStr(c, "id"), req.Token)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(middleware.FailResponse("SCAN_QR_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(middleware.SuccessResponse(res, "QR Barcode siswa berhasil dicatat hadir"))
}

func (h *LessonPresensiHandler) CloseJournal(c *fiber.Ctx) error {
	res, err := h.useCase.CloseJournal(ssoclient.WithAuthHeader(c.Context(), c.Get("Authorization")), actorID(c), actorRole(c), paramStr(c, "id"))
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(middleware.FailResponse("CLOSE_JOURNAL_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(middleware.SuccessResponse(res, "Pertemuan berhasil ditutup"))
}

func (h *LessonPresensiHandler) GetWalasRecap(c *fiber.Ctx) error {
	res, err := h.useCase.GetWalasRecap(
		ssoclient.WithAuthHeader(c.Context(), c.Get("Authorization")),
		queryStr(c, "class_name"),
		queryStr(c, "academic_year"),
		queryStr(c, "semester"),
	)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(middleware.FailResponse("WALAS_RECAP_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(middleware.SuccessResponse(res, "Usulan rekap S/I/A wali kelas berhasil dihitung"))
}

func (h *LessonPresensiHandler) SyncWalasRecap(c *fiber.Ctx) error {
	var body struct {
		ClassName    string `json:"class_name"`
		AcademicYear string `json:"academic_year"`
		Semester     string `json:"semester"`
	}
	_ = c.BodyParser(&body)

	cls := strings.TrimSpace(body.ClassName)
	if cls == "" {
		cls = queryStr(c, "class_name")
	}
	yr := strings.TrimSpace(body.AcademicYear)
	if yr == "" {
		yr = queryStr(c, "academic_year")
	}
	sem := strings.TrimSpace(body.Semester)
	if sem == "" {
		sem = queryStr(c, "semester")
	}

	res, err := h.useCase.SyncWalasRecap(ssoclient.WithAuthHeader(c.Context(), c.Get("Authorization")), cls, yr, sem)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(middleware.FailResponse("WALAS_SYNC_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(middleware.SuccessResponse(res, "Rekap kehadiran harian berhasil disinkronkan ke buku Wali Kelas e-Rapor"))
}
