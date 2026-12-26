package http

import (
	"net/http"
	"strconv"
	"strings"

	"github.com/gofiber/fiber/v2"
	"github.com/sso/sso-be/libraries/middleware"
	"github.com/sso/sso-be/libraries/responses"
	"github.com/sso/sso-be/sso/module/admin_access/domain"
	authdomain "github.com/sso/sso-be/sso/module/auth/domain"
)

type AdminAccessHandler struct {
	useCase domain.UseCase
}

func NewAdminAccessHandler(useCase domain.UseCase) *AdminAccessHandler {
	return &AdminAccessHandler{useCase: useCase}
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

func actorUsername(c *fiber.Ctx) string {
	if v, ok := c.Locals("username").(string); ok {
		return strings.Clone(strings.TrimSpace(v))
	}
	return ""
}

func isCentralAdminActor(c *fiber.Ctx) bool {
	return actorRole(c) == "ADMIN" && strings.EqualFold(actorUsername(c), authdomain.CentralAdminUsername)
}

func (h *AdminAccessHandler) RegisterRoutes(app *fiber.App, authMw *middleware.AuthorizationMiddleware) {
	if authMw == nil {
		return
	}
	auth := authMw.Authenticate()
	app.Get("/api/me/access", auth, h.GetMyAccess)
	app.Get("/api/me/positions", auth, h.GetMyPositions)
	app.Get("/api/admin/modules", auth, h.GetModuleCatalog)
	app.Get("/api/admin/positions/catalog", auth, h.GetPositionCatalog)
	app.Get("/api/admin/positions", auth, h.ListSchoolPositions)
	app.Post("/api/admin/positions", auth, h.AssignSchoolPosition)
	app.Delete("/api/admin/positions/:id", auth, h.DeleteSchoolPosition)
	app.Get("/api/notifications", auth, h.GetNotifications)
	app.Put("/api/notifications/read-all", auth, h.MarkAllNotificationsRead)
	app.Put("/api/notifications/:id/read", auth, h.MarkNotificationRead)
}

func (h *AdminAccessHandler) GetMyAccess(c *fiber.Ctx) error {
	role := actorRole(c)
	if role == "ADMIN" && !strings.EqualFold(actorUsername(c), authdomain.CentralAdminUsername) {
		role = ""
	}
	res, err := h.useCase.GetMyAccess(c.Context(), actorID(c), role)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SYSTEM_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(res, "Data hak akses modul berhasil dimuat"))
}

func (h *AdminAccessHandler) GetMyPositions(c *fiber.Ctx) error {
	list, err := h.useCase.ListUserPositions(c.Context(), actorID(c))
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SYSTEM_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(list, "Daftar jabatan pengguna berhasil dimuat"))
}

func (h *AdminAccessHandler) GetPositionCatalog(c *fiber.Ctx) error {
	return c.Status(http.StatusOK).JSON(responses.Success(h.useCase.GetPositionCatalog(), "Katalog jabatan sekolah berhasil dimuat"))
}

func (h *AdminAccessHandler) ListSchoolPositions(c *fiber.Ctx) error {
	ay := strings.Clone(strings.TrimSpace(c.Query("academic_year")))
	code := strings.Clone(strings.TrimSpace(c.Query("position_code")))
	list, err := h.useCase.ListSchoolPositions(c.Context(), ay, code)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SYSTEM_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(list, "Daftar Struktur Jabatan Sekolah berhasil dimuat"))
}

func (h *AdminAccessHandler) AssignSchoolPosition(c *fiber.Ctx) error {
	if !isCentralAdminActor(c) {
		return c.Status(http.StatusForbidden).JSON(responses.Fail("FORBIDDEN", "Hanya Admin Utama yang dapat mengatur Struktur Jabatan Sekolah"))
	}
	var req domain.AssignPositionRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("VALIDATION_ERROR", "Format permintaan tidak valid"))
	}
	pos, err := h.useCase.AssignSchoolPosition(c.Context(), actorID(c), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("VALIDATION_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(pos, "Jabatan sekolah berhasil ditetapkan"))
}

func (h *AdminAccessHandler) DeleteSchoolPosition(c *fiber.Ctx) error {
	if !isCentralAdminActor(c) {
		return c.Status(http.StatusForbidden).JSON(responses.Fail("FORBIDDEN", "Hanya Admin Utama yang dapat menghapus penugasan jabatan"))
	}
	id := strings.Clone(strings.TrimSpace(c.Params("id")))
	if err := h.useCase.DeleteSchoolPosition(c.Context(), id); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("VALIDATION_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(fiber.Map{"deleted": true}, "Penugasan jabatan berhasil dicabut"))
}

func (h *AdminAccessHandler) GetModuleCatalog(c *fiber.Ctx) error {
	return c.Status(http.StatusOK).JSON(responses.Success(h.useCase.GetModuleCatalog(), "Daftar modul Admin Hub berhasil dimuat"))
}

func (h *AdminAccessHandler) GetNotifications(c *fiber.Ctx) error {
	limit, _ := strconv.Atoi(c.Query("limit", "30"))
	list, err := h.useCase.GetNotifications(c.Context(), actorID(c), limit)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SYSTEM_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(list, "Notifikasi berhasil dimuat"))
}

func (h *AdminAccessHandler) MarkNotificationRead(c *fiber.Ctx) error {
	id := strings.Clone(strings.TrimSpace(c.Params("id")))
	if err := h.useCase.MarkNotificationRead(c.Context(), id, actorID(c)); err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SYSTEM_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(fiber.Map{"read": true}, "Notifikasi ditandai sudah dibaca"))
}

func (h *AdminAccessHandler) MarkAllNotificationsRead(c *fiber.Ctx) error {
	if err := h.useCase.MarkAllNotificationsRead(c.Context(), actorID(c)); err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SYSTEM_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(fiber.Map{"read_all": true}, "Semua notifikasi ditandai sudah dibaca"))
}
