package kebiasaan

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
				"message": "akses ditolak: hanya wali kelas, guru, dan staf sekolah yang dapat memonitor atau memvalidasi jurnal 7 kebiasaan",
			},
		})
	}
	return c.Next()
}

func resolvedStudentNISN(c *fiber.Ctx) string {
	if n := queryStr(c, "nisn"); n != "" && n != "-" {
		return n
	}
	if n := strings.TrimSpace(middleware.ActorNISN(c)); n != "" && n != "-" {
		return n
	}
	uname := middleware.ActorUsername(c)
	if strings.HasPrefix(strings.ToLower(uname), "siswa_") {
		return strings.TrimSpace(uname[len("siswa_"):])
	}
	return ""
}

func (h *Handler) RegisterRoutes(app *fiber.App, authMw *middleware.AuthMiddleware) {
	api := app.Group("/api/kesiswaan/kebiasaan", authMw.Authenticate())
	api.Get("/me", h.GetMyJournal)
	api.Get("/me/history", h.ListMyHistory)
	api.Put("/me", h.SaveMyJournal)
	api.Get("/monitoring", requireStaff, h.GetMonitoring)
	api.Get("/:id", h.GetByID)
	api.Put("/:id/validate", requireStaff, h.ValidateJournal)
}

func (h *Handler) GetMyJournal(c *fiber.Ctx) error {
	weekStart := queryStr(c, "week_start")
	j, err := h.uc.GetMyJournal(
		c.Context(),
		strings.Clone(c.Get("Authorization")),
		middleware.ActorID(c),
		resolvedStudentNISN(c),
		middleware.ActorName(c),
		middleware.ActorClassName(c),
		weekStart,
	)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "INTERNAL_ERROR", "message": err.Error()},
		})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    j,
	})
}

func (h *Handler) ListMyHistory(c *fiber.Ctx) error {
	list, err := h.uc.ListMyHistory(
		c.Context(),
		middleware.ActorID(c),
		resolvedStudentNISN(c),
		queryStr(c, "academic_year"),
		queryStr(c, "semester"),
	)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "INTERNAL_ERROR", "message": err.Error()},
		})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    list,
	})
}

func (h *Handler) SaveMyJournal(c *fiber.Ctx) error {
	var req SaveStudentHabitRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "BAD_REQUEST", "message": "Format data jurnal 7 kebiasaan tidak valid"},
		})
	}
	j, err := h.uc.SaveMyJournal(
		c.Context(),
		strings.Clone(c.Get("Authorization")),
		middleware.ActorID(c),
		resolvedStudentNISN(c),
		middleware.ActorName(c),
		middleware.ActorClassName(c),
		req,
	)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "VALIDATION_ERROR", "message": err.Error()},
		})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    j,
		"message": "Jurnal 7 kebiasaan berhasil disimpan",
	})
}

func (h *Handler) GetMonitoring(c *fiber.Ctx) error {
	res, err := h.uc.GetMonitoring(
		c.Context(),
		strings.Clone(c.Get("Authorization")),
		middleware.ActorRole(c),
		middleware.ActorClassName(c),
		MonitoringFilter{
			AcademicYear: queryStr(c, "academic_year"),
			Semester:     queryStr(c, "semester"),
			ClassName:    queryStr(c, "class_name"),
			WeekStart:    queryStr(c, "week_start"),
			DateFrom:     queryStr(c, "date_from"),
			DateTo:       queryStr(c, "date_to"),
			Status:       queryStr(c, "status"),
			Query:        queryStr(c, "q"),
		},
	)
	if err != nil {
		status := http.StatusInternalServerError
		if strings.Contains(strings.ToLower(err.Error()), "akses ditolak") {
			status = http.StatusForbidden
		}
		return c.Status(status).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "FORBIDDEN", "message": err.Error()},
		})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    res,
	})
}

func (h *Handler) GetByID(c *fiber.Ctx) error {
	j, err := h.uc.GetByID(
		c.Context(),
		strings.Clone(c.Get("Authorization")),
		middleware.ActorID(c),
		resolvedStudentNISN(c),
		middleware.ActorRole(c),
		middleware.ActorClassName(c),
		paramStr(c, "id"),
	)
	if err != nil {
		status := http.StatusBadRequest
		low := strings.ToLower(err.Error())
		if strings.Contains(low, "tidak ditemukan") {
			status = http.StatusNotFound
		} else if strings.Contains(low, "akses ditolak") {
			status = http.StatusForbidden
		}
		return c.Status(status).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "FETCH_ERROR", "message": err.Error()},
		})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    j,
	})
}

func (h *Handler) ValidateJournal(c *fiber.Ctx) error {
	var req ValidateHabitJournalRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "BAD_REQUEST", "message": "Format validasi wali kelas tidak valid"},
		})
	}
	j, err := h.uc.ValidateJournal(
		c.Context(),
		strings.Clone(c.Get("Authorization")),
		middleware.ActorID(c),
		middleware.ActorName(c),
		middleware.ActorRole(c),
		middleware.ActorClassName(c),
		paramStr(c, "id"),
		req,
	)
	if err != nil {
		status := http.StatusBadRequest
		low := strings.ToLower(err.Error())
		if strings.Contains(low, "tidak ditemukan") {
			status = http.StatusNotFound
		} else if strings.Contains(low, "akses ditolak") {
			status = http.StatusForbidden
		}
		return c.Status(status).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "VALIDATION_ERROR", "message": err.Error()},
		})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    j,
		"message": "Validasi dan tanda tangan wali kelas berhasil disimpan",
	})
}
