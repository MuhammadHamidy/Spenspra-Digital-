package http

import (
	"errors"
	"net/http"

	"github.com/gofiber/fiber/v2"
	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
)

func (h *KurikulumHandler) ListCPReferences(c *fiber.Ctx) error {
	items, err := h.useCase.ListCPReferences(
		c.Context(),
		queryStr(c, "subject_code"),
		queryStr(c, "subject_name"),
		queryStr(c, "fase"),
	)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(failResp("CP_REF_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(items, "Referensi CP resmi berhasil dimuat"))
}

func (h *KurikulumHandler) ListAdminCPReferences(c *fiber.Ctx) error {
	items, err := h.useCase.ListAdminCPReferences(
		c.Context(),
		actorRole(c),
		queryStr(c, "subject_code"),
		queryStr(c, "subject_name"),
		queryStr(c, "fase"),
		queryStr(c, "verification_status"),
	)
	if err != nil {
		if errors.Is(err, domain.ErrCPImportForbidden) {
			return c.Status(http.StatusForbidden).JSON(failResp("FORBIDDEN", err.Error()))
		}
		return c.Status(http.StatusInternalServerError).JSON(failResp("CP_REF_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(items, "Daftar verifikasi CP berhasil dimuat"))
}

func (h *KurikulumHandler) ImportCPReferences(c *fiber.Ctx) error {
	var req domain.ImportCPReferencesRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("BAD_REQUEST", err.Error()))
	}
	items, err := h.useCase.ImportCPReferences(c.Context(), actorRole(c), req)
	if err != nil {
		if errors.Is(err, domain.ErrCPImportForbidden) {
			return c.Status(http.StatusForbidden).JSON(failResp("FORBIDDEN", err.Error()))
		}
		return c.Status(http.StatusBadRequest).JSON(failResp("CP_IMPORT_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(items, "Referensi CP berhasil diimpor dengan status menunggu verifikasi admin"))
}

func (h *KurikulumHandler) VerifyCPReferences(c *fiber.Ctx) error {
	var req domain.VerifyCPReferencesRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("BAD_REQUEST", err.Error()))
	}
	items, err := h.useCase.VerifyCPReferences(c.Context(), actorID(c), actorRole(c), actorName(c), req)
	if err != nil {
		if errors.Is(err, domain.ErrCPImportForbidden) {
			return c.Status(http.StatusForbidden).JSON(failResp("FORBIDDEN", err.Error()))
		}
		return c.Status(http.StatusBadRequest).JSON(failResp("CP_VERIFY_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(items, "Referensi CP berhasil diverifikasi dan diaktifkan"))
}

func (h *KurikulumHandler) GetEffectiveWeeks(c *fiber.Ctx) error {
	res, err := h.useCase.GetEffectiveWeeks(ctxWithAuth(c), queryStr(c, "academic_year"), queryStr(c, "semester"))
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("CALENDAR_CALC_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(res, "Perhitungan minggu efektif berhasil dimuat"))
}

func (h *KurikulumHandler) SaveAcademicCalendar(c *fiber.Ctx) error {
	var req domain.SaveAcademicCalendarRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("BAD_REQUEST", err.Error()))
	}
	res, err := h.useCase.SaveAcademicCalendar(ctxWithAuth(c), actorID(c), actorRole(c), actorName(c), req)
	if err != nil {
		if errors.Is(err, domain.ErrCalendarReviewForbidden) {
			return c.Status(http.StatusForbidden).JSON(failResp("FORBIDDEN", err.Error()))
		}
		return c.Status(http.StatusBadRequest).JSON(failResp("CALENDAR_SAVE_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(res, "Kalender pendidikan berhasil diperiksa dan disimpan"))
}

func (h *KurikulumHandler) CalculateAllocation(c *fiber.Ctx) error {
	var req domain.CalculateAllocationRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("BAD_REQUEST", err.Error()))
	}
	res, err := h.useCase.CalculateAllocation(ctxWithAuth(c), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("ALLOCATION_CALC_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(res, "Perhitungan alokasi JP selesai"))
}

func (h *KurikulumHandler) ValidateModulAllocation(c *fiber.Ctx) error {
	var req domain.ModulAjarAllocationInput
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("BAD_REQUEST", err.Error()))
	}
	res := h.useCase.ValidateModulAllocation(c.Context(), req)
	return c.Status(http.StatusOK).JSON(okResp(res, "Validasi alokasi JP modul ajar selesai"))
}

func (h *KurikulumHandler) ListAssistantSessions(c *fiber.Ctx) error {
	list, err := h.useCase.ListAssistantSessions(c.Context(), actorID(c), queryStr(c, "document_id"))
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(failResp("ASSISTANT_LIST_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(list, "Daftar sesi obrolan perangkat ajar berhasil dimuat"))
}

func (h *KurikulumHandler) CreateAssistantSession(c *fiber.Ctx) error {
	var req domain.CreateAssistantSessionRequest
	_ = c.BodyParser(&req)
	res, err := h.useCase.CreateAssistantSession(ctxWithAuth(c), actorID(c), actorName(c), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("ASSISTANT_CREATE_ERROR", err.Error()))
	}
	return c.Status(http.StatusCreated).JSON(okResp(res, "Sesi obrolan perangkat ajar dimulai"))
}

func (h *KurikulumHandler) CreateModulSessionFromATP(c *fiber.Ctx) error {
	var req domain.CreateModulFromATPRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("BAD_REQUEST", err.Error()))
	}
	res, err := h.useCase.CreateModulSessionFromATP(ctxWithAuth(c), actorID(c), actorName(c), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("MODUL_FROM_ATP_ERROR", err.Error()))
	}
	return c.Status(http.StatusCreated).JSON(okResp(res, "Sesi Modul Ajar dari baris ATP berhasil dibuat"))
}

func (h *KurikulumHandler) GenerateModulSection(c *fiber.Ctx) error {
	var req domain.GenerateModulSectionRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("BAD_REQUEST", err.Error()))
	}
	res, err := h.useCase.GenerateModulSection(ctxWithAuth(c), actorID(c), actorRole(c), paramStr(c, "id"), req)
	if err != nil {
		var qErr *domain.AIQuotaExceededError
		if errors.As(err, &qErr) {
			return c.Status(http.StatusTooManyRequests).JSON(quotaExceededJSON(qErr))
		}
		return writeWorkflowError(c, err, "MODUL_SECTION_ERROR")
	}
	return c.Status(http.StatusOK).JSON(okResp(res, "Bagian Modul Ajar berhasil disusun"))
}

func (h *KurikulumHandler) GetAssistantSession(c *fiber.Ctx) error {
	res, err := h.useCase.GetAssistantSession(c.Context(), actorID(c), actorRole(c), paramStr(c, "id"))
	if err != nil {
		return c.Status(http.StatusNotFound).JSON(failResp("ASSISTANT_NOT_FOUND", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(res, "Sesi obrolan perangkat ajar berhasil dimuat"))
}

func (h *KurikulumHandler) SendAssistantChat(c *fiber.Ctx) error {
	var req domain.AssistantChatRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("BAD_REQUEST", err.Error()))
	}
	res, err := h.useCase.SendAssistantChat(ctxWithAuth(c), actorID(c), actorRole(c), paramStr(c, "id"), req)
	if err != nil {
		var qErr *domain.AIQuotaExceededError
		if errors.As(err, &qErr) {
			return c.Status(http.StatusTooManyRequests).JSON(quotaExceededJSON(qErr))
		}
		if errors.Is(err, domain.ErrStageLocked) {
			return c.Status(http.StatusConflict).JSON(failResp("STAGE_LOCKED", err.Error()))
		}
		return c.Status(http.StatusBadRequest).JSON(failResp("ASSISTANT_CHAT_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(res, "Asisten membalas"))
}

func (h *KurikulumHandler) ApplyAssistantProposal(c *fiber.Ctx) error {
	res, err := h.useCase.ApplyAssistantProposal(
		ctxWithAuth(c),
		actorID(c),
		actorRole(c),
		paramStr(c, "id"),
		paramStr(c, "message_id"),
	)
	if err != nil {
		return writeWorkflowError(c, err, "PROPOSAL_APPLY_ERROR")
	}
	return c.Status(http.StatusOK).JSON(okResp(res, "Usulan diterapkan ke rancangan"))
}

func (h *KurikulumHandler) DismissAssistantProposal(c *fiber.Ctx) error {
	res, err := h.useCase.DismissAssistantProposal(
		ctxWithAuth(c),
		actorID(c),
		actorRole(c),
		paramStr(c, "id"),
		paramStr(c, "message_id"),
	)
	if err != nil {
		return writeWorkflowError(c, err, "PROPOSAL_DISMISS_ERROR")
	}
	return c.Status(http.StatusOK).JSON(okResp(res, "Usulan diabaikan"))
}

func (h *KurikulumHandler) SaveAssistantDraft(c *fiber.Ctx) error {
	var req domain.SaveAssistantDraftRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("BAD_REQUEST", err.Error()))
	}
	res, err := h.useCase.SaveAssistantDraft(ctxWithAuth(c), actorID(c), actorRole(c), paramStr(c, "id"), req)
	if err != nil {
		if errors.Is(err, domain.ErrStageLocked) {
			return c.Status(http.StatusConflict).JSON(failResp("STAGE_LOCKED", err.Error()))
		}
		return c.Status(http.StatusBadRequest).JSON(failResp("ASSISTANT_DRAFT_SAVE_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(res, "Rancangan tersimpan otomatis"))
}

func writeWorkflowError(c *fiber.Ctx, err error, fallbackCode string) error {
	if errors.Is(err, domain.ErrStageLocked) {
		return c.Status(http.StatusConflict).JSON(failResp("STAGE_LOCKED", err.Error()))
	}
	if errors.Is(err, domain.ErrInvalidTransition) {
		return c.Status(http.StatusBadRequest).JSON(failResp("INVALID_TRANSITION", err.Error()))
	}
	return c.Status(http.StatusBadRequest).JSON(failResp(fallbackCode, err.Error()))
}

func (h *KurikulumHandler) ApproveAssistantSession(c *fiber.Ctx) error {
	res, err := h.useCase.ApproveAssistantSession(ctxWithAuth(c), actorID(c), actorRole(c), paramStr(c, "id"))
	if err != nil {
		return writeWorkflowError(c, err, "APPROVE_ERROR")
	}
	return c.Status(http.StatusOK).JSON(okResp(res, "Rancangan disetujui oleh guru"))
}

func (h *KurikulumHandler) FinalizeAssistantSession(c *fiber.Ctx) error {
	res, err := h.useCase.FinalizeAssistantSession(ctxWithAuth(c), actorID(c), actorRole(c), paramStr(c, "id"))
	if err != nil {
		return writeWorkflowError(c, err, "FINALIZE_ERROR")
	}
	return c.Status(http.StatusOK).JSON(okResp(res, "Dokumen final siap ditinjau dan disimpan"))
}

func (h *KurikulumHandler) SaveAssistantSession(c *fiber.Ctx) error {
	res, err := h.useCase.SaveAssistantSession(ctxWithAuth(c), actorID(c), actorRole(c), paramStr(c, "id"))
	if err != nil {
		return writeWorkflowError(c, err, "SAVE_SESSION_ERROR")
	}
	return c.Status(http.StatusOK).JSON(okResp(res, "Dokumen berhasil disimpan ke folder sekolah"))
}

func (h *KurikulumHandler) CreateNewAssistantVersion(c *fiber.Ctx) error {
	res, err := h.useCase.CreateNewAssistantVersion(ctxWithAuth(c), actorID(c), actorRole(c), paramStr(c, "id"))
	if err != nil {
		return writeWorkflowError(c, err, "NEW_VERSION_ERROR")
	}
	return c.Status(http.StatusCreated).JSON(okResp(res, "Versi baru dokumen berhasil dibuat"))
}

func (h *KurikulumHandler) ListPrincipalApprovalDocuments(c *fiber.Ctx) error {
	items, err := h.useCase.ListPrincipalApprovalDocuments(c.Context(), queryStr(c, "status"))
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(failResp("PRINCIPAL_LIST_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(items, "Daftar pengesahan Modul Ajar Kepala Sekolah berhasil dimuat"))
}

func (h *KurikulumHandler) ReviewPrincipalApproval(c *fiber.Ctx) error {
	var req domain.PrincipalApprovalRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("BAD_REQUEST", err.Error()))
	}
	doc, err := h.useCase.ReviewPrincipalApproval(ctxWithAuth(c), actorID(c), actorRole(c), actorName(c), paramStr(c, "id"), req)
	if err != nil {
		return writeWorkflowError(c, err, "PRINCIPAL_APPROVE_ERROR")
	}
	return c.Status(http.StatusOK).JSON(okResp(doc, "Keputusan pengesahan Kepala Sekolah berhasil disimpan"))
}

func (h *KurikulumHandler) ListDocumentVersions(c *fiber.Ctx) error {
	items, err := h.useCase.ListDocumentVersions(c.Context(), actorID(c), actorRole(c), paramStr(c, "id"))
	if err != nil {
		return writeWorkflowError(c, err, "VERSION_LIST_ERROR")
	}
	return c.Status(http.StatusOK).JSON(okResp(items, "Riwayat versi dokumen berhasil dimuat"))
}

func (h *KurikulumHandler) DownloadDocumentVersion(c *fiber.Ctx) error {
	ver, err := c.ParamsInt("version", 1)
	if err != nil || ver <= 0 {
		ver = 1
	}
	format := queryStr(c, "format")
	if format == "" {
		format = "docx"
	}
	fileName, contentType, payload, err := h.useCase.DownloadDocumentVersion(
		c.Context(),
		actorID(c),
		actorRole(c),
		paramStr(c, "id"),
		ver,
		format,
	)
	if err != nil {
		return writeWorkflowError(c, err, "VERSION_DOWNLOAD_ERROR")
	}
	c.Set("Content-Type", contentType)
	c.Set("Content-Disposition", `attachment; filename="`+fileName+`"`)
	return c.Send(payload)
}

func (h *KurikulumHandler) GeneratePackageForSession(c *fiber.Ctx) error {
	res, err := h.useCase.GeneratePackageForSession(ctxWithAuth(c), actorID(c), actorRole(c), paramStr(c, "id"))
	if err != nil {
		return writeWorkflowError(c, err, "PACKAGE_GENERATE_ERROR")
	}
	return c.Status(http.StatusCreated).JSON(okResp(res, "Paket 9 dokumen perangkat ajar berhasil dibuat dan disimpan berversi"))
}

func (h *KurikulumHandler) ListSessionPackages(c *fiber.Ctx) error {
	items, err := h.useCase.ListSessionPackages(c.Context(), actorID(c), actorRole(c), paramStr(c, "id"))
	if err != nil {
		return writeWorkflowError(c, err, "PACKAGE_LIST_ERROR")
	}
	return c.Status(http.StatusOK).JSON(okResp(items, "Riwayat paket dokumen berhasil dimuat"))
}

func (h *KurikulumHandler) DownloadPackageFile(c *fiber.Ctx) error {
	fileName, contentType, payload, err := h.useCase.DownloadPackageFile(
		c.Context(),
		actorID(c),
		actorRole(c),
		paramStr(c, "id"),
		queryStr(c, "doc_type"),
	)
	if err != nil {
		return writeWorkflowError(c, err, "PACKAGE_DOWNLOAD_ERROR")
	}
	c.Set("Content-Type", contentType)
	c.Set("Content-Disposition", `attachment; filename="`+fileName+`"`)
	return c.Send(payload)
}

func (h *KurikulumHandler) ListApprovedModuleMeetings(c *fiber.Ctx) error {
	items, err := h.useCase.ListApprovedModuleMeetings(c.Context(), domain.ApprovedMeetingFilter{
		SubjectCode:  queryStr(c, "subject_code"),
		SubjectName:  queryStr(c, "subject_name"),
		GradeLevel:   queryStr(c, "grade_level"),
		AcademicYear: queryStr(c, "academic_year"),
		Semester:     queryStr(c, "semester"),
		TeacherID:    queryStr(c, "teacher_id"),
	})
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(failResp("APPROVED_MEETINGS_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(items, "Daftar pertemuan Modul Ajar terverifikasi Kepala Sekolah berhasil dimuat"))
}
