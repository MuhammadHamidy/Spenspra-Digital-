package bk

import (
	"errors"
	"net/http"
	"strings"

	"github.com/gofiber/fiber/v2"
	"github.com/spenspra/kesiswaan-be/internal/middleware"
)

type Handler struct {
	uc UseCase
}

func NewHandler(uc UseCase) *Handler {
	return &Handler{uc: uc}
}

func queryStr(c *fiber.Ctx, key string) string {
	return strings.Clone(strings.TrimSpace(c.Query(key)))
}

func paramStr(c *fiber.Ctx, key string) string {
	return strings.Clone(strings.TrimSpace(c.Params(key)))
}

func forbidden(c *fiber.Ctx, msg string) error {
	return c.Status(http.StatusForbidden).JSON(fiber.Map{
		"success": false,
		"error": fiber.Map{
			"code":    "FORBIDDEN",
			"message": msg,
		},
	})
}

func badRequest(c *fiber.Ctx, msg string) error {
	return c.Status(http.StatusBadRequest).JSON(fiber.Map{
		"success": false,
		"error": fiber.Map{
			"code":    "VALIDATION_ERROR",
			"message": msg,
		},
	})
}

// denyPrincipal enforces hard privacy boundary: Kepala Sekolah MUST NOT inspect personal BK chats, bookings, or records.
func denyPrincipal(c *fiber.Ctx) error {
	if middleware.IsPrincipalRole(middleware.ActorRole(c)) {
		return forbidden(c, "privasi konseling BK dilindungi: akun Kepala Sekolah tidak diizinkan mengakses detail percakapan, booking, atau catatan konseling individu siswa")
	}
	return c.Next()
}

func requireBKOrAdmin(c *fiber.Ctx) error {
	if middleware.IsPrincipalRole(middleware.ActorRole(c)) {
		return forbidden(c, "akses ditolak: privasi layanan BK dilindungi dari akses Kepala Sekolah")
	}
	if !middleware.CanManageBK(middleware.ActorRole(c)) {
		return forbidden(c, "akses ditolak: hanya Guru BK / Konselor atau Admin yang diizinkan mengelola data BK")
	}
	return c.Next()
}

func requirePlottingManager(c *fiber.Ctx) error {
	if !middleware.IsAdminOrBK(middleware.ActorRole(c)) {
		return forbidden(c, "akses ditolak: hanya Admin Kesiswaan / Guru BK yang dapat mengatur plotting pembina rombel")
	}
	return c.Next()
}

func resolvedStudentNISN(c *fiber.Ctx) string {
	if n := queryStr(c, "nisn"); n != "" {
		return n
	}
	uname := middleware.ActorUsername(c)
	if strings.HasPrefix(strings.ToLower(uname), "siswa_") {
		return strings.TrimSpace(uname[len("siswa_"):])
	}
	return ""
}

func (h *Handler) RegisterRoutes(app *fiber.App, authMw *middleware.AuthMiddleware) {
	api := app.Group("/api/kesiswaan/bk", authMw.Authenticate())

	// Plotting Guru BK per Rombel
	api.Get("/plots", h.ListPlots)
	api.Get("/plots/my-class", h.FindMyClassPlot)
	api.Post("/plots", requirePlottingManager, h.UpsertPlot)
	api.Delete("/plots/:id", requirePlottingManager, h.DeletePlot)

	// Chatbot AI Konseling + 0-Token Crisis Filter (blocked for Kepala Sekolah)
	api.Get("/ai/sessions", denyPrincipal, h.ListAISessions)
	api.Post("/ai/sessions", denyPrincipal, h.CreateAISession)
	api.Get("/ai/sessions/crisis", requireBKOrAdmin, h.ListCrisisAISessions)
	api.Get("/ai/sessions/:id", denyPrincipal, h.GetAISessionDetail)
	api.Post("/ai/sessions/:id/messages", denyPrincipal, h.SendAIMessage)

	// Appointment Booking Konseling Tatap Muka (blocked for Kepala Sekolah)
	api.Get("/appointments", denyPrincipal, h.ListAppointments)
	api.Post("/appointments", denyPrincipal, h.CreateAppointment)
	api.Patch("/appointments/:id", denyPrincipal, h.UpdateAppointment)

	// Catatan Sesi Konseling (Strict Private Counselor Notes vs Student Resume)
	api.Get("/records/me", denyPrincipal, h.ListMyPublicRecords)
	api.Get("/records", requireBKOrAdmin, h.ListCounselorRecords)
	api.Post("/records", requireBKOrAdmin, h.CreateSessionRecord)
	api.Put("/records/:id", requireBKOrAdmin, h.UpdateSessionRecord)
}

