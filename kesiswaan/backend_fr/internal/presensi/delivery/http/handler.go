package http

import (
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/spenspra/kesiswaan-be/internal/jurnalnilai"
	"github.com/spenspra/kesiswaan-be/internal/middleware"
	"github.com/spenspra/kesiswaan-be/internal/presensi/domain"
	"github.com/spenspra/kesiswaan-be/internal/presensi/usecase"
	"github.com/spenspra/kesiswaan-be/internal/sikap"
	"github.com/spenspra/kesiswaan-be/internal/ssoclient"
)

type LessonPresensiHandler struct {
	useCase       domain.UseCase
	sikapUC       sikap.UseCase
	jurnalNilaiUC jurnalnilai.UseCase
	ssoClient     *ssoclient.Client
}

func NewLessonPresensiHandler(useCase domain.UseCase) *LessonPresensiHandler {
	return &LessonPresensiHandler{useCase: useCase}
}

func NewLessonPresensiHandlerWithDocs(
	useCase domain.UseCase,
	sikapUC sikap.UseCase,
	jurnalNilaiUC jurnalnilai.UseCase,
	ssoClient *ssoclient.Client,
) *LessonPresensiHandler {
	return &LessonPresensiHandler{
		useCase:       useCase,
		sikapUC:       sikapUC,
		jurnalNilaiUC: jurnalNilaiUC,
		ssoClient:     ssoClient,
	}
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
		api.Get("/schedules/template", h.DownloadScheduleTemplate)
		api.Post("/schedules/import", requireStaff, h.ImportSchedules)
		api.Post("/schedules", requireStaff, h.SaveSchedule)
		api.Delete("/schedules/:id", requireStaff, h.DeleteSchedule)

		api.Get("/duty-schedules", h.ListDutySchedules)
		api.Get("/duty-schedules/today", h.GetTodayDutyStatus)
		api.Post("/duty-schedules", requireStaff, h.SaveDutySchedule)
		api.Delete("/duty-schedules/:id", requireStaff, h.DeleteDutySchedule)

		api.Get("/journals", requireStaff, h.ListJournals)
		api.Get("/journals/export-pdf", requireStaff, h.ExportLessonJournalPDF)
		api.Get("/journals/export-combined-pdf", requireStaff, h.ExportCombinedJournalPDF)
		api.Get("/journals/suggested-meetings", requireStaff, h.GetSuggestedMeetings)
		api.Post("/journals/open", requireStaff, h.OpenJournal)
		api.Get("/journals/:id", requireStaff, h.GetJournalDetail)
		api.Put("/journals/:id/attendances", requireStaff, h.UpdateJournalAttendances)
		api.Post("/journals/:id/scan", requireStaff, h.ScanStudentQR)
		api.Post("/journals/:id/close", requireStaff, h.CloseJournal)

		api.Get("/cp-tp-options", requireStaff, h.ListCpTpOptions)
		api.Get("/student/learning-log", h.GetStudentLearningLog)

		api.Get("/walas-recap", requireStaff, h.GetWalasRecap)
		api.Post("/walas-sync", requireStaff, h.SyncWalasRecap)
	} else {
		app.Get("/api/presensi/schedules", h.ListSchedules)
		app.Get("/api/presensi/schedules/template", h.DownloadScheduleTemplate)
		app.Post("/api/presensi/schedules/import", h.ImportSchedules)
		app.Post("/api/presensi/schedules", h.SaveSchedule)
		app.Delete("/api/presensi/schedules/:id", h.DeleteSchedule)
		app.Get("/api/presensi/duty-schedules", h.ListDutySchedules)
		app.Get("/api/presensi/duty-schedules/today", h.GetTodayDutyStatus)
		app.Post("/api/presensi/duty-schedules", h.SaveDutySchedule)
		app.Delete("/api/presensi/duty-schedules/:id", h.DeleteDutySchedule)
		app.Get("/api/presensi/journals", h.ListJournals)
		app.Get("/api/presensi/journals/export-pdf", h.ExportLessonJournalPDF)
		app.Get("/api/presensi/journals/export-combined-pdf", h.ExportCombinedJournalPDF)
		app.Get("/api/presensi/journals/suggested-meetings", h.GetSuggestedMeetings)
		app.Post("/api/presensi/journals/open", h.OpenJournal)
		app.Get("/api/presensi/journals/:id", h.GetJournalDetail)
		app.Put("/api/presensi/journals/:id/attendances", h.UpdateJournalAttendances)
		app.Post("/api/presensi/journals/:id/scan", h.ScanStudentQR)
		app.Post("/api/presensi/journals/:id/close", h.CloseJournal)
		app.Get("/api/presensi/cp-tp-options", h.ListCpTpOptions)
		app.Get("/api/presensi/student/learning-log", h.GetStudentLearningLog)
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
		DateFrom:     queryStr(c, "date_from"),
		DateTo:       queryStr(c, "date_to"),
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

func (h *LessonPresensiHandler) buildLessonPDFRows(c *fiber.Ctx, filter domain.JournalFilter) ([]LessonJournalPDFRow, string, error) {
	ctx := ssoclient.WithAuthHeader(c.Context(), c.Get("Authorization"))
	journals, err := h.useCase.ListJournals(ctx, filter)
	if err != nil {
		return nil, "", err
	}
	rows := make([]LessonJournalPDFRow, 0, len(journals))
	subjectName := ""
	for _, j := range journals {
		if subjectName == "" && strings.TrimSpace(j.SubjectName) != "" && filter.SubjectCode != "" {
			subjectName = j.SubjectName
		}
		row := LessonJournalPDFRow{Journal: j}
		if detail, dErr := h.useCase.GetJournalDetail(ctx, j.ID); dErr == nil && detail != nil {
			row.TotalSiswa = len(detail.Attendances)
			for _, a := range detail.Attendances {
				switch strings.ToUpper(strings.TrimSpace(a.Status)) {
				case domain.StatusHadir:
					row.Hadir++
				case domain.StatusSakit:
					row.Sakit++
				case domain.StatusIzin:
					row.Izin++
				case domain.StatusAlpha:
					row.Alpha++
				default:
					row.Lainnya++
				}
			}
		}
		rows = append(rows, row)
	}
	return rows, subjectName, nil
}

func (h *LessonPresensiHandler) ExportLessonJournalPDF(c *fiber.Ctx) error {
	filter := domain.JournalFilter{
		SessionDate:  queryStr(c, "session_date"),
		DateFrom:     queryStr(c, "date_from"),
		DateTo:       queryStr(c, "date_to"),
		ClassName:    queryStr(c, "class_name"),
		SubjectCode:  queryStr(c, "subject_code"),
		TeacherID:    queryStr(c, "teacher_id"),
		AcademicYear: queryStr(c, "academic_year"),
		Semester:     queryStr(c, "semester"),
	}
	rows, subjName, err := h.buildLessonPDFRows(c, filter)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(middleware.FailResponse("PDF_ERROR", err.Error()))
	}
	if v := queryStr(c, "subject_name"); v != "" {
		subjName = v
	}
	pdfBytes, err := BuildLessonJournalPDF(LessonJournalPDFRequest{
		SchoolName:   "SMP Negeri 1 Prambon",
		AcademicYear: filter.AcademicYear,
		Semester:     filter.Semester,
		ClassName:    filter.ClassName,
		SubjectName:  subjName,
		DateFrom:     filter.DateFrom,
		DateTo:       filter.DateTo,
		PrintedBy:    actorName(c),
		PrintedAt:    time.Now(),
		Rows:         rows,
	})
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(middleware.FailResponse("PDF_ERROR", err.Error()))
	}
	suffix := time.Now().Format("20060102")
	if cls := strings.ReplaceAll(strings.TrimSpace(filter.ClassName), " ", "_"); cls != "" {
		suffix = cls + "_" + suffix
	}
	c.Set("Content-Type", "application/pdf")
	c.Set("Content-Disposition", fmt.Sprintf(`attachment; filename="Jurnal_Pembelajaran_%s.pdf"`, suffix))
	return c.Status(http.StatusOK).Send(pdfBytes)
}

