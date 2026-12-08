package http

import (
	"errors"
	"net/http"
	"strings"

	"github.com/gofiber/fiber/v2"
	"github.com/rapor/rapor-be/libraries/middleware"
	"github.com/rapor/rapor-be/libraries/responses"
	"github.com/rapor/rapor-be/rapor/module/kurikulum_ai/domain"
)

type KurikulumHandler struct {
	useCase domain.UseCase
}

func NewKurikulumHandler(useCase domain.UseCase) *KurikulumHandler {
	return &KurikulumHandler{useCase: useCase}
}

func actorID(c *fiber.Ctx) string {
	if v, ok := c.Locals(middleware.XUserIdKey).(string); ok && strings.TrimSpace(v) != "" {
		return strings.Clone(strings.TrimSpace(v))
	}
	return ""
}

func actorRole(c *fiber.Ctx) string {
	if v, ok := c.Locals("user_role").(string); ok && strings.TrimSpace(v) != "" {
		return strings.Clone(strings.ToUpper(strings.TrimSpace(v)))
	}
	return ""
}

func actorName(c *fiber.Ctx) string {
	if v, ok := c.Locals("full_name").(string); ok && strings.TrimSpace(v) != "" {
		return strings.Clone(strings.TrimSpace(v))
	}
	return ""
}

func requireStaff(c *fiber.Ctx) error {
	r := actorRole(c)
	if r == "" || r == "SISWA" || r == "STUDENT" {
		return c.Status(http.StatusForbidden).JSON(responses.Fail("FORBIDDEN", "akses ditolak: hanya guru, wali kelas, kepala sekolah, atau admin yang diizinkan"))
	}
	return c.Next()
}

func queryStr(c *fiber.Ctx, key string) string {
	return strings.Clone(strings.TrimSpace(c.Query(key)))
}

func paramStr(c *fiber.Ctx, key string) string {
	return strings.Clone(strings.TrimSpace(c.Params(key)))
}

func (h *KurikulumHandler) RegisterRoutes(app *fiber.App, authMw *middleware.AuthorizationMiddleware) {
	if authMw != nil {
		api := app.Group("/api/kurikulum", authMw.Authenticate(), requireStaff)
		api.Get("/folders", h.ListFolders)
		api.Get("/documents", h.ListDocuments)
		api.Post("/documents/upload", h.UploadDocument)
		api.Get("/documents/:id", h.GetDocument)
		api.Get("/documents/:id/download", h.DownloadUploadedDocument)
		api.Post("/documents", h.CreateDocument)
		api.Put("/documents/:id", h.UpdateDocument)
		api.Delete("/documents/:id", h.DeleteDocument)
		api.Post("/documents/:id/clone", h.CloneDocument)
		api.Post("/documents/:id/sync-weights", h.SyncWeights)
		api.Get("/documents/:id/export", h.ExportDocument)
		api.Get("/ai/quota", h.GetAIQuota)
		api.Post("/ai/generate-section", h.GenerateSection)
		api.Post("/ai/chat", h.ChatAssist)

		api.Get("/my-tasks", h.GetMyTasks)
		api.Post("/reminders/:id/read", h.MarkReminderRead)
		api.Get("/templates", h.ListTemplates)
		api.Get("/templates/:id", h.GetTemplate)
		api.Get("/context/my-teaching", h.GetTeachingContext)
		api.Get("/ai/sessions", h.ListAISessions)
		api.Post("/ai/sessions", h.CreateAISession)
		api.Get("/ai/sessions/:id", h.GetAISession)
		api.Post("/ai/sessions/:id/message", h.SendSessionMessage)
		api.Post("/ai/sessions/:id/fill-template", h.FillTemplateFromSession)
		api.Post("/ai/sessions/:id/revise-field", h.ReviseSessionField)
		api.Post("/ai/sessions/:id/check-consistency", h.CheckSessionConsistency)

		adminQuota := app.Group("/api/kurikulum", authMw.Authenticate(), requireAdminOrWakakur)
		adminQuota.Get("/ai/quota/overrides", h.ListQuotaOverrides)
		adminQuota.Put("/ai/quota/override", h.UpsertQuotaOverride)
		adminQuota.Delete("/ai/quota/override/:id", h.DeleteQuotaOverride)
		adminQuota.Post("/templates/upload", h.UploadTemplate)
		adminQuota.Put("/templates/:id", h.UpdateTemplate)
		adminQuota.Post("/templates/:id/preview", h.PreviewTemplate)
		adminQuota.Delete("/templates/:id", h.DeleteTemplate)

		mon := app.Group("/api/kurikulum", authMw.Authenticate(), requireAdminOrPrincipal)
		mon.Get("/assignments", h.ListAssignments)
		mon.Post("/assignments", h.CreateAssignment)
		mon.Put("/assignments/:id", h.UpdateAssignment)
		mon.Delete("/assignments/:id", h.DeleteAssignment)
		mon.Get("/monitoring/checklist", h.GetMonitoringChecklist)
		mon.Post("/assignments/:id/remind", h.SendReminders)
		mon.Get("/assignments/:id/reminders", h.ListReminders)
	} else {
		app.Get("/api/kurikulum/folders", h.ListFolders)
		app.Get("/api/kurikulum/documents", h.ListDocuments)
		app.Get("/api/kurikulum/documents/:id", h.GetDocument)
		app.Post("/api/kurikulum/documents", h.CreateDocument)
		app.Put("/api/kurikulum/documents/:id", h.UpdateDocument)
		app.Delete("/api/kurikulum/documents/:id", h.DeleteDocument)
		app.Post("/api/kurikulum/documents/:id/clone", h.CloneDocument)
		app.Post("/api/kurikulum/documents/:id/sync-weights", h.SyncWeights)
		app.Get("/api/kurikulum/documents/:id/export", h.ExportDocument)
		app.Get("/api/kurikulum/ai/quota", h.GetAIQuota)
		app.Post("/api/kurikulum/ai/generate-section", h.GenerateSection)
		app.Get("/api/kurikulum/templates", h.ListTemplates)
		app.Get("/api/kurikulum/templates/:id", h.GetTemplate)
		app.Get("/api/kurikulum/context/my-teaching", h.GetTeachingContext)
		app.Get("/api/kurikulum/ai/sessions", h.ListAISessions)
		app.Post("/api/kurikulum/ai/sessions", h.CreateAISession)
		app.Get("/api/kurikulum/ai/sessions/:id", h.GetAISession)
		app.Post("/api/kurikulum/ai/sessions/:id/message", h.SendSessionMessage)
		app.Post("/api/kurikulum/ai/sessions/:id/fill-template", h.FillTemplateFromSession)
		app.Post("/api/kurikulum/ai/sessions/:id/revise-field", h.ReviseSessionField)
		app.Post("/api/kurikulum/ai/sessions/:id/check-consistency", h.CheckSessionConsistency)
		app.Post("/api/kurikulum/templates/upload", h.UploadTemplate)
		app.Put("/api/kurikulum/templates/:id", h.UpdateTemplate)
		app.Post("/api/kurikulum/templates/:id/preview", h.PreviewTemplate)
		app.Delete("/api/kurikulum/templates/:id", h.DeleteTemplate)
	}
}

