package http

import (
	"net/http"
	"strings"

	"github.com/gofiber/fiber/v2"
	"github.com/sso/sso-be/libraries/middleware"
	"github.com/sso/sso-be/libraries/responses"
	authdomain "github.com/sso/sso-be/sso/module/auth/domain"
	"github.com/sso/sso-be/sso/module/academic_calendar/domain"
)

type AcademicCalendarHandler struct {
	useCase domain.UseCase
}

func NewAcademicCalendarHandler(useCase domain.UseCase) *AcademicCalendarHandler {
	return &AcademicCalendarHandler{useCase: useCase}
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
	for _, key := range []string{"full_name", "name", "username"} {
		if v, ok := c.Locals(key).(string); ok && strings.TrimSpace(v) != "" {
			return strings.Clone(strings.TrimSpace(v))
		}
	}
	return "Admin"
}

func queryStr(c *fiber.Ctx, key string) string {
	return strings.Clone(strings.TrimSpace(c.Query(key)))
}

func paramStr(c *fiber.Ctx, key string) string {
	return strings.Clone(strings.TrimSpace(c.Params(key)))
}

func requireCalendarAdmin(c *fiber.Ctx) error {
	username, _ := c.Locals("username").(string)
	if actorRole(c) == "ADMIN" && strings.EqualFold(strings.TrimSpace(username), authdomain.CentralAdminUsername) {
		return c.Next()
	}
	return c.Status(http.StatusForbidden).JSON(
		responses.Fail("FORBIDDEN", "hanya Admin Sekolah yang dapat mengelola kalender pendidikan"),
	)
}

func (h *AcademicCalendarHandler) RegisterRoutes(app *fiber.App, authMw *middleware.AuthorizationMiddleware) {
	if authMw == nil {
		return
	}
	api := app.Group("/api/calendar", authMw.Authenticate())
	api.Get("/events", h.ListEvents)
	api.Post("/events", requireCalendarAdmin, h.CreateEvent)
	api.Put("/events/:id", requireCalendarAdmin, h.UpdateEvent)
	api.Delete("/events/:id", requireCalendarAdmin, h.DeleteEvent)
}

func (h *AcademicCalendarHandler) ListEvents(c *fiber.Ctx) error {
	list, err := h.useCase.ListEvents(c.Context(), actorRole(c), domain.EventFilter{
		FromDate: queryStr(c, "from"),
		ToDate:   queryStr(c, "to"),
		Category: queryStr(c, "category"),
	})
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("CALENDAR_LIST_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(list, "Daftar kegiatan kalender pendidikan berhasil dimuat"))
}

func (h *AcademicCalendarHandler) CreateEvent(c *fiber.Ctx) error {
	var req domain.SaveEventRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("INVALID_PAYLOAD", "payload JSON tidak valid"))
	}
	created, err := h.useCase.CreateEvent(c.Context(), actorID(c), actorName(c), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("CALENDAR_CREATE_ERROR", err.Error()))
	}
	return c.Status(http.StatusCreated).JSON(responses.Success(created, "Kegiatan kalender pendidikan berhasil ditambahkan"))
}

func (h *AcademicCalendarHandler) UpdateEvent(c *fiber.Ctx) error {
	var req domain.SaveEventRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("INVALID_PAYLOAD", "payload JSON tidak valid"))
	}
	updated, err := h.useCase.UpdateEvent(c.Context(), paramStr(c, "id"), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("CALENDAR_UPDATE_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(updated, "Kegiatan kalender pendidikan berhasil diperbarui"))
}

func (h *AcademicCalendarHandler) DeleteEvent(c *fiber.Ctx) error {
	if err := h.useCase.DeleteEvent(c.Context(), paramStr(c, "id")); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("CALENDAR_DELETE_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success[any](nil, "Kegiatan kalender pendidikan berhasil dihapus"))
}
