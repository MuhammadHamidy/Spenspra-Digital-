package http

import (
	"fmt"
	"io"
	"net/http"
	"strings"

	"github.com/gofiber/fiber/v2"
	"github.com/rapor/rapor-be/libraries/responses"
	"github.com/rapor/rapor-be/rapor/module/kurikulum_ai/domain"
)

func requireAdminOrWakakur(c *fiber.Ctx) error {
	role := strings.ToUpper(actorRole(c))
	switch role {
	case "ADMIN", "WAKA_KURIKULUM":
		return c.Next()
	default:
		return c.Status(http.StatusForbidden).JSON(
			responses.Fail("FORBIDDEN", "akses hanya untuk Admin atau Wakakur"),
		)
	}
}

func requireAdminOrPrincipal(c *fiber.Ctx) error {
	role := strings.ToUpper(actorRole(c))
	switch role {
	case "ADMIN", "WAKA_KURIKULUM", "KEPALA_SEKOLAH":
		return c.Next()
	default:
		return c.Status(http.StatusForbidden).JSON(
			responses.Fail("FORBIDDEN", "akses hanya untuk Admin Kurikulum / Wakakur atau Kepala Sekolah"),
		)
	}
}

func actorUsername(c *fiber.Ctx) string {
	if u, ok := c.Locals("username").(string); ok {
		return strings.Clone(strings.TrimSpace(u))
	}
	return ""
}

func formStr(c *fiber.Ctx, key string) string {
	return strings.Clone(strings.TrimSpace(c.FormValue(key)))
}

func (h *KurikulumHandler) UploadDocument(c *fiber.Ctx) error {
	fileHeader, err := c.FormFile("file")
	if err != nil || fileHeader == nil {
		return c.Status(http.StatusBadRequest).JSON(
			responses.Fail("FILE_REQUIRED", "file dokumen perangkat ajar wajib dilampirkan"),
		)
	}
	if fileHeader.Size > 15*1024*1024 {
		return c.Status(http.StatusBadRequest).JSON(
			responses.Fail("FILE_TOO_LARGE", "ukuran file maksimal 15 MB"),
		)
	}

	f, err := fileHeader.Open()
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(
			responses.Fail("FILE_OPEN_ERROR", "gagal membaca file unggahan"),
		)
	}
	defer f.Close()

	payload, err := io.ReadAll(io.LimitReader(f, 15*1024*1024+1))
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(
			responses.Fail("FILE_READ_ERROR", "gagal membaca isi file unggahan"),
		)
	}

	req := domain.UploadDocumentRequest{
		AcademicYear: formStr(c, "academic_year"),
		Semester:     formStr(c, "semester"),
		SubjectCode:  formStr(c, "subject_code"),
		SubjectName:  formStr(c, "subject_name"),
		GradeLevel:   formStr(c, "grade_level"),
		DocType:      formStr(c, "doc_type"),
		Title:        formStr(c, "title"),
		Notes:        formStr(c, "notes"),
		Status:       formStr(c, "status"),
	}

	doc, err := h.useCase.UploadDocument(c.Context(), actorID(c), actorName(c), req, fileHeader.Filename, payload)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("UPLOAD_ERROR", err.Error()))
	}
	return c.Status(http.StatusCreated).JSON(responses.Success(doc, "Dokumen perangkat ajar berhasil diunggah"))
}

func (h *KurikulumHandler) DownloadUploadedDocument(c *fiber.Ctx) error {
	id := paramStr(c, "id")
	fileName, contentType, payload, err := h.useCase.DownloadUploadedDocument(c.Context(), id)
	if err != nil {
		return c.Status(http.StatusNotFound).JSON(responses.Fail("FILE_NOT_FOUND", err.Error()))
	}
	c.Set("Content-Type", contentType)
	c.Set("Content-Disposition", fmt.Sprintf("attachment; filename=\"%s\"", fileName))
	return c.Send(payload)
}

