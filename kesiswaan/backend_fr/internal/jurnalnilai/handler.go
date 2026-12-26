package jurnalnilai

import (
	"fmt"
	"net/http"
	"strings"
	"time"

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
				"message": "akses ditolak: hanya guru dan staf sekolah yang diizinkan mengelola jurnal nilai harian",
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
	api := app.Group("/api/kesiswaan/jurnal-nilai", authMw.Authenticate())
	api.Get("/me", h.GetMyDailyGrades)
	api.Get("/grid", requireStaff, h.GetGrid)
	api.Get("/export-pdf", requireStaff, h.ExportPDF)
	api.Post("/columns", requireStaff, h.CreateColumn)
	api.Put("/columns/:id", requireStaff, h.UpdateColumn)
	api.Delete("/columns/:id", requireStaff, h.DeleteColumn)
	api.Post("/scores/bulk", requireStaff, h.BulkSaveScores)
	api.Post("/sync-rapor", requireStaff, h.SyncGridToRapor)
}

func (h *Handler) GetGrid(c *fiber.Ctx) error {
	res, err := h.uc.GetGrid(c.Context(), GridFilter{
		AcademicYear: queryStr(c, "academic_year"),
		Semester:     queryStr(c, "semester"),
		ClassName:    queryStr(c, "class_name"),
		SubjectCode:  queryStr(c, "subject_code"),
		SubjectName:  queryStr(c, "subject_name"),
	})
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "INTERNAL_ERROR", "message": err.Error()},
		})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    res,
		"message": "Grid jurnal nilai harian berhasil dimuat",
	})
}

func (h *Handler) CreateColumn(c *fiber.Ctx) error {
	var req SaveColumnRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "BAD_REQUEST", "message": "Format kolom penilaian tidak valid"},
		})
	}
	col, err := h.uc.CreateColumn(c.Context(), middleware.ActorID(c), middleware.ActorName(c), middleware.ActorRole(c), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "VALIDATION_ERROR", "message": err.Error()},
		})
	}
	return c.Status(http.StatusCreated).JSON(fiber.Map{
		"success": true,
		"data":    col,
		"message": "Kolom penilaian custom berhasil ditambahkan",
	})
}

func (h *Handler) UpdateColumn(c *fiber.Ctx) error {
	var req SaveColumnRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "BAD_REQUEST", "message": "Format kolom penilaian tidak valid"},
		})
	}
	col, err := h.uc.UpdateColumn(c.Context(), middleware.ActorID(c), middleware.ActorRole(c), paramStr(c, "id"), req)
	if err != nil {
		status := http.StatusBadRequest
		if strings.Contains(strings.ToLower(err.Error()), "tidak ditemukan") {
			status = http.StatusNotFound
		} else if strings.Contains(strings.ToLower(err.Error()), "hanya dapat") {
			status = http.StatusForbidden
		}
		return c.Status(status).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "UPDATE_ERROR", "message": err.Error()},
		})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    col,
		"message": "Kolom penilaian custom berhasil diperbarui",
	})
}

func (h *Handler) DeleteColumn(c *fiber.Ctx) error {
	err := h.uc.DeleteColumn(c.Context(), middleware.ActorID(c), middleware.ActorRole(c), paramStr(c, "id"))
	if err != nil {
		status := http.StatusBadRequest
		if strings.Contains(strings.ToLower(err.Error()), "tidak ditemukan") {
			status = http.StatusNotFound
		} else if strings.Contains(strings.ToLower(err.Error()), "hanya dapat") {
			status = http.StatusForbidden
		}
		return c.Status(status).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "DELETE_ERROR", "message": err.Error()},
		})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{
		"success": true,
		"message": "Kolom penilaian custom berhasil dihapus",
	})
}

func (h *Handler) BulkSaveScores(c *fiber.Ctx) error {
	var req BulkSaveScoresRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "BAD_REQUEST", "message": "Format input nilai tidak valid"},
		})
	}
	grid, err := h.uc.BulkSaveScores(c.Context(), middleware.ActorID(c), middleware.ActorName(c), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "SAVE_ERROR", "message": err.Error()},
		})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    grid,
		"message": "Nilai harian & praktik berhasil disimpan",
	})
}

func (h *Handler) GetMyDailyGrades(c *fiber.Ctx) error {
	res, err := h.uc.GetMyDailyGrades(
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
		"data":    res,
		"message": "Jurnal nilai harian siswa berhasil dimuat",
	})
}

func (h *Handler) ExportPDF(c *fiber.Ctx) error {
	filter := GridFilter{
		AcademicYear: queryStr(c, "academic_year"),
		Semester:     queryStr(c, "semester"),
		ClassName:    queryStr(c, "class_name"),
		SubjectCode:  queryStr(c, "subject_code"),
		SubjectName:  queryStr(c, "subject_name"),
	}
	grid, err := h.uc.GetGrid(c.Context(), filter)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "INTERNAL_ERROR", "message": err.Error()},
		})
	}
	pdfBytes, err := BuildDailyGradeJournalPDF(grid, "SMP Negeri 1 Prambon", middleware.ActorName(c), time.Now())
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "PDF_ERROR", "message": err.Error()},
		})
	}
	suffix := time.Now().Format("20060102")
	if cls := strings.ReplaceAll(strings.TrimSpace(filter.ClassName), " ", "_"); cls != "" {
		suffix = cls + "_" + suffix
	}
	c.Set("Content-Type", "application/pdf")
	c.Set("Content-Disposition", fmt.Sprintf(`attachment; filename="Jurnal_Nilai_Harian_%s.pdf"`, suffix))
	return c.Status(http.StatusOK).Send(pdfBytes)
}

func (h *Handler) SyncGridToRapor(c *fiber.Ctx) error {
	syncUC, ok := h.uc.(RaporSyncUseCase)
	if !ok {
		return c.Status(http.StatusNotImplemented).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "NOT_IMPLEMENTED", "message": "fitur sinkronisasi ke e-Rapor belum tersedia"},
		})
	}
	var req GridFilter
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "BAD_REQUEST", "message": "Format permintaan sinkronisasi tidak valid"},
		})
	}
	count, err := syncUC.SyncGridToRapor(c.Context(), middleware.ActorID(c), middleware.ActorName(c), req)
	if err != nil {
		return c.Status(http.StatusBadGateway).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "SYNC_ERROR", "message": err.Error()},
		})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    fiber.Map{"synced_count": count},
		"message": fmt.Sprintf("%d nilai berhasil disinkronkan ke e-Rapor", count),
	})
}
