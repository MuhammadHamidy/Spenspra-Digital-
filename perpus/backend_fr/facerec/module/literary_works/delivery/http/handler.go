package http

import (
	"errors"
	"net/http"
	"strings"

	"github.com/facerec/facerec-be/facerec/module/literary_works/domain"
	"github.com/facerec/facerec-be/facerec/module/literary_works/usecase"
	"github.com/facerec/facerec-be/libraries/middleware"
	"github.com/facerec/facerec-be/libraries/responses"
	"github.com/gofiber/fiber/v2"
)

type LiteraryWorkHandler struct {
	useCase domain.UseCase
	auth    *middleware.AuthorizationMiddleware
}

func NewLiteraryWorkHandler(uc domain.UseCase, auth *middleware.AuthorizationMiddleware) *LiteraryWorkHandler {
	return &LiteraryWorkHandler{useCase: uc, auth: auth}
}

func actorID(c *fiber.Ctx) string {
	if v, ok := c.Locals(middleware.XUserIdKey).(string); ok {
		return strings.Clone(strings.TrimSpace(v))
	}
	return ""
}

func actorRole(c *fiber.Ctx) string {
	if v, ok := c.Locals("user_role").(string); ok {
		return strings.Clone(strings.ToUpper(strings.TrimSpace(v)))
	}
	return ""
}

func actorName(c *fiber.Ctx) string {
	if v, ok := c.Locals("full_name").(string); ok {
		return strings.Clone(strings.TrimSpace(v))
	}
	return ""
}

func queryStr(c *fiber.Ctx, key string) string {
	return strings.Clone(strings.TrimSpace(c.Query(key)))
}

func paramStr(c *fiber.Ctx, key string) string {
	return strings.Clone(strings.TrimSpace(c.Params(key)))
}

func requireCurator(c *fiber.Ctx) error {
	if !domain.CanCurateRole(actorRole(c)) {
		return c.Status(http.StatusForbidden).JSON(
			responses.Fail("FORBIDDEN", "akses kurasi hanya tersedia untuk Guru, Wali Kelas, Pustakawan, atau Admin"),
		)
	}
	return c.Next()
}

func (h *LiteraryWorkHandler) RegisterRoutes(app *fiber.App) {
	api := app.Group("/api/literary-works")

	// Read-only publik / Dashboard Eksekutif Kepala Sekolah
	api.Get("/published", h.ListPublished)
	api.Get("/summary", h.GetSummary)
	api.Post("/:id/read", h.RecordRead)

	// Rute terautentikasi penulis & kurator
	authGroup := api.Group("", h.auth.Authenticate())
	authGroup.Get("/mine", h.ListMine)
	authGroup.Post("/", h.Create)
	authGroup.Put("/:id", h.Update)
	authGroup.Delete("/:id", h.Delete)
	authGroup.Get("/curation", requireCurator, h.ListForCuration)
	authGroup.Patch("/:id/curate", requireCurator, h.Curate)
}

func (h *LiteraryWorkHandler) ListPublished(c *fiber.Ctx) error {
	items, err := h.useCase.ListPublished(c.Context(), queryStr(c, "category"), queryStr(c, "search"))
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}
	return c.JSON(responses.Success(items, "Karya tulis terkurasi berhasil dimuat"))
}

func (h *LiteraryWorkHandler) GetSummary(c *fiber.Ctx) error {
	sum, err := h.useCase.GetSummary(c.Context())
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}
	return c.JSON(responses.Success(sum, "Ringkasan karya tulis berhasil dimuat"))
}

func (h *LiteraryWorkHandler) RecordRead(c *fiber.Ctx) error {
	item, err := h.useCase.RecordRead(c.Context(), paramStr(c, "id"))
	if err != nil {
		if errors.Is(err, usecase.ErrNotFound) {
			return c.Status(http.StatusNotFound).JSON(responses.Fail("NOT_FOUND", "karya tulis terpublikasi tidak ditemukan"))
		}
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}
	return c.JSON(responses.Success(item, "Pembacaan karya dicatat"))
}

func (h *LiteraryWorkHandler) ListMine(c *fiber.Ctx) error {
	items, err := h.useCase.ListMine(c.Context(), actorID(c))
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}
	return c.JSON(responses.Success(items, "Daftar karya tulis saya berhasil dimuat"))
}