func (h *KurikulumHandler) ListAssignments(c *fiber.Ctx) error {
	activeOnly := strings.EqualFold(queryStr(c, "active_only"), "true")
	list, err := h.useCase.ListAssignments(c.Context(), queryStr(c, "academic_year"), queryStr(c, "semester"), activeOnly)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("ASSIGNMENT_LIST_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(list, "Daftar penugasan perangkat ajar berhasil dimuat"))
}

func (h *KurikulumHandler) CreateAssignment(c *fiber.Ctx) error {
	var req domain.SaveAssignmentRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("INVALID_PAYLOAD", "payload JSON tidak valid"))
	}
	created, err := h.useCase.CreateAssignment(c.Context(), actorID(c), actorName(c), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("ASSIGNMENT_CREATE_ERROR", err.Error()))
	}
	return c.Status(http.StatusCreated).JSON(responses.Success(created, "Penugasan perangkat ajar berhasil dibuat"))
}

func (h *KurikulumHandler) UpdateAssignment(c *fiber.Ctx) error {
	var req domain.SaveAssignmentRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("INVALID_PAYLOAD", "payload JSON tidak valid"))
	}
	updated, err := h.useCase.UpdateAssignment(c.Context(), paramStr(c, "id"), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("ASSIGNMENT_UPDATE_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(updated, "Penugasan perangkat ajar berhasil diperbarui"))
}

func (h *KurikulumHandler) DeleteAssignment(c *fiber.Ctx) error {
	if err := h.useCase.DeleteAssignment(c.Context(), paramStr(c, "id")); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("ASSIGNMENT_DELETE_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success[any](nil, "Penugasan berhasil dihapus"))
}

func (h *KurikulumHandler) GetMonitoringChecklist(c *fiber.Ctx) error {
	filter := domain.ChecklistFilter{
		AssignmentID:   queryStr(c, "assignment_id"),
		AcademicYear:   queryStr(c, "academic_year"),
		Semester:       queryStr(c, "semester"),
		SubjectCode:    queryStr(c, "subject_code"),
		Search:         queryStr(c, "search"),
		OnlyIncomplete: strings.EqualFold(queryStr(c, "only_incomplete"), "true"),
	}
	res, err := h.useCase.GetMonitoringChecklist(c.Context(), filter)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("MONITORING_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(res, "Data checklist monitoring berhasil dimuat"))
}

func (h *KurikulumHandler) SendReminders(c *fiber.Ctx) error {
	var req domain.SendReminderRequest
	if len(c.Body()) > 0 {
		if err := c.BodyParser(&req); err != nil {
			return c.Status(http.StatusBadRequest).JSON(responses.Fail("INVALID_PAYLOAD", "payload JSON tidak valid"))
		}
	}
	sent, err := h.useCase.SendReminders(c.Context(), paramStr(c, "id"), actorID(c), actorName(c), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("REMINDER_SEND_ERROR", err.Error()))
	}
	return c.Status(http.StatusCreated).JSON(responses.Success(sent, "Pengingat berhasil dikirim"))
}

func (h *KurikulumHandler) ListReminders(c *fiber.Ctx) error {
	list, err := h.useCase.ListReminders(c.Context(), paramStr(c, "id"))
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("REMINDER_LIST_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(list, "Riwayat pengingat berhasil dimuat"))
}

func (h *KurikulumHandler) GetMyTasks(c *fiber.Ctx) error {
	res, err := h.useCase.GetMyTasksAndReminders(c.Context(), actorID(c), actorUsername(c), actorName(c))
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("MY_TASKS_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(res, "Daftar tugas dan pengingat guru berhasil dimuat"))
}

func (h *KurikulumHandler) MarkReminderRead(c *fiber.Ctx) error {
	if err := h.useCase.MarkReminderRead(c.Context(), paramStr(c, "id"), actorID(c), actorName(c)); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("REMINDER_READ_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success[any](nil, "Pengingat ditandai telah dibaca"))
}
