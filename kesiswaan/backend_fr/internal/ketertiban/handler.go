package ketertiban

import (
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"github.com/gofiber/fiber/v2"
	"github.com/spenspra/kesiswaan-be/internal/middleware"
)

const achievementCertDir = "storage/achievement_certificates"

type Handler struct {
	uc     UseCase
	authMw *middleware.AuthMiddleware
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
	h.authMw = authMw
	disciplineAPI := app.Group("/api/kesiswaan/discipline", authMw.Authenticate())
	achievementAPI := app.Group("/api/kesiswaan/achievements", authMw.Authenticate())
	ketertibanAPI := app.Group("/api/kesiswaan/ketertiban", authMw.Authenticate())

	// Legacy routes remain available while clients move to the Ketertiban namespace.
	disciplineAPI.Get("/categories", h.ListCategories)
	disciplineAPI.Post("/categories", requireDisciplineManager, h.CreateCategory)
	disciplineAPI.Put("/categories/:id", requireDisciplineManager, h.UpdateCategory)
	disciplineAPI.Delete("/categories/:id", requireDisciplineManager, h.DeleteCategory)

	// Catatan Pelanggaran Siswa (#10) — seluruh Guru/Staf SSO dapat mencatat laporan pelanggaran; Tim Ketertiban mengelola katalog, batas toleransi, & hapus
	disciplineAPI.Get("/settings", h.GetSettings)
	disciplineAPI.Put("/settings", requireDisciplineManager, h.UpdateSettings)
	disciplineAPI.Get("/me", h.GetMyViolations)
	disciplineAPI.Get("/violations", requireStaff, h.ListViolations)
	disciplineAPI.Post("/violations", requireStaff, h.RecordViolation)
	disciplineAPI.Delete("/violations/:id", requireDisciplineManager, h.DeleteViolation)
	disciplineAPI.Get("/summary", requireStaff, h.GetDisciplineSummary)

	// Catatan Prestasi Siswa (#8)
	achievementAPI.Get("/me", h.GetMyAchievements)
	achievementAPI.Post("/upload-certificate", h.UploadCertificate)
	achievementAPI.Post("/submit", h.SubmitStudentAchievement)
	achievementAPI.Get("/", requireStaff, h.ListAchievements)
	achievementAPI.Post("/", requireAchievementRecorder, h.RecordAchievement)
	achievementAPI.Patch("/:id/review", requireAchievementRecorder, h.ReviewAchievement)
	achievementAPI.Delete("/:id", requireAchievementRecorder, h.DeleteAchievement)
	app.Get("/api/kesiswaan/achievements/certificates/:filename", h.ServeCertificate)
	app.Get("/api/kesiswaan/ketertiban/achievements/certificates/:filename", h.ServeCertificate)

	ketertibanAPI.Get("/settings", h.GetSettings)
	ketertibanAPI.Put("/settings", requireDisciplineManager, h.UpdateSettings)
	ketertibanAPI.Get("/categories", h.ListCategories)
	ketertibanAPI.Post("/categories", requireDisciplineManager, h.CreateCategory)
	ketertibanAPI.Put("/categories/:id", requireDisciplineManager, h.UpdateCategory)
	ketertibanAPI.Delete("/categories/:id", requireDisciplineManager, h.DeleteCategory)
	ketertibanAPI.Get("/me", h.GetMyViolations)
	ketertibanAPI.Get("/violations", requireStaff, h.ListViolations)
	ketertibanAPI.Post("/violations", requireStaff, h.RecordViolation)
	ketertibanAPI.Delete("/violations/:id", requireDisciplineManager, h.DeleteViolation)
	ketertibanAPI.Get("/summary", requireStaff, h.GetDisciplineSummary)
	ketertibanAPI.Get("/achievements/me", h.GetMyAchievements)
	ketertibanAPI.Post("/achievements/upload-certificate", h.UploadCertificate)
	ketertibanAPI.Post("/achievements/submit", h.SubmitStudentAchievement)
	ketertibanAPI.Get("/achievements", requireStaff, h.ListAchievements)
	ketertibanAPI.Post("/achievements", requireAchievementRecorder, h.RecordAchievement)
	ketertibanAPI.Patch("/achievements/:id/review", requireAchievementRecorder, h.ReviewAchievement)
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

func (h *Handler) GetSettings(c *fiber.Ctx) error {
	cfg, err := h.uc.GetSettings(c.Context())
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{"success": true, "data": cfg})
}

func (h *Handler) UpdateSettings(c *fiber.Ctx) error {
	var req UpdateDisciplineSettingsRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	cfg, err := h.uc.UpdateSettings(c.Context(), middleware.ActorID(c), middleware.ActorName(c), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{"success": true, "data": cfg})
}

func (h *Handler) GetMyAchievements(c *fiber.Ctx) error {
	list, err := h.uc.GetMyAchievements(c.Context(), middleware.ActorID(c), resolvedStudentNISN(c))
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{"success": true, "data": list})
}

