package bk

import (
	"context"
	"errors"
	"net/http"
	"strconv"
	"strings"

	"github.com/gofiber/fiber/v2"
	"github.com/spenspra/kesiswaan-be/internal/middleware"
	"github.com/spenspra/kesiswaan-be/internal/ssoclient"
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
	if !middleware.IsCounselorRole(middleware.ActorRole(c)) {
		return forbidden(c, "akses ditolak: hanya Guru BK / Konselor profesional yang diizinkan mengakses catatan privat & sesi darurat BK")
	}
	return c.Next()
}

func requireStudent(c *fiber.Ctx) error {
	if middleware.IsPrincipalRole(middleware.ActorRole(c)) {
		return forbidden(c, "privasi konseling BK dilindungi: akun Kepala Sekolah tidak diizinkan mengakses ruang konseling siswa")
	}
	if !middleware.IsStudentRole(middleware.ActorRole(c)) {
		return forbidden(c, "akses ditolak: fitur chat AI dan pengajuan konseling pribadi hanya untuk akun Siswa")
	}
	return c.Next()
}

func requirePlottingManager(c *fiber.Ctx) error {
	if middleware.IsPrincipalRole(middleware.ActorRole(c)) {
		return forbidden(c, "akses ditolak: akun Kepala Sekolah tidak dapat mengubah plotting Guru BK")
	}
	if !middleware.IsAdminOrBK(middleware.ActorRole(c)) {
		return forbidden(c, "akses ditolak: hanya Admin Kesiswaan / Guru BK yang dapat mengatur plotting pembina rombel")
	}
	return c.Next()
}

// resolvedStudentNISN strictly reads verified JWT identity claims (never client query params to prevent IDOR).
func resolvedStudentNISN(c *fiber.Ctx) string {
	if n := strings.TrimSpace(middleware.ActorNISN(c)); n != "" {
		return n
	}
	uname := middleware.ActorUsername(c)
	if strings.HasPrefix(strings.ToLower(uname), "siswa_") {
		return strings.TrimSpace(uname[len("siswa_"):])
	}
	return ""
}

func withAuthCtx(c *fiber.Ctx) context.Context {
	return ssoclient.WithAuthHeader(c.Context(), c.Get("Authorization"))
}

func withAuditCtx(c *fiber.Ctx) context.Context {
	return WithAuditMeta(withAuthCtx(c), AuditContext{
		ActorSsoID: middleware.ActorID(c),
		ActorRole:  middleware.ActorRole(c),
		IPAddress:  strings.Clone(c.IP()),
		UserAgent:  strings.Clone(c.Get("User-Agent")),
	})
}

func (h *Handler) RegisterRoutes(app *fiber.App, authMw *middleware.AuthMiddleware) {
	api := app.Group("/api/kesiswaan/bk", authMw.Authenticate())

	// Konfigurasi publik dinamis BK (bebas hardcode frontend)
	api.Get("/config", h.GetPublicConfig)

	// Plotting Guru BK per Rombel
	api.Get("/plots", h.ListPlots)
	api.Get("/plots/my-class", h.FindMyClassPlot)
	api.Post("/plots", requirePlottingManager, h.UpsertPlot)
	api.Delete("/plots/:id", requirePlottingManager, h.DeletePlot)

	// Chatbot AI Konseling + 0-Token Crisis Filter (ketat per peran)
	api.Get("/ai/quota", requireStudent, h.GetStudentAIQuota)
	api.Get("/ai/sessions", requireStudent, h.ListAISessions)
	api.Post("/ai/sessions", requireStudent, h.CreateAISession)
	api.Get("/ai/sessions/crisis", requireBKOrAdmin, h.ListCrisisAISessions)
	api.Get("/ai/sessions/:id", denyPrincipal, h.GetAISessionDetail)
	api.Patch("/ai/sessions/:id/status", requireBKOrAdmin, h.UpdateAISessionStatus)
	api.Post("/ai/sessions/:id/messages", requireStudent, h.SendAIMessage)

	// Audit Log Akses Privasi BK (metadata-only, khusus konselor BK)
	api.Get("/audit-logs", requireBKOrAdmin, h.ListMyAccessAuditLogs)

	// Appointment Booking Konseling Tatap Muka (blocked for Kepala Sekolah)
	api.Get("/appointments", denyPrincipal, h.ListAppointments)
	api.Post("/appointments", requireStudent, h.CreateAppointment)
	api.Patch("/appointments/:id", denyPrincipal, h.UpdateAppointment)

	// Catatan Sesi Konseling (Strict Private Counselor Notes vs Student Resume)
	api.Get("/records/me", requireStudent, h.ListMyPublicRecords)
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
	items, err := h.uc.ListCrisisAISessions(c.Context(), middleware.ActorID(c))
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "INTERNAL_ERROR", "message": err.Error()},
		})
	}
	return c.JSON(fiber.Map{"success": true, "data": fiber.Map{"items": items}})
}

func (h *Handler) GetPublicConfig(c *fiber.Ctx) error {
	return c.JSON(fiber.Map{
		"success": true,
		"data":    h.uc.GetPublicConfig(),
	})
}

