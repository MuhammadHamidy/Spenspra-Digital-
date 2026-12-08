package http

import (
	"context"
	"errors"
	"net/http"
	"strings"

	"github.com/gofiber/fiber/v2"
	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
	"github.com/spenspra/kesiswaan-be/internal/middleware"
	"github.com/spenspra/kesiswaan-be/internal/ssoclient"
)

type KurikulumHandler struct {
	useCase domain.UseCase
}

func NewKurikulumHandler(useCase domain.UseCase) *KurikulumHandler {
	return &KurikulumHandler{useCase: useCase}
}

func okResp(data interface{}, message string) fiber.Map {
	return fiber.Map{
		"success": true,
		"data":    data,
		"message": message,
	}
}

func failResp(code, message string) fiber.Map {
	return fiber.Map{
		"success": false,
		"error": fiber.Map{
			"code":    code,
			"message": message,
		},
	}
}

func ctxWithAuth(c *fiber.Ctx) context.Context {
	return ssoclient.WithAuthHeader(c.Context(), c.Get("Authorization"))
}

func actorID(c *fiber.Ctx) string {
	return middleware.ActorID(c)
}

func actorRole(c *fiber.Ctx) string {
	return middleware.ActorRole(c)
}

func actorName(c *fiber.Ctx) string {
	return middleware.ActorName(c)
}

func requireStaff(c *fiber.Ctx) error {
	if !middleware.IsStaffRole(actorRole(c)) {
		return c.Status(http.StatusForbidden).JSON(failResp("FORBIDDEN", "akses ditolak: hanya guru, wali kelas, kepala sekolah, atau admin yang diizinkan"))
	}
	return c.Next()
}

func queryStr(c *fiber.Ctx, key string) string {
	return strings.Clone(strings.TrimSpace(c.Query(key)))
}

func paramStr(c *fiber.Ctx, key string) string {
	return strings.Clone(strings.TrimSpace(c.Params(key)))
}

func (h *KurikulumHandler) RegisterRoutes(app *fiber.App, authMw *middleware.AuthMiddleware) {
	api := app.Group("/api/kesiswaan/kurikulum", authMw.Authenticate(), requireStaff)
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

	adminQuota := app.Group("/api/kesiswaan/kurikulum", authMw.Authenticate(), requireAdminOrWakakur)
	adminQuota.Get("/ai/quota/overrides", h.ListQuotaOverrides)
	adminQuota.Put("/ai/quota/override", h.UpsertQuotaOverride)
	adminQuota.Delete("/ai/quota/override/:id", h.DeleteQuotaOverride)
	adminQuota.Post("/templates/upload", h.UploadTemplate)
	adminQuota.Put("/templates/:id", h.UpdateTemplate)
	adminQuota.Post("/templates/:id/preview", h.PreviewTemplate)
	adminQuota.Delete("/templates/:id", h.DeleteTemplate)

	mon := app.Group("/api/kesiswaan/kurikulum", authMw.Authenticate(), requireAdminOrPrincipal)
	mon.Get("/assignments", h.ListAssignments)
	mon.Post("/assignments", h.CreateAssignment)
	mon.Put("/assignments/:id", h.UpdateAssignment)
	mon.Delete("/assignments/:id", h.DeleteAssignment)
	mon.Get("/monitoring/checklist", h.GetMonitoringChecklist)
	mon.Post("/assignments/:id/remind", h.SendReminders)
	mon.Get("/assignments/:id/reminders", h.ListReminders)
}

