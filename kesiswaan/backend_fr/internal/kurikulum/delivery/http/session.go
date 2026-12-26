package http

import (
	"errors"
	"net/http"

	"github.com/gofiber/fiber/v2"
	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
)

func (h *KurikulumHandler) GetKurikulumMeta(c *fiber.Ctx) error {
	meta, err := h.useCase.GetKurikulumMeta(
		ctxWithAuth(c),
		actorID(c),
		actorName(c),
	)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(failResp("META_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(meta, "Metadata kurikulum berhasil dimuat"))
}

func (h *KurikulumHandler) GetTeachingContext(c *fiber.Ctx) error {
	ctxData, err := h.useCase.GetTeachingContext(
		ctxWithAuth(c),
		actorID(c),
		actorName(c),
		queryStr(c, "academic_year"),
		queryStr(c, "semester"),
	)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(failResp("CONTEXT_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(ctxData, "Konteks mengajar dan data master sekolah berhasil dimuat"))
}

func (h *KurikulumHandler) ListAISessions(c *fiber.Ctx) error {
	list, err := h.useCase.ListAISessions(c.Context(), actorID(c), queryStr(c, "document_id"), queryStr(c, "template_id"))
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(failResp("SESSION_LIST_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(list, "Daftar sesi konsultasi AI berhasil dimuat"))
}

func (h *KurikulumHandler) CreateAISession(c *fiber.Ctx) error {
	var req domain.CreateSessionRequest
	_ = c.BodyParser(&req)
	sess, err := h.useCase.CreateAISession(ctxWithAuth(c), actorID(c), actorName(c), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("SESSION_CREATE_ERROR", err.Error()))
	}
	return c.Status(http.StatusCreated).JSON(okResp(sess, "Sesi konsultasi AI berhasil dimulai"))
}

func (h *KurikulumHandler) GetAISession(c *fiber.Ctx) error {
	sess, err := h.useCase.GetAISession(c.Context(), actorID(c), actorRole(c), paramStr(c, "id"))
	if err != nil {
		return c.Status(http.StatusNotFound).JSON(failResp("SESSION_NOT_FOUND", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(sess, "Detail sesi konsultasi AI berhasil dimuat"))
}

func (h *KurikulumHandler) SendSessionMessage(c *fiber.Ctx) error {
	var req domain.SessionMessageRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("BAD_REQUEST", err.Error()))
	}
	res, err := h.useCase.SendSessionMessage(ctxWithAuth(c), actorID(c), actorRole(c), paramStr(c, "id"), req)
	if err != nil {
		var qErr *domain.AIQuotaExceededError
		if errors.As(err, &qErr) {
			return c.Status(http.StatusTooManyRequests).JSON(quotaExceededJSON(qErr))
		}
		return c.Status(http.StatusBadRequest).JSON(failResp("SESSION_CHAT_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(res, "Asisten konsultasi AI membalas"))
}

func (h *KurikulumHandler) FillTemplateFromSession(c *fiber.Ctx) error {
	var req domain.FillTemplateRequest
	_ = c.BodyParser(&req)
	res, err := h.useCase.FillTemplateFromSession(ctxWithAuth(c), actorID(c), actorRole(c), paramStr(c, "id"), req)
	if err != nil {
		var qErr *domain.AIQuotaExceededError
		if errors.As(err, &qErr) {
			return c.Status(http.StatusTooManyRequests).JSON(quotaExceededJSON(qErr))
		}
		return c.Status(http.StatusBadRequest).JSON(failResp("FILL_TEMPLATE_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(res, "Template perangkat ajar berhasil diisi oleh AI"))
}

func (h *KurikulumHandler) ReviseSessionField(c *fiber.Ctx) error {
	var req domain.ReviseFieldRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(failResp("BAD_REQUEST", err.Error()))
	}
	res, err := h.useCase.ReviseSessionField(ctxWithAuth(c), actorID(c), actorRole(c), paramStr(c, "id"), req)
	if err != nil {
		var qErr *domain.AIQuotaExceededError
		if errors.As(err, &qErr) {
			return c.Status(http.StatusTooManyRequests).JSON(quotaExceededJSON(qErr))
		}
		return c.Status(http.StatusBadRequest).JSON(failResp("REVISE_FIELD_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(res, "Kolom perangkat ajar berhasil direvisi"))
}

func (h *KurikulumHandler) CheckSessionConsistency(c *fiber.Ctx) error {
	var req domain.CheckConsistencyRequest
	_ = c.BodyParser(&req)
	res, err := h.useCase.CheckSessionConsistency(ctxWithAuth(c), actorID(c), actorRole(c), paramStr(c, "id"), req)
	if err != nil {
		var qErr *domain.AIQuotaExceededError
		if errors.As(err, &qErr) {
			return c.Status(http.StatusTooManyRequests).JSON(quotaExceededJSON(qErr))
		}
		return c.Status(http.StatusBadRequest).JSON(failResp("CONSISTENCY_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(okResp(res, "Pemeriksaan konsistensi perangkat ajar selesai"))
}