func (h *Handler) GetStudentAIQuota(c *fiber.Ctx) error {
	q, err := h.uc.GetStudentAIQuota(c.Context(), middleware.ActorID(c))
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "INTERNAL_ERROR", "message": err.Error()},
		})
	}
	return c.JSON(fiber.Map{"success": true, "data": q})
}

func (h *Handler) ListMyAccessAuditLogs(c *fiber.Ctx) error {
	limit := 50
	if rawLimit := queryStr(c, "limit"); rawLimit != "" {
		if parsed, err := strconv.Atoi(rawLimit); err == nil && parsed > 0 {
			limit = parsed
		}
	}
	items, err := h.uc.ListMyAccessAuditLogs(c.Context(), middleware.ActorID(c), limit)
	if err != nil {
		if errors.Is(err, ErrForbidden) {
			return forbidden(c, "akses audit log ditolak")
		}
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   fiber.Map{"code": "INTERNAL_ERROR", "message": err.Error()},
		})
	}
	return c.JSON(fiber.Map{"success": true, "data": fiber.Map{"items": items}})
}

func (h *Handler) UpdateAISessionStatus(c *fiber.Ctx) error {
	var body UpdateAISessionStatusInput
	if err := c.BodyParser(&body); err != nil {
		return badRequest(c, "format JSON tidak valid")
	}
	sess, err := h.uc.UpdateAISessionStatus(withAuditCtx(c), paramStr(c, "id"), middleware.ActorID(c), body.Status)
	if err != nil {
		if errors.Is(err, ErrForbidden) {
			return forbidden(c, "akses perubahan status sesi krisis dibatasi hanya untuk Guru BK pembina rombel terkait")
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
	return c.JSON(fiber.Map{"success": true, "data": sess})
}

func (h *Handler) CreateAISession(c *fiber.Ctx) error {
	var body CreateAISessionInput
	if err := c.BodyParser(&body); err != nil {
		return badRequest(c, "format JSON tidak valid")
	}
	body.StudentSsoID = middleware.ActorID(c)
	body.StudentName = middleware.ActorName(c)
	body.StudentNISN = resolvedStudentNISN(c)
	body.ClassName = middleware.ActorClassName(c)
	detail, err := h.uc.CreateAISession(withAuthCtx(c), body)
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
	canViewCrisis := middleware.IsCounselorRole(middleware.ActorRole(c))
	detail, err := h.uc.GetAISessionDetail(withAuditCtx(c), paramStr(c, "id"), middleware.ActorID(c), canViewCrisis)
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

	out, err := h.uc.SendAIMessage(withAuthCtx(c), body)
	if err != nil {
		var rlErr *RateLimitError
		if errors.As(err, &rlErr) {
			return c.Status(http.StatusTooManyRequests).JSON(fiber.Map{
				"success": false,
				"error": fiber.Map{
					"code":                "RATE_LIMITED",
					"message":             rlErr.Message,
					"retry_after_seconds": rlErr.RetryAfterSeconds,
					"daily_limit":         rlErr.DailyLimit,
					"used_today":          rlErr.UsedToday,
					"remaining_today":     rlErr.RemainingToday,
					"per_minute_limit":    rlErr.PerMinuteLimit,
				},
			})
		}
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
	if middleware.IsCounselorRole(role) {
		// Counselors only view appointments assigned to themselves or unassigned rombels they handle
		counselorID = actorID
		studentID = queryStr(c, "student_sso_id")
	} else if middleware.IsStudentRole(role) {
		studentID = actorID
	} else {
		return forbidden(c, "akses daftar appointment konseling dibatasi untuk Siswa atau Guru BK pembina")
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
	body.StudentName = middleware.ActorName(c)
	body.StudentNISN = resolvedStudentNISN(c)
	body.ClassName = middleware.ActorClassName(c)

	appt, err := h.uc.CreateAppointment(withAuthCtx(c), body)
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

	// Non-BK staff (e.g. GURU mapel / ADMIN / KESISWAAN non-BK) cannot alter appointments
	roleUpper := strings.ToUpper(strings.TrimSpace(body.ActorRole))
	if !middleware.IsCounselorRole(roleUpper) && !middleware.IsStudentRole(roleUpper) {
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
	items, err := h.uc.ListMyPublicSessionRecords(withAuthCtx(c), middleware.ActorID(c), resolvedStudentNISN(c))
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
		withAuditCtx(c),
		middleware.ActorID(c),
		queryStr(c, "student_sso_id"),
		queryStr(c, "nisn"),
	)
	if err != nil {
		if errors.Is(err, ErrForbidden) {
			return forbidden(c, "akses catatan konseling ditolak")
		}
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

	rec, err := h.uc.CreateSessionRecord(withAuditCtx(c), body)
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
	body.ActorCounselorSsoID = middleware.ActorID(c)
	rec, err := h.uc.UpdateSessionRecord(withAuditCtx(c), body)
	if err != nil {
		if errors.Is(err, ErrForbidden) {
			return forbidden(c, "akses ubah ditolak: catatan privat hanya dapat diubah oleh konselor pembuatnya")
		}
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