func (h *LessonPresensiHandler) ExportCombinedJournalPDF(c *fiber.Ctx) error {
	filter := domain.JournalFilter{
		SessionDate:  queryStr(c, "session_date"),
		DateFrom:     queryStr(c, "date_from"),
		DateTo:       queryStr(c, "date_to"),
		ClassName:    queryStr(c, "class_name"),
		SubjectCode:  queryStr(c, "subject_code"),
		TeacherID:    queryStr(c, "teacher_id"),
		AcademicYear: queryStr(c, "academic_year"),
		Semester:     queryStr(c, "semester"),
	}
	subjectName := queryStr(c, "subject_name")

	lessonRows, detectedSubj, err := h.buildLessonPDFRows(c, filter)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(middleware.FailResponse("PDF_ERROR", err.Error()))
	}
	if subjectName == "" {
		subjectName = detectedSubj
	}

	var attEntries []sikap.StudentAttitudeJournal
	var attSummary sikap.AttitudeSummary
	if h.sikapUC != nil {
		attRes, aErr := h.sikapUC.List(c.Context(), sikap.AttitudeFilter{
			AcademicYear: filter.AcademicYear,
			Semester:     filter.Semester,
			ClassName:    filter.ClassName,
			SubjectName:  subjectName,
			DateFrom:     filter.DateFrom,
			DateTo:       filter.DateTo,
		})
		if aErr == nil && attRes != nil {
			attEntries = attRes.Entries
			attSummary = attRes.Summary
		}
	}

	var dailyGrades *jurnalnilai.DailyGradeGridResponse
	gradeNote := ""
	if h.jurnalNilaiUC != nil {
		dg, dgErr := h.jurnalNilaiUC.GetGrid(c.Context(), jurnalnilai.GridFilter{
			AcademicYear: filter.AcademicYear,
			Semester:     filter.Semester,
			ClassName:    filter.ClassName,
			SubjectCode:  filter.SubjectCode,
			SubjectName:  subjectName,
		})
		if dgErr == nil && dg != nil && len(dg.Columns) > 0 {
			dailyGrades = dg
		} else {
			gradeNote = "Belum ada kolom nilai harian custom (misal: Tugas 1, Praktik, Kuis) untuk filter ini. Tambahkan di tab Jurnal Nilai (Custom). Nilai UTS, UAS, dan TKA dikelola di e-Rapor."
		}
	}

	pdfBytes, err := BuildCombinedTeacherJournalPDF(CombinedJournalPDFRequest{
		SchoolName:           "SMP Negeri 1 Prambon",
		AcademicYear:         filter.AcademicYear,
		Semester:             filter.Semester,
		ClassName:            filter.ClassName,
		SubjectCode:          filter.SubjectCode,
		SubjectName:          subjectName,
		DateFrom:             filter.DateFrom,
		DateTo:               filter.DateTo,
		PrintedBy:            actorName(c),
		PrintedAt:            time.Now(),
		LessonRows:           lessonRows,
		AttitudeEntries:      attEntries,
		AttitudeSummary:      attSummary,
		DailyGrades:          dailyGrades,
		GradeUnavailableNote: gradeNote,
	})
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(middleware.FailResponse("PDF_ERROR", err.Error()))
	}
	suffix := time.Now().Format("20060102")
	if cls := strings.ReplaceAll(strings.TrimSpace(filter.ClassName), " ", "_"); cls != "" {
		suffix = cls + "_" + suffix
	}
	c.Set("Content-Type", "application/pdf")
	c.Set("Content-Disposition", fmt.Sprintf(`attachment; filename="Buku_Jurnal_Guru_Terpadu_%s.pdf"`, suffix))
	return c.Status(http.StatusOK).Send(pdfBytes)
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