func (h *Handler) ListPlots(c *fiber.Ctx) error {
	items, err := h.uc.ListPlots(c.Context(), queryStr(c, "academic_year"), queryStr(c, "semester"))
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "INTERNAL_ERROR", "message": err.Error()},
		})
	}
	return c.JSON(fiber.Map{"success": true, "data": fiber.Map{"items": items}})
}

func (h *Handler) FindMyClassPlot(c *fiber.Ctx) error {
	className := queryStr(c, "class_name")
	if className == "" {
		return badRequest(c, "parameter class_name wajib diisi")
	}
	plot, err := h.uc.FindPlotByClass(c.Context(), queryStr(c, "academic_year"), queryStr(c, "semester"), className)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "INTERNAL_ERROR", "message": err.Error()},
		})
	}
	return c.JSON(fiber.Map{"success": true, "data": plot})
}

func (h *Handler) UpsertPlot(c *fiber.Ctx) error {
	var body UpsertPlotInput
	if err := c.BodyParser(&body); err != nil {
		return badRequest(c, "format JSON tidak valid")
	}
	body.AssignedBySsoID = middleware.ActorID(c)
	body.AssignedByName = middleware.ActorName(c)

	plot, err := h.uc.UpsertPlot(c.Context(), body)
	if err != nil {
		if errors.Is(err, ErrInvalid) {
			return badRequest(c, err.Error())
		}
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "INTERNAL_ERROR", "message": err.Error()},
		})
	}
	return c.JSON(fiber.Map{"success": true, "data": plot})
}

func (h *Handler) DeletePlot(c *fiber.Ctx) error {
	if err := h.uc.DeletePlot(c.Context(), paramStr(c, "id")); err != nil {
		return badRequest(c, err.Error())
	}
	return c.JSON(fiber.Map{"success": true})
}

func (h *Handler) ListAISessions(c *fiber.Ctx) error {
	items, err := h.uc.ListMyAISessions(c.Context(), middleware.ActorID(c))
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "INTERNAL_ERROR", "message": err.Error()},
		})
	}
	return c.JSON(fiber.Map{"success": true, "data": fiber.Map{"items": items}})
}

func (h *Handler) ListCrisisAISessions(c *fiber.Ctx) error {
	items, err := h.uc.ListCrisisAISessions(c.Context())
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "INTERNAL_ERROR", "message": err.Error()},
		})
	}
	return c.JSON(fiber.Map{"success": true, "data": fiber.Map{"items": items}})
}

func (h *Handler) CreateAISession(c *fiber.Ctx) error {
	var body CreateAISessionInput
	if err := c.BodyParser(&body); err != nil {
		return badRequest(c, "format JSON tidak valid")
	}
	body.StudentSsoID = middleware.ActorID(c)
	if strings.TrimSpace(body.StudentName) == "" {
		body.StudentName = middleware.ActorName(c)
	}
	if strings.TrimSpace(body.StudentNISN) == "" {
		body.StudentNISN = resolvedStudentNISN(c)
	}
	detail, err := h.uc.CreateAISession(c.Context(), body)
	if err != nil {
		if errors.Is(err, ErrInvalid) {
			return badRequest(c, err.Error())
		}
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "INTERNAL_ERROR", "message": err.Error()},
		})
	}
	return c.Status(http.StatusCreated).JSON(fiber.Map{"success": true, "data": detail})
}

