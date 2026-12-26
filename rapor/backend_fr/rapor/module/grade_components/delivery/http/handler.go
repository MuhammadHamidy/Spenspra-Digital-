package http

import (
	"crypto/subtle"
	"fmt"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/rapor/rapor-be/libraries/middleware"
	"github.com/rapor/rapor-be/libraries/responses"
	"github.com/rapor/rapor-be/rapor/module/grade_components/domain"
)

type GradeComponentHandler struct {
	useCase domain.UseCase
}

func NewGradeComponentHandler(useCase domain.UseCase) *GradeComponentHandler {
	return &GradeComponentHandler{useCase: useCase}
}

func actorID(c *fiber.Ctx) string {
	if v, ok := c.Locals(middleware.XUserIdKey).(string); ok && strings.TrimSpace(v) != "" {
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
		return c.Status(http.StatusForbidden).JSON(responses.Fail("FORBIDDEN", "akses ditolak: hanya guru, wali kelas, kepala sekolah, atau admin e-Rapor yang diizinkan"))
	}
	return c.Next()
}

func queryStr(c *fiber.Ctx, key string) string {
	return strings.Clone(strings.TrimSpace(c.Query(key)))
}

func parseKKM(c *fiber.Ctx) float64 {
	if kkmStr := queryStr(c, "kkm"); kkmStr != "" {
		if val, err := strconv.ParseFloat(kkmStr, 64); err == nil && val > 0 {
			return val
		}
	}
	return domain.DefaultKKM
}

func internalSyncKey() string {
	if v := strings.TrimSpace(os.Getenv("INTERNAL_SYNC_KEY")); v != "" {
		return v
	}
	if v := strings.TrimSpace(os.Getenv("JWT_SECRET")); v != "" {
		return v
	}
	return "spenspra-internal-sync-dev"
}

func requireInternalSyncKey(c *fiber.Ctx) error {
	expected := internalSyncKey()
	provided := strings.TrimSpace(c.Get("X-Service-Key"))
	if provided == "" || subtle.ConstantTimeCompare([]byte(provided), []byte(expected)) != 1 {
		return c.Status(http.StatusUnauthorized).JSON(responses.Fail("UNAUTHORIZED", "service key internal tidak valid"))
	}
	return c.Next()
}

func (h *GradeComponentHandler) RegisterRoutes(app *fiber.App, authMw *middleware.AuthorizationMiddleware) {
	// Endpoint internal server-to-server (dilindungi X-Service-Key, tanpa JWT guru)
	app.Post("/api/internal/grades/components/sync", requireInternalSyncKey, h.InternalSyncGrades)
	app.Delete("/api/internal/grades/components/source/:source_ref_id", requireInternalSyncKey, h.InternalDeleteSyncedSource)

	if authMw != nil {
		api := app.Group("/api", authMw.Authenticate())
		api.Get("/grades/components/config", h.GetConfigs)
		api.Put("/grades/components/config", requireStaff, h.SaveConfigs)
		api.Get("/grades/components/grid", requireStaff, h.GetGrid)
		api.Get("/grades/components/export-pdf", requireStaff, h.ExportGradeJournalPDF)
		api.Post("/grades/components/bulk", requireStaff, h.SaveBulk)
		api.Get("/grades/components/uas-conversion", requireStaff, h.GetUASConversion)
		api.Post("/grades/components/uas-conversion/apply", requireStaff, h.ApplyUASConversion)
		api.Post("/grades/components/uas-conversion/reset", requireStaff, h.ResetUASConversion)
		api.Get("/grades/components/student/me", h.GetMyStudentRecap)
		api.Get("/grades/components/student/me/history", h.GetMyStudentSemesterHistory)
		api.Get("/grades/components/student/:student_id", h.GetStudentRecapByID)
	} else {
		app.Get("/api/grades/components/config", h.GetConfigs)
		app.Put("/api/grades/components/config", h.SaveConfigs)
		app.Get("/api/grades/components/grid", h.GetGrid)
		app.Get("/api/grades/components/export-pdf", h.ExportGradeJournalPDF)
		app.Post("/api/grades/components/bulk", h.SaveBulk)
		app.Get("/api/grades/components/uas-conversion", h.GetUASConversion)
		app.Post("/api/grades/components/uas-conversion/apply", h.ApplyUASConversion)
		app.Post("/api/grades/components/uas-conversion/reset", h.ResetUASConversion)
		app.Get("/api/grades/components/student/me", h.GetMyStudentRecap)
		app.Get("/api/grades/components/student/me/history", h.GetMyStudentSemesterHistory)
		app.Get("/api/grades/components/student/:student_id", h.GetStudentRecapByID)
	}
}

