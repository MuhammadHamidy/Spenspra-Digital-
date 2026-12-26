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
	pub := app.Group("/api/kesiswaan/kurikulum/public")
	pub.Get("/meta", h.GetPublicKurikulumMeta)
	pub.Get("/teacher-folders", h.ListPublicTeacherFolders)
	pub.Get("/documents/:id/download", h.DownloadPublicUploadedDocument)
	pub.Get("/documents/:id/export", h.ExportPublicDocument)

	api := app.Group("/api/kesiswaan/kurikulum", authMw.Authenticate())
	api.Get("/folders", requireStaff, h.ListFolders)
	api.Get("/teacher-folders", requireStaff, h.ListTeacherFolders)
	api.Get("/documents", requireStaff, h.ListDocuments)
	api.Post("/documents/upload", requireStaff, h.UploadDocument)
	api.Get("/documents/:id", requireStaff, h.GetDocument)
	api.Get("/documents/:id/download", requireStaff, h.DownloadUploadedDocument)
	api.Post("/documents", requireStaff, h.CreateDocument)
	api.Put("/documents/:id", requireStaff, h.UpdateDocument)
	api.Delete("/documents/:id", requireStaff, h.DeleteDocument)
	api.Post("/documents/:id/clone", requireStaff, h.CloneDocument)
	api.Post("/documents/:id/sync-weights", requireStaff, h.SyncWeights)
	api.Get("/documents/:id/export", requireStaff, h.ExportDocument)
	api.Get("/ai/quota", requireStaff, h.GetAIQuota)
	api.Post("/ai/generate-section", requireStaff, h.GenerateSection)
	api.Post("/ai/chat", requireStaff, h.ChatAssist)

	api.Get("/my-tasks", requireStaff, h.GetMyTasks)
	api.Post("/reminders/:id/read", requireStaff, h.MarkReminderRead)
	api.Get("/templates", requireStaff, h.ListTemplates)
	api.Get("/templates/:id", requireStaff, h.GetTemplate)
	api.Get("/templates/:id/source", requireStaff, h.DownloadTemplateSource)
	api.Get("/meta", requireStaff, h.GetKurikulumMeta)
	api.Get("/context/my-teaching", requireStaff, h.GetTeachingContext)
	api.Get("/ai/sessions", requireStaff, h.ListAISessions)
	api.Post("/ai/sessions", requireStaff, h.CreateAISession)
	api.Get("/ai/sessions/:id", requireStaff, h.GetAISession)
	api.Post("/ai/sessions/:id/message", requireStaff, h.SendSessionMessage)
	api.Post("/ai/sessions/:id/fill-template", requireStaff, h.FillTemplateFromSession)
	api.Post("/ai/sessions/:id/revise-field", requireStaff, h.ReviseSessionField)
	api.Post("/ai/sessions/:id/check-consistency", requireStaff, h.CheckSessionConsistency)

	// Endpoint Asisten Perangkat Ajar Fase 2 (obrolan JSON terstruktur & CP resmi)
	api.Get("/cp-references", requireStaff, h.ListCPReferences)
	api.Get("/cp-references/admin", requireAdminOrWakakur, h.ListAdminCPReferences)
	api.Post("/cp-references/import", requireAdminOrWakakur, h.ImportCPReferences)
	api.Post("/cp-references/verify", requireAdminOrWakakur, h.VerifyCPReferences)
	api.Get("/calendar/effective-weeks", requireStaff, h.GetEffectiveWeeks)
	api.Post("/calendar/review", requireAdminOrWakakur, h.SaveAcademicCalendar)
	api.Post("/allocation/calculate", requireStaff, h.CalculateAllocation)
	api.Post("/allocation/validate-modul", requireStaff, h.ValidateModulAllocation)
	api.Get("/assistant/sessions", requireStaff, h.ListAssistantSessions)
	api.Post("/assistant/sessions", requireStaff, h.CreateAssistantSession)
	api.Post("/assistant/sessions/from-atp", requireStaff, h.CreateModulSessionFromATP)
	api.Get("/assistant/sessions/:id", requireStaff, h.GetAssistantSession)
	api.Post("/assistant/sessions/:id/modul-section", requireStaff, h.GenerateModulSection)
	api.Post("/assistant/sessions/:id/chat", requireStaff, h.SendAssistantChat)
	api.Post("/assistant/sessions/:id/proposals/:message_id/apply", requireStaff, h.ApplyAssistantProposal)
	api.Post("/assistant/sessions/:id/proposals/:message_id/dismiss", requireStaff, h.DismissAssistantProposal)
	api.Put("/assistant/sessions/:id/draft", requireStaff, h.SaveAssistantDraft)
	api.Post("/assistant/sessions/:id/approve", requireStaff, h.ApproveAssistantSession)
	api.Post("/assistant/sessions/:id/finalize", requireStaff, h.FinalizeAssistantSession)
	api.Post("/assistant/sessions/:id/save", requireStaff, h.SaveAssistantSession)
	api.Post("/assistant/sessions/:id/new-version", requireStaff, h.CreateNewAssistantVersion)
	api.Post("/assistant/sessions/:id/generate-package", requireStaff, h.GeneratePackageForSession)
	api.Get("/assistant/sessions/:id/packages", requireStaff, h.ListSessionPackages)
	api.Get("/packages/:id/download", requireStaff, h.DownloadPackageFile)
	api.Get("/principal/approvals", requireAdminOrPrincipal, h.ListPrincipalApprovalDocuments)
	api.Post("/documents/:id/principal-approve", requireAdminOrPrincipal, h.ReviewPrincipalApproval)
	api.Get("/documents/:id/versions", requireStaff, h.ListDocumentVersions)
	api.Get("/documents/:id/versions/:version/download", requireStaff, h.DownloadDocumentVersion)
	api.Get("/internal/approved-meetings", requireStaff, h.ListApprovedModuleMeetings)

	// Rute khusus Admin / Wakakur (middleware per-route agar tidak bocor ke prefix yang sama)
	api.Get("/ai/quota/overrides", requireAdminOrWakakur, h.ListQuotaOverrides)
	api.Put("/ai/quota/override", requireAdminOrWakakur, h.UpsertQuotaOverride)
	api.Delete("/ai/quota/override/:id", requireAdminOrWakakur, h.DeleteQuotaOverride)
	api.Post("/templates/upload", requireAdminOrWakakur, h.UploadTemplate)
	api.Put("/templates/:id", requireAdminOrWakakur, h.UpdateTemplate)
	api.Put("/templates/:id/file", requireAdminOrWakakur, h.ReplaceTemplateFile)
	api.Post("/templates/:id/preview", requireAdminOrWakakur, h.PreviewTemplate)
	api.Delete("/templates/:id", requireAdminOrWakakur, h.DeleteTemplate)
	api.Post("/assignments", requireAdminOrWakakur, h.CreateAssignment)
	api.Put("/assignments/:id", requireAdminOrWakakur, h.UpdateAssignment)
	api.Delete("/assignments/:id", requireAdminOrWakakur, h.DeleteAssignment)
	api.Post("/assignments/:id/remind", requireAdminOrWakakur, h.SendReminders)

	// Rute monitoring lihat-saja untuk Admin, Wakakur, Kesiswaan, & Kepala Sekolah
	api.Get("/assignments", requireAdminOrPrincipal, h.ListAssignments)
	api.Get("/monitoring/checklist", requireAdminOrPrincipal, h.GetMonitoringChecklist)
	api.Get("/assignments/:id/reminders", requireAdminOrPrincipal, h.ListReminders)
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
		AcademicYear:    queryStr(c, "academic_year"),
		Semester:        queryStr(c, "semester"),
		SubjectCode:     queryStr(c, "subject_code"),
		GradeLevel:      queryStr(c, "grade_level"),
		DocType:         queryStr(c, "doc_type"),
		Status:          queryStr(c, "status"),
		Scope:           queryStr(c, "scope"),
		TeacherID:       actorID(c),
		FilterTeacherID: queryStr(c, "teacher_id"),
		ActorRole:       actorRole(c),
		Search:          queryStr(c, "search"),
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
	doc, err := h.useCase.CreateDocument(ctxWithAuth(c), actorID(c), actorName(c), req)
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
	doc, err := h.useCase.UpdateDocument(ctxWithAuth(c), actorID(c), actorRole(c), paramStr(c, "id"), req)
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
		ctxWithAuth(c),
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