func (h *KurikulumHandler) ListFolders(c *fiber.Ctx) error {
	folders, err := h.useCase.ListFolders(
		c.Context(),
		queryStr(c, "academic_year"),
		queryStr(c, "semester"),
		actorID(c),
	)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("FOLDER_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(folders, "Folder perangkat pembelajaran berhasil dimuat"))
}

func (h *KurikulumHandler) ListDocuments(c *fiber.Ctx) error {
	list, err := h.useCase.ListDocuments(c.Context(), domain.DocumentFilter{
		AcademicYear: queryStr(c, "academic_year"),
		Semester:     queryStr(c, "semester"),
		SubjectCode:  queryStr(c, "subject_code"),
		GradeLevel:   queryStr(c, "grade_level"),
		DocType:      queryStr(c, "doc_type"),
		Status:       queryStr(c, "status"),
		Scope:        queryStr(c, "scope"),
		TeacherID:    actorID(c),
		Search:       queryStr(c, "search"),
	})
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("DOCUMENT_LIST_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(list, "Daftar perangkat ajar berhasil dimuat"))
}

func (h *KurikulumHandler) GetDocument(c *fiber.Ctx) error {
	doc, err := h.useCase.GetDocument(c.Context(), paramStr(c, "id"))
	if err != nil {
		return c.Status(http.StatusNotFound).JSON(responses.Fail("DOCUMENT_NOT_FOUND", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(doc, "Detail perangkat ajar berhasil dimuat"))
}

func (h *KurikulumHandler) CreateDocument(c *fiber.Ctx) error {
	var req domain.SaveDocumentRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("BAD_REQUEST", err.Error()))
	}
	doc, err := h.useCase.CreateDocument(c.Context(), actorID(c), actorName(c), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("CREATE_DOC_ERROR", err.Error()))
	}
	return c.Status(http.StatusCreated).JSON(responses.Success(doc, "Perangkat ajar berhasil disimpan"))
}

func (h *KurikulumHandler) UpdateDocument(c *fiber.Ctx) error {
	var req domain.SaveDocumentRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("BAD_REQUEST", err.Error()))
	}
	doc, err := h.useCase.UpdateDocument(c.Context(), actorID(c), actorRole(c), paramStr(c, "id"), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("UPDATE_DOC_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(doc, "Perangkat ajar berhasil diperbarui"))
}

func (h *KurikulumHandler) DeleteDocument(c *fiber.Ctx) error {
	if err := h.useCase.DeleteDocument(c.Context(), actorID(c), actorRole(c), paramStr(c, "id")); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("DELETE_DOC_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success[any](nil, "Perangkat ajar berhasil dihapus"))
}

func (h *KurikulumHandler) CloneDocument(c *fiber.Ctx) error {
	var req domain.CloneDocumentRequest
	_ = c.BodyParser(&req)
	doc, err := h.useCase.CloneDocument(c.Context(), actorID(c), actorName(c), paramStr(c, "id"), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("CLONE_DOC_ERROR", err.Error()))
	}
	return c.Status(http.StatusCreated).JSON(responses.Success(doc, "Perangkat ajar berhasil disalin (0 token AI)"))
}

func (h *KurikulumHandler) SyncWeights(c *fiber.Ctx) error {
	var req domain.SyncWeightsRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("BAD_REQUEST", err.Error()))
	}
	count, err := h.useCase.SyncWeightsToRapor(c.Context(), actorID(c), paramStr(c, "id"), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("SYNC_WEIGHTS_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(fiber.Map{"synced_classes": count}, "Skema bobot nilai RPP berhasil diterapkan ke e-Rapor"))
}

func (h *KurikulumHandler) ExportDocument(c *fiber.Ctx) error {
	fileName, contentType, payload, savedPath, err := h.useCase.ExportDocument(
		c.Context(),
		paramStr(c, "id"),
		queryStr(c, "format"),
	)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("EXPORT_ERROR", err.Error()))
	}
	if savedPath != "" {
		c.Set("X-Exported-File-Path", savedPath)
	}
	c.Set("Content-Type", contentType)
	if !strings.HasPrefix(contentType, "text/html") {
		c.Set("Content-Disposition", `attachment; filename="`+fileName+`"`)
	}
	return c.Send(payload)
}

