package ekskul

import (
	"net/http"
	"strings"

	"github.com/gofiber/fiber/v2"
	"github.com/spenspra/kesiswaan-be/internal/middleware"
)

type Handler struct {
	uc UseCase
}

func NewHandler(uc UseCase) *Handler {
	return &Handler{uc: uc}
}

func queryStr(c *fiber.Ctx, key string) string {
	return strings.Clone(strings.TrimSpace(c.Query(key)))
}

func paramStr(c *fiber.Ctx, key string) string {
	return strings.Clone(strings.TrimSpace(c.Params(key)))
}

func requireStaff(c *fiber.Ctx) error {
	if !middleware.IsStaffRole(middleware.ActorRole(c)) {
		return c.Status(http.StatusForbidden).JSON(fiber.Map{
			"success": false,
			"error": fiber.Map{
				"code":    "FORBIDDEN",
				"message": "akses ditolak: hanya guru, pembina, atau admin sekolah yang diizinkan",
			},
		})
	}
	return c.Next()
}

func resolvedStudentNISN(c *fiber.Ctx) string {
	if n := queryStr(c, "nisn"); n != "" {
		return n
	}
	if n := middleware.ActorNISN(c); n != "" {
		return n
	}
	uname := middleware.ActorUsername(c)
	if strings.HasPrefix(strings.ToLower(uname), "siswa_") {
		return strings.TrimSpace(uname[len("siswa_"):])
	}
	return ""
}

func (h *Handler) RegisterRoutes(app *fiber.App, authMw *middleware.AuthMiddleware) {
	api := app.Group("/api/kesiswaan/ekskul", authMw.Authenticate())

	api.Get("/", h.ListExtracurriculars)
	api.Get("/calendar", h.ListCalendarEvents)
	api.Get("/sessions", h.ListSessions)
	api.Post("/sessions", requireStaff, h.CreateSession)
	api.Put("/sessions/:id", requireStaff, h.UpdateSession)
	api.Delete("/sessions/:id", requireStaff, h.DeleteSession)
	api.Post("/", requireStaff, h.CreateExtracurricular)
	api.Put("/:id", requireStaff, h.UpdateExtracurricular)
	api.Delete("/:id", requireStaff, h.DeleteExtracurricular)

	api.Get("/enrollments/me", h.ListMyEnrollments)
	api.Post("/enrollments/self", h.EnrollStudentSelf)
	api.Get("/enrollments", requireStaff, h.ListEnrollments)
	api.Post("/enrollments", requireStaff, h.EnrollStudentByStaff)
	api.Patch("/enrollments/:id/review", requireStaff, h.ReviewEnrollment)
	api.Delete("/enrollments/:id", h.RemoveEnrollment)
}

func (h *Handler) ListExtracurriculars(c *fiber.Ctx) error {
	activeOnly := strings.EqualFold(queryStr(c, "active_only"), "true")
	list, err := h.uc.ListExtracurriculars(c.Context(), middleware.ActorID(c), resolvedStudentNISN(c), activeOnly)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{"success": true, "data": list})
}

func (h *Handler) CreateExtracurricular(c *fiber.Ctx) error {
	var req SaveExtracurricularRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	item, err := h.uc.CreateExtracurricular(c.Context(), middleware.ActorID(c), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	return c.Status(http.StatusCreated).JSON(fiber.Map{"success": true, "data": item})
}

func (h *Handler) UpdateExtracurricular(c *fiber.Ctx) error {
	var req SaveExtracurricularRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	item, err := h.uc.UpdateExtracurricular(c.Context(), paramStr(c, "id"), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{"success": true, "data": item})
}

func (h *Handler) DeleteExtracurricular(c *fiber.Ctx) error {
	if err := h.uc.DeleteExtracurricular(c.Context(), paramStr(c, "id")); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{"success": true})
}

func (h *Handler) ListMyEnrollments(c *fiber.Ctx) error {
	list, err := h.uc.ListMyEnrollments(c.Context(), middleware.ActorID(c), resolvedStudentNISN(c))
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{"success": true, "data": list})
}

func (h *Handler) ListEnrollments(c *fiber.Ctx) error {
	list, err := h.uc.ListEnrollments(c.Context(), EnrollmentFilter{
		ExtracurricularID: queryStr(c, "extracurricular_id"),
		Status:            queryStr(c, "status"),
		ClassName:         queryStr(c, "class_name"),
	})
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{"success": true, "data": list})
}

func (h *Handler) EnrollStudentSelf(c *fiber.Ctx) error {
	var req EnrollSelfRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	en, err := h.uc.EnrollStudentSelf(
		c.Context(),
		middleware.ActorID(c),
		middleware.ActorName(c),
		resolvedStudentNISN(c),
		middleware.ActorClassName(c),
		req,
	)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	return c.Status(http.StatusCreated).JSON(fiber.Map{"success": true, "data": en})
}

func (h *Handler) EnrollStudentByStaff(c *fiber.Ctx) error {
	var req EnrollByStaffRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	en, err := h.uc.EnrollStudentByStaff(c.Context(), middleware.ActorID(c), middleware.ActorName(c), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	return c.Status(http.StatusCreated).JSON(fiber.Map{"success": true, "data": en})
}

func (h *Handler) ReviewEnrollment(c *fiber.Ctx) error {
	var req ReviewEnrollmentRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	en, err := h.uc.ReviewEnrollment(c.Context(), middleware.ActorID(c), middleware.ActorName(c), paramStr(c, "id"), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{"success": true, "data": en})
}

func (h *Handler) RemoveEnrollment(c *fiber.Ctx) error {
	if err := h.uc.RemoveEnrollment(c.Context(), middleware.ActorID(c), middleware.ActorRole(c), paramStr(c, "id")); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{"success": true})
}

func (h *Handler) ListCalendarEvents(c *fiber.Ctx) error {
	enrolledOnly := strings.EqualFold(queryStr(c, "enrolled_only"), "true")
	list, err := h.uc.ListCalendarEvents(c.Context(), middleware.ActorID(c), resolvedStudentNISN(c), CalendarFilter{
		FromDate:          queryStr(c, "from"),
		ToDate:            queryStr(c, "to"),
		ExtracurricularID: queryStr(c, "extracurricular_id"),
		EnrolledOnly:      enrolledOnly,
	})
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{"success": true, "data": list})
}

func (h *Handler) ListSessions(c *fiber.Ctx) error {
	list, err := h.uc.ListSessions(c.Context(), SessionFilter{
		ExtracurricularID: queryStr(c, "extracurricular_id"),
		FromDate:          queryStr(c, "from"),
		ToDate:            queryStr(c, "to"),
	})
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{"success": true, "data": list})
}

func (h *Handler) CreateSession(c *fiber.Ctx) error {
	var req SaveSessionRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	item, err := h.uc.CreateSession(c.Context(), middleware.ActorID(c), middleware.ActorName(c), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	return c.Status(http.StatusCreated).JSON(fiber.Map{"success": true, "data": item})
}

func (h *Handler) UpdateSession(c *fiber.Ctx) error {
	var req SaveSessionRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	item, err := h.uc.UpdateSession(c.Context(), paramStr(c, "id"), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{"success": true, "data": item})
}

func (h *Handler) DeleteSession(c *fiber.Ctx) error {
	if err := h.uc.DeleteSession(c.Context(), paramStr(c, "id")); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{"success": true})
}
