package ketertiban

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

func requireDisciplineManager(c *fiber.Ctx) error {
	if !middleware.CanManageDiscipline(middleware.ActorRole(c)) {
		return c.Status(http.StatusForbidden).JSON(fiber.Map{
			"success": false,
			"error": fiber.Map{
				"code":    "FORBIDDEN",
				"message": "akses ditolak: hanya Guru BK, Tim Ketertiban, Kesiswaan, atau Admin yang diizinkan mengelola poin & katalog pelanggaran",
			},
		})
	}
	return c.Next()
}

func requireStaff(c *fiber.Ctx) error {
	if !middleware.IsStaffRole(middleware.ActorRole(c)) {
		return c.Status(http.StatusForbidden).JSON(fiber.Map{
			"success": false,
			"error": fiber.Map{
				"code":    "FORBIDDEN",
				"message": "akses ditolak: hanya staf sekolah yang diizinkan",
			},
		})
	}
	return c.Next()
}

func requireAchievementRecorder(c *fiber.Ctx) error {
	if !middleware.CanRecordAchievement(middleware.ActorRole(c)) {
		return c.Status(http.StatusForbidden).JSON(fiber.Map{
			"success": false,
			"error": fiber.Map{
				"code":    "FORBIDDEN",
				"message": "akses ditolak: hanya guru, wali kelas, BK/Ketertiban, atau admin yang diizinkan mencatat prestasi",
			},
		})
	}
	return c.Next()
}

func resolvedStudentNISN(c *fiber.Ctx) string {
	if n := queryStr(c, "nisn"); n != "" {
		return n
	}
	uname := middleware.ActorUsername(c)
	if strings.HasPrefix(strings.ToLower(uname), "siswa_") {
		return strings.TrimSpace(uname[len("siswa_"):])
	}
	return ""
}

func (h *Handler) RegisterRoutes(app *fiber.App, authMw *middleware.AuthMiddleware) {
	api := app.Group("/api/kesiswaan", authMw.Authenticate())
	ketertibanAPI := app.Group("/api/kesiswaan/ketertiban", authMw.Authenticate())

	// Legacy routes remain available while clients move to the Ketertiban namespace.
	api.Get("/discipline/categories", h.ListCategories)
	api.Post("/discipline/categories", requireDisciplineManager, h.CreateCategory)
	api.Put("/discipline/categories/:id", requireDisciplineManager, h.UpdateCategory)
	api.Delete("/discipline/categories/:id", requireDisciplineManager, h.DeleteCategory)

	// Catatan Pelanggaran Siswa (#10)
	api.Get("/discipline/me", h.GetMyViolations)
	api.Get("/discipline/violations", requireStaff, h.ListViolations)
	api.Post("/discipline/violations", requireDisciplineManager, h.RecordViolation)
	api.Delete("/discipline/violations/:id", requireDisciplineManager, h.DeleteViolation)
	api.Get("/discipline/summary", requireStaff, h.GetDisciplineSummary)

	// Catatan Prestasi Siswa (#8)
	api.Get("/achievements/me", h.GetMyAchievements)
	api.Get("/achievements", requireStaff, h.ListAchievements)
	api.Post("/achievements", requireAchievementRecorder, h.RecordAchievement)
	api.Delete("/achievements/:id", requireAchievementRecorder, h.DeleteAchievement)

	ketertibanAPI.Get("/categories", h.ListCategories)
	ketertibanAPI.Post("/categories", requireDisciplineManager, h.CreateCategory)
	ketertibanAPI.Put("/categories/:id", requireDisciplineManager, h.UpdateCategory)
	ketertibanAPI.Delete("/categories/:id", requireDisciplineManager, h.DeleteCategory)
	ketertibanAPI.Get("/me", h.GetMyViolations)
	ketertibanAPI.Get("/violations", requireStaff, h.ListViolations)
	ketertibanAPI.Post("/violations", requireDisciplineManager, h.RecordViolation)
	ketertibanAPI.Delete("/violations/:id", requireDisciplineManager, h.DeleteViolation)
	ketertibanAPI.Get("/summary", requireStaff, h.GetDisciplineSummary)
	ketertibanAPI.Get("/achievements/me", h.GetMyAchievements)
	ketertibanAPI.Get("/achievements", requireStaff, h.ListAchievements)
	ketertibanAPI.Post("/achievements", requireAchievementRecorder, h.RecordAchievement)
	ketertibanAPI.Delete("/achievements/:id", requireAchievementRecorder, h.DeleteAchievement)
}