func (h *LiteraryWorkHandler) Create(c *fiber.Ctx) error {
	var body domain.CreateInput
	if err := c.BodyParser(&body); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("VALIDATION_ERROR", "format JSON tidak valid"))
	}
	body.AuthorSsoID = actorID(c)
	body.ActorName = actorName(c)
	body.ActorRole = actorRole(c)
	if !domain.CanCurateRole(body.ActorRole) {
		body.AuthorName = body.ActorName
		body.AuthorRole = body.ActorRole
		body.PublishNow = false
	} else {
		if strings.TrimSpace(body.AuthorName) == "" {
			body.AuthorName = body.ActorName
		}
		if strings.TrimSpace(body.AuthorRole) == "" {
			body.AuthorRole = body.ActorRole
		}
	}

	item, err := h.useCase.Create(c.Context(), body)
	if err != nil {
		if errors.Is(err, usecase.ErrInvalid) {
			return c.Status(http.StatusBadRequest).JSON(responses.Fail("VALIDATION_ERROR", err.Error()))
		}
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}
	return c.Status(http.StatusCreated).JSON(responses.Success(item, "Karya tulis dikirim ke antrean kurasi"))
}

func (h *LiteraryWorkHandler) Update(c *fiber.Ctx) error {
	var body domain.UpdateInput
	if err := c.BodyParser(&body); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("VALIDATION_ERROR", "format JSON tidak valid"))
	}
	body.ID = paramStr(c, "id")
	body.ActorSsoID = actorID(c)
	body.ActorRole = actorRole(c)

	item, err := h.useCase.Update(c.Context(), body)
	if err != nil {
		if errors.Is(err, usecase.ErrForbidden) {
			return c.Status(http.StatusForbidden).JSON(responses.Fail("FORBIDDEN", "akses ditolak"))
		}
		if errors.Is(err, usecase.ErrNotFound) {
			return c.Status(http.StatusNotFound).JSON(responses.Fail("NOT_FOUND", "karya tidak ditemukan"))
		}
		if errors.Is(err, usecase.ErrInvalid) {
			return c.Status(http.StatusBadRequest).JSON(responses.Fail("VALIDATION_ERROR", err.Error()))
		}
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}
	return c.JSON(responses.Success(item, "Karya tulis diperbarui"))
}

func (h *LiteraryWorkHandler) Delete(c *fiber.Ctx) error {
	err := h.useCase.Delete(c.Context(), paramStr(c, "id"), actorID(c), actorRole(c))
	if err != nil {
		if errors.Is(err, usecase.ErrForbidden) {
			return c.Status(http.StatusForbidden).JSON(responses.Fail("FORBIDDEN", "akses ditolak"))
		}
		if errors.Is(err, usecase.ErrNotFound) {
			return c.Status(http.StatusNotFound).JSON(responses.Fail("NOT_FOUND", "karya tidak ditemukan"))
		}
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}
	return c.JSON(responses.Success[any](nil, "Karya tulis dihapus"))
}

func (h *LiteraryWorkHandler) ListForCuration(c *fiber.Ctx) error {
	items, err := h.useCase.ListForCuration(c.Context(), queryStr(c, "status"), queryStr(c, "category"), queryStr(c, "search"))
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}
	return c.JSON(responses.Success(items, "Daftar kurasi karya tulis dimuat"))
}

func (h *LiteraryWorkHandler) Curate(c *fiber.Ctx) error {
	var body domain.CurateInput
	if err := c.BodyParser(&body); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("VALIDATION_ERROR", "format JSON tidak valid"))
	}
	body.ID = paramStr(c, "id")
	body.CuratorSsoID = actorID(c)
	body.CuratorName = actorName(c)
	body.CuratorRole = actorRole(c)

	item, err := h.useCase.Curate(c.Context(), body)
	if err != nil {
		if errors.Is(err, usecase.ErrForbidden) {
			return c.Status(http.StatusForbidden).JSON(responses.Fail("FORBIDDEN", "akses kurasi ditolak"))
		}
		if errors.Is(err, usecase.ErrNotFound) {
			return c.Status(http.StatusNotFound).JSON(responses.Fail("NOT_FOUND", "karya tidak ditemukan"))
		}
		if errors.Is(err, usecase.ErrInvalid) {
			return c.Status(http.StatusBadRequest).JSON(responses.Fail("VALIDATION_ERROR", err.Error()))
		}
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}
	return c.JSON(responses.Success(item, "Keputusan kurasi berhasil disimpan"))
}
