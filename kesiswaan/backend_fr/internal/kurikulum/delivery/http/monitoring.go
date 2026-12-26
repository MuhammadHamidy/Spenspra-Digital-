package http

import (
	"fmt"
	"io"
	"net/http"
	"strings"

	"github.com/gofiber/fiber/v2"
	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
	"github.com/spenspra/kesiswaan-be/internal/middleware"
)

func requireAdminOrWakakur(c *fiber.Ctx) error {
	role := strings.ToUpper(actorRole(c))
	switch role {
	case "ADMIN", "SUPER_ADMIN", "ADMIN_SEKOLAH", "WAKA_KURIKULUM", "ADMIN_KURIKULUM", "ADMIN_KESISWAAN", "ADMIN_RAPOR", "WAKA_KESISWAAN", "KESISWAAN":
		return c.Next()
	default:
		return c.Status(http.StatusForbidden).JSON(
			failResp("FORBIDDEN", "akses hanya untuk Admin atau Wakakur"),
		)
	}
}

func requireAdminOrPrincipal(c *fiber.Ctx) error {
	role := strings.ToUpper(actorRole(c))
	switch role {
	case "ADMIN", "SUPER_ADMIN", "ADMIN_SEKOLAH", "WAKA_KURIKULUM", "ADMIN_KURIKULUM", "ADMIN_KESISWAAN", "ADMIN_RAPOR", "KEPALA_SEKOLAH", "WAKA_KESISWAAN", "KESISWAAN":
		return c.Next()
	default:
		if middleware.IsPrincipalRole(role) {
			return c.Next()
		}
		return c.Status(http.StatusForbidden).JSON(
			failResp("FORBIDDEN", "akses hanya untuk Admin Kurikulum / Wakakur / Kesiswaan atau Kepala Sekolah"),
		)
	}
}

func actorUsername(c *fiber.Ctx) string {
	return middleware.ActorUsername(c)
}

func formStr(c *fiber.Ctx, key string) string {
	return strings.Clone(strings.TrimSpace(c.FormValue(key)))
}

func (h *KurikulumHandler) UploadDocument(c *fiber.Ctx) error {
	fileHeader, err := c.FormFile("file")
	if err != nil || fileHeader == nil {
		return c.Status(http.StatusBadRequest).JSON(
			failResp("FILE_REQUIRED", "file dokumen perangkat ajar wajib dilampirkan"),
		)
	}
	if fileHeader.Size > 15*1024*1024 {
		return c.Status(http.StatusBadRequest).JSON(
			failResp("FILE_TOO_LARGE", "ukuran file maksimal 15 MB"),
		)
	}

	f, err := fileHeader.Open()
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(
			failResp("FILE_OPEN_ERROR", "gagal membaca file unggahan"),
		)
	}
	defer f.Close()

	payload, err := io.ReadAll(io.LimitReader(f, 15*1024*1024+1))
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(
			failResp("FILE_READ_ERROR", "gagal membaca isi file unggahan"),
		)
	}

	req := domain.UploadDocumentRequest{
		AcademicYear: formStr(c, "academic_year"),
		Semester:     formStr(c, "semester"),
		SubjectCode:  formStr(c, "subject_code"),
		SubjectName:  formStr(c, "subject_name"),
		GradeLevel:   formStr(c, "grade_level"),
		ClassTargets: formStr(c, "class_targets"),
		DocType:      formStr(c, "doc_type"),
		Title:        formStr(c, "title"),
		Notes:        formStr(c, "notes"),
		Status:       formStr(c, "status"),
	}

	doc, err := h.useCase.UploadDocument(c.Context(), actorID(c), actorName(c), req, fileHeader.Filename, payload)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("UPLOAD_ERROR", err.Error()))
	}
	return c.Status(http.StatusCreated).JSON(okResp(doc, "Dokumen perangkat ajar berhasil diunggah"))
}

func (h *KurikulumHandler) DownloadUploadedDocument(c *fiber.Ctx) error {
	id := paramStr(c, "id")
	fileName, contentType, payload, err := h.useCase.DownloadUploadedDocument(c.Context(), id)
	if err != nil {
		return c.Status(http.StatusNotFound).JSON(failResp("FILE_NOT_FOUND", err.Error()))
	}
	c.Set("Content-Type", contentType)
	c.Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, fileName))
	return c.Send(payload)
}