func (h *GradeComponentHandler) GetConfigs(c *fiber.Ctx) error {
	scope := domain.ConfigScope{
		AcademicYear: queryStr(c, "academic_year"),
		Semester:     queryStr(c, "semester"),
		SubjectCode:  queryStr(c, "subject_code"),
		SubjectName:  queryStr(c, "subject_name"),
		ClassName:    queryStr(c, "class_name"),
	}

	res, err := h.useCase.GetConfigs(c.Context(), scope)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("CONFIG_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(res, "Konfigurasi komponen nilai berhasil dimuat"))
}

func (h *GradeComponentHandler) SaveConfigs(c *fiber.Ctx) error {
	var req domain.SaveConfigRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("BAD_REQUEST", err.Error()))
	}

	res, err := h.useCase.SaveConfigs(c.Context(), req, actorID(c))
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("CONFIG_VALIDATION_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(res, "Konfigurasi komponen & bobot berhasil disimpan"))
}

func (h *GradeComponentHandler) GetGrid(c *fiber.Ctx) error {
	scope := domain.ConfigScope{
		AcademicYear: queryStr(c, "academic_year"),
		Semester:     queryStr(c, "semester"),
		SubjectCode:  queryStr(c, "subject_code"),
		SubjectName:  queryStr(c, "subject_name"),
		ClassName:    queryStr(c, "class_name"),
	}

	res, err := h.useCase.GetGrid(c.Context(), scope, parseKKM(c))
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("GRID_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(res, "Grid nilai komponen berhasil dimuat"))
}

func (h *GradeComponentHandler) SaveBulk(c *fiber.Ctx) error {
	var req domain.BulkSaveDetailsRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("BAD_REQUEST", err.Error()))
	}

	res, err := h.useCase.SaveBulkDetails(c.Context(), req, actorID(c), actorName(c))
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("SAVE_COMPONENT_GRADES_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(res, "Nilai komponen berhasil disimpan dan Nilai Akhir telah dihitung"))
}

func (h *GradeComponentHandler) GetUASConversion(c *fiber.Ctx) error {
	scope := domain.ConfigScope{
		AcademicYear: queryStr(c, "academic_year"),
		Semester:     queryStr(c, "semester"),
		SubjectCode:  queryStr(c, "subject_code"),
		SubjectName:  queryStr(c, "subject_name"),
		ClassName:    queryStr(c, "class_name"),
	}

	res, err := h.useCase.GetUASConversion(c.Context(), scope)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("UAS_CONVERSION_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(res, "Data konversi nilai UAS berhasil dimuat"))
}

func (h *GradeComponentHandler) ApplyUASConversion(c *fiber.Ctx) error {
	var req domain.ApplyUASConversionRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("BAD_REQUEST", err.Error()))
	}

	res, err := h.useCase.ApplyUASConversion(c.Context(), req, actorID(c), actorName(c))
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("UAS_CONVERSION_APPLY_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(res, "Konversi nilai UAS berhasil diterapkan ke komponen rapor dan Nilai Akhir"))
}

func (h *GradeComponentHandler) ResetUASConversion(c *fiber.Ctx) error {
	var req domain.ResetUASConversionRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("BAD_REQUEST", err.Error()))
	}

	res, err := h.useCase.ResetUASConversion(c.Context(), req, actorID(c), actorName(c))
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("UAS_CONVERSION_RESET_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(res, "Konversi nilai UAS dibatalkan; komponen UAS dikembalikan ke nilai asli"))
}

