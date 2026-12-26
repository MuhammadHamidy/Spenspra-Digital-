package http

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/facerec/facerec-be/facerec/module/banners/domain"
	"github.com/facerec/facerec-be/facerec/module/banners/usecase"
	"github.com/facerec/facerec-be/libraries/middleware"
	"github.com/facerec/facerec-be/libraries/responses"
	"github.com/gofiber/fiber/v2"
)

const (
	uploadDir        = "./uploads/banners"
	maxUploadBytes   = 5 * 1024 * 1024 // 5 MB
)

var allowedImageExts = map[string]bool{
	".jpg":  true,
	".jpeg": true,
	".png":  true,
	".webp": true,
}

type BannerHandler struct {
	useCase domain.UseCase
	auth    *middleware.AuthorizationMiddleware
}

func NewBannerHandler(uc domain.UseCase, auth *middleware.AuthorizationMiddleware) *BannerHandler {
	return &BannerHandler{useCase: uc, auth: auth}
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

func requireLibrarian(c *fiber.Ctx) error {
	if !domain.CanManageBanners(actorRole(c)) {
		return c.Status(http.StatusForbidden).JSON(
			responses.Fail("FORBIDDEN", "hanya Pustakawan atau Admin yang dapat mengelola berita & slide banner"),
		)
	}
	return c.Next()
}

func (h *BannerHandler) RegisterRoutes(app *fiber.App) {
	api := app.Group("/api/banners")

	// Read-only publik untuk beranda perpustakaan
	api.Get("/", h.ListPublic)
	api.Get("/image/:filename", h.ServeImage)

	// Rute terautentikasi khusus Pustakawan / Admin
	authGroup := api.Group("", h.auth.Authenticate(), requireLibrarian)
	authGroup.Get("/manage", h.ListAll)
	authGroup.Post("/upload", h.UploadImage)
	authGroup.Post("/", h.Create)
	authGroup.Put("/:id", h.Update)
	authGroup.Delete("/:id", h.Delete)
}

func (h *BannerHandler) ListPublic(c *fiber.Ctx) error {
	highlighted := strings.EqualFold(strings.TrimSpace(c.Query("highlighted")), "true") || strings.TrimSpace(c.Query("highlighted")) == "1"
	category := strings.Clone(strings.TrimSpace(c.Query("category")))

	items, err := h.useCase.ListPublic(c.Context(), highlighted, category)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}
	return c.JSON(responses.Success(items, "Daftar berita & slide banner berhasil dimuat"))
}

func (h *BannerHandler) ListAll(c *fiber.Ctx) error {
	items, err := h.useCase.ListAll(c.Context())
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}
	return c.JSON(responses.Success(items, "Daftar kelola berita & slide banner berhasil dimuat"))
}

func (h *BannerHandler) UploadImage(c *fiber.Ctx) error {
	file, err := c.FormFile("file")
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("VALIDATION_ERROR", "file gambar wajib diunggah"))
	}
	if file.Size > maxUploadBytes {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("VALIDATION_ERROR", "ukuran gambar maksimal 5 MB"))
	}

	ext := strings.ToLower(filepath.Ext(file.Filename))
	if !allowedImageExts[ext] {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("VALIDATION_ERROR", "format gambar harus JPG, PNG, atau WebP"))
	}

	if err := os.MkdirAll(uploadDir, 0o755); err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", "gagal menyiapkan folder penyimpanan gambar"))
	}

	randBytes := make([]byte, 8)
	var suffix string
	if _, err := rand.Read(randBytes); err == nil {
		suffix = hex.EncodeToString(randBytes)
	} else {
		suffix = fmt.Sprintf("%d", time.Now().UnixNano())
	}

	filename := fmt.Sprintf("bnr-%s%s", suffix, ext)
	targetPath := filepath.Join(uploadDir, filename)
	if err := c.SaveFile(file, targetPath); err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", "gagal menyimpan file gambar"))
	}

	return c.Status(http.StatusCreated).JSON(responses.Success(
		fiber.Map{"image_url": "/api/banners/image/" + filename},
		"Gambar berhasil diunggah",
	))
}

func (h *BannerHandler) ServeImage(c *fiber.Ctx) error {
	rawName := strings.Clone(strings.TrimSpace(c.Params("filename")))
	if rawName == "" || strings.Contains(rawName, "..") || strings.ContainsAny(rawName, `/\`) {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("VALIDATION_ERROR", "nama file tidak valid"))
	}
	baseName := filepath.Base(rawName)
	if baseName != rawName {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("VALIDATION_ERROR", "nama file tidak valid"))
	}
	ext := strings.ToLower(filepath.Ext(baseName))
	if !allowedImageExts[ext] {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("VALIDATION_ERROR", "format file tidak didukung"))
	}

	targetPath := filepath.Join(uploadDir, baseName)
	if _, err := os.Stat(targetPath); err != nil {
		return c.Status(http.StatusNotFound).JSON(responses.Fail("NOT_FOUND", "gambar tidak ditemukan"))
	}
	return c.SendFile(targetPath)
}

func (h *BannerHandler) Create(c *fiber.Ctx) error {
	var body domain.SaveInput
	if err := c.BodyParser(&body); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("VALIDATION_ERROR", "format JSON tidak valid"))
	}
	body.ActorID = actorID(c)
	body.ActorName = actorName(c)

	item, err := h.useCase.Create(c.Context(), body)
	if err != nil {
		if errors.Is(err, usecase.ErrInvalid) {
			return c.Status(http.StatusBadRequest).JSON(responses.Fail("VALIDATION_ERROR", err.Error()))
		}
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}
	return c.Status(http.StatusCreated).JSON(responses.Success(item, "Berita / slide banner berhasil ditambahkan"))
}

func (h *BannerHandler) Update(c *fiber.Ctx) error {
	var body domain.SaveInput
	if err := c.BodyParser(&body); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("VALIDATION_ERROR", "format JSON tidak valid"))
	}
	body.ID = strings.Clone(strings.TrimSpace(c.Params("id")))
	body.ActorID = actorID(c)
	body.ActorName = actorName(c)

	item, err := h.useCase.Update(c.Context(), body)
	if err != nil {
		if errors.Is(err, usecase.ErrNotFound) {
			return c.Status(http.StatusNotFound).JSON(responses.Fail("NOT_FOUND", err.Error()))
		}
		if errors.Is(err, usecase.ErrInvalid) {
			return c.Status(http.StatusBadRequest).JSON(responses.Fail("VALIDATION_ERROR", err.Error()))
		}
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}
	return c.JSON(responses.Success(item, "Berita / slide banner berhasil diperbarui"))
}

func (h *BannerHandler) Delete(c *fiber.Ctx) error {
	id := strings.Clone(strings.TrimSpace(c.Params("id")))
	if err := h.useCase.Delete(c.Context(), id); err != nil {
		if errors.Is(err, usecase.ErrNotFound) {
			return c.Status(http.StatusNotFound).JSON(responses.Fail("NOT_FOUND", err.Error()))
		}
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}
	return c.JSON(responses.Success(fiber.Map{"id": id}, "Berita / slide banner berhasil dihapus"))
}