func (h *KurikulumHandler) GetPublicKurikulumMeta(c *fiber.Ctx) error {
	meta, err := h.useCase.GetPublicKurikulumMeta(c.Context())
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(failResp("PUBLIC_META_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(meta, "Metadata publik perangkat pembelajaran berhasil dimuat"))
}

func (h *KurikulumHandler) ListPublicTeacherFolders(c *fiber.Ctx) error {
	res, err := h.useCase.ListPublicTeacherFolders(c.Context(), domain.TeacherFolderFilter{
		AcademicYear: queryStr(c, "academic_year"),
		Semester:     queryStr(c, "semester"),
		Search:       queryStr(c, "search"),
		Status:       queryStr(c, "status"),
		DocType:      queryStr(c, "doc_type"),
	})
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(failResp("PUBLIC_TEACHER_FOLDERS_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(res, "Daftar folder perangkat pembelajaran publik berhasil dimuat"))
}

func (h *KurikulumHandler) DownloadPublicUploadedDocument(c *fiber.Ctx) error {
	fileName, contentType, payload, err := h.useCase.DownloadPublicUploadedDocument(c.Context(), paramStr(c, "id"))
	if err != nil {
		return c.Status(http.StatusNotFound).JSON(failResp("PUBLIC_FILE_NOT_FOUND", err.Error()))
	}
	c.Set("Content-Type", contentType)
	c.Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, fileName))
	return c.Send(payload)
}

func (h *KurikulumHandler) ExportPublicDocument(c *fiber.Ctx) error {
	fileName, contentType, payload, err := h.useCase.ExportPublicDocument(
		c.Context(),
		paramStr(c, "id"),
		queryStr(c, "format"),
	)
	if err != nil {
		return c.Status(http.StatusNotFound).JSON(failResp("PUBLIC_EXPORT_ERROR", err.Error()))
	}
	c.Set("Content-Type", contentType)
	if !strings.HasPrefix(contentType, "text/html") {
		c.Set("Content-Disposition", `attachment; filename="`+fileName+`"`)
	}
	return c.Send(payload)
}

func (h *KurikulumHandler) ListTeacherFolders(c *fiber.Ctx) error {
	res, err := h.useCase.ListTeacherFolders(ctxWithAuth(c), domain.TeacherFolderFilter{
		AcademicYear:  queryStr(c, "academic_year"),
		Semester:      queryStr(c, "semester"),
		Search:        queryStr(c, "search"),
		Status:        queryStr(c, "status"),
		DocType:       queryStr(c, "doc_type"),
		ActorID:       actorID(c),
		ActorUsername: actorUsername(c),
		ActorName:     actorName(c),
		ActorRole:     actorRole(c),
	})
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(failResp("TEACHER_FOLDERS_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(res, "Daftar folder perangkat pembelajaran guru berhasil dimuat"))
}

func (h *KurikulumHandler) ListAssignments(c *fiber.Ctx) error {
	activeOnly := strings.EqualFold(queryStr(c, "active_only"), "true")
	list, err := h.useCase.ListAssignments(c.Context(), queryStr(c, "academic_year"), queryStr(c, "semester"), activeOnly)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(failResp("ASSIGNMENT_LIST_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(list, "Daftar penugasan perangkat ajar berhasil dimuat"))
}

func (h *KurikulumHandler) CreateAssignment(c *fiber.Ctx) error {
	var req domain.SaveAssignmentRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("INVALID_PAYLOAD", "payload JSON tidak valid"))
	}
	created, err := h.useCase.CreateAssignment(c.Context(), actorID(c), actorName(c), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("ASSIGNMENT_CREATE_ERROR", err.Error()))
	}
	return c.Status(http.StatusCreated).JSON(okResp(created, "Penugasan perangkat ajar berhasil dibuat"))
}

func (h *KurikulumHandler) UpdateAssignment(c *fiber.Ctx) error {
	var req domain.SaveAssignmentRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("INVALID_PAYLOAD", "payload JSON tidak valid"))
	}
	updated, err := h.useCase.UpdateAssignment(c.Context(), paramStr(c, "id"), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("ASSIGNMENT_UPDATE_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(updated, "Penugasan perangkat ajar berhasil diperbarui"))
}

func (h *KurikulumHandler) DeleteAssignment(c *fiber.Ctx) error {
	if err := h.useCase.DeleteAssignment(c.Context(), paramStr(c, "id")); err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("ASSIGNMENT_DELETE_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(nil, "Penugasan berhasil dihapus"))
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
	res, err := h.useCase.GetMonitoringChecklist(ctxWithAuth(c), filter)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(failResp("MONITORING_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(res, "Data checklist monitoring berhasil dimuat"))
}

func (h *KurikulumHandler) SendReminders(c *fiber.Ctx) error {
	var req domain.SendReminderRequest
	if len(c.Body()) > 0 {
		if err := c.BodyParser(&req); err != nil {
			return c.Status(http.StatusBadRequest).JSON(failResp("INVALID_PAYLOAD", "payload JSON tidak valid"))
		}
	}
	sent, err := h.useCase.SendReminders(ctxWithAuth(c), paramStr(c, "id"), actorID(c), actorName(c), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("REMINDER_SEND_ERROR", err.Error()))
	}
	return c.Status(http.StatusCreated).JSON(okResp(sent, "Pengingat berhasil dikirim"))
}

func (h *KurikulumHandler) ListReminders(c *fiber.Ctx) error {
	list, err := h.useCase.ListReminders(c.Context(), paramStr(c, "id"))
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(failResp("REMINDER_LIST_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(list, "Riwayat pengingat berhasil dimuat"))
}

func (h *KurikulumHandler) GetMyTasks(c *fiber.Ctx) error {
	res, err := h.useCase.GetMyTasksAndReminders(ctxWithAuth(c), actorID(c), actorUsername(c), actorName(c))
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(failResp("MY_TASKS_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(res, "Daftar tugas dan pengingat guru berhasil dimuat"))
}

func (h *KurikulumHandler) MarkReminderRead(c *fiber.Ctx) error {
	if err := h.useCase.MarkReminderRead(c.Context(), paramStr(c, "id"), actorID(c), actorName(c)); err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("REMINDER_READ_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(nil, "Pengingat ditandai telah dibaca"))
}
