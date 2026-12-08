package http

import (
	"errors"
	"net/http"

	"github.com/gofiber/fiber/v2"
	"github.com/rapor/rapor-be/libraries/responses"
	"github.com/rapor/rapor-be/rapor/module/kurikulum_ai/domain"
)

func (h *KurikulumHandler) GetTeachingContext(c *fiber.Ctx) error {
	ctxData, err := h.useCase.GetTeachingContext(
		c.Context(),
		actorID(c),
		actorName(c),
		queryStr(c, "academic_year"),
		queryStr(c, "semester"),
	)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("CONTEXT_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(ctxData, "Konteks mengajar dan data master sekolah berhasil dimuat"))
}

func (h *KurikulumHandler) ListAISessions(c *fiber.Ctx) error {
	list, err := h.useCase.ListAISessions(c.Context(), actorID(c), queryStr(c, "document_id"), queryStr(c, "template_id"))
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SESSION_LIST_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(list, "Daftar sesi konsultasi AI berhasil dimuat"))
}

func (h *KurikulumHandler) CreateAISession(c *fiber.Ctx) error {
	var req domain.CreateSessionRequest
	_ = c.BodyParser(&req)
	sess, err := h.useCase.CreateAISession(c.Context(), actorID(c), actorName(c), req)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("SESSION_CREATE_ERROR", err.Error()))
	}
	return c.Status(http.StatusCreated).JSON(responses.Success(sess, "Sesi konsultasi AI berhasil dimulai"))
}

func (h *KurikulumHandler) GetAISession(c *fiber.Ctx) error {
	sess, err := h.useCase.GetAISession(c.Context(), actorID(c), actorRole(c), paramStr(c, "id"))
	if err != nil {
		return c.Status(http.StatusNotFound).JSON(responses.Fail("SESSION_NOT_FOUND", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(sess, "Detail sesi konsultasi AI berhasil dimuat"))
}

func (h *KurikulumHandler) SendSessionMessage(c *fiber.Ctx) error {
	var req domain.SessionMessageRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("BAD_REQUEST", err.Error()))
	}
	res, err := h.useCase.SendSessionMessage(c.Context(), actorID(c), actorRole(c), paramStr(c, "id"), req)
	if err != nil {
		var qErr *domain.AIQuotaExceededError
		if errors.As(err, &qErr) {
			return c.Status(http.StatusTooManyRequests).JSON(quotaExceededJSON(qErr))
		}
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("SESSION_CHAT_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(res, "Asisten konsultasi AI membalas"))
}

func (h *KurikulumHandler) FillTemplateFromSession(c *fiber.Ctx) error {
	var req domain.FillTemplateRequest
	_ = c.BodyParser(&req)
	res, err := h.useCase.FillTemplateFromSession(c.Context(), actorID(c), actorRole(c), paramStr(c, "id"), req)
	if err != nil {
		var qErr *domain.AIQuotaExceededError
		if errors.As(err, &qErr) {
			return c.Status(http.StatusTooManyRequests).JSON(quotaExceededJSON(qErr))
		}
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("FILL_TEMPLATE_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(res, "Template perangkat ajar berhasil diisi oleh AI"))
}

func (h *KurikulumHandler) ReviseSessionField(c *fiber.Ctx) error {
	var req domain.ReviseFieldRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("BAD_REQUEST", err.Error()))
	}
	res, err := h.useCase.ReviseSessionField(c.Context(), actorID(c), actorRole(c), paramStr(c, "id"), req)
	if err != nil {
		var qErr *domain.AIQuotaExceededError
		if errors.As(err, &qErr) {
			return c.Status(http.StatusTooManyRequests).JSON(quotaExceededJSON(qErr))
		}
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("REVISE_FIELD_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(res, "Kolom perangkat ajar berhasil direvisi"))
}

func (h *KurikulumHandler) CheckSessionConsistency(c *fiber.Ctx) error {
	var req domain.CheckConsistencyRequest
	_ = c.BodyParser(&req)
	res, err := h.useCase.CheckSessionConsistency(c.Context(), actorID(c), actorRole(c), paramStr(c, "id"), req)
	if err != nil {
		var qErr *domain.AIQuotaExceededError
		if errors.As(err, &qErr) {
			return c.Status(http.StatusTooManyRequests).JSON(quotaExceededJSON(qErr))
		}
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("CONSISTENCY_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(res, "Pemeriksaan konsistensi perangkat ajar selesai"))
}
