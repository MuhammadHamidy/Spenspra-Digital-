package http

import (
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/sso/sso-be/libraries/middleware"
	"github.com/sso/sso-be/libraries/responses"
	"github.com/sso/sso-be/sso/module/class_promotion/domain"
)

type Handler struct {
	useCase   domain.UseCase
	onMutated []func()
}

func NewHandler(useCase domain.UseCase) *Handler {
	return &Handler{useCase: useCase}
}

// SetCacheInvalidators registers callbacks (e.g. people/classes caches) invoked after execute or rollback.
func (h *Handler) SetCacheInvalidators(fns ...func()) {
	for _, fn := range fns {
		if fn != nil {
			h.onMutated = append(h.onMutated, fn)
		}
	}
}

func (h *Handler) notifyMutated() {
	for _, fn := range h.onMutated {
		if fn != nil {
			fn()
		}
	}
}

func actorID(c *fiber.Ctx) string {
	if v, ok := c.Locals(middleware.XUserIdKey).(string); ok {
		return strings.Clone(strings.TrimSpace(v))
	}
	return ""
}

func actorRole(c *fiber.Ctx) string {
	if v, ok := c.Locals("user_role").(string); ok {
		return strings.Clone(strings.ToUpper(strings.TrimSpace(v)))
	}
	return ""
}

func actorName(c *fiber.Ctx) string {
	if v, ok := c.Locals("full_name").(string); ok && strings.TrimSpace(v) != "" {
		return strings.Clone(strings.TrimSpace(v))
	}
	return strings.Clone(strings.TrimSpace(c.Get("X-User-Name")))
}

func (h *Handler) requirePromotionAdmin(c *fiber.Ctx) error {
	username, _ := c.Locals("username").(string)
	if actorRole(c) != "ADMIN" || !strings.EqualFold(strings.TrimSpace(username), "Admin_Spenspra") {
		return c.Status(http.StatusForbidden).JSON(responses.Fail("FORBIDDEN", "akses ditolak: hanya Admin Sekolah yang dapat mengelola kenaikan kelas"))
	}
	return c.Next()
}

func (h *Handler) RegisterRoutes(app *fiber.App, authMw *middleware.AuthorizationMiddleware) {
	if authMw == nil {
		return
	}
	api := app.Group("/api/admin/promotions", authMw.Authenticate(), h.requirePromotionAdmin)
	api.Get("/batches", h.ListBatches)
	api.Get("/batches/:id", h.GetBatchDetail)
	api.Post("/auto-map", h.AutoMap)
	api.Get("/template-excel", h.DownloadTemplateExcel)
	api.Post("/parse-excel", h.ParseExcel)
	api.Post("/dry-run", h.DryRun)
	api.Post("/execute", h.Execute)
	api.Post("/batches/:id/rollback", h.Rollback)
	api.Get("/students/:id/history", h.GetStudentHistory)
}

func (h *Handler) ListBatches(c *fiber.Ctx) error {
	list, err := h.useCase.ListBatches(c.Context())
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SYSTEM_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(list, "Riwayat batch kenaikan kelas berhasil dimuat"))
}

func (h *Handler) GetBatchDetail(c *fiber.Ctx) error {
	id := strings.Clone(strings.TrimSpace(c.Params("id")))
	detail, err := h.useCase.GetBatchDetail(c.Context(), id)
	if err != nil {
		return c.Status(http.StatusNotFound).JSON(responses.Fail("NOT_FOUND", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(detail, "Detail batch kenaikan kelas berhasil dimuat"))
}

func (h *Handler) AutoMap(c *fiber.Ctx) error {
	var req domain.AutoMapRequest
	_ = c.BodyParser(&req)
	items, err := h.useCase.BuildAutoMap(c.Context(), req)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SYSTEM_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(items, "Pemetaan auto-map kenaikan kelas berhasil disusun"))
}

func (h *Handler) DownloadTemplateExcel(c *fiber.Ctx) error {
	fromYear := strings.Clone(strings.TrimSpace(c.Query("from_year")))
	toYear := strings.Clone(strings.TrimSpace(c.Query("to_year")))
	bytesOut, err := h.useCase.GenerateTemplateExcel(c.Context(), fromYear, toYear)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SYSTEM_ERROR", err.Error()))
	}
	filename := fmt.Sprintf("Template_Kenaikan_Kelas_%s.xlsx", time.Now().Format("20060102"))
	c.Set("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
	c.Set("Content-Disposition", fmt.Sprintf("attachment; filename=%q", filename))
	return c.Status(http.StatusOK).Send(bytesOut)
}

func (h *Handler) ParseExcel(c *fiber.Ctx) error {
	fileHeader, err := c.FormFile("file")
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("BAD_REQUEST", "file Excel pemetaan kelas wajib dilampirkan"))
	}
	f, err := fileHeader.Open()
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("BAD_REQUEST", err.Error()))
	}
	defer f.Close()

	parsed, err := h.useCase.ParseExcelMapping(c.Context(), f)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("PARSE_FAILED", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(parsed, "File Excel pemetaan kelas berhasil dibaca"))
}

func (h *Handler) DryRun(c *fiber.Ctx) error {
	var req domain.PromotionPlanRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("BAD_REQUEST", err.Error()))
	}
	result, err := h.useCase.DryRun(c.Context(), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("VALIDATION_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(result, "Pratinjau (dry-run) kenaikan kelas siap diperiksa"))
}

func (h *Handler) Execute(c *fiber.Ctx) error {
	var req domain.PromotionPlanRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("BAD_REQUEST", err.Error()))
	}
	ctx := domain.WithAuthHeader(c.Context(), c.Get("Authorization"))
	batch, err := h.useCase.Execute(ctx, actorID(c), actorName(c), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("EXECUTION_FAILED", err.Error()))
	}
	h.notifyMutated()
	return c.Status(http.StatusCreated).JSON(responses.Success(batch, "Kenaikan kelas dan penyesuaian kode kelas berhasil diterapkan"))
}

func (h *Handler) Rollback(c *fiber.Ctx) error {
	id := strings.Clone(strings.TrimSpace(c.Params("id")))
	ctx := domain.WithAuthHeader(c.Context(), c.Get("Authorization"))
	batch, err := h.useCase.Rollback(ctx, id, actorID(c))
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("ROLLBACK_FAILED", err.Error()))
	}
	h.notifyMutated()
	return c.Status(http.StatusOK).JSON(responses.Success(batch, "Batch kenaikan kelas berhasil di-rollback"))
}

func (h *Handler) GetStudentHistory(c *fiber.Ctx) error {
	id := strings.Clone(strings.TrimSpace(c.Params("id")))
	rows, err := h.useCase.GetStudentHistory(c.Context(), id)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SYSTEM_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(rows, "Riwayat perpindahan kelas siswa berhasil dimuat"))
}
