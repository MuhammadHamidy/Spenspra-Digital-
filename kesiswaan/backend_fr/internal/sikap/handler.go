package sikap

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
				"message": "akses ditolak: hanya guru dan staf sekolah yang diizinkan mengelola jurnal penilaian sikap",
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
	api := app.Group("/api/kesiswaan/sikap", authMw.Authenticate())
	api.Get("/me", h.GetMyAttitudeJournals)
	api.Get("/export-pdf", requireStaff, h.ExportAttitudeJournalPDF)
	api.Get("/", requireStaff, h.ListAttitudeJournals)
	api.Post("/", requireStaff, h.CreateAttitudeJournal)
	api.Put("/:id", requireStaff, h.UpdateAttitudeJournal)
	api.Delete("/:id", requireStaff, h.DeleteAttitudeJournal)
}

func (h *Handler) ExportAttitudeJournalPDF(c *fiber.Ctx) error {
	filter := AttitudeFilter{
		AcademicYear: queryStr(c, "academic_year"),
		Semester:     queryStr(c, "semester"),
		ClassName:    queryStr(c, "class_name"),
		StudentID:    queryStr(c, "student_id"),
		NISN:         queryStr(c, "nisn"),
		Aspect:       queryStr(c, "aspect"),
		Predicate:    queryStr(c, "predicate"),
		SubjectName:  queryStr(c, "subject_name"),
		DateFrom:     queryStr(c, "date_from"),
		DateTo:       queryStr(c, "date_to"),
		Query:        queryStr(c, "q"),
	}
	res, err := h.uc.List(c.Context(), filter)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "INTERNAL_ERROR", "message": err.Error()},
		})
	}
	pdfBytes, err := BuildAttitudeJournalPDF(ExportPDFRequest{
		SchoolName:   "SMP Negeri 1 Prambon",
		AcademicYear: filter.AcademicYear,
		Semester:     filter.Semester,
		Filter:       filter,
		Summary:      res.Summary,
		Entries:      res.Entries,
		PrintedBy:    middleware.ActorName(c),
		PrintedAt:    time.Now(),
	})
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
	c.Set("Content-Disposition", fmt.Sprintf(`attachment; filename="Jurnal_Penilaian_Sikap_%s.pdf"`, suffix))
	return c.Status(http.StatusOK).Send(pdfBytes)
}

func (h *Handler) ListAttitudeJournals(c *fiber.Ctx) error {
	filter := AttitudeFilter{
		AcademicYear: queryStr(c, "academic_year"),
		Semester:     queryStr(c, "semester"),
		ClassName:    queryStr(c, "class_name"),
		StudentID:    queryStr(c, "student_id"),
		NISN:         queryStr(c, "nisn"),
		Aspect:       queryStr(c, "aspect"),
		Predicate:    queryStr(c, "predicate"),
		SubjectName:  queryStr(c, "subject_name"),
		DateFrom:     queryStr(c, "date_from"),
		DateTo:       queryStr(c, "date_to"),
		Query:        queryStr(c, "q"),
	}
	res, err := h.uc.List(c.Context(), filter)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "INTERNAL_ERROR", "message": err.Error()},
		})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    res,
		"message": "Daftar jurnal penilaian sikap berhasil dimuat",
	})
}

func (h *Handler) GetMyAttitudeJournals(c *fiber.Ctx) error {
	filter := AttitudeFilter{
		AcademicYear: queryStr(c, "academic_year"),
		Semester:     queryStr(c, "semester"),
		Aspect:       queryStr(c, "aspect"),
		Predicate:    queryStr(c, "predicate"),
	}
	res, err := h.uc.GetMyRecap(c.Context(), middleware.ActorID(c), resolvedStudentNISN(c), filter)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "INTERNAL_ERROR", "message": err.Error()},
		})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    res,
		"message": "Jurnal penilaian sikap siswa berhasil dimuat",
	})
}

func (h *Handler) CreateAttitudeJournal(c *fiber.Ctx) error {
	var req SaveAttitudeJournalRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "BAD_REQUEST", "message": "Format data jurnal sikap tidak valid"},
		})
	}
	entry, err := h.uc.Create(c.Context(), middleware.ActorID(c), middleware.ActorName(c), middleware.ActorRole(c), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "VALIDATION_ERROR", "message": err.Error()},
		})
	}
	return c.Status(http.StatusCreated).JSON(fiber.Map{
		"success": true,
		"data":    entry,
		"message": "Catatan jurnal penilaian sikap berhasil disimpan",
	})
}

func (h *Handler) UpdateAttitudeJournal(c *fiber.Ctx) error {
	var req SaveAttitudeJournalRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "BAD_REQUEST", "message": "Format data jurnal sikap tidak valid"},
		})
	}
	entry, err := h.uc.Update(c.Context(), middleware.ActorID(c), middleware.ActorName(c), middleware.ActorRole(c), paramStr(c, "id"), req)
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
		"data":    entry,
		"message": "Catatan jurnal penilaian sikap berhasil diperbarui",
	})
}

func (h *Handler) DeleteAttitudeJournal(c *fiber.Ctx) error {
	err := h.uc.Delete(c.Context(), middleware.ActorID(c), middleware.ActorRole(c), paramStr(c, "id"))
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
		"message": "Catatan jurnal penilaian sikap berhasil dihapus",
	})
}
