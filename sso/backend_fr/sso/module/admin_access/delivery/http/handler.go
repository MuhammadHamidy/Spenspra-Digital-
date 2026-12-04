package http

import (
	"net/http"
	"strconv"
	"strings"

	"github.com/gofiber/fiber/v2"
	"github.com/sso/sso-be/libraries/middleware"
	"github.com/sso/sso-be/libraries/responses"
	"github.com/sso/sso-be/sso/module/admin_access/domain"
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

func requireSuperAdmin(c *fiber.Ctx) error {
	if actorRole(c) != "SUPER_ADMIN" {
		return c.Status(http.StatusForbidden).JSON(responses.Fail("FORBIDDEN", "akses ditolak: hanya Super Admin yang dapat mengelola delegasi hak modul admin"))
	}
	return c.Next()
}

func (h *AdminAccessHandler) RegisterRoutes(app *fiber.App, authMw *middleware.AuthorizationMiddleware) {
	if authMw == nil {
		return
	}
	api := app.Group("/api", authMw.Authenticate())

	api.Get("/me/access", h.GetMyAccess)
	api.Get("/admin/modules", h.GetModuleCatalog)
	api.Get("/admin/permissions", requireSuperAdmin, h.ListAllPermissions)
	api.Get("/admin/permissions/:user_id", h.GetUserPermissions)
	api.Put("/admin/permissions/:user_id", requireSuperAdmin, h.UpdateUserPermissions)

	api.Get("/notifications", h.GetNotifications)
	api.Put("/notifications/read-all", h.MarkAllNotificationsRead)
	api.Put("/notifications/:id/read", h.MarkNotificationRead)
}

func (h *AdminAccessHandler) GetMyAccess(c *fiber.Ctx) error {
	res, err := h.useCase.GetMyAccess(c.Context(), actorID(c), actorRole(c))
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SYSTEM_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(res, "Data hak akses modul berhasil dimuat"))
}

func (h *AdminAccessHandler) GetModuleCatalog(c *fiber.Ctx) error {
	return c.Status(http.StatusOK).JSON(responses.Success(h.useCase.GetModuleCatalog(), "Daftar modul Admin Hub berhasil dimuat"))
}

func (h *AdminAccessHandler) ListAllPermissions(c *fiber.Ctx) error {
	list, err := h.useCase.ListAllPermissions(c.Context())
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SYSTEM_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(list, "Daftar delegasi sub-admin berhasil dimuat"))
}

func (h *AdminAccessHandler) GetUserPermissions(c *fiber.Ctx) error {
	targetUserID := strings.Clone(strings.TrimSpace(c.Params("user_id")))
	if actorRole(c) != "SUPER_ADMIN" && !strings.EqualFold(actorID(c), targetUserID) {
		return c.Status(http.StatusForbidden).JSON(responses.Fail("FORBIDDEN", "akses ditolak: hanya Super Admin atau pemilik akun yang dapat melihat izin ini"))
	}
	list, err := h.useCase.GetUserPermissions(c.Context(), targetUserID)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("BAD_REQUEST", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(list, "Detail hak modul pengguna berhasil dimuat"))
}

func (h *AdminAccessHandler) UpdateUserPermissions(c *fiber.Ctx) error {
	targetUserID := strings.Clone(strings.TrimSpace(c.Params("user_id")))
	var req domain.UpdateUserPermissionsRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("BAD_REQUEST", err.Error()))
	}
	updated, err := h.useCase.UpdateUserPermissions(c.Context(), targetUserID, actorID(c), req.Permissions)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("BAD_REQUEST", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(updated, "Delegasi hak sub-admin berhasil diperbarui"))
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