func (h *LessonPresensiHandler) DownloadScheduleTemplate(c *fiber.Ctx) error {
	csvBytes := usecase.BuildScheduleTemplateCSV()
	c.Set("Content-Type", "text/csv; charset=utf-8")
	c.Set("Content-Disposition", `attachment; filename="template_jadwal_spenspra.csv"`)
	return c.Status(http.StatusOK).Send(csvBytes)
}

func (h *LessonPresensiHandler) ImportSchedules(c *fiber.Ctx) error {
	ct := strings.ToLower(strings.TrimSpace(c.Get("Content-Type")))
	var req domain.BulkScheduleImportRequest

	if strings.Contains(ct, "multipart/form-data") {
		fh, err := c.FormFile("file")
		if err != nil {
			return c.Status(http.StatusBadRequest).JSON(middleware.FailResponse("BAD_REQUEST", "File template jadwal (.xlsx atau .csv) wajib diunggah"))
		}
		f, err := fh.Open()
		if err != nil {
			return c.Status(http.StatusBadRequest).JSON(middleware.FailResponse("FILE_ERROR", "Gagal membuka file jadwal: "+err.Error()))
		}
		data, err := io.ReadAll(io.LimitReader(f, 8<<20))
		_ = f.Close()
		if err != nil {
			return c.Status(http.StatusBadRequest).JSON(middleware.FailResponse("FILE_ERROR", "Gagal membaca file jadwal: "+err.Error()))
		}
		rows, err := usecase.ParseScheduleFile(fh.Filename, data)
		if err != nil {
			return c.Status(http.StatusBadRequest).JSON(middleware.FailResponse("PARSE_ERROR", err.Error()))
		}
		dryRunStr := strings.ToLower(strings.TrimSpace(c.FormValue("dry_run")))
		req = domain.BulkScheduleImportRequest{
			AcademicYear: strings.TrimSpace(c.FormValue("academic_year")),
			Semester:     strings.TrimSpace(c.FormValue("semester")),
			DryRun:       dryRunStr == "true" || dryRunStr == "1",
			Rows:         rows,
		}
	} else {
		if err := c.BodyParser(&req); err != nil {
			return c.Status(http.StatusBadRequest).JSON(middleware.FailResponse("BAD_REQUEST", err.Error()))
		}
	}

	res, err := h.useCase.ImportSchedules(ssoclient.WithAuthHeader(c.Context(), c.Get("Authorization")), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(middleware.FailResponse("IMPORT_SCHEDULE_ERROR", err.Error()))
	}
	msg := "Pratinjau & validasi jadwal selesai"
	if !res.DryRun {
		msg = "Import jadwal pelajaran selesai diproses"
	}
	return c.Status(http.StatusOK).JSON(middleware.SuccessResponse(res, msg))
}