func (h *Handler) ListCategories(c *fiber.Ctx) error {
	activeOnly := strings.EqualFold(queryStr(c, "active_only"), "true")
	list, err := h.uc.ListCategories(c.Context(), activeOnly)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{"success": true, "data": list})
}

func (h *Handler) CreateCategory(c *fiber.Ctx) error {
	var req SaveCategoryRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	cat, err := h.uc.CreateCategory(c.Context(), middleware.ActorID(c), middleware.ActorName(c), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	return c.Status(http.StatusCreated).JSON(fiber.Map{"success": true, "data": cat})
}

func (h *Handler) UpdateCategory(c *fiber.Ctx) error {
	var req SaveCategoryRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	cat, err := h.uc.UpdateCategory(c.Context(), paramStr(c, "id"), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{"success": true, "data": cat})
}

func (h *Handler) DeleteCategory(c *fiber.Ctx) error {
	if err := h.uc.DeleteCategory(c.Context(), paramStr(c, "id")); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{"success": true})
}

func (h *Handler) GetMyViolations(c *fiber.Ctx) error {
	res, err := h.uc.GetMyViolations(
		c.Context(),
		middleware.ActorID(c),
		resolvedStudentNISN(c),
		queryStr(c, "academic_year"),
		queryStr(c, "semester"),
	)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{"success": true, "data": res})
}

func (h *Handler) ListViolations(c *fiber.Ctx) error {
	list, err := h.uc.ListViolations(c.Context(), ViolationFilter{
		AcademicYear: queryStr(c, "academic_year"),
		Semester:     queryStr(c, "semester"),
		ClassName:    queryStr(c, "class_name"),
		StudentID:    queryStr(c, "student_id"),
		NISN:         queryStr(c, "nisn"),
		Level:        queryStr(c, "level"),
	})
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{"success": true, "data": list})
}

func (h *Handler) RecordViolation(c *fiber.Ctx) error {
	var req RecordViolationRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	res, err := h.uc.RecordViolation(c.Context(), middleware.ActorID(c), middleware.ActorName(c), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	return c.Status(http.StatusCreated).JSON(fiber.Map{"success": true, "data": res})
}

func (h *Handler) DeleteViolation(c *fiber.Ctx) error {
	if err := h.uc.DeleteViolation(c.Context(), paramStr(c, "id")); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{"success": true})
}

func (h *Handler) GetDisciplineSummary(c *fiber.Ctx) error {
	sum, err := h.uc.GetDisciplineSummary(c.Context(), queryStr(c, "academic_year"), queryStr(c, "semester"))
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{"success": true, "data": sum})
}

func (h *Handler) GetMyAchievements(c *fiber.Ctx) error {
	list, err := h.uc.GetMyAchievements(c.Context(), middleware.ActorID(c), resolvedStudentNISN(c))
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{"success": true, "data": list})
}

func (h *Handler) ListAchievements(c *fiber.Ctx) error {
	list, err := h.uc.ListAchievements(c.Context(), AchievementFilter{
		AcademicYear: queryStr(c, "academic_year"),
		Semester:     queryStr(c, "semester"),
		ClassName:    queryStr(c, "class_name"),
		StudentID:    queryStr(c, "student_id"),
		NISN:         queryStr(c, "nisn"),
		Level:        queryStr(c, "level"),
	})
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{"success": true, "data": list})
}

func (h *Handler) RecordAchievement(c *fiber.Ctx) error {
	var req SaveAchievementRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	ach, err := h.uc.RecordAchievement(c.Context(), middleware.ActorID(c), middleware.ActorName(c), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	return c.Status(http.StatusCreated).JSON(fiber.Map{"success": true, "data": ach})
}

func (h *Handler) DeleteAchievement(c *fiber.Ctx) error {
	if err := h.uc.DeleteAchievement(c.Context(), paramStr(c, "id")); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{"success": true})
}