func (h *Handler) GetAISessionDetail(c *fiber.Ctx) error {
	canViewCrisis := middleware.CanManageBK(middleware.ActorRole(c))
	detail, err := h.uc.GetAISessionDetail(c.Context(), paramStr(c, "id"), middleware.ActorID(c), canViewCrisis)
	if err != nil {
		if errors.Is(err, ErrForbidden) {
			return forbidden(c, "akses sesi AI dibatasi hanya untuk pemilik sesi atau Guru BK saat status darurat")
		}
		if errors.Is(err, ErrNotFound) {
			return c.Status(http.StatusNotFound).JSON(fiber.Map{
				"success": false,
				"error":   fiber.Map{"code": "NOT_FOUND", "message": "sesi AI tidak ditemukan"},
			})
		}
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "INTERNAL_ERROR", "message": err.Error()},
		})
	}
	return c.JSON(fiber.Map{"success": true, "data": detail})
}

func (h *Handler) SendAIMessage(c *fiber.Ctx) error {
	var body SendAIMessageInput
	if err := c.BodyParser(&body); err != nil {
		return badRequest(c, "format JSON tidak valid")
	}
	body.SessionID = paramStr(c, "id")
	body.StudentSsoID = middleware.ActorID(c)

	out, err := h.uc.SendAIMessage(c.Context(), body)
	if err != nil {
		if errors.Is(err, ErrForbidden) {
			return forbidden(c, "hanya siswa pemilik sesi yang dapat mengirim pesan")
		}
		if errors.Is(err, ErrNotFound) {
			return c.Status(http.StatusNotFound).JSON(fiber.Map{
				"success": false,
				"error":   fiber.Map{"code": "NOT_FOUND", "message": "sesi AI tidak ditemukan"},
			})
		}
		if errors.Is(err, ErrInvalid) {
			return badRequest(c, err.Error())
		}
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "INTERNAL_ERROR", "message": err.Error()},
		})
	}
	return c.JSON(fiber.Map{"success": true, "data": out})
}

func (h *Handler) ListAppointments(c *fiber.Ctx) error {
	role := middleware.ActorRole(c)
	actorID := middleware.ActorID(c)
	status := queryStr(c, "status")

	var studentID, counselorID string
	if middleware.CanManageBK(role) {
		counselorID = queryStr(c, "counselor_sso_id")
		studentID = queryStr(c, "student_sso_id")
	} else {
		studentID = actorID
	}

	items, err := h.uc.ListAppointments(c.Context(), studentID, counselorID, status)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "INTERNAL_ERROR", "message": err.Error()},
		})
	}
	return c.JSON(fiber.Map{"success": true, "data": fiber.Map{"items": items}})
}

func (h *Handler) CreateAppointment(c *fiber.Ctx) error {
	var body CreateAppointmentInput
	if err := c.BodyParser(&body); err != nil {
		return badRequest(c, "format JSON tidak valid")
	}
	body.StudentSsoID = middleware.ActorID(c)
	if strings.TrimSpace(body.StudentName) == "" {
		body.StudentName = middleware.ActorName(c)
	}
	if strings.TrimSpace(body.StudentNISN) == "" {
		body.StudentNISN = resolvedStudentNISN(c)
	}

	appt, err := h.uc.CreateAppointment(c.Context(), body)
	if err != nil {
		if errors.Is(err, ErrInvalid) {
			return badRequest(c, err.Error())
		}
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "INTERNAL_ERROR", "message": err.Error()},
		})
	}
	return c.Status(http.StatusCreated).JSON(fiber.Map{"success": true, "data": appt})
}

