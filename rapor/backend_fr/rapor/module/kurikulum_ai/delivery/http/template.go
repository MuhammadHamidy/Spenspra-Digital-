package http

import (
	"fmt"
	"io"
	"net/http"
	"strings"

	"github.com/gofiber/fiber/v2"
	"github.com/rapor/rapor-be/libraries/responses"
	"github.com/rapor/rapor-be/rapor/module/kurikulum_ai/domain"
	"github.com/rapor/rapor-be/rapor/module/kurikulum_ai/exporter"
)

func parseBoolFlag(raw string) bool {
	s := strings.ToLower(strings.TrimSpace(raw))
	return s == "true" || s == "1" || s == "yes" || s == "ya"
}

func (h *KurikulumHandler) ListTemplates(c *fiber.Ctx) error {
	list, err := h.useCase.ListTemplates(c.Context(), actorRole(c), domain.TemplateFilter{
		DocType: queryStr(c, "doc_type"),
		Status:  queryStr(c, "status"),
	})
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("TEMPLATE_LIST_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(list, "Daftar template dokumen sekolah berhasil dimuat"))
}

func (h *KurikulumHandler) GetTemplate(c *fiber.Ctx) error {
	tpl, err := h.useCase.GetTemplate(c.Context(), actorRole(c), paramStr(c, "id"))
	if err != nil {
		return c.Status(http.StatusNotFound).JSON(responses.Fail("TEMPLATE_NOT_FOUND", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(tpl, "Detail template dokumen sekolah berhasil dimuat"))
}

func (h *KurikulumHandler) UploadTemplate(c *fiber.Ctx) error {
	fileHeader, err := c.FormFile("file")
	if err != nil || fileHeader == nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("FILE_REQUIRED", "file template DOCX wajib dilampirkan"))
	}
	if fileHeader.Size > exporter.MaxTemplateDocxBytes {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("FILE_TOO_LARGE", "ukuran file template maksimal 10 MB"))
	}

	f, err := fileHeader.Open()
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("FILE_OPEN_ERROR", "gagal membaca file template unggahan"))
	}
	defer f.Close()

	payload, err := io.ReadAll(io.LimitReader(f, exporter.MaxTemplateDocxBytes+1))
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("FILE_READ_ERROR", "gagal membaca isi file template unggahan"))
	}

	req := domain.UploadTemplateRequest{
		Name:        formStr(c, "name"),
		DocType:     formStr(c, "doc_type"),
		Description: formStr(c, "description"),
		Status:      formStr(c, "status"),
		IsDefault:   parseBoolFlag(formStr(c, "is_default")),
		SkipAI:      parseBoolFlag(formStr(c, "skip_ai")),
	}

	res, err := h.useCase.UploadTemplate(c.Context(), actorID(c), req, fileHeader.Filename, payload)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("TEMPLATE_UPLOAD_ERROR", err.Error()))
	}
	return c.Status(http.StatusCreated).JSON(responses.Success(res, "Template DOCX sekolah berhasil diunggah dan dideteksi skemanya"))
}

func (h *KurikulumHandler) UpdateTemplate(c *fiber.Ctx) error {
	var req domain.UpdateTemplateRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("BAD_REQUEST", err.Error()))
	}
	tpl, err := h.useCase.UpdateTemplate(c.Context(), actorID(c), paramStr(c, "id"), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("TEMPLATE_UPDATE_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(tpl, "Template dokumen sekolah berhasil diperbarui"))
}

func (h *KurikulumHandler) PreviewTemplate(c *fiber.Ctx) error {
	var req domain.PreviewTemplateRequest
	_ = c.BodyParser(&req)
	if strings.TrimSpace(req.Format) == "" {
		req.Format = queryStr(c, "format")
	}

	fileName, contentType, payload, err := h.useCase.PreviewTemplate(c.Context(), paramStr(c, "id"), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("TEMPLATE_PREVIEW_ERROR", err.Error()))
	}
	c.Set("Content-Type", contentType)
	if !strings.HasPrefix(contentType, "text/html") {
		c.Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, fileName))
	}
	return c.Send(payload)
}

func (h *KurikulumHandler) DeleteTemplate(c *fiber.Ctx) error {
	archived, err := h.useCase.DeleteTemplate(c.Context(), actorID(c), paramStr(c, "id"))
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("TEMPLATE_DELETE_ERROR", err.Error()))
	}
	msg := "Template dokumen sekolah berhasil dihapus"
	if archived {
		msg = "Template sudah dipakai pada perangkat ajar guru sehingga diarsipkan dengan aman"
	}
	return c.Status(http.StatusOK).JSON(responses.Success(fiber.Map{"archived": archived}, msg))
}