func (h *KurikulumHandler) ListFolders(c *fiber.Ctx) error {
	folders, err := h.useCase.ListFolders(
		c.Context(),
		queryStr(c, "academic_year"),
		queryStr(c, "semester"),
		actorID(c),
	)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(failResp("FOLDER_LIST_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(folders, "Daftar folder mapel berhasil dimuat"))
}

func (h *KurikulumHandler) ListDocuments(c *fiber.Ctx) error {
	docs, err := h.useCase.ListDocuments(c.Context(), domain.DocumentFilter{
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
		return c.Status(http.StatusInternalServerError).JSON(failResp("LIST_DOCS_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(docs, "Daftar perangkat ajar berhasil dimuat"))
}

func (h *KurikulumHandler) GetDocument(c *fiber.Ctx) error {
	doc, err := h.useCase.GetDocument(c.Context(), paramStr(c, "id"))
	if err != nil {
		return c.Status(http.StatusNotFound).JSON(failResp("NOT_FOUND", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(doc, "Detail perangkat ajar berhasil dimuat"))
}

func (h *KurikulumHandler) CreateDocument(c *fiber.Ctx) error {
	var req domain.SaveDocumentRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("BAD_REQUEST", err.Error()))
	}
	doc, err := h.useCase.CreateDocument(c.Context(), actorID(c), actorName(c), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("CREATE_DOC_ERROR", err.Error()))
	}
	return c.Status(http.StatusCreated).JSON(okResp(doc, "Perangkat ajar berhasil disimpan"))
}

func (h *KurikulumHandler) UpdateDocument(c *fiber.Ctx) error {
	var req domain.SaveDocumentRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("BAD_REQUEST", err.Error()))
	}
	doc, err := h.useCase.UpdateDocument(c.Context(), actorID(c), actorRole(c), paramStr(c, "id"), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("UPDATE_DOC_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(doc, "Perangkat ajar berhasil diperbarui"))
}

func (h *KurikulumHandler) DeleteDocument(c *fiber.Ctx) error {
	if err := h.useCase.DeleteDocument(c.Context(), actorID(c), actorRole(c), paramStr(c, "id")); err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("DELETE_DOC_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(nil, "Perangkat ajar berhasil dihapus"))
}

func (h *KurikulumHandler) CloneDocument(c *fiber.Ctx) error {
	var req domain.CloneDocumentRequest
	_ = c.BodyParser(&req)
	doc, err := h.useCase.CloneDocument(c.Context(), actorID(c), actorName(c), paramStr(c, "id"), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("CLONE_DOC_ERROR", err.Error()))
	}
	return c.Status(http.StatusCreated).JSON(okResp(doc, "Perangkat ajar berhasil disalin (0 token AI)"))
}

func (h *KurikulumHandler) SyncWeights(c *fiber.Ctx) error {
	var req domain.SyncWeightsRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("BAD_REQUEST", err.Error()))
	}
	count, err := h.useCase.SyncWeightsToRapor(ctxWithAuth(c), actorID(c), paramStr(c, "id"), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("SYNC_WEIGHTS_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(fiber.Map{"synced_classes": count}, "Skema bobot nilai RPP berhasil diterapkan ke e-Rapor"))
}

func (h *KurikulumHandler) ExportDocument(c *fiber.Ctx) error {
	fileName, contentType, payload, savedPath, err := h.useCase.ExportDocument(
		c.Context(),
		paramStr(c, "id"),
		queryStr(c, "format"),
	)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("EXPORT_ERROR", err.Error()))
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
		return c.Status(http.StatusInternalServerError).JSON(failResp("QUOTA_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(q, "Kuota AI berhasil dimuat"))
}

func (h *KurikulumHandler) ListQuotaOverrides(c *fiber.Ctx) error {
	list, err := h.useCase.ListQuotaOverrides(c.Context())
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(failResp("QUOTA_OVERRIDE_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(list, "Daftar penyesuaian kuota AI berhasil dimuat"))
}

func (h *KurikulumHandler) UpsertQuotaOverride(c *fiber.Ctx) error {
	var req domain.SaveQuotaOverrideRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("BAD_REQUEST", err.Error()))
	}
	ov, err := h.useCase.UpsertQuotaOverride(c.Context(), actorID(c), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("QUOTA_OVERRIDE_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(ov, "Penyesuaian kuota AI berhasil disimpan"))
}

func (h *KurikulumHandler) DeleteQuotaOverride(c *fiber.Ctx) error {
	if err := h.useCase.DeleteQuotaOverride(c.Context(), paramStr(c, "id")); err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("QUOTA_OVERRIDE_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(nil, "Penyesuaian kuota AI berhasil dihapus"))
}

func (h *KurikulumHandler) GenerateSection(c *fiber.Ctx) error {
	var req domain.GenerateSectionRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("BAD_REQUEST", err.Error()))
	}
	res, err := h.useCase.GenerateSection(c.Context(), actorID(c), req)
	if err != nil {
		var qErr *domain.AIQuotaExceededError
		if errors.As(err, &qErr) {
			return c.Status(http.StatusTooManyRequests).JSON(quotaExceededJSON(qErr))
		}
		return c.Status(http.StatusBadRequest).JSON(failResp("AI_GENERATE_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(res, "Bagian perangkat ajar berhasil disusun"))
}

func (h *KurikulumHandler) ChatAssist(c *fiber.Ctx) error {
	var req domain.ChatAssistRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("BAD_REQUEST", err.Error()))
	}
	res, err := h.useCase.ChatAssist(c.Context(), actorID(c), req)
	if err != nil {
		var qErr *domain.AIQuotaExceededError
		if errors.As(err, &qErr) {
			return c.Status(http.StatusTooManyRequests).JSON(quotaExceededJSON(qErr))
		}
		return c.Status(http.StatusBadRequest).JSON(failResp("AI_CHAT_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(res, "Asisten perangkat ajar membalas"))
}