func (h *Handler) UpdateAppointment(c *fiber.Ctx) error {
	var body UpdateAppointmentInput
	if err := c.BodyParser(&body); err != nil {
		return badRequest(c, "format JSON tidak valid")
	}
	body.ID = paramStr(c, "id")
	body.ActorSsoID = middleware.ActorID(c)
	body.ActorRole = middleware.ActorRole(c)

	// Non-BK staff (e.g. GURU mapel / KESISWAAN non-BK) cannot alter appointments
	roleUpper := strings.ToUpper(strings.TrimSpace(body.ActorRole))
	if !middleware.CanManageBK(roleUpper) && roleUpper != "SISWA" && roleUpper != "STUDENT" && roleUpper != "MURID" {
		return forbidden(c, "hanya Guru BK atau siswa bersangkutan yang dapat memperbarui jadwal konseling")
	}

	appt, err := h.uc.UpdateAppointment(c.Context(), body)
	if err != nil {
		if errors.Is(err, ErrForbidden) {
			return forbidden(c, "akses pembaruan jadwal konseling ditolak")
		}
		if errors.Is(err, ErrNotFound) {
			return c.Status(http.StatusNotFound).JSON(fiber.Map{
				"success": false,
				"error":   fiber.Map{"code": "NOT_FOUND", "message": "jadwal konseling tidak ditemukan"},
			})
		}
		if errors.Is(err, ErrInvalid) {
			return badRequest(c, err.Error())
		}
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "INTERNAL_ERROR", "message": err.Error()},
		})
	}
	return c.JSON(fiber.Map{"success": true, "data": appt})
}

func (h *Handler) ListMyPublicRecords(c *fiber.Ctx) error {
	items, err := h.uc.ListMyPublicSessionRecords(c.Context(), middleware.ActorID(c), resolvedStudentNISN(c))
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "INTERNAL_ERROR", "message": err.Error()},
		})
	}
	return c.JSON(fiber.Map{"success": true, "data": fiber.Map{"items": items}})
}

func (h *Handler) ListCounselorRecords(c *fiber.Ctx) error {
	items, err := h.uc.ListCounselorSessionRecords(
		c.Context(),
		queryStr(c, "student_sso_id"),
		queryStr(c, "nisn"),
		queryStr(c, "counselor_sso_id"),
	)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "INTERNAL_ERROR", "message": err.Error()},
		})
	}
	return c.JSON(fiber.Map{"success": true, "data": fiber.Map{"items": items}})
}

func (h *Handler) CreateSessionRecord(c *fiber.Ctx) error {
	var body CreateSessionRecordInput
	if err := c.BodyParser(&body); err != nil {
		return badRequest(c, "format JSON tidak valid")
	}
	body.CounselorSsoID = middleware.ActorID(c)
	body.CounselorName = middleware.ActorName(c)

	rec, err := h.uc.CreateSessionRecord(c.Context(), body)
	if err != nil {
		if errors.Is(err, ErrInvalid) {
			return badRequest(c, err.Error())
		}
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "INTERNAL_ERROR", "message": err.Error()},
		})
	}
	return c.Status(http.StatusCreated).JSON(fiber.Map{"success": true, "data": rec})
}

func (h *Handler) UpdateSessionRecord(c *fiber.Ctx) error {
	var body UpdateSessionRecordInput
	if err := c.BodyParser(&body); err != nil {
		return badRequest(c, "format JSON tidak valid")
	}
	body.ID = paramStr(c, "id")
	rec, err := h.uc.UpdateSessionRecord(c.Context(), body)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			return c.Status(http.StatusNotFound).JSON(fiber.Map{
				"success": false,
				"error":   fiber.Map{"code": "NOT_FOUND", "message": "catatan sesi konseling tidak ditemukan"},
			})
		}
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "INTERNAL_ERROR", "message": err.Error()},
		})
	}
	return c.JSON(fiber.Map{"success": true, "data": rec})
}
