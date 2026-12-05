package http

import (
	"fmt"
	"io"
	"strings"

	"github.com/gofiber/fiber/v2"
	"github.com/rapor/rapor-be/rapor/module/kurikulum_ai/domain"
)

func requireAdminOrPrincipal(c *fiber.Ctx) error {
	role := strings.ToUpper(actorRole(c))
	switch role {
	case "ADMIN", "ADMIN_RAPOR", "SUPER_ADMIN", "KEPALA_SEKOLAH":
		return c.Next()
	default:
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
			"success": false,
			"error":   "akses hanya untuk Admin Kurikulum / Admin e-Rapor atau Kepala Sekolah",
		})
	}
}

func actorUsername(c *fiber.Ctx) string {
	if u, ok := c.Locals("username").(string); ok {
		return strings.TrimSpace(u)
	}
	return ""
}

func (h *KurikulumHandler) UploadDocument(c *fiber.Ctx) error {
	fileHeader, err := c.FormFile("file")
	if err != nil || fileHeader == nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "file dokumen perangkat ajar wajib dilampirkan",
		})
	}
	if fileHeader.Size > 15*1024*1024 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "ukuran file maksimal 15 MB",
		})
	}

	f, err := fileHeader.Open()
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "gagal membaca file unggahan",
		})
	}
	defer f.Close()

	payload, err := io.ReadAll(io.LimitReader(f, 15*1024*1024+1))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "gagal membaca isi file unggahan",
		})
	}

	req := domain.UploadDocumentRequest{
		AcademicYear: c.FormValue("academic_year"),
		Semester:     c.FormValue("semester"),
		SubjectCode:  c.FormValue("subject_code"),
		SubjectName:  c.FormValue("subject_name"),
		GradeLevel:   c.FormValue("grade_level"),
		DocType:      c.FormValue("doc_type"),
		Title:        c.FormValue("title"),
		Notes:        c.FormValue("notes"),
		Status:       c.FormValue("status"),
	}

	doc, err := h.useCase.UploadDocument(c.Context(), actorID(c), actorName(c), req, fileHeader.Filename, payload)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": err.Error()})
	}
	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"success": true, "data": doc})
}

func (h *KurikulumHandler) DownloadUploadedDocument(c *fiber.Ctx) error {
	id := strings.TrimSpace(c.Params("id"))
	fileName, contentType, payload, err := h.useCase.DownloadUploadedDocument(c.Context(), id)
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"success": false, "error": err.Error()})
	}
	c.Set("Content-Type", contentType)
	c.Set("Content-Disposition", fmt.Sprintf("attachment; filename=\"%s\"", fileName))
	return c.Send(payload)
}

func (h *KurikulumHandler) ListAssignments(c *fiber.Ctx) error {
	activeOnly := strings.EqualFold(strings.TrimSpace(c.Query("active_only")), "true")
	list, err := h.useCase.ListAssignments(c.Context(), c.Query("academic_year"), c.Query("semester"), activeOnly)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": err.Error()})
	}
	return c.JSON(fiber.Map{"success": true, "data": list})
}

func (h *KurikulumHandler) CreateAssignment(c *fiber.Ctx) error {
	var req domain.SaveAssignmentRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "payload JSON tidak valid"})
	}
	created, err := h.useCase.CreateAssignment(c.Context(), actorID(c), actorName(c), req)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": err.Error()})
	}
	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"success": true, "data": created})
}

func (h *KurikulumHandler) UpdateAssignment(c *fiber.Ctx) error {
	var req domain.SaveAssignmentRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "payload JSON tidak valid"})
	}
	updated, err := h.useCase.UpdateAssignment(c.Context(), c.Params("id"), req)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": err.Error()})
	}
	return c.JSON(fiber.Map{"success": true, "data": updated})
}

func (h *KurikulumHandler) DeleteAssignment(c *fiber.Ctx) error {
	if err := h.useCase.DeleteAssignment(c.Context(), c.Params("id")); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": err.Error()})
	}
	return c.JSON(fiber.Map{"success": true, "message": "penugasan berhasil dihapus"})
}

func (h *KurikulumHandler) GetMonitoringChecklist(c *fiber.Ctx) error {
	filter := domain.ChecklistFilter{
		AssignmentID:   c.Query("assignment_id"),
		AcademicYear:   c.Query("academic_year"),
		Semester:       c.Query("semester"),
		SubjectCode:    c.Query("subject_code"),
		Search:         c.Query("search"),
		OnlyIncomplete: strings.EqualFold(strings.TrimSpace(c.Query("only_incomplete")), "true"),
	}
	res, err := h.useCase.GetMonitoringChecklist(c.Context(), filter)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": err.Error()})
	}
	return c.JSON(fiber.Map{"success": true, "data": res})
}

func (h *KurikulumHandler) SendReminders(c *fiber.Ctx) error {
	var req domain.SendReminderRequest
	if len(c.Body()) > 0 {
		if err := c.BodyParser(&req); err != nil {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": "payload JSON tidak valid"})
		}
	}
	sent, err := h.useCase.SendReminders(c.Context(), c.Params("id"), actorID(c), actorName(c), req)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": err.Error()})
	}
	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"success": true, "data": sent})
}

func (h *KurikulumHandler) ListReminders(c *fiber.Ctx) error {
	list, err := h.useCase.ListReminders(c.Context(), c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": err.Error()})
	}
	return c.JSON(fiber.Map{"success": true, "data": list})
}

func (h *KurikulumHandler) GetMyTasks(c *fiber.Ctx) error {
	res, err := h.useCase.GetMyTasksAndReminders(c.Context(), actorID(c), actorUsername(c), actorName(c))
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"success": false, "error": err.Error()})
	}
	return c.JSON(fiber.Map{"success": true, "data": res})
}

func (h *KurikulumHandler) MarkReminderRead(c *fiber.Ctx) error {
	if err := h.useCase.MarkReminderRead(c.Context(), c.Params("id"), actorID(c), actorName(c)); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"success": false, "error": err.Error()})
	}
	return c.JSON(fiber.Map{"success": true, "message": "pengingat ditandai telah dibaca"})
}
