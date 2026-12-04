package http

import (
	"net/http"
	"strings"

	"github.com/gofiber/fiber/v2"
	"github.com/rapor/rapor-be/libraries/middleware"
	"github.com/rapor/rapor-be/libraries/responses"
	"github.com/rapor/rapor-be/rapor/module/parent_wa/domain"
)

type ParentWAHandler struct {
	useCase domain.UseCase
}

func NewParentWAHandler(useCase domain.UseCase) *ParentWAHandler {
	return &ParentWAHandler{useCase: useCase}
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

func requireStaff(c *fiber.Ctx) error {
	r := actorRole(c)
	if r == "" || r == "SISWA" || r == "STUDENT" {
		return c.Status(http.StatusForbidden).JSON(responses.Fail("FORBIDDEN", "akses ditolak: hanya guru, wali kelas, piket, atau admin e-Rapor yang diizinkan"))
	}
	return c.Next()
}

func queryStr(c *fiber.Ctx, key string) string {
	return strings.Clone(strings.TrimSpace(c.Query(key)))
}

func paramStr(c *fiber.Ctx, key string) string {
	return strings.Clone(strings.TrimSpace(c.Params(key)))
}

func (h *ParentWAHandler) RegisterRoutes(app *fiber.App, authMw *middleware.AuthorizationMiddleware) {
	if authMw != nil {
		api := app.Group("/api/presensi/wa", authMw.Authenticate(), requireStaff)
		api.Get("/schedules", h.ListSchedules)
		api.Put("/schedules", h.SaveSchedules)
		api.Get("/preview", h.Preview)
		api.Post("/dispatch", h.Dispatch)
		api.Get("/logs", h.ListLogs)
		api.Post("/logs/:id/retry", h.RetryLog)
	} else {
		app.Get("/api/presensi/wa/schedules", h.ListSchedules)
		app.Put("/api/presensi/wa/schedules", h.SaveSchedules)
		app.Get("/api/presensi/wa/preview", h.Preview)
		app.Post("/api/presensi/wa/dispatch", h.Dispatch)
		app.Get("/api/presensi/wa/logs", h.ListLogs)
		app.Post("/api/presensi/wa/logs/:id/retry", h.RetryLog)
	}
}

func (h *ParentWAHandler) ListSchedules(c *fiber.Ctx) error {
	list, err := h.useCase.ListSchedules(c.Context())
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("WA_SCHEDULE_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(list, "Jadwal kirim otomatis WA jam pulang berhasil dimuat"))
}

func (h *ParentWAHandler) SaveSchedules(c *fiber.Ctx) error {
	var body struct {
		Items []domain.SaveScheduleItem `json:"items"`
	}
	if err := c.BodyParser(&body); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("BAD_REQUEST", err.Error()))
	}
	res, err := h.useCase.SaveSchedules(c.Context(), body.Items, actorID(c))
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("SAVE_WA_SCHEDULE_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(res, "Jadwal kirim WA jam pulang berhasil diperbarui"))
}

func (h *ParentWAHandler) Preview(c *fiber.Ctx) error {
	list, err := h.useCase.PreviewDailyReports(
		c.Context(),
		queryStr(c, "report_date"),
		queryStr(c, "class_name"),
	)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("WA_PREVIEW_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(list, "Pratinjau laporan harian WA orang tua berhasil disusun"))
}

func (h *ParentWAHandler) Dispatch(c *fiber.Ctx) error {
	var req domain.DispatchRequest
	_ = c.BodyParser(&req)
	if strings.TrimSpace(req.ReportDate) == "" {
		req.ReportDate = queryStr(c, "report_date")
	}
	if strings.TrimSpace(req.ClassName) == "" {
		req.ClassName = queryStr(c, "class_name")
	}

	res, err := h.useCase.DispatchDailyReports(c.Context(), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("WA_DISPATCH_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(res, "Pengiriman laporan WA orang tua telah dijadwalkan/diproses"))
}

func (h *ParentWAHandler) ListLogs(c *fiber.Ctx) error {
	res, err := h.useCase.ListLogs(c.Context(), domain.LogFilter{
		ReportDate: queryStr(c, "report_date"),
		ClassName:  queryStr(c, "class_name"),
		Status:     queryStr(c, "status"),
	})
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("WA_LOGS_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(res, "Log pengiriman WA orang tua berhasil dimuat"))
}

func (h *ParentWAHandler) RetryLog(c *fiber.Ctx) error {
	res, err := h.useCase.RetryLog(c.Context(), paramStr(c, "id"))
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("WA_RETRY_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(res, "Pengiriman ulang pesan WA berhasil dijadwalkan"))
}