func (h *Handler) ListAchievements(c *fiber.Ctx) error {
	targetApproverID := ""
	role := middleware.ActorRole(c)
	if !middleware.CanManageDiscipline(role) && !middleware.IsPrincipalRole(role) && !strings.EqualFold(queryStr(c, "scope"), "all") {
		targetApproverID = middleware.ActorID(c)
	}
	list, err := h.uc.ListAchievements(c.Context(), AchievementFilter{
		AcademicYear:     queryStr(c, "academic_year"),
		Semester:         queryStr(c, "semester"),
		ClassName:        queryStr(c, "class_name"),
		StudentID:        queryStr(c, "student_id"),
		NISN:             queryStr(c, "nisn"),
		Level:            queryStr(c, "level"),
		ApprovalStatus:   queryStr(c, "approval_status"),
		CategoryType:     queryStr(c, "category_type"),
		TargetApproverID: targetApproverID,
	})
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{"success": true, "data": list})
}

func (h *Handler) UploadCertificate(c *fiber.Ctx) error {
	fileHeader, err := c.FormFile("file")
	if err != nil || fileHeader == nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"message": "berkas sertifikat wajib dipilih"},
		})
	}
	if fileHeader.Size > 5*1024*1024 {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"message": "ukuran berkas maksimal 5 MB"},
		})
	}
	ext := strings.ToLower(filepath.Ext(fileHeader.Filename))
	var mimeType string
	switch ext {
	case ".jpg", ".jpeg":
		mimeType = "image/jpeg"
	case ".png":
		mimeType = "image/png"
	case ".webp":
		mimeType = "image/webp"
	case ".pdf":
		mimeType = "application/pdf"
	default:
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"message": "format berkas tidak didukung (gunakan JPG, PNG, WEBP, atau PDF)"},
		})
	}

	if err := os.MkdirAll(achievementCertDir, 0o750); err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"message": "gagal menyiapkan direktori penyimpanan sertifikat"},
		})
	}

	storedName := fmt.Sprintf("%s%s", newID("cert"), ext)
	dst := filepath.Join(achievementCertDir, storedName)
	if err := c.SaveFile(fileHeader, dst); err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"message": "gagal menyimpan berkas sertifikat"},
		})
	}

	return c.Status(http.StatusCreated).JSON(fiber.Map{
		"success": true,
		"data": fiber.Map{
			"certificate_url":       "/api/kesiswaan/achievements/certificates/" + storedName,
			"certificate_file_name": filepath.Base(fileHeader.Filename),
			"certificate_mime_type": mimeType,
		},
	})
}

func (h *Handler) ServeCertificate(c *fiber.Ctx) error {
	tok := ""
	auth := strings.TrimSpace(c.Get("Authorization"))
	if len(auth) > 7 && strings.EqualFold(auth[:7], "Bearer ") {
		tok = strings.TrimSpace(auth[7:])
	}
	if tok == "" {
		tok = strings.TrimSpace(c.Cookies("access_token"))
	}
	if tok == "" {
		tok = strings.TrimSpace(c.Cookies("perpusdig_auth_token"))
	}
	if tok == "" {
		tok = strings.TrimSpace(c.Query("token"))
	}
	if h.authMw == nil {
		return c.Status(http.StatusUnauthorized).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": "autentikasi belum siap"}})
	}
	if _, err := h.authMw.VerifyToken(c.UserContext(), tok); err != nil {
		return c.Status(http.StatusUnauthorized).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": "token autentikasi tidak valid"}})
	}

	cleanName := filepath.Base(paramStr(c, "filename"))
	if cleanName == "" || cleanName == "." || cleanName == ".." {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": "nama berkas tidak valid"}})
	}
	fullPath := filepath.Join(achievementCertDir, cleanName)
	if _, err := os.Stat(fullPath); err != nil {
		return c.Status(http.StatusNotFound).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": "berkas sertifikat tidak ditemukan"}})
	}

	switch strings.ToLower(filepath.Ext(cleanName)) {
	case ".pdf":
		c.Set("Content-Type", "application/pdf")
	case ".png":
		c.Set("Content-Type", "image/png")
	case ".webp":
		c.Set("Content-Type", "image/webp")
	default:
		c.Set("Content-Type", "image/jpeg")
	}
	c.Set("Content-Disposition", fmt.Sprintf("inline; filename=%q", cleanName))
	return c.SendFile(fullPath, false)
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

func (h *Handler) SubmitStudentAchievement(c *fiber.Ctx) error {
	var req SaveAchievementRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	ach, err := h.uc.SubmitStudentAchievement(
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
	return c.Status(http.StatusCreated).JSON(fiber.Map{"success": true, "data": ach})
}

func (h *Handler) ReviewAchievement(c *fiber.Ctx) error {
	var req ReviewAchievementRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	ach, err := h.uc.ReviewAchievement(c.Context(), middleware.ActorID(c), middleware.ActorName(c), paramStr(c, "id"), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{"success": true, "data": ach})
}

func (h *Handler) DeleteAchievement(c *fiber.Ctx) error {
	if err := h.uc.DeleteAchievement(c.Context(), paramStr(c, "id")); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"success": false, "error": fiber.Map{"message": err.Error()}})
	}
	return c.Status(http.StatusOK).JSON(fiber.Map{"success": true})
}