func quotaExceededJSON(qErr *domain.AIQuotaExceededError) fiber.Map {
	return fiber.Map{
		"success": false,
		"error": fiber.Map{
			"code":              qErr.Code,
			"scope":             qErr.Scope,
			"message":           qErr.Message,
			"required_points":   qErr.RequiredPoints,
			"remaining_daily":   qErr.RemainingDaily,
			"remaining_monthly": qErr.RemainingMonthly,
			"reset_at":          qErr.ResetAt,
		},
	}
}

func (h *KurikulumHandler) GetAIQuota(c *fiber.Ctx) error {
	q, err := h.useCase.GetAIQuota(c.Context(), actorID(c))
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("QUOTA_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(q, "Kuota AI berhasil dimuat"))
}

func (h *KurikulumHandler) ListQuotaOverrides(c *fiber.Ctx) error {
	list, err := h.useCase.ListQuotaOverrides(c.Context())
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("QUOTA_OVERRIDE_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(list, "Daftar penyesuaian kuota AI berhasil dimuat"))
}

func (h *KurikulumHandler) UpsertQuotaOverride(c *fiber.Ctx) error {
	var req domain.SaveQuotaOverrideRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("BAD_REQUEST", err.Error()))
	}
	ov, err := h.useCase.UpsertQuotaOverride(c.Context(), actorID(c), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("QUOTA_OVERRIDE_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(ov, "Penyesuaian kuota AI berhasil disimpan"))
}

func (h *KurikulumHandler) DeleteQuotaOverride(c *fiber.Ctx) error {
	if err := h.useCase.DeleteQuotaOverride(c.Context(), paramStr(c, "id")); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("QUOTA_OVERRIDE_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success[any](nil, "Penyesuaian kuota AI berhasil dihapus"))
}

func (h *KurikulumHandler) GenerateSection(c *fiber.Ctx) error {
	var req domain.GenerateSectionRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("BAD_REQUEST", err.Error()))
	}
	res, err := h.useCase.GenerateSection(c.Context(), actorID(c), req)
	if err != nil {
		var qErr *domain.AIQuotaExceededError
		if errors.As(err, &qErr) {
			return c.Status(http.StatusTooManyRequests).JSON(quotaExceededJSON(qErr))
		}
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("AI_GENERATE_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(res, "Bagian perangkat ajar berhasil disusun"))
}

func (h *KurikulumHandler) ChatAssist(c *fiber.Ctx) error {
	var req domain.ChatAssistRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("BAD_REQUEST", err.Error()))
	}
	res, err := h.useCase.ChatAssist(c.Context(), actorID(c), req)
	if err != nil {
		var qErr *domain.AIQuotaExceededError
		if errors.As(err, &qErr) {
			return c.Status(http.StatusTooManyRequests).JSON(quotaExceededJSON(qErr))
		}
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("AI_CHAT_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(res, "Asisten perangkat ajar membalas"))
}