func (h *LessonPresensiHandler) ListCpTpOptions(c *fiber.Ctx) error {
	list, err := h.useCase.ListCpTpOptions(
		ssoclient.WithAuthHeader(c.Context(), c.Get("Authorization")),
		queryStr(c, "subject_code"),
		queryStr(c, "class_name"),
		queryStr(c, "academic_year"),
		queryStr(c, "semester"),
		actorID(c),
	)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(middleware.FailResponse("CPTP_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(middleware.SuccessResponse(list, "Daftar CP/TP dari perangkat ajar berhasil dimuat"))
}

func (h *LessonPresensiHandler) GetSuggestedMeetings(c *fiber.Ctx) error {
	res, err := h.useCase.GetSuggestedMeetings(
		ssoclient.WithAuthHeader(c.Context(), c.Get("Authorization")),
		queryStr(c, "class_name"),
		queryStr(c, "subject_code"),
		queryStr(c, "subject_name"),
		queryStr(c, "academic_year"),
		queryStr(c, "semester"),
		actorID(c),
	)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(middleware.FailResponse("SUGGESTED_MEETINGS_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(middleware.SuccessResponse(res, "Saran pertemuan Modul Ajar berhasil dimuat"))
}

func (h *LessonPresensiHandler) GetStudentLearningLog(c *fiber.Ctx) error {
	studentID := queryStr(c, "student_id")
	nisn := queryStr(c, "nisn")
	className := queryStr(c, "class_name")
	if !isStaffRole(actorRole(c)) || studentID == "" {
		studentID = actorID(c)
	}
	if nisn == "" {
		nisn = middleware.ActorNISN(c)
	}
	if className == "" {
		className = middleware.ActorClassName(c)
	}
	limit := queryInt(c, "limit")
	res, err := h.useCase.GetStudentLearningLog(
		ssoclient.WithAuthHeader(c.Context(), c.Get("Authorization")),
		studentID,
		nisn,
		className,
		queryStr(c, "academic_year"),
		queryStr(c, "semester"),
		queryStr(c, "session_date"),
		queryStr(c, "date_from"),
		queryStr(c, "date_to"),
		limit,
	)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(middleware.FailResponse("LEARNING_LOG_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(middleware.SuccessResponse(res, "Catatan pembelajaran & presensi siswa berhasil dimuat"))
}