func (h *GradeComponentHandler) GetMyStudentRecap(c *fiber.Ctx) error {
	uid := actorID(c)
	nisn := queryStr(c, "nisn")
	if uid == "" && nisn == "" {
		return c.Status(http.StatusUnauthorized).JSON(responses.Fail("UNAUTHORIZED", "identitas pengguna tidak ditemukan"))
	}

	res, err := h.useCase.GetStudentRecap(
		c.Context(),
		uid,
		nisn,
		queryStr(c, "class_name"),
		queryStr(c, "academic_year"),
		queryStr(c, "semester"),
		parseKKM(c),
	)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("RECAP_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(res, "Rekap nilai siswa berhasil dimuat"))
}

func (h *GradeComponentHandler) GetStudentRecapByID(c *fiber.Ctx) error {
	targetID := strings.Clone(strings.TrimSpace(c.Params("student_id")))
	if targetID == "" {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("BAD_REQUEST", "student_id wajib diisi"))
	}

	role := actorRole(c)
	uid := actorID(c)
	if !isStaffRole(role) && !strings.EqualFold(uid, targetID) {
		return c.Status(http.StatusForbidden).JSON(responses.Fail("FORBIDDEN", "akses ditolak: tidak dapat melihat rekap nilai siswa lain"))
	}

	res, err := h.useCase.GetStudentRecap(
		c.Context(),
		targetID,
		queryStr(c, "nisn"),
		queryStr(c, "class_name"),
		queryStr(c, "academic_year"),
		queryStr(c, "semester"),
		parseKKM(c),
	)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("RECAP_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(res, "Rekap nilai siswa berhasil dimuat"))
}

func (h *GradeComponentHandler) GetMyStudentSemesterHistory(c *fiber.Ctx) error {
	uid := actorID(c)
	nisn := queryStr(c, "nisn")
	if uid == "" && nisn == "" {
		return c.Status(http.StatusUnauthorized).JSON(responses.Fail("UNAUTHORIZED", "identitas pengguna tidak ditemukan"))
	}

	res, err := h.useCase.GetStudentSemesterHistory(
		c.Context(),
		uid,
		nisn,
		queryStr(c, "class_name"),
		parseKKM(c),
	)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("HISTORY_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(res, "Riwayat perkembangan nilai per semester berhasil dimuat"))
}

func (h *GradeComponentHandler) ExportGradeJournalPDF(c *fiber.Ctx) error {
	scope := domain.ConfigScope{
		AcademicYear: queryStr(c, "academic_year"),
		Semester:     queryStr(c, "semester"),
		SubjectCode:  queryStr(c, "subject_code"),
		SubjectName:  queryStr(c, "subject_name"),
		ClassName:    queryStr(c, "class_name"),
	}
	grid, err := h.useCase.GetGrid(c.Context(), scope, parseKKM(c))
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("GRID_ERROR", err.Error()))
	}
	pdfBytes, err := BuildGradeJournalPDF(grid, "SMP Negeri 1 Prambon", actorName(c), time.Now())
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("PDF_ERROR", err.Error()))
	}
	suffix := time.Now().Format("20060102")
	if cls := strings.ReplaceAll(strings.TrimSpace(scope.ClassName), " ", "_"); cls != "" {
		suffix = cls + "_" + suffix
	}
	if sub := strings.ReplaceAll(strings.TrimSpace(scope.SubjectCode), " ", "_"); sub != "" {
		suffix = sub + "_" + suffix
	}
	c.Set("Content-Type", "application/pdf")
	c.Set("Content-Disposition", fmt.Sprintf(`attachment; filename="Jurnal_Nilai_%s.pdf"`, suffix))
	return c.Status(http.StatusOK).Send(pdfBytes)
}

func (h *GradeComponentHandler) InternalSyncGrades(c *fiber.Ctx) error {
	syncUC, ok := h.useCase.(domain.ExternalSyncUseCase)
	if !ok {
		return c.Status(http.StatusNotImplemented).JSON(responses.Fail("NOT_IMPLEMENTED", "fitur sinkronisasi internal belum tersedia"))
	}
	var req domain.BulkSaveDetailsRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("BAD_REQUEST", err.Error()))
	}
	res, err := syncUC.SyncExternalDetails(c.Context(), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("SYNC_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(res, "Nilai berhasil disinkronkan ke e-Rapor"))
}

func (h *GradeComponentHandler) InternalDeleteSyncedSource(c *fiber.Ctx) error {
	syncUC, ok := h.useCase.(domain.ExternalSyncUseCase)
	if !ok {
		return c.Status(http.StatusNotImplemented).JSON(responses.Fail("NOT_IMPLEMENTED", "fitur hapus sinkronisasi internal belum tersedia"))
	}
	sourceRefID := strings.Clone(strings.TrimSpace(c.Params("source_ref_id")))
	if sourceRefID == "" {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("BAD_REQUEST", "source_ref_id wajib diisi"))
	}
	deletedCount, err := syncUC.DeleteSyncedSource(c.Context(), sourceRefID, queryStr(c, "student_id"))
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("DELETE_SYNC_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(fiber.Map{"deleted_count": deletedCount}, "Nilai tersinkronisasi berhasil dihapus dari e-Rapor"))
}
