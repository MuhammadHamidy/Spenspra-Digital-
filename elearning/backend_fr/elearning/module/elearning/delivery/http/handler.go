package http

import (
	"encoding/json"
	"fmt"
	"net/http"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/rapor/rapor-be/libraries/middleware"
	"github.com/rapor/rapor-be/libraries/responses"
	"github.com/rapor/rapor-be/rapor/module/elearning/domain"
)

var (
	pinTagRe     = regexp.MustCompile(`(?i)\[PIN:[^\]]*\]`)
	pinExtractRe = regexp.MustCompile(`(?i)\[PIN:([A-Z0-9]+)\]`)
)

type ELearningHandler struct {
	useCase               domain.UseCase
	qCacheMu              sync.RWMutex
	studentQCache         map[string][]byte
	examQVersion          map[string]string
	staffExamsListCache   []byte
	staffExamsListExpires time.Time
	studentExamsListCache []byte
	studentExamsListExp   time.Time
}

func (h *ELearningHandler) invalidateExamsListCache() {
	h.qCacheMu.Lock()
	h.staffExamsListCache = nil
	h.staffExamsListExpires = time.Time{}
	h.studentExamsListCache = nil
	h.studentExamsListExp = time.Time{}
	h.qCacheMu.Unlock()
}

func (h *ELearningHandler) invalidateExamQuestionsCache(examID string) {
	key := strings.Clone(examID)
	h.qCacheMu.Lock()
	defer h.qCacheMu.Unlock()
	if h.studentQCache != nil {
		delete(h.studentQCache, key)
	}
	if h.examQVersion == nil {
		h.examQVersion = make(map[string]string)
	}
	h.examQVersion[key] = strconv.FormatInt(time.Now().UnixNano(), 10)
}

func (h *ELearningHandler) getExamQuestionsVersion(examID string) string {
	key := strings.Clone(examID)
	h.qCacheMu.RLock()
	v := h.examQVersion[key]
	h.qCacheMu.RUnlock()
	if v != "" {
		return v
	}
	h.qCacheMu.Lock()
	defer h.qCacheMu.Unlock()
	if h.examQVersion == nil {
		h.examQVersion = make(map[string]string)
	}
	if h.examQVersion[key] == "" {
		h.examQVersion[key] = "v1"
	}
	return h.examQVersion[key]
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
	return strings.Clone(strings.TrimSpace(c.Get("X-User-Name")))
}

func isTeacherRole(role string) bool {
	r := strings.ToUpper(strings.TrimSpace(role))
	return r == "GURU" || r == "TEACHER" || r == "PENDIDIK" || r == "WALI_KELAS" || r == "KOORDINATOR" ||
		r == "PROKTOR" || r == "KOORDINATOR_UAS" || r == "GURU_PROKTOR"
}

func canManageAll(role string) bool {
	r := strings.ToUpper(strings.TrimSpace(role))
	return r == "ADMIN" || r == "PROKTOR" || r == "KOORDINATOR_UAS" || r == "GURU_PROKTOR"
}

func isStaffExamViewer(role string) bool {
	r := strings.ToUpper(strings.TrimSpace(role))
	return isTeacherRole(r) || canManageAll(r) || r == "KEPALA_SEKOLAH"
}

func requireStaff(c *fiber.Ctx) *fiber.Error {
	role := actorRole(c)
	if isTeacherRole(role) || canManageAll(role) {
		return nil
	}
	return fiber.NewError(http.StatusForbidden, "akses ditolak: hanya guru, proktor, atau admin yang diizinkan")
}

func cleanTeacherName(s string) string {
	s = strings.ToLower(strings.TrimSpace(s))
	s = strings.ReplaceAll(s, ".", " ")
	s = strings.ReplaceAll(s, ",", " ")
	return strings.Join(strings.Fields(s), " ")
}

func isOwnedByActor(c *fiber.Ctx, teacherID, teacherName string) bool {
	uid := strings.ToLower(actorID(c))
	uname := cleanTeacherName(actorName(c))
	tID := strings.ToLower(strings.TrimSpace(teacherID))
	tName := cleanTeacherName(teacherName)

	if uid != "" && uid != "user-elearning-default" && tID != "" && tID != "user-elearning-default" {
		if uid == tID {
			return true
		}
		if uname != "" && uname != "bapak/ibu guru" && tName != "" && tName != "bapak/ibu guru" && uname == tName {
			return true
		}
		return false
	}

	if uname != "" && uname != "bapak/ibu guru" && tName != "" && tName != "bapak/ibu guru" {
		return uname == tName
	}

	return false
}

func (h *ELearningHandler) requireExamOwner(c *fiber.Ctx, exam *domain.CBTExam) *fiber.Error {
	role := actorRole(c)
	if canManageAll(role) {
		return nil
	}
	if !isTeacherRole(role) {
		return fiber.NewError(http.StatusForbidden, "hanya guru atau staf pengajar yang dapat mengelola ujian")
	}
	if exam != nil && !isOwnedByActor(c, exam.TeacherID, exam.TeacherName) {
		return fiber.NewError(http.StatusForbidden, "akses ditolak: hanya guru pembuat soal ujian ini yang dapat mengelola soal dan pengaturannya")
	}
	return nil
}

func NewELearningHandler(useCase domain.UseCase) *ELearningHandler {
	return &ELearningHandler{useCase: useCase}
}

func (h *ELearningHandler) RegisterRoutes(app *fiber.App, authMiddleware *middleware.AuthorizationMiddleware) {
	var api fiber.Router
	if authMiddleware != nil {
		api = app.Group("/api", authMiddleware.Authenticate())
	} else {
		api = app.Group("/api")
	}

	// 1. Materials
	api.Get("/materials", h.ListMaterials)
	api.Post("/materials", h.CreateMaterial)
	api.Delete("/materials/:id", h.DeleteMaterial)

	// 2. Assignments
	api.Get("/assignments", h.ListAssignments)
	api.Post("/assignments", h.CreateAssignment)
	api.Put("/assignments/:id", h.UpdateAssignment)
	api.Delete("/assignments/:id", h.DeleteAssignment)
	api.Get("/assignments/:id/submissions", h.ListSubmissions)
	api.Post("/assignments/:id/submissions", h.SubmitAssignment)
	api.Put("/submissions/:id/grade", h.GradeSubmission)

	// 3. CBT Exams & Questions
	api.Get("/exams/executive-scores", h.GetExecutiveCBTScores)
	api.Get("/exams/channels/summary", h.GetExamChannelsSummary)
	api.Get("/exams", h.ListExams)
	api.Post("/exams", h.CreateExam)
	api.Get("/exams/:id", h.GetExamDetail)
	api.Put("/exams/:id", h.UpdateExam)
	api.Delete("/exams/:id", h.DeleteExam)
	api.Get("/exams/:id/questions/version", h.GetExamQuestionsVersion)
	api.Get("/exams/:id/questions", h.GetExamQuestions)
	api.Post("/exams/:id/questions", h.AddExamQuestion)
	api.Put("/exams/:id/questions", h.SaveExamQuestions)

	// 4. CBT Student Runner & Anti-Cheat Proctoring
	api.Get("/exams/:id/session", h.GetStudentSession)
	api.Post("/exams/:id/start", h.StartStudentExam)
	api.Post("/sessions/:id/answers", h.SaveStudentAnswer)
	api.Get("/sessions/:id/answers", h.GetStudentAnswers)
	api.Post("/sessions/:id/violations", h.RecordViolation)
	api.Post("/sessions/:id/unlock", h.UnlockStudent)
	api.Delete("/sessions/:id", h.DeleteStudentSession)
	api.Delete("/exams/:id/sessions", h.DeleteAllExamSessions)
	api.Post("/exams/:id/regrade", h.RegradeExam)
	api.Post("/sessions/:id/finish", h.FinishStudentExam)
	api.Get("/exams/:id/monitoring", h.GetLiveProctoring)

}

// Materials Handlers
func (h *ELearningHandler) ListMaterials(c *fiber.Ctx) error {
	classCode := c.Query("class_name")
	list, err := h.useCase.GetMaterials(c.Context(), classCode)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}
	role := actorRole(c)
	if isTeacherRole(role) && !canManageAll(role) && (actorID(c) != "" || actorName(c) != "") {
		filtered := list[:0]
		for _, m := range list {
			if isOwnedByActor(c, m.TeacherID, m.TeacherName) {
				filtered = append(filtered, m)
			}
		}
		list = filtered
	}
	return c.Status(http.StatusOK).JSON(responses.Success(list, "Data materi berhasil dimuat"))
}

func (h *ELearningHandler) CreateMaterial(c *fiber.Ctx) error {
	if err := requireStaff(c); err != nil {
		return c.Status(err.Code).JSON(responses.Fail("FORBIDDEN", err.Message))
	}
	var req domain.LearningMaterial
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("INVALID_PAYLOAD", err.Error()))
	}
	if strings.TrimSpace(req.TeacherID) == "" || isTeacherRole(actorRole(c)) {
		if uid := actorID(c); uid != "" {
			req.TeacherID = uid
		}
	}
	if strings.TrimSpace(req.TeacherName) == "" {
		if uName := actorName(c); uName != "" {
			req.TeacherName = uName
		}
	}
	if err := h.useCase.AddMaterial(c.Context(), &req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("VALIDATION_ERROR", err.Error()))
	}
	return c.Status(http.StatusCreated).JSON(responses.Success(req, "Materi berhasil ditambahkan"))
}

func (h *ELearningHandler) DeleteMaterial(c *fiber.Ctx) error {
	if err := requireStaff(c); err != nil {
		return c.Status(err.Code).JSON(responses.Fail("FORBIDDEN", err.Message))
	}
	id := c.Params("id")
	if err := h.useCase.RemoveMaterial(c.Context(), id); err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(fiber.Map{"deleted": true}, "Materi berhasil dihapus"))
}

// Assignments Handlers
func (h *ELearningHandler) ListAssignments(c *fiber.Ctx) error {
	classCode := c.Query("class_name")
	list, err := h.useCase.GetAssignments(c.Context(), classCode)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}
	role := actorRole(c)
	if isTeacherRole(role) && !canManageAll(role) && (actorID(c) != "" || actorName(c) != "") {
		filtered := list[:0]
		for _, a := range list {
			if isOwnedByActor(c, a.TeacherID, a.TeacherName) {
				filtered = append(filtered, a)
			}
		}
		list = filtered
	}
	return c.Status(http.StatusOK).JSON(responses.Success(list, "Data penugasan berhasil dimuat"))
}

func (h *ELearningHandler) CreateAssignment(c *fiber.Ctx) error {
	if err := requireStaff(c); err != nil {
		return c.Status(err.Code).JSON(responses.Fail("FORBIDDEN", err.Message))
	}
	var req domain.LearningAssignment
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("INVALID_PAYLOAD", err.Error()))
	}
	if strings.TrimSpace(req.TeacherID) == "" || isTeacherRole(actorRole(c)) {
		if uid := actorID(c); uid != "" {
			req.TeacherID = uid
		}
	}
	if strings.TrimSpace(req.TeacherName) == "" {
		if uName := actorName(c); uName != "" {
			req.TeacherName = uName
		}
	}
	if err := h.useCase.AddAssignment(c.Context(), &req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("VALIDATION_ERROR", err.Error()))
	}
	return c.Status(http.StatusCreated).JSON(responses.Success(req, "Tugas berhasil dibuat"))
}

func (h *ELearningHandler) UpdateAssignment(c *fiber.Ctx) error {
	if err := requireStaff(c); err != nil {
		return c.Status(err.Code).JSON(responses.Fail("FORBIDDEN", err.Message))
	}
	id := c.Params("id")
	var req domain.LearningAssignment
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("INVALID_PAYLOAD", err.Error()))
	}
	if err := h.useCase.UpdateAssignment(c.Context(), id, &req); err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(req, "Tugas berhasil diperbarui"))
}

func (h *ELearningHandler) DeleteAssignment(c *fiber.Ctx) error {
	if err := requireStaff(c); err != nil {
		return c.Status(err.Code).JSON(responses.Fail("FORBIDDEN", err.Message))
	}
	id := c.Params("id")
	if err := h.useCase.RemoveAssignment(c.Context(), id); err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(fiber.Map{"deleted": true}, "Tugas berhasil dihapus"))
}

func (h *ELearningHandler) ListSubmissions(c *fiber.Ctx) error {
	id := c.Params("id")
	list, err := h.useCase.GetSubmissions(c.Context(), id)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}
	role := actorRole(c)
	if !isTeacherRole(role) && !canManageAll(role) {
		uid := actorID(c)
		filtered := list[:0]
		for _, sub := range list {
			if uid != "" && strings.EqualFold(sub.StudentID, uid) {
				filtered = append(filtered, sub)
			}
		}
		list = filtered
	}
	return c.Status(http.StatusOK).JSON(responses.Success(list, "Data pengumpulan tugas dimuat"))
}

func (h *ELearningHandler) SubmitAssignment(c *fiber.Ctx) error {
	id := c.Params("id")
	var req domain.AssignmentSubmission
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("INVALID_PAYLOAD", err.Error()))
	}
	req.AssignmentID = id
	role := actorRole(c)
	if !isTeacherRole(role) && !canManageAll(role) {
		if uid := actorID(c); uid != "" {
			req.StudentID = uid
		}
	}
	if err := h.useCase.SubmitAssignment(c.Context(), &req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("VALIDATION_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(req, "Tugas berhasil dikumpulkan"))
}

func (h *ELearningHandler) GradeSubmission(c *fiber.Ctx) error {
	if err := requireStaff(c); err != nil {
		return c.Status(err.Code).JSON(responses.Fail("FORBIDDEN", err.Message))
	}
	id := c.Params("id")
	type GradeReq struct {
		Score    float64 `json:"score"`
		Feedback string  `json:"feedback"`
	}
	var req GradeReq
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("INVALID_PAYLOAD", err.Error()))
	}
	graderID := actorID(c)
	if err := h.useCase.GradeAssignmentSubmission(c.Context(), id, req.Score, req.Feedback, graderID); err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}
	if lookup, ok := h.useCase.(domain.AssignmentSubmissionLookup); ok {
		if sub, asg, lErr := lookup.GetSubmissionWithAssignment(c.Context(), id); lErr == nil && sub != nil && asg != nil {
			syncAssignmentSubmissionToRapor(c.Context(), asg, sub, graderID)
		}
	}
	return c.Status(http.StatusOK).JSON(responses.Success(fiber.Map{"graded": true}, "Nilai tugas berhasil disimpan"))
}

var wibZone = time.FixedZone("WIB", 7*3600)

type CBTExamInput struct {
	ID                     string `json:"id"`
	Title                  string `json:"title"`
	Subject                string `json:"subject"`
	CourseName             string `json:"course_name"`
	SubjectCode            string `json:"subjectCode"`
	CourseID               string `json:"course_id"`
	ClassName              string `json:"className"`
	ClassCode              string `json:"class_code"`
	TeacherName            string `json:"teacherName"`
	TeacherNameSnake       string `json:"teacher_name"`
	TeacherID              string `json:"teacherId"`
	TeacherIDSnake         string `json:"teacher_id"`
	Token                  string `json:"token"`
	DurationMinutes        int    `json:"durationMinutes"`
	DurationMinutesSnake   int    `json:"duration_minutes"`
	MaxViolations          int    `json:"maxViolations"`
	MaxViolationsSnake     int    `json:"max_violations"`
	ScheduledDate          string `json:"scheduledDate"`
	StartTime              string `json:"startTime"`
	EndTime                string `json:"endTime"`
	StartDateTime          string `json:"startDateTime"`
	EndDateTime            string `json:"endDateTime"`
	Description            string `json:"description"`
	Status                 string `json:"status"`
	ExamCategory           string `json:"examCategory"`
	ExamCategorySnake      string `json:"exam_category"`
	ExamChannel            string `json:"examChannel"`
	ExamChannelSnake       string `json:"exam_channel"`
	RequiresProctor        *bool  `json:"requiresProctor"`
	RequiresProctorSnake   *bool  `json:"requires_proctor"`
	TargetGradeLevel       string `json:"targetGradeLevel"`
	TargetGradeLevelSnake  string `json:"target_grade_level"`
	SupervisorPin          string `json:"supervisorPin"`
	SupervisorPinSnake     string `json:"supervisor_pin"`
	IsCoordinatorExam      bool   `json:"isCoordinatorExam"`
	IsCoordinatorExamSnake bool   `json:"is_coordinator_exam"`
}

func (in *CBTExamInput) ToDomain() domain.CBTExam {
	cls := strings.TrimSpace(in.ClassCode)
	if cls == "" {
		cls = strings.TrimSpace(in.ClassName)
	}

	cName := strings.TrimSpace(in.CourseName)
	if cName == "" {
		cName = strings.TrimSpace(in.Subject)
	}

	cID := strings.TrimSpace(in.CourseID)
	if cID == "" {
		cID = strings.TrimSpace(in.SubjectCode)
	}
	if cID == "" && cName != "" {
		cID = "MAPEL"
	}

	tName := strings.TrimSpace(in.TeacherNameSnake)
	if tName == "" {
		tName = strings.TrimSpace(in.TeacherName)
	}

	tID := strings.TrimSpace(in.TeacherIDSnake)
	if tID == "" {
		tID = strings.TrimSpace(in.TeacherID)
	}

	dur := in.DurationMinutesSnake
	if dur <= 0 {
		dur = in.DurationMinutes
	}
	if dur <= 0 {
		dur = 60
	}

	maxV := in.MaxViolationsSnake
	if maxV <= 0 {
		maxV = in.MaxViolations
	}
	if maxV <= 0 {
		maxV = 3
	}

	stat := strings.ToUpper(strings.TrimSpace(in.Status))
	if stat == "" {
		stat = "UPCOMING"
	}

	parseTime := func(dtStr, dStr, tStr string) *time.Time {
		if dtStr != "" {
			for _, layout := range []string{time.RFC3339, "2006-01-02T15:04:05Z07:00", "2006-01-02T15:04:05", "2006-01-02T15:04"} {
				if t, err := time.ParseInLocation(layout, dtStr, wibZone); err == nil {
					tWib := t.In(wibZone)
					return &tWib
				}
			}
		}
		if dStr != "" && tStr != "" {
			combined := dStr + "T" + tStr
			for _, layout := range []string{"2006-01-02T15:04", "2006-01-02T15:04:05"} {
				if t, err := time.ParseInLocation(layout, combined, wibZone); err == nil {
					tWib := t.In(wibZone)
					return &tWib
				}
			}
		}
		return nil
	}

	startT := parseTime(in.StartDateTime, in.ScheduledDate, in.StartTime)
	endT := parseTime(in.EndDateTime, in.ScheduledDate, in.EndTime)

	now := time.Now().In(wibZone)
	switch stat {
	case "ACTIVE":
		stat = "ACTIVE"
		if startT != nil && startT.After(now) {
			startT = &now
		}
	case "COMPLETED", "CLOSED":
		stat = "COMPLETED"
	default:
		switch {
		case endT != nil && !now.Before(*endT):
			stat = "COMPLETED"
		case startT != nil && now.Before(*startT):
			stat = "UPCOMING"
		case startT != nil:
			stat = "ACTIVE"
		}
	}

	rawChannel := firstNonEmpty(in.ExamChannelSnake, in.ExamChannel)
	rawCategory := firstNonEmpty(in.ExamCategorySnake, in.ExamCategory)
	resolvedChannel, resolvedCategory, requiresProctor := domain.NormalizeExamChannel(rawChannel, rawCategory)
	if in.RequiresProctorSnake != nil {
		requiresProctor = *in.RequiresProctorSnake
	} else if in.RequiresProctor != nil {
		requiresProctor = *in.RequiresProctor
	}
	isCoordinator := resolvedChannel == "UAS" || resolvedChannel == "UTS" || resolvedChannel == "TKA"
	if in.IsCoordinatorExam || in.IsCoordinatorExamSnake {
		if resolvedChannel != "BELAJAR" {
			isCoordinator = true
		}
	}

	return domain.CBTExam{
		ID:                in.ID,
		Title:             strings.TrimSpace(in.Title),
		ClassCode:         cls,
		CourseName:        cName,
		CourseID:          cID,
		TeacherName:       tName,
		TeacherID:         tID,
		Token:             strings.ToUpper(strings.TrimSpace(in.Token)),
		DurationMinutes:   dur,
		MaxViolations:     maxV,
		StartTime:         startT,
		EndTime:           endT,
		Description:       strings.TrimSpace(in.Description),
		ExamCategory:      resolvedCategory,
		ExamChannel:       resolvedChannel,
		RequiresProctor:   requiresProctor,
		TargetGradeLevel:  firstNonEmpty(in.TargetGradeLevelSnake, in.TargetGradeLevel),
		SupervisorPin:     strings.ToUpper(firstNonEmpty(in.SupervisorPinSnake, in.SupervisorPin)),
		IsCoordinatorExam: isCoordinator,
		Status:            stat,
	}
}

func firstNonEmpty(values ...string) string {
	for _, value := range values {
		if value = strings.TrimSpace(value); value != "" {
			return value
		}
	}
	return ""
}

func formatExamForFrontend(e domain.CBTExam, includeSecrets bool) fiber.Map {
	sDate := ""
	sTime := ""
	eTime := ""
	sDateTime := ""
	eDateTime := ""
	status := strings.ToUpper(strings.TrimSpace(e.Status))
	now := time.Now().In(wibZone)

	if e.StartTime != nil {
		st := e.StartTime.In(wibZone)
		sDateTime = st.Format("2006-01-02T15:04:05+07:00")
		sDate = st.Format("2006-01-02")
		sTime = st.Format("15:04")
	}
	if e.EndTime != nil {
		et := e.EndTime.In(wibZone)
		eDateTime = et.Format("2006-01-02T15:04:05+07:00")
		eTime = et.Format("15:04")
	}

	if status != "COMPLETED" && status != "CLOSED" {
		if e.EndTime != nil && !now.Before(e.EndTime.In(wibZone)) {
			status = "COMPLETED"
		} else if status == "ACTIVE" {
			// Jika status sudah diaktifkan oleh guru, pertahankan ACTIVE sampai jam selesai
			status = "ACTIVE"
		} else if e.StartTime != nil {
			if now.Before(e.StartTime.In(wibZone)) {
				status = "UPCOMING"
			} else {
				status = "ACTIVE"
			}
		} else if status == "" {
			status = "UPCOMING"
		}
	}

	showScore := true
	if strings.Contains(e.Description, "[SCORE:0]") {
		showScore = false
	}
	showAnswers := false
	if strings.Contains(e.Description, "[ANSWERS:1]") {
		showAnswers = true
	}
	shuffleQuestions := strings.Contains(e.Description, "[SHUFFLE_Q:1]")
	shuffleOptions := strings.Contains(e.Description, "[SHUFFLE_OPT:1]")

	cleanDesc := e.Description
	for _, tag := range []string{
		"[SCORE:0]", "[SCORE:1]", "[ANSWERS:0]", "[ANSWERS:1]",
		"[CAT:SEMESTER_UAS]", "[CAT:SEMESTER_UTS]", "[CAT:TKA]", "[CAT:REGULAR]",
		"[SHUFFLE_Q:0]", "[SHUFFLE_Q:1]", "[SHUFFLE_OPT:0]", "[SHUFFLE_OPT:1]",
	} {
		cleanDesc = strings.ReplaceAll(cleanDesc, tag, "")
	}
	cleanDesc = strings.TrimSpace(pinTagRe.ReplaceAllString(cleanDesc, ""))

	hasSupervisorPin := strings.TrimSpace(e.SupervisorPin) != "" || pinExtractRe.MatchString(e.Description)
	outToken := e.Token
	outPin := e.SupervisorPin
	outRawDesc := e.Description
	if !includeSecrets {
		outToken = ""
		outPin = ""
		outRawDesc = strings.TrimSpace(pinTagRe.ReplaceAllString(e.Description, ""))
	}

	resolvedChannel, resolvedCategory, requiresProctor := domain.ResolveExamChannelFromExam(e)
	if resolvedChannel == "BELAJAR" && strings.TrimSpace(e.ExamChannel) == "" {
		descUpper := strings.ToUpper(e.Description)
		switch {
		case strings.Contains(descUpper, "[CAT:TKA]"):
			resolvedChannel, resolvedCategory, requiresProctor = "TKA", "TKA", true
		case strings.Contains(descUpper, "[CAT:SEMESTER_UTS]"):
			resolvedChannel, resolvedCategory, requiresProctor = "UTS", "SEMESTER_UTS", false
		case strings.Contains(descUpper, "[CAT:SEMESTER_UAS]"):
			resolvedChannel, resolvedCategory, requiresProctor = "UAS", "SEMESTER_UAS", true
		}
	}
	if e.RequiresProctor {
		requiresProctor = true
	}

	return fiber.Map{
		"id":                      e.ID,
		"title":                   e.Title,
		"class_code":              e.ClassCode,
		"className":               e.ClassCode,
		"course_name":             e.CourseName,
		"subject":                 e.CourseName,
		"course_id":               e.CourseID,
		"subjectCode":             e.CourseID,
		"teacher_name":            e.TeacherName,
		"teacherName":             e.TeacherName,
		"teacher_id":              e.TeacherID,
		"token":                   outToken,
		"duration_minutes":        e.DurationMinutes,
		"durationMinutes":         e.DurationMinutes,
		"max_violations":          e.MaxViolations,
		"maxViolations":           e.MaxViolations,
		"examCategory":            resolvedCategory,
		"exam_category":           resolvedCategory,
		"examChannel":             resolvedChannel,
		"exam_channel":            resolvedChannel,
		"requiresProctor":         requiresProctor,
		"requires_proctor":        requiresProctor,
		"targetGradeLevel":        e.TargetGradeLevel,
		"target_grade_level":      e.TargetGradeLevel,
		"supervisorPin":           outPin,
		"supervisor_pin":          outPin,
		"hasSupervisorPin":        hasSupervisorPin,
		"has_supervisor_pin":      hasSupervisorPin,
		"isCoordinatorExam":       e.IsCoordinatorExam,
		"is_coordinator_exam":     e.IsCoordinatorExam,
		"scheduledDate":           sDate,
		"startTime":               sTime,
		"endTime":                 eTime,
		"startDateTime":           sDateTime,
		"endDateTime":             eDateTime,
		"start_time":              sDateTime,
		"end_time":                eDateTime,
		"description":             cleanDesc,
		"rawDescription":          outRawDesc,
		"showScoreToStudent":      showScore,
		"show_score_to_student":   showScore,
		"showAnswersToStudent":    showAnswers,
		"show_answers_to_student": showAnswers,
		"shuffleQuestions":        shuffleQuestions,
		"shuffle_questions":       shuffleQuestions,
		"shuffleOptions":          shuffleOptions,
		"shuffle_options":         shuffleOptions,
		"status":                  status,
		"created_at":              e.CreatedAt,
		"updated_at":              e.UpdatedAt,
	}
}

// CBT Exams Handlers
func resolveEffectiveExamChannel(e domain.CBTExam) (string, string, bool) {
	ch, cat, req := domain.ResolveExamChannelFromExam(e)
	if ch == "BELAJAR" && strings.TrimSpace(e.ExamChannel) == "" {
		descUpper := strings.ToUpper(e.Description)
		switch {
		case strings.Contains(descUpper, "[CAT:TKA]"):
			return "TKA", "TKA", true
		case strings.Contains(descUpper, "[CAT:SEMESTER_UTS]"):
			return "UTS", "SEMESTER_UTS", false
		case strings.Contains(descUpper, "[CAT:SEMESTER_UAS]"):
			return "UAS", "SEMESTER_UAS", true
		}
	}
	if e.RequiresProctor {
		req = true
	}
	return ch, cat, req
}

func (h *ELearningHandler) ListExams(c *fiber.Ctx) error {
	classCode := strings.Clone(c.Query("class_name"))
	if classCode == "" {
		classCode = strings.Clone(c.Query("class_code"))
	}
	rawChannel := strings.Clone(firstNonEmpty(c.Query("channel"), c.Query("exam_channel"), c.Query("exam_category")))
	channelFilter := ""
	if rawChannel != "" && strings.ToUpper(rawChannel) != "ALL" {
		channelFilter, _, _ = domain.NormalizeExamChannel(rawChannel, rawChannel)
	}
	role := actorRole(c)
	isStaff := isStaffExamViewer(role)
	forRapor := c.Query("for_rapor") == "true"
	isUnfilteredPublic := classCode == "" && channelFilter == "" && (!isTeacherRole(role) || canManageAll(role) || forRapor)

	// RAM cache 15 detik terpisah untuk staff (boleh melihat token/PIN) vs siswa (token/PIN disensor)
	if isUnfilteredPublic {
		now := time.Now()
		h.qCacheMu.RLock()
		var cached []byte
		if isStaff && len(h.staffExamsListCache) > 0 && now.Before(h.staffExamsListExpires) {
			cached = h.staffExamsListCache
		} else if !isStaff && len(h.studentExamsListCache) > 0 && now.Before(h.studentExamsListExp) {
			cached = h.studentExamsListCache
		}
		h.qCacheMu.RUnlock()
		if len(cached) > 0 {
			c.Set(fiber.HeaderContentType, fiber.MIMEApplicationJSONCharsetUTF8)
			return c.Status(http.StatusOK).Send(cached)
		}
	}

	list, err := h.useCase.GetExams(c.Context(), classCode)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}
	if isTeacherRole(role) && !canManageAll(role) && !forRapor && (actorID(c) != "" || actorName(c) != "") {
		filtered := list[:0]
		for _, exam := range list {
			ch, _, _ := resolveEffectiveExamChannel(exam)
			isParallelExam := exam.IsCoordinatorExam || ch == "UAS" || ch == "UTS" || ch == "TKA" || exam.TargetGradeLevel != ""
			if isParallelExam || isOwnedByActor(c, exam.TeacherID, exam.TeacherName) {
				filtered = append(filtered, exam)
			}
		}
		list = filtered
	}
	if channelFilter != "" {
		byChannel := make([]domain.CBTExam, 0, len(list))
		for _, exam := range list {
			ch, _, _ := resolveEffectiveExamChannel(exam)
			if ch == channelFilter {
				byChannel = append(byChannel, exam)
			}
		}
		list = byChannel
	}
	formatted := make([]fiber.Map, len(list))
	for i, ex := range list {
		formatted[i] = formatExamForFrontend(ex, isStaff)
	}
	respObj := responses.Success(formatted, "Daftar ujian CBT berhasil dimuat")
	if isUnfilteredPublic {
		if rawBytes, mErr := json.Marshal(respObj); mErr == nil {
			h.qCacheMu.Lock()
			if isStaff {
				h.staffExamsListCache = rawBytes
				h.staffExamsListExpires = time.Now().Add(15 * time.Second)
			} else {
				h.studentExamsListCache = rawBytes
				h.studentExamsListExp = time.Now().Add(15 * time.Second)
			}
			h.qCacheMu.Unlock()
			c.Set(fiber.HeaderContentType, fiber.MIMEApplicationJSONCharsetUTF8)
			return c.Status(http.StatusOK).Send(rawBytes)
		}
	}
	return c.Status(http.StatusOK).JSON(respObj)
}

func (h *ELearningHandler) GetExecutiveCBTScores(c *fiber.Ctx) error {
	if !isStaffExamViewer(actorRole(c)) {
		return c.Status(http.StatusForbidden).JSON(responses.Fail("FORBIDDEN", "akses ditolak: hanya staf sekolah yang diizinkan"))
	}
	period := strings.Clone(strings.TrimSpace(c.Query("period", "semester")))
	if p, ok := h.useCase.(domain.ExecutiveScoreProvider); ok {
		res, err := p.GetExecutiveCBTScores(c.Context(), period)
		if err != nil {
			return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
		}
		return c.Status(http.StatusOK).JSON(responses.Success(res, "Rata-rata nilai CBT per tingkat berhasil dimuat"))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(&domain.CBTExecutiveScoresResponse{
		Period: period,
		Grades: []domain.CBTGradeAverage{},
	}, "Rata-rata nilai CBT per tingkat berhasil dimuat"))
}

func (h *ELearningHandler) GetExamChannelsSummary(c *fiber.Ctx) error {
	list, err := h.useCase.GetExams(c.Context(), strings.Clone(c.Query("class_name")))
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}
	role := actorRole(c)
	if isTeacherRole(role) && !canManageAll(role) && (actorID(c) != "" || actorName(c) != "") {
		filtered := list[:0]
		for _, exam := range list {
			ch, _, _ := resolveEffectiveExamChannel(exam)
			isParallelExam := exam.IsCoordinatorExam || ch == "UAS" || ch == "UTS" || ch == "TKA" || exam.TargetGradeLevel != ""
			if isParallelExam || isOwnedByActor(c, exam.TeacherID, exam.TeacherName) {
				filtered = append(filtered, exam)
			}
		}
		list = filtered
	}

	type channelBucket struct {
		Channel         string `json:"channel"`
		ExamCategory    string `json:"exam_category"`
		RequiresProctor bool   `json:"requires_proctor"`
		Total           int    `json:"total"`
		Active          int    `json:"active"`
		Upcoming        int    `json:"upcoming"`
		Completed       int    `json:"completed"`
	}
	order := []string{"BELAJAR", "UTS", "UAS", "TKA"}
	buckets := map[string]*channelBucket{
		"BELAJAR": {Channel: "BELAJAR", ExamCategory: "REGULAR", RequiresProctor: false},
		"UTS":     {Channel: "UTS", ExamCategory: "SEMESTER_UTS", RequiresProctor: false},
		"UAS":     {Channel: "UAS", ExamCategory: "SEMESTER_UAS", RequiresProctor: true},
		"TKA":     {Channel: "TKA", ExamCategory: "TKA", RequiresProctor: true},
	}

	now := time.Now().In(wibZone)
	for _, ex := range list {
		ch, _, _ := resolveEffectiveExamChannel(ex)
		b, ok := buckets[ch]
		if !ok {
			b = buckets["BELAJAR"]
		}
		b.Total++
		st := strings.ToUpper(strings.TrimSpace(ex.Status))
		switch {
		case st == "COMPLETED" || st == "CLOSED" || (ex.EndTime != nil && !now.Before(ex.EndTime.In(wibZone))):
			b.Completed++
		case st == "ACTIVE" || (ex.StartTime != nil && !now.Before(ex.StartTime.In(wibZone))):
			b.Active++
		default:
			b.Upcoming++
		}
	}

	channels := make([]channelBucket, 0, len(order))
	for _, k := range order {
		channels = append(channels, *buckets[k])
	}
	return c.Status(http.StatusOK).JSON(responses.Success(fiber.Map{
		"channels":                channels,
		"proctor_can_view_scores": true,
		"role":                    role,
	}, "Ringkasan 4 kanal ujian CBT berhasil dimuat"))
}

func (h *ELearningHandler) GetExamDetail(c *fiber.Ctx) error {
	id := strings.Clone(c.Params("id"))
	exam, err := h.useCase.GetExamDetail(c.Context(), id)
	if err != nil {
		return c.Status(http.StatusNotFound).JSON(responses.Fail("NOT_FOUND", err.Error()))
	}
	isStaff := isStaffExamViewer(actorRole(c))
	return c.Status(http.StatusOK).JSON(responses.Success(formatExamForFrontend(*exam, isStaff), "Detail ujian dimuat"))
}

func (h *ELearningHandler) CreateExam(c *fiber.Ctx) error {
	if err := requireStaff(c); err != nil {
		return c.Status(err.Code).JSON(responses.Fail("FORBIDDEN", err.Message))
	}
	var input CBTExamInput
	if err := c.BodyParser(&input); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("INVALID_PAYLOAD", err.Error()))
	}
	req := input.ToDomain()

	if req.CourseName == "" {
		req.CourseName = "Umum"
	}
	if req.CourseID == "" {
		req.CourseID = "MAPEL"
	}

	if req.TeacherName == "" {
		if uName := actorName(c); uName != "" {
			req.TeacherName = uName
		} else {
			req.TeacherName = "Bapak/Ibu Guru"
		}
	}
	if actorRole(c) == "GURU" {
		if userID := actorID(c); userID != "" {
			req.TeacherID = userID
		}
	} else if req.TeacherID == "" {
		if userID := actorID(c); userID != "" {
			req.TeacherID = userID
		}
	}
	if req.TeacherID == "" {
		return c.Status(http.StatusUnauthorized).JSON(responses.Fail("AUTH_ERROR", "identitas guru wajib tersedia"))
	}

	if err := h.useCase.AddExam(c.Context(), &req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("VALIDATION_ERROR", err.Error()))
	}
	h.invalidateExamsListCache()
	return c.Status(http.StatusCreated).JSON(responses.Success(formatExamForFrontend(req, true), "Ujian CBT berhasil dibuat"))
}

func (h *ELearningHandler) UpdateExam(c *fiber.Ctx) error {
	id := c.Params("id")
	existing, err := h.useCase.GetExamDetail(c.Context(), id)
	if err != nil {
		return c.Status(http.StatusNotFound).JSON(responses.Fail("NOT_FOUND", "Ujian tidak ditemukan"))
	}
	if err := h.requireExamOwner(c, existing); err != nil {
		return c.Status(err.Code).JSON(responses.Fail("FORBIDDEN", err.Message))
	}

	var input CBTExamInput
	if err := c.BodyParser(&input); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("INVALID_PAYLOAD", err.Error()))
	}

	// Gunakan data yang ada di database sebagai fondasi, jangan pernah me-reset ke default
	req := *existing

	if t := strings.TrimSpace(input.Title); t != "" {
		req.Title = t
	}

	cName := strings.TrimSpace(input.CourseName)
	if cName == "" {
		cName = strings.TrimSpace(input.Subject)
	}
	if cName != "" {
		req.CourseName = cName
	}

	cID := strings.TrimSpace(input.CourseID)
	if cID == "" {
		cID = strings.TrimSpace(input.SubjectCode)
	}
	if cID != "" {
		req.CourseID = cID
	}

	cls := strings.TrimSpace(input.ClassCode)
	if cls == "" {
		cls = strings.TrimSpace(input.ClassName)
	}
	if cls != "" {
		req.ClassCode = cls
	}

	tName := strings.TrimSpace(input.TeacherNameSnake)
	if tName == "" {
		tName = strings.TrimSpace(input.TeacherName)
	}
	if tName != "" {
		req.TeacherName = tName
	} else if req.TeacherName == "" || req.TeacherName == "Bapak/Ibu Guru" {
		if uName := actorName(c); uName != "" {
			req.TeacherName = uName
		}
	}

	tID := strings.TrimSpace(input.TeacherIDSnake)
	if tID == "" {
		tID = strings.TrimSpace(input.TeacherID)
	}
	if tID != "" && canManageAll(actorRole(c)) {
		req.TeacherID = tID
	}
	if actorRole(c) == "GURU" {
		req.TeacherID = existing.TeacherID
	}

	if tok := strings.TrimSpace(input.Token); tok != "" {
		req.Token = strings.ToUpper(tok)
	}

	dur := input.DurationMinutesSnake
	if dur <= 0 {
		dur = input.DurationMinutes
	}
	if dur > 0 {
		req.DurationMinutes = dur
	}

	maxV := input.MaxViolationsSnake
	if maxV <= 0 {
		maxV = input.MaxViolations
	}
	if maxV > 0 {
		req.MaxViolations = maxV
	}

	if rawCh, rawCat := firstNonEmpty(input.ExamChannelSnake, input.ExamChannel), firstNonEmpty(input.ExamCategorySnake, input.ExamCategory); rawCh != "" || rawCat != "" {
		ch, cat, reqProctor := domain.NormalizeExamChannel(rawCh, rawCat)
		req.ExamChannel = ch
		req.ExamCategory = cat
		req.RequiresProctor = reqProctor
		req.IsCoordinatorExam = ch == "UAS" || ch == "UTS" || ch == "TKA"
	}
	if input.RequiresProctorSnake != nil {
		req.RequiresProctor = *input.RequiresProctorSnake
	} else if input.RequiresProctor != nil {
		req.RequiresProctor = *input.RequiresProctor
	}
	if level := firstNonEmpty(input.TargetGradeLevelSnake, input.TargetGradeLevel); level != "" {
		req.TargetGradeLevel = level
	}
	if pin := firstNonEmpty(input.SupervisorPinSnake, input.SupervisorPin); pin != "" {
		req.SupervisorPin = strings.ToUpper(pin)
	}
	if input.IsCoordinatorExam || input.IsCoordinatorExamSnake {
		if req.ExamChannel != "BELAJAR" {
			req.IsCoordinatorExam = true
		}
	}

	if stat := strings.TrimSpace(input.Status); stat != "" {
		req.Status = strings.ToUpper(stat)
	}

	if desc := strings.TrimSpace(input.Description); desc != "" {
		req.Description = desc
	}

	parseTime := func(dtStr, dStr, tStr string) *time.Time {
		if dtStr != "" {
			for _, layout := range []string{time.RFC3339, "2006-01-02T15:04:05Z07:00", "2006-01-02T15:04:05", "2006-01-02T15:04"} {
				if t, err := time.ParseInLocation(layout, dtStr, wibZone); err == nil {
					tWib := t.In(wibZone)
					return &tWib
				}
			}
		}
		if dStr != "" && tStr != "" {
			combined := dStr + "T" + tStr
			for _, layout := range []string{"2006-01-02T15:04", "2006-01-02T15:04:05"} {
				if t, err := time.ParseInLocation(layout, combined, wibZone); err == nil {
					tWib := t.In(wibZone)
					return &tWib
				}
			}
		}
		return nil
	}

	if startT := parseTime(input.StartDateTime, input.ScheduledDate, input.StartTime); startT != nil {
		req.StartTime = startT
	}
	if endT := parseTime(input.EndDateTime, input.ScheduledDate, input.EndTime); endT != nil {
		req.EndTime = endT
	}

	now := time.Now().In(wibZone)
	if strings.ToUpper(input.Status) == "ACTIVE" {
		req.Status = "ACTIVE"
		if req.StartTime != nil && req.StartTime.After(now) {
			req.StartTime = &now
		}
	} else if strings.ToUpper(input.Status) == "COMPLETED" || strings.ToUpper(input.Status) == "CLOSED" {
		req.Status = "COMPLETED"
	} else {
		switch {
		case req.EndTime != nil && !now.Before(*req.EndTime):
			req.Status = "COMPLETED"
		case req.StartTime != nil && now.Before(*req.StartTime):
			req.Status = "UPCOMING"
		case req.StartTime != nil:
			req.Status = "ACTIVE"
		}
	}

	if err := h.useCase.UpdateExam(c.Context(), id, &req); err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}
	h.invalidateExamsListCache()
	return c.Status(http.StatusOK).JSON(responses.Success(formatExamForFrontend(req, true), "Ujian CBT berhasil diperbarui"))
}

func (h *ELearningHandler) DeleteExam(c *fiber.Ctx) error {
	id := c.Params("id")
	existing, err := h.useCase.GetExamDetail(c.Context(), id)
	if err != nil {
		return c.Status(http.StatusNotFound).JSON(responses.Fail("NOT_FOUND", "ujian tidak ditemukan"))
	}
	if err := h.requireExamOwner(c, existing); err != nil {
		return c.Status(err.Code).JSON(responses.Fail("FORBIDDEN", err.Message))
	}
	if err := h.useCase.DeleteExam(c.Context(), id); err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}
	h.invalidateExamQuestionsCache(id)
	h.invalidateExamsListCache()
	return c.Status(http.StatusOK).JSON(responses.Success(fiber.Map{"deleted": true}, "Ujian CBT berhasil dihapus"))
}

type CBTQuestionOptionInput struct {
	Key           string `json:"key"`
	Text          string `json:"text"`
	ImageURL      string `json:"imageUrl,omitempty"`
	ImageURLSnake string `json:"image_url,omitempty"`
}

type CBTMatchingPairInput struct {
	ID     interface{} `json:"id"`
	Left   string      `json:"left"`
	Right  string      `json:"right"`
	Rights []string    `json:"rights,omitempty"`
}

// FlexFloat64 tolerates both JSON numbers (10, 2.5) and numeric strings ("10", "2.5", "")
// so frontend form inputs never break bulk question unmarshaling.
type FlexFloat64 float64

func (f *FlexFloat64) UnmarshalJSON(data []byte) error {
	s := strings.TrimSpace(string(data))
	if s == "" || s == "null" || s == `""` {
		*f = 0
		return nil
	}
	if strings.HasPrefix(s, `"`) && strings.HasSuffix(s, `"`) {
		s = strings.Trim(s, `"`)
		s = strings.TrimSpace(strings.ReplaceAll(s, ",", "."))
		if s == "" {
			*f = 0
			return nil
		}
	}
	v, err := strconv.ParseFloat(s, 64)
	if err != nil {
		return err
	}
	*f = FlexFloat64(v)
	return nil
}

type CBTQuestionInput struct {
	ID                   string                   `json:"id"`
	QuestionNumber       int                      `json:"questionNumber"`
	QuestionNumberSnake  int                      `json:"question_number"`
	Type                 string                   `json:"type"`
	QuestionType         string                   `json:"question_type"`
	QuestionText         string                   `json:"questionText"`
	QuestionTextSnake    string                   `json:"question_text"`
	StimulusText         string                   `json:"stimulusText"`
	ImageURL             string                   `json:"imageUrl"`
	ImageURLSnake        string                   `json:"image_url"`
	Options              []CBTQuestionOptionInput `json:"options"`
	OptionA              string                   `json:"option_a"`
	OptionB              string                   `json:"option_b"`
	OptionC              string                   `json:"option_c"`
	OptionD              string                   `json:"option_d"`
	OptionE              string                   `json:"option_e"`
	CorrectOption        string                   `json:"correctOption"`
	CorrectAnswer        string                   `json:"correct_answer"`
	CorrectOptions       []string                 `json:"correctOptions"`
	TrueFalseAnswer      *bool                    `json:"trueFalseAnswer"`
	MatchingPairs        []CBTMatchingPairInput   `json:"matchingPairs"`
	MatchingRightOptions []string                 `json:"matchingRightOptions,omitempty"`
	MatchingMultiSelect  bool                     `json:"matchingMultiSelect,omitempty"`
	EssayRubric          string                   `json:"essayRubric"`
	Points               FlexFloat64              `json:"points"`
	ScoreWeight          FlexFloat64              `json:"score_weight"`
}

type CBTQuestionMeta struct {
	Type                 string                   `json:"type,omitempty"`
	StimulusText         string                   `json:"stimulusText,omitempty"`
	Options              []CBTQuestionOptionInput `json:"options,omitempty"`
	CorrectOptions       []string                 `json:"correctOptions,omitempty"`
	TrueFalseAnswer      *bool                    `json:"trueFalseAnswer,omitempty"`
	MatchingPairs        []CBTMatchingPairInput   `json:"matchingPairs,omitempty"`
	MatchingRightOptions []string                 `json:"matchingRightOptions,omitempty"`
	MatchingMultiSelect  bool                     `json:"matchingMultiSelect,omitempty"`
	EssayRubric          string                   `json:"essayRubric,omitempty"`
	Points               float64                  `json:"points,omitempty"`
}

func (in *CBTQuestionInput) ToDomain(examID string, index int) domain.CBTQuestion {
	qNum := in.QuestionNumber
	if qNum <= 0 {
		qNum = in.QuestionNumberSnake
	}
	if qNum <= 0 {
		qNum = index + 1
	}

	qType := strings.ToUpper(strings.TrimSpace(in.Type))
	if qType == "" {
		qType = strings.ToUpper(strings.TrimSpace(in.QuestionType))
	}
	if qType == "PILIHAN_GANDA" || qType == "" {
		qType = "MCQ"
	}

	qText := strings.TrimSpace(in.QuestionText)
	if qText == "" {
		qText = strings.TrimSpace(in.QuestionTextSnake)
	}

	img := strings.TrimSpace(in.ImageURL)
	if img == "" {
		img = strings.TrimSpace(in.ImageURLSnake)
	}

	optA := in.OptionA
	optB := in.OptionB
	optC := in.OptionC
	optD := in.OptionD
	optE := in.OptionE

	for _, opt := range in.Options {
		k := strings.ToUpper(strings.TrimSpace(opt.Key))
		optVal := opt.Text
		if optVal == "" && (opt.ImageURL != "" || opt.ImageURLSnake != "") {
			optVal = opt.ImageURL
			if optVal == "" {
				optVal = opt.ImageURLSnake
			}
		}
		switch k {
		case "A":
			optA = optVal
		case "B":
			optB = optVal
		case "C":
			optC = optVal
		case "D":
			optD = optVal
		case "E":
			optE = optVal
		}
	}

	corr := strings.ToUpper(strings.TrimSpace(in.CorrectOption))
	if corr == "" {
		corr = strings.ToUpper(strings.TrimSpace(in.CorrectAnswer))
	}
	switch qType {
	case "COMPLEX_MCQ":
		if len(in.CorrectOptions) > 0 {
			cleanOpts := make([]string, 0, len(in.CorrectOptions))
			for _, o := range in.CorrectOptions {
				trimmed := strings.ToUpper(strings.TrimSpace(o))
				if trimmed != "" {
					cleanOpts = append(cleanOpts, trimmed)
				}
			}
			in.CorrectOptions = cleanOpts
			if len(cleanOpts) > 0 {
				corr = strings.Join(cleanOpts, ",")
			}
		} else if corr != "" && corr != "-" {
			parts := strings.Split(corr, ",")
			cleanOpts := make([]string, 0, len(parts))
			for _, p := range parts {
				trimmed := strings.ToUpper(strings.TrimSpace(p))
				if trimmed != "" {
					cleanOpts = append(cleanOpts, trimmed)
				}
			}
			in.CorrectOptions = cleanOpts
		}
	case "TRUE_FALSE":
		if in.TrueFalseAnswer != nil {
			if *in.TrueFalseAnswer {
				corr = "TRUE"
			} else {
				corr = "FALSE"
			}
		} else {
			isTrue := corr != "FALSE" && corr != "SALAH" && corr != "F"
			in.TrueFalseAnswer = &isTrue
			if isTrue {
				corr = "TRUE"
			} else {
				corr = "FALSE"
			}
		}
	case "MATCHING":
		for idx := range in.MatchingPairs {
			if in.MatchingPairs[idx].ID == nil || in.MatchingPairs[idx].ID == "" {
				in.MatchingPairs[idx].ID = idx + 1
			}
			in.MatchingPairs[idx].Left = strings.TrimSpace(in.MatchingPairs[idx].Left)
			in.MatchingPairs[idx].Right = strings.TrimSpace(in.MatchingPairs[idx].Right)
		}
	}
	if corr == "" && qType != "ESSAY" && qType != "MATCHING" {
		corr = "A"
	}
	if corr == "" {
		corr = "-"
	}

	pts := float64(in.Points)
	if pts <= 0 {
		pts = float64(in.ScoreWeight)
	}
	if pts <= 0 {
		pts = 10.0
	}

	// Persist rich metadata into question_text comment
	meta := CBTQuestionMeta{
		Type:                 qType,
		StimulusText:         strings.TrimSpace(in.StimulusText),
		Options:              in.Options,
		CorrectOptions:       in.CorrectOptions,
		TrueFalseAnswer:      in.TrueFalseAnswer,
		MatchingPairs:        in.MatchingPairs,
		MatchingRightOptions: in.MatchingRightOptions,
		MatchingMultiSelect:  in.MatchingMultiSelect,
		EssayRubric:          strings.TrimSpace(in.EssayRubric),
		Points:               pts,
	}
	metaBytes, err := json.Marshal(meta)
	fullText := qText
	if err == nil && len(metaBytes) > 2 {
		fullText = fmt.Sprintf("%s<!--SPENSPRA_META:%s-->", qText, string(metaBytes))
	}

	return domain.CBTQuestion{
		ID:             in.ID,
		ExamID:         examID,
		QuestionNumber: qNum,
		QuestionType:   qType,
		QuestionText:   fullText,
		ImageURL:       img,
		OptionA:        optA,
		OptionB:        optB,
		OptionC:        optC,
		OptionD:        optD,
		OptionE:        optE,
		CorrectAnswer:  corr,
		ScoreWeight:    pts,
	}
}

func formatQuestionForFrontend(q domain.CBTQuestion) fiber.Map {
	qText := q.QuestionText
	var meta CBTQuestionMeta
	if idx := strings.Index(qText, "<!--SPENSPRA_META:"); idx != -1 {
		endIdx := strings.Index(qText[idx:], "-->")
		if endIdx != -1 {
			metaRaw := qText[idx+len("<!--SPENSPRA_META:") : idx+endIdx]
			_ = json.Unmarshal([]byte(metaRaw), &meta)
			qText = strings.TrimSpace(qText[:idx])
		}
	}

	opts := []fiber.Map{}
	if len(meta.Options) > 0 {
		for _, option := range meta.Options {
			img := option.ImageURL
			if img == "" {
				img = option.ImageURLSnake
			}
			if strings.TrimSpace(option.Text) == "" && strings.TrimSpace(img) == "" {
				continue
			}
			opts = append(opts, fiber.Map{
				"key":      option.Key,
				"text":     option.Text,
				"imageUrl": img,
			})
		}
	} else {
		mapOpt := func(k, val string) {
			if val == "" {
				return
			}
			if strings.HasPrefix(val, "data:image") || strings.HasPrefix(val, "http") {
				opts = append(opts, fiber.Map{"key": k, "text": "", "imageUrl": val})
			} else {
				opts = append(opts, fiber.Map{"key": k, "text": val})
			}
		}
		mapOpt("A", q.OptionA)
		mapOpt("B", q.OptionB)
		mapOpt("C", q.OptionC)
		mapOpt("D", q.OptionD)
		mapOpt("E", q.OptionE)
	}

	qType := q.QuestionType
	if meta.Type != "" {
		qType = meta.Type
	} else if qType == "PILIHAN_GANDA" || qType == "" {
		qType = "MCQ"
	}

	pts := q.ScoreWeight
	if meta.Points > 0 {
		pts = meta.Points
	}

	matchingPairs := meta.MatchingPairs
	if matchingPairs == nil {
		matchingPairs = []CBTMatchingPairInput{}
	}
	for idx := range matchingPairs {
		if matchingPairs[idx].ID == nil || matchingPairs[idx].ID == "" {
			matchingPairs[idx].ID = idx + 1
		}
	}

	correctOptions := meta.CorrectOptions
	if len(correctOptions) == 0 && qType == "COMPLEX_MCQ" && q.CorrectAnswer != "" && q.CorrectAnswer != "-" {
		for _, part := range strings.Split(q.CorrectAnswer, ",") {
			trimmed := strings.ToUpper(strings.TrimSpace(part))
			if trimmed != "" {
				correctOptions = append(correctOptions, trimmed)
			}
		}
	}
	if correctOptions == nil {
		correctOptions = []string{}
	}

	tfAns := meta.TrueFalseAnswer
	if tfAns == nil && qType == "TRUE_FALSE" && q.CorrectAnswer != "" {
		caUpper := strings.ToUpper(strings.TrimSpace(q.CorrectAnswer))
		isTrue := caUpper == "TRUE" || caUpper == "BENAR" || caUpper == "T"
		tfAns = &isTrue
	}

	return fiber.Map{
		"id":              q.ID,
		"exam_id":         q.ExamID,
		"examId":          q.ExamID,
		"questionNumber":  q.QuestionNumber,
		"question_number": q.QuestionNumber,
		"type":            qType,
		"question_type":   qType,
		"questionText":    qText,
		"question_text":   qText,
		"stimulusText":    meta.StimulusText,
		"imageUrl":        q.ImageURL,
		"image_url":       q.ImageURL,
		"options":         opts,
		"option_a":        q.OptionA,
		"option_b":        q.OptionB,
		"option_c":        q.OptionC,
		"option_d":        q.OptionD,
		"option_e":        q.OptionE,
		"correctOption":   q.CorrectAnswer,
		"correct_answer":  q.CorrectAnswer,
		"correctOptions":  correctOptions,
		"trueFalseAnswer":      tfAns,
		"matchingPairs":        matchingPairs,
		"matchingRightOptions": meta.MatchingRightOptions,
		"matchingMultiSelect":  meta.MatchingMultiSelect,
		"essayRubric":          meta.EssayRubric,
		"points":          pts,
		"score_weight":    pts,
		"created_at":      q.CreatedAt,
	}
}

func (h *ELearningHandler) GetExamQuestionsVersion(c *fiber.Ctx) error {
	id := strings.Clone(c.Params("id"))
	return c.Status(http.StatusOK).JSON(responses.Success(fiber.Map{
		"version": h.getExamQuestionsVersion(id),
	}, "Versi soal dimuat"))
}

func (h *ELearningHandler) GetExamQuestions(c *fiber.Ctx) error {
	// WAJIB strings.Clone: di Go Fiber v2, c.Params("id") memakai buffer zero-allocation yang didaur ulang
	// antar request; jika langsung dipakai sebagai key map RAM cache, key akan tertimpa oleh request ujian lain!
	id := strings.Clone(c.Params("id"))
	role := actorRole(c)
	isTeacher := isTeacherRole(role) || canManageAll(role)

	// Untuk siswa: layani langsung dari RAM cache (0 query DB, 0 CPU marshal) agar tahan ratusan siswa serentak!
	if !isTeacher {
		h.qCacheMu.RLock()
		cachedBytes, ok := h.studentQCache[id]
		h.qCacheMu.RUnlock()
		if ok && len(cachedBytes) > 0 {
			c.Set(fiber.HeaderContentType, fiber.MIMEApplicationJSONCharsetUTF8)
			return c.Status(http.StatusOK).Send(cachedBytes)
		}
	}

	if isTeacher {
		exam, err := h.useCase.GetExamDetail(c.Context(), id)
		if err != nil {
			return c.Status(http.StatusNotFound).JSON(responses.Fail("NOT_FOUND", "ujian tidak ditemukan"))
		}
		if err := h.requireExamOwner(c, exam); err != nil {
			return c.Status(err.Code).JSON(responses.Fail("FORBIDDEN", err.Message))
		}
	}
	questions, err := h.useCase.GetExamQuestions(c.Context(), id, isTeacher)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}

	formatted := make([]fiber.Map, len(questions))
	for i, q := range questions {
		formatted[i] = formatQuestionForFrontend(q)
		if !isTeacher {
			formatted[i]["correctOption"] = ""
			formatted[i]["correct_answer"] = ""
			formatted[i]["correctOptions"] = []string{}
			formatted[i]["trueFalseAnswer"] = nil
			formatted[i]["essayRubric"] = ""
		}
	}

	respObj := responses.Success(formatted, "Daftar butir soal dimuat")
	if !isTeacher {
		if rawBytes, mErr := json.Marshal(respObj); mErr == nil {
			h.qCacheMu.Lock()
			if h.studentQCache == nil {
				h.studentQCache = make(map[string][]byte)
			}
			h.studentQCache[id] = rawBytes
			h.qCacheMu.Unlock()
			c.Set(fiber.HeaderContentType, fiber.MIMEApplicationJSONCharsetUTF8)
			return c.Status(http.StatusOK).Send(rawBytes)
		}
	}

	return c.Status(http.StatusOK).JSON(respObj)
}

func (h *ELearningHandler) AddExamQuestion(c *fiber.Ctx) error {
	id := c.Params("id")
	exam, err := h.useCase.GetExamDetail(c.Context(), id)
	if err != nil {
		return c.Status(http.StatusNotFound).JSON(responses.Fail("NOT_FOUND", "ujian tidak ditemukan"))
	}
	if err := h.requireExamOwner(c, exam); err != nil {
		return c.Status(err.Code).JSON(responses.Fail("FORBIDDEN", err.Message))
	}
	var input CBTQuestionInput
	if err := c.BodyParser(&input); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("INVALID_PAYLOAD", err.Error()))
	}
	req := input.ToDomain(id, 0)
	if err := h.useCase.AddExamQuestion(c.Context(), &req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("VALIDATION_ERROR", err.Error()))
	}
	h.invalidateExamQuestionsCache(id)
	return c.Status(http.StatusCreated).JSON(responses.Success(formatQuestionForFrontend(req), "Soal berhasil ditambahkan"))
}

func (h *ELearningHandler) SaveExamQuestions(c *fiber.Ctx) error {
	id := c.Params("id")
	exam, err := h.useCase.GetExamDetail(c.Context(), id)
	if err != nil {
		return c.Status(http.StatusNotFound).JSON(responses.Fail("NOT_FOUND", "ujian tidak ditemukan"))
	}
	if err := h.requireExamOwner(c, exam); err != nil {
		return c.Status(err.Code).JSON(responses.Fail("FORBIDDEN", err.Message))
	}

	// Payload can be { questions: [...] } or direct slice [...]
	// CRITICAL: NEVER silently treat a JSON parse error as an empty slice (which would wipe all questions in DB!).
	type BulkPayload struct {
		Questions []CBTQuestionInput `json:"questions"`
	}

	rawBody := c.Body()
	if len(strings.TrimSpace(string(rawBody))) == 0 {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("INVALID_PAYLOAD", "Payload soal kosong"))
	}

	var rawBulk BulkPayload
	var inputs []CBTQuestionInput

	if err := json.Unmarshal(rawBody, &rawBulk); err == nil && rawBulk.Questions != nil {
		inputs = rawBulk.Questions
	} else {
		var sliceInputs []CBTQuestionInput
		if err2 := json.Unmarshal(rawBody, &sliceInputs); err2 == nil && sliceInputs != nil {
			inputs = sliceInputs
		} else {
			errMsg := "Format data soal tidak valid"
			if err != nil {
				errMsg = err.Error()
			}
			return c.Status(http.StatusBadRequest).JSON(responses.Fail("INVALID_PAYLOAD", "Gagal membaca payload soal: "+errMsg))
		}
	}

	var domainQuestions []domain.CBTQuestion
	for i, in := range inputs {
		domainQuestions = append(domainQuestions, in.ToDomain(id, i))
	}

	if err := h.useCase.SaveQuestions(c.Context(), id, domainQuestions); err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}
	h.invalidateExamQuestionsCache(id)

	formatted := make([]fiber.Map, len(domainQuestions))
	for i, q := range domainQuestions {
		formatted[i] = formatQuestionForFrontend(q)
	}

	return c.Status(http.StatusOK).JSON(responses.Success(formatted, "Semua butir soal berhasil disimpan ke server"))
}

// Student Runner & Anti-Cheat Handlers
func (h *ELearningHandler) StartStudentExam(c *fiber.Ctx) error {
	id := strings.Clone(c.Params("id"))
	exam, err := h.useCase.GetExamDetail(c.Context(), id)
	if err != nil {
		return c.Status(http.StatusNotFound).JSON(responses.Fail("NOT_FOUND", "Ujian tidak ditemukan"))
	}
	now := time.Now()
	if exam.EndTime != nil && !now.Before(*exam.EndTime) {
		return c.Status(http.StatusForbidden).JSON(responses.Fail("EXAM_CLOSED", "Waktu ujian telah berakhir"))
	}
	if exam.StartTime != nil && now.Before(*exam.StartTime) {
		return c.Status(http.StatusForbidden).JSON(responses.Fail("EXAM_NOT_STARTED", "Ujian belum memasuki jadwal pengerjaan"))
	}
	type StartReq struct {
		Token            string `json:"token"`
		StudentID        string `json:"student_id"`
		StudentIdCamel   string `json:"studentId"`
		StudentName      string `json:"student_name"`
		StudentNameCamel string `json:"studentName"`
		ClassCode        string `json:"class_code"`
		ClassName        string `json:"className"`
	}
	var req StartReq
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("INVALID_PAYLOAD", err.Error()))
	}

	role := actorRole(c)
	isStaff := isTeacherRole(role) || canManageAll(role)
	sID := actorID(c)
	if isStaff {
		if reqID := firstNonEmpty(req.StudentID, req.StudentIdCamel); reqID != "" {
			sID = reqID
		}
	}
	if sID == "" {
		return c.Status(http.StatusUnauthorized).JSON(responses.Fail("AUTH_ERROR", "identitas siswa wajib tersedia"))
	}

	sName := firstNonEmpty(req.StudentName, req.StudentNameCamel, actorName(c))
	cls := firstNonEmpty(req.ClassCode, req.ClassName)

	sess, err := h.useCase.StartStudentExam(c.Context(), id, req.Token, sID, sName, cls)
	if err != nil {
		return c.Status(http.StatusUnauthorized).JSON(responses.Fail("AUTH_ERROR", err.Error()))
	}

	return c.Status(http.StatusOK).JSON(responses.Success(fiber.Map{
		"id":              sess.ID,
		"sessionId":       sess.ID,
		"exam_id":         sess.ExamID,
		"examId":          sess.ExamID,
		"student_id":      sess.StudentID,
		"studentId":       sess.StudentID,
		"student_name":    sess.StudentName,
		"studentName":     sess.StudentName,
		"class_code":      sess.ClassCode,
		"className":       sess.ClassCode,
		"started_at":      sess.StartedAt,
		"status":          sess.Status,
		"violation_count": sess.ViolationCount,
		"violationsCount": sess.ViolationCount,
		"score":           sess.Score,
	}, "Sesi ujian dimulai"))
}

func (h *ELearningHandler) requireSessionAccess(c *fiber.Ctx, sessionID string) *fiber.Error {
	role := actorRole(c)
	if isTeacherRole(role) || canManageAll(role) {
		return nil
	}
	uid := actorID(c)
	if uid == "" {
		return fiber.NewError(http.StatusUnauthorized, "identitas pengguna wajib tersedia")
	}
	sess, err := h.useCase.GetStudentSessionByID(c.Context(), sessionID)
	if err == nil && sess != nil && sess.StudentID != "" && !strings.EqualFold(sess.StudentID, uid) {
		return fiber.NewError(http.StatusForbidden, "akses ditolak: sesi ujian ini bukan milik akun Anda")
	}
	return nil
}

func (h *ELearningHandler) RecordViolation(c *fiber.Ctx) error {
	id := strings.Clone(c.Params("id"))
	if permErr := h.requireSessionAccess(c, id); permErr != nil {
		return c.Status(permErr.Code).JSON(responses.Fail("FORBIDDEN", permErr.Message))
	}
	type ViolationInput struct {
		Type            string `json:"type"`
		ViolationType   string `json:"violation_type"`
		Description     string `json:"description"`
		Details         string `json:"details"`
		DurationSeconds int    `json:"duration_seconds"`
		StudentID       string `json:"student_id"`
		StudentIdCamel  string `json:"studentId"`
	}
	var input ViolationInput
	if err := c.BodyParser(&input); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("INVALID_PAYLOAD", err.Error()))
	}

	vType := strings.TrimSpace(input.ViolationType)
	if vType == "" {
		vType = strings.TrimSpace(input.Type)
	}
	if vType == "" {
		vType = "WINDOW_BLUR"
	}

	vDetails := strings.TrimSpace(input.Details)
	if vDetails == "" {
		vDetails = strings.TrimSpace(input.Description)
	}

	stID := actorID(c)
	if isTeacherRole(actorRole(c)) || canManageAll(actorRole(c)) {
		if reqSt := firstNonEmpty(input.StudentID, input.StudentIdCamel); reqSt != "" {
			stID = reqSt
		}
	}

	req := domain.CBTViolationLog{
		SessionID:       id,
		StudentID:       stID,
		ViolationType:   vType,
		Details:         vDetails,
		DurationSeconds: input.DurationSeconds,
	}

	sess, err := h.useCase.LogViolation(c.Context(), &req)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(sess, "Pelanggaran berhasil dicatat"))
}

func (h *ELearningHandler) UnlockStudent(c *fiber.Ctx) error {
	id := strings.Clone(c.Params("id"))
	role := actorRole(c)
	uid := actorID(c)
	isStaff := isTeacherRole(role) || canManageAll(role)

	sess, err := h.useCase.GetStudentSessionByID(c.Context(), id)
	if err != nil || sess == nil {
		return c.Status(http.StatusNotFound).JSON(responses.Fail("NOT_FOUND", "sesi ujian tidak ditemukan"))
	}
	exam, err := h.useCase.GetExamDetail(c.Context(), sess.ExamID)
	if err != nil || exam == nil {
		return c.Status(http.StatusNotFound).JSON(responses.Fail("NOT_FOUND", "ujian tidak ditemukan"))
	}

	keepCount := c.Query("keep_count") == "1" || strings.EqualFold(c.Query("keep_count"), "true")
	if !isStaff {
		if uid == "" || (sess.StudentID != "" && !strings.EqualFold(uid, sess.StudentID)) {
			return c.Status(http.StatusForbidden).JSON(responses.Fail("FORBIDDEN", "akses ditolak: sesi ujian bukan milik akun Anda"))
		}
		maxV := exam.MaxViolations
		if maxV <= 0 {
			maxV = 3
		}
		if sess.ViolationCount > maxV {
			return c.Status(http.StatusForbidden).JSON(responses.Fail(
				"PERMANENT_LOCK",
				fmt.Sprintf("Batas maksimal %dx pelanggaran telah tercapai. Ujian terkunci permanen dan hanya dapat dibuka oleh Pengawas/Proktor dari halaman Monitoring.", maxV),
			))
		}

		var unlockReq struct {
			Pin                string `json:"pin"`
			SupervisorPin      string `json:"supervisorPin"`
			SupervisorPinSnake string `json:"supervisor_pin"`
		}
		_ = c.BodyParser(&unlockReq)
		entered := strings.ToUpper(strings.TrimSpace(firstNonEmpty(unlockReq.Pin, unlockReq.SupervisorPin, unlockReq.SupervisorPinSnake)))
		if entered == "" {
			return c.Status(http.StatusBadRequest).JSON(responses.Fail("BAD_REQUEST", "Harap masukkan PIN Pengawas!"))
		}

		officialPin := strings.ToUpper(strings.TrimSpace(exam.SupervisorPin))
		if officialPin == "" {
			if match := pinExtractRe.FindStringSubmatch(exam.Description); len(match) > 1 {
				officialPin = strings.ToUpper(strings.TrimSpace(match[1]))
			}
		}
		examToken := strings.ToUpper(strings.TrimSpace(exam.Token))

		if officialPin != "" && examToken != "" && officialPin != examToken && entered == examToken {
			return c.Status(http.StatusForbidden).JSON(responses.Fail(
				"INVALID_PIN",
				"Token ujian tidak dapat digunakan untuk membuka kunci! Minta PIN Pengawas ruangan.",
			))
		}

		expectedPin := officialPin
		if expectedPin == "" {
			expectedPin = examToken
		}
		if expectedPin == "" || entered != expectedPin {
			return c.Status(http.StatusForbidden).JSON(responses.Fail(
				"INVALID_PIN",
				"PIN Pengawas tidak cocok! Hubungi Pengawas di kelas.",
			))
		}

		// Siswa tidak boleh pernah mereset hitungan pelanggaran ke 0
		keepCount = true
	}

	if err := h.useCase.UnlockStudent(c.Context(), id, keepCount); err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(fiber.Map{"unlocked": true, "keep_count": keepCount}, "Kunci sesi ujian berhasil dibuka"))
}

type CBTStudentAnswerInput struct {
	QuestionID     string  `json:"question_id"`
	QuestionIdAlt  string  `json:"questionId"`
	SelectedOption string  `json:"selected_option"`
	SelectedOptAlt string  `json:"selectedOption"`
	EssayAnswer    string  `json:"essay_answer"`
	EssayAnsAlt    string  `json:"essayAnswer"`
	IsDoubtful     bool    `json:"is_doubtful"`
	IsDoubtfulAlt  bool    `json:"isDoubtful"`
	ScoreObtained  float64 `json:"score_obtained"`
}

func (h *ELearningHandler) SaveStudentAnswer(c *fiber.Ctx) error {
	sessionID := strings.Clone(c.Params("id"))
	if permErr := h.requireSessionAccess(c, sessionID); permErr != nil {
		return c.Status(permErr.Code).JSON(responses.Fail("FORBIDDEN", permErr.Message))
	}
	var input CBTStudentAnswerInput
	if err := c.BodyParser(&input); err != nil {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("INVALID_PAYLOAD", err.Error()))
	}

	qID := input.QuestionID
	if qID == "" {
		qID = input.QuestionIdAlt
	}
	selOpt := input.SelectedOption
	if selOpt == "" {
		selOpt = input.SelectedOptAlt
	}
	essayAns := input.EssayAnswer
	if essayAns == "" {
		essayAns = input.EssayAnsAlt
	}
	isDoubtful := input.IsDoubtful || input.IsDoubtfulAlt

	ans := domain.CBTStudentAnswer{
		SessionID:      sessionID,
		QuestionID:     qID,
		SelectedOption: selOpt,
		EssayAnswer:    essayAns,
		IsDoubtful:     isDoubtful,
		ScoreObtained:  input.ScoreObtained,
	}

	if err := h.useCase.SaveStudentAnswer(c.Context(), &ans); err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(responses.Success(fiber.Map{"saved": true}, "Jawaban berhasil disimpan"))
}

func (h *ELearningHandler) GetStudentAnswers(c *fiber.Ctx) error {
	sessionID := strings.Clone(c.Params("id"))
	if permErr := h.requireSessionAccess(c, sessionID); permErr != nil {
		return c.Status(permErr.Code).JSON(responses.Fail("FORBIDDEN", permErr.Message))
	}
	answers, err := h.useCase.GetStudentAnswers(c.Context(), sessionID)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}
	formatted := fiber.Map{}
	for qID, a := range answers {
		formatted[qID] = fiber.Map{
			"id":              a.ID,
			"question_id":     a.QuestionID,
			"questionId":      a.QuestionID,
			"selected_option": a.SelectedOption,
			"selectedOption":  a.SelectedOption,
			"essay_answer":    a.EssayAnswer,
			"essayAnswer":     a.EssayAnswer,
			"is_doubtful":     a.IsDoubtful,
			"isDoubtful":      a.IsDoubtful,
			"score_obtained":  a.ScoreObtained,
			"scoreObtained":   a.ScoreObtained,
		}
	}
	return c.Status(http.StatusOK).JSON(responses.Success(formatted, "Jawaban siswa berhasil dimuat"))
}

func (h *ELearningHandler) FinishStudentExam(c *fiber.Ctx) error {
	id := strings.Clone(c.Params("id"))
	if permErr := h.requireSessionAccess(c, id); permErr != nil {
		return c.Status(permErr.Code).JSON(responses.Fail("FORBIDDEN", permErr.Message))
	}
	type FinishReq struct {
		Score       float64                `json:"score"`
		Answers     map[string]interface{} `json:"answers"`
		EssayScores map[string]float64     `json:"essay_scores"`
	}
	var req FinishReq
	_ = c.BodyParser(&req)

	role := actorRole(c)
	if (isTeacherRole(role) || canManageAll(role)) && len(req.EssayScores) > 0 {
		_ = h.useCase.SaveEssayScores(c.Context(), id, req.EssayScores)
	}

	var answerList []domain.CBTStudentAnswer
	if req.Answers != nil {
		for qID, raw := range req.Answers {
			ans := domain.CBTStudentAnswer{
				SessionID:  id,
				QuestionID: qID,
			}
			if strVal, ok := raw.(string); ok && strings.TrimSpace(strVal) != "" {
				ans.SelectedOption = strings.TrimSpace(strVal)
			} else if m, ok := raw.(map[string]interface{}); ok {
				if opt, ok := m["selectedOption"].(string); ok && opt != "" {
					ans.SelectedOption = opt
				} else if opt, ok := m["selected_option"].(string); ok && opt != "" {
					ans.SelectedOption = opt
				}
				// Fallback untuk Pilihan Ganda Kompleks (selectedOptions array)
				if ans.SelectedOption == "" {
					if optsRaw, ok := m["selectedOptions"].([]interface{}); ok && len(optsRaw) > 0 {
						parts := make([]string, 0, len(optsRaw))
						for _, item := range optsRaw {
							if s, ok := item.(string); ok && strings.TrimSpace(s) != "" {
								parts = append(parts, strings.TrimSpace(s))
							}
						}
						if len(parts) > 0 {
							ans.SelectedOption = strings.Join(parts, ",")
						}
					}
				}
				// Fallback untuk Menjodohkan / Pencocokan (matchingAnswers map)
				if ans.SelectedOption == "" {
					if matchMap, ok := m["matchingAnswers"].(map[string]interface{}); ok && len(matchMap) > 0 {
						if b, err := json.Marshal(matchMap); err == nil {
							ans.SelectedOption = string(b)
						}
					}
				}
				// Fallback untuk Benar / Salah (trueFalseAnswer bool)
				if ans.SelectedOption == "" {
					if tf, ok := m["trueFalseAnswer"].(bool); ok {
						if tf {
							ans.SelectedOption = "TRUE"
						} else {
							ans.SelectedOption = "FALSE"
						}
					}
				}
				if ess, ok := m["essayAnswer"].(string); ok && ess != "" {
					ans.EssayAnswer = ess
				} else if ess, ok := m["essay_answer"].(string); ok && ess != "" {
					ans.EssayAnswer = ess
				}
				if d, ok := m["isDoubtful"].(bool); ok {
					ans.IsDoubtful = d
				} else if d, ok := m["is_doubtful"].(bool); ok {
					ans.IsDoubtful = d
				}
			}
			if ans.SelectedOption != "" || ans.EssayAnswer != "" {
				answerList = append(answerList, ans)
			}
		}
	}

	if err := h.useCase.FinishStudentExam(c.Context(), id, req.Score, answerList); err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}
	sess, _ := h.useCase.GetStudentSessionByID(c.Context(), id)
	retScore := req.Score
	if sess != nil {
		retScore = sess.Score
		if exam, examErr := h.useCase.GetExamDetail(c.Context(), sess.ExamID); examErr == nil && exam != nil {
			syncExamSessionsToRapor(c.Context(), exam, []domain.CBTStudentSession{*sess})
		}
	}

	// Hitung jumlah benar/salah otoritatif langsung dari database agar 100% sinkron dengan skor akhir
	correctCount := 0
	totalAutoGraded := 0
	totalEssay := 0
	totalQuestions := 0
	if sess != nil && sess.ExamID != "" {
		dbQuestions, _ := h.useCase.GetExamQuestions(c.Context(), sess.ExamID, true)
		dbAnswers, _ := h.useCase.GetStudentAnswers(c.Context(), id)
		totalQuestions = len(dbQuestions)

		for _, q := range dbQuestions {
			var meta CBTQuestionMeta
			if idx := strings.Index(q.QuestionText, "<!--SPENSPRA_META:"); idx != -1 {
				endIdx := strings.Index(q.QuestionText[idx:], "-->")
				if endIdx != -1 {
					_ = json.Unmarshal([]byte(q.QuestionText[idx+len("<!--SPENSPRA_META:"):idx+endIdx]), &meta)
				}
			}
			qType := strings.ToUpper(strings.TrimSpace(q.QuestionType))
			if meta.Type != "" {
				qType = strings.ToUpper(strings.TrimSpace(meta.Type))
			}
			if qType == "PILIHAN_GANDA" || qType == "" {
				qType = "MCQ"
			}
			if qType == "ESSAY" {
				totalEssay++
				continue
			}
			totalAutoGraded++

			ans, hasAns := dbAnswers[q.ID]
			if !hasAns {
				continue
			}
			sel := strings.TrimSpace(ans.SelectedOption)

			switch qType {
			case "MCQ":
				corr := strings.ToUpper(strings.TrimSpace(q.CorrectAnswer))
				if sel != "" && strings.ToUpper(sel) == corr {
					correctCount++
				}
			case "COMPLEX_MCQ":
				corrOpts := meta.CorrectOptions
				if len(corrOpts) == 0 && q.CorrectAnswer != "" && q.CorrectAnswer != "-" {
					corrOpts = strings.Split(q.CorrectAnswer, ",")
				}
				var cClean, sClean []string
				for _, cVal := range corrOpts {
					if t := strings.ToUpper(strings.TrimSpace(cVal)); t != "" {
						cClean = append(cClean, t)
					}
				}
				if sel != "" && !strings.HasPrefix(sel, "{") {
					for _, sVal := range strings.Split(sel, ",") {
						if t := strings.ToUpper(strings.TrimSpace(sVal)); t != "" {
							sClean = append(sClean, t)
						}
					}
				}
				sort.Strings(cClean)
				sort.Strings(sClean)
				if len(sClean) > 0 && len(cClean) > 0 && strings.Join(sClean, ",") == strings.Join(cClean, ",") {
					correctCount++
				}
			case "TRUE_FALSE":
				sUpper := strings.ToUpper(sel)
				isStudentTrue := sUpper == "TRUE" || sUpper == "BENAR" || sUpper == "T"
				isStudentFalse := sUpper == "FALSE" || sUpper == "SALAH" || sUpper == "F"
				if !isStudentTrue && !isStudentFalse {
					continue
				}
				isCorrectTrue := true
				if meta.TrueFalseAnswer != nil {
					isCorrectTrue = *meta.TrueFalseAnswer
				} else if q.CorrectAnswer != "" {
					cUpper := strings.ToUpper(strings.TrimSpace(q.CorrectAnswer))
					isCorrectTrue = cUpper == "TRUE" || cUpper == "BENAR" || cUpper == "T"
				}
				if (isStudentTrue && isCorrectTrue) || (isStudentFalse && !isCorrectTrue) {
					correctCount++
				}
			case "MATCHING":
				if sel == "" || !strings.HasPrefix(sel, "{") || len(meta.MatchingPairs) == 0 {
					continue
				}
				var mAns map[string]interface{}
				if err := json.Unmarshal([]byte(sel), &mAns); err != nil {
					continue
				}
				toNormSet := func(raw interface{}) []string {
					seen := map[string]bool{}
					var out []string
					addVal := func(s string) {
						t := strings.ToLower(strings.TrimSpace(s))
						if t != "" && !seen[t] {
							seen[t] = true
							out = append(out, t)
						}
					}
					switch v := raw.(type) {
					case string:
						addVal(v)
					case []interface{}:
						for _, item := range v {
							if s, ok := item.(string); ok {
								addVal(s)
							}
						}
					case []string:
						for _, s := range v {
							addVal(s)
						}
					}
					sort.Strings(out)
					return out
				}
				matched := 0
				for pIdx, pair := range meta.MatchingPairs {
					idKey := fmt.Sprintf("%v", pair.ID)
					if idKey == "<nil>" {
						idKey = ""
					}
					var rawStudentVal interface{}
					for _, k := range []string{idKey, strings.TrimSpace(pair.Left), fmt.Sprintf("idx_%d", pIdx), fmt.Sprintf("%d", pIdx+1)} {
						if k != "" {
							if val, ok := mAns[k]; ok && val != nil {
								rawStudentVal = val
								break
							}
						}
					}
					sSet := toNormSet(rawStudentVal)
					var eSet []string
					if len(pair.Rights) > 0 {
						eSet = toNormSet(pair.Rights)
					} else {
						eSet = toNormSet(pair.Right)
					}
					if len(sSet) > 0 && len(eSet) > 0 && strings.Join(sSet, "||") == strings.Join(eSet, "||") {
						matched++
					}
				}
				if matched == len(meta.MatchingPairs) {
					correctCount++
				}
			}
		}
	}
	wrongCount := totalAutoGraded - correctCount
	if wrongCount < 0 {
		wrongCount = 0
	}

	return c.Status(http.StatusOK).JSON(responses.Success(fiber.Map{
		"finished":        true,
		"score":           retScore,
		"correctCount":    correctCount,
		"correct_count":   correctCount,
		"wrongCount":      wrongCount,
		"wrong_count":     wrongCount,
		"totalAutoGraded": totalAutoGraded,
		"totalMcq":        totalAutoGraded,
		"totalEssay":      totalEssay,
		"totalQuestions":  totalQuestions,
	}, "Ujian berhasil diselesaikan"))
}

func (h *ELearningHandler) GetStudentSession(c *fiber.Ctx) error {
	examID := strings.Clone(c.Params("id"))
	role := actorRole(c)
	isStaff := isTeacherRole(role) || canManageAll(role)
	studentID := actorID(c)
	if isStaff {
		if qID := firstNonEmpty(c.Query("student_id"), c.Query("studentId")); qID != "" {
			studentID = strings.Clone(qID)
		}
	}
	if studentID == "" {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("VALIDATION_ERROR", "student_id diperlukan"))
	}

	sess, err := h.useCase.GetStudentSessionByExamAndStudent(c.Context(), examID, studentID)
	if err != nil || sess == nil {
		return c.Status(http.StatusOK).JSON(responses.Success((*domain.CBTStudentSession)(nil), "Sesi ujian siswa belum dibuat"))
	}

	exam, examErr := h.useCase.GetExamDetail(c.Context(), examID)
	if examErr == nil && exam.EndTime != nil && !time.Now().Before(*exam.EndTime) &&
		(sess.Status == "IN_PROGRESS" || sess.Status == "LOCKED") {
		_ = h.useCase.FinishStudentExam(c.Context(), sess.ID, sess.Score, nil)
		sess.Status = "SUBMITTED"
		now := time.Now()
		sess.SubmittedAt = &now
		if updated, uErr := h.useCase.GetStudentSessionByID(c.Context(), sess.ID); uErr == nil && updated != nil {
			sess = updated
		}
		syncExamSessionsToRapor(c.Context(), exam, []domain.CBTStudentSession{*sess})
	}

	subAt := ""
	if sess.SubmittedAt != nil {
		subAt = sess.SubmittedAt.Format(time.RFC3339)
	}

	return c.Status(http.StatusOK).JSON(responses.Success(fiber.Map{
		"id":               sess.ID,
		"sessionId":        sess.ID,
		"exam_id":          sess.ExamID,
		"examId":           sess.ExamID,
		"student_id":       sess.StudentID,
		"studentId":        sess.StudentID,
		"student_name":     sess.StudentName,
		"studentName":      sess.StudentName,
		"class_code":       sess.ClassCode,
		"className":        sess.ClassCode,
		"status":           sess.Status,
		"score":            sess.Score,
		"started_at":       sess.StartedAt.Format(time.RFC3339),
		"submitted_at":     subAt,
		"submittedAt":      subAt,
		"violationsCount":  sess.ViolationCount,
		"violations_count": sess.ViolationCount,
	}, "Sesi ujian dimuat"))
}

func (h *ELearningHandler) DeleteStudentSession(c *fiber.Ctx) error {
	sessionID := c.Params("id")
	if strings.TrimSpace(sessionID) == "" {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("INVALID_PAYLOAD", "session id wajib diisi"))
	}

	sess, err := h.useCase.GetStudentSessionByID(c.Context(), sessionID)
	if err != nil || sess == nil {
		return c.Status(http.StatusOK).JSON(responses.Success(fiber.Map{"session_id": sessionID}, "Sesi siswa sudah dihapus atau tidak ditemukan"))
	}

	exam, examErr := h.useCase.GetExamDetail(c.Context(), sess.ExamID)
	if examErr == nil && exam != nil {
		isSharedExam := exam.IsCoordinatorExam || exam.ExamCategory == "SEMESTER_UAS" || exam.ExamCategory == "SEMESTER_UTS" || exam.ExamCategory == "TKA" || exam.TargetGradeLevel != ""
		if !isSharedExam {
			if permErr := h.requireExamOwner(c, exam); permErr != nil {
				return c.Status(permErr.Code).JSON(responses.Fail("FORBIDDEN", permErr.Message))
			}
		} else {
			role := actorRole(c)
			if !canManageAll(role) && !isTeacherRole(role) {
				return c.Status(http.StatusForbidden).JSON(responses.Fail("FORBIDDEN", "hanya guru atau pengawas yang dapat menghapus jawaban siswa"))
			}
		}
	} else {
		if err := requireStaff(c); err != nil {
			return c.Status(err.Code).JSON(responses.Fail("FORBIDDEN", err.Message))
		}
	}

	if err := h.useCase.DeleteStudentSession(c.Context(), sessionID); err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}
	if sess.ExamID != "" {
		deleteExamSyncFromRapor(c.Context(), sess.ExamID, sess.StudentID)
	}

	return c.Status(http.StatusOK).JSON(responses.Success(fiber.Map{"session_id": sessionID}, "Sesi dan jawaban siswa berhasil dihapus"))
}

func (h *ELearningHandler) DeleteAllExamSessions(c *fiber.Ctx) error {
	examID := strings.Clone(c.Params("id"))
	if strings.TrimSpace(examID) == "" {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("INVALID_PAYLOAD", "exam id wajib diisi"))
	}

	exam, examErr := h.useCase.GetExamDetail(c.Context(), examID)
	if examErr != nil || exam == nil {
		return c.Status(http.StatusNotFound).JSON(responses.Fail("NOT_FOUND", "ujian tidak ditemukan"))
	}

	isSharedExam := exam.IsCoordinatorExam || exam.ExamCategory == "SEMESTER_UAS" || exam.ExamCategory == "SEMESTER_UTS" || exam.ExamCategory == "TKA" || exam.TargetGradeLevel != ""
	if !isSharedExam {
		if permErr := h.requireExamOwner(c, exam); permErr != nil {
			return c.Status(permErr.Code).JSON(responses.Fail("FORBIDDEN", permErr.Message))
		}
	} else {
		role := actorRole(c)
		if !canManageAll(role) && !isTeacherRole(role) {
			return c.Status(http.StatusForbidden).JSON(responses.Fail("FORBIDDEN", "hanya guru atau pengawas yang dapat mereset jawaban siswa"))
		}
	}

	className := strings.TrimSpace(c.Query("class_name"))
	deletedCount, err := h.useCase.DeleteAllExamSessions(c.Context(), examID, className)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}
	if className == "" {
		deleteExamSyncFromRapor(c.Context(), examID, "")
	}

	return c.Status(http.StatusOK).JSON(responses.Success(fiber.Map{
		"exam_id":       examID,
		"class_name":    className,
		"deleted_count": deletedCount,
	}, "Seluruh sesi dan jawaban siswa berhasil direset ke 0"))
}

func (h *ELearningHandler) RegradeExam(c *fiber.Ctx) error {
	examID := strings.Clone(c.Params("id"))
	if strings.TrimSpace(examID) == "" {
		return c.Status(http.StatusBadRequest).JSON(responses.Fail("INVALID_PAYLOAD", "exam id wajib diisi"))
	}

	exam, examErr := h.useCase.GetExamDetail(c.Context(), examID)
	if examErr != nil || exam == nil {
		return c.Status(http.StatusNotFound).JSON(responses.Fail("NOT_FOUND", "ujian tidak ditemukan"))
	}

	isSharedExam := exam.IsCoordinatorExam || exam.ExamCategory == "SEMESTER_UAS" || exam.ExamCategory == "SEMESTER_UTS" || exam.ExamCategory == "TKA" || exam.TargetGradeLevel != ""
	if !isSharedExam {
		if permErr := h.requireExamOwner(c, exam); permErr != nil {
			return c.Status(permErr.Code).JSON(responses.Fail("FORBIDDEN", permErr.Message))
		}
	} else {
		role := actorRole(c)
		if !canManageAll(role) && !isTeacherRole(role) {
			return c.Status(http.StatusForbidden).JSON(responses.Fail("FORBIDDEN", "hanya guru atau pengawas yang dapat menghitung ulang nilai siswa"))
		}
	}

	count, err := h.useCase.RegradeExamSessions(c.Context(), examID)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}
	if live, lErr := h.useCase.GetLiveProctoring(c.Context(), examID); lErr == nil {
		if liveSessions, ok := live["sessions"].([]domain.CBTLiveSession); ok {
			submitted := make([]domain.CBTStudentSession, 0, len(liveSessions))
			for _, ls := range liveSessions {
				if strings.EqualFold(strings.TrimSpace(ls.Status), "SUBMITTED") {
					submitted = append(submitted, ls.CBTStudentSession)
				}
			}
			syncExamSessionsToRapor(c.Context(), exam, submitted)
		}
	}

	return c.Status(http.StatusOK).JSON(responses.Success(fiber.Map{
		"exam_id":        examID,
		"regraded_count": count,
	}, fmt.Sprintf("Berhasil menghitung ulang nilai %d siswa sesuai kunci jawaban terbaru", count)))
}

func (h *ELearningHandler) GetLiveProctoring(c *fiber.Ctx) error {
	id := strings.Clone(c.Params("id"))
	role := actorRole(c)
	forRapor := c.Query("for_rapor") == "true"
	isRaporViewer := forRapor && (role == "ADMIN" || role == "KEPALA_SEKOLAH")
	if !isTeacherRole(role) && !canManageAll(role) && !isRaporViewer {
		return c.Status(http.StatusForbidden).JSON(responses.Fail("FORBIDDEN", "akses ditolak: hanya guru, pengawas, atau admin rapor yang dapat melihat monitoring ujian"))
	}
	exam, err := h.useCase.GetExamDetail(c.Context(), id)
	if err != nil {
		return c.Status(http.StatusNotFound).JSON(responses.Fail("NOT_FOUND", "ujian tidak ditemukan"))
	}
	isSharedExam := exam.IsCoordinatorExam || exam.ExamCategory == "SEMESTER_UAS" || exam.ExamCategory == "SEMESTER_UTS" || exam.ExamCategory == "TKA" || exam.TargetGradeLevel != "" || isRaporViewer
	if !isSharedExam {
		if err := h.requireExamOwner(c, exam); err != nil {
			return c.Status(err.Code).JSON(responses.Fail("FORBIDDEN", err.Message))
		}
	}
	data, err := h.useCase.GetLiveProctoring(c.Context(), id)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(responses.Fail("SERVER_ERROR", err.Error()))
	}

	rawSessions, _ := data["sessions"].([]domain.CBTLiveSession)

	// Otomatis selesaikan & hitung skor sesi siswa yang masih IN_PROGRESS / LOCKED apabila:
	// 1. Jadwal ujian sudah berakhir (lewat EndTime atau status COMPLETED/CLOSED), ATAU
	// 2. Durasi pengerjaan pribadi siswa (StartedAt + DurationMinutes + 2 menit toleransi jaringan) sudah habis
	//    (misal HP mati, sinyal putus, layar terkunci, atau lupa klik tombol Selesai Ujian).
	now := time.Now()
	examStatusUpper := strings.ToUpper(strings.TrimSpace(exam.Status))
	isExamEnded := examStatusUpper == "COMPLETED" || examStatusUpper == "CLOSED" ||
		(exam.EndTime != nil && !now.Before(*exam.EndTime))
	autoSubmittedAny := false
	for _, s := range rawSessions {
		st := strings.ToUpper(strings.TrimSpace(s.Status))
		if st != "IN_PROGRESS" && st != "LOCKED" {
			continue
		}
		isStudentDurationExpired := exam.DurationMinutes > 0 && !s.StartedAt.IsZero() &&
			now.After(s.StartedAt.Add(time.Duration(exam.DurationMinutes+2)*time.Minute))
		if isExamEnded || isStudentDurationExpired {
			if fErr := h.useCase.FinishStudentExam(c.Context(), s.ID, s.Score, nil); fErr == nil {
				autoSubmittedAny = true
			}
		}
	}
	if autoSubmittedAny {
		if refreshed, rErr := h.useCase.GetLiveProctoring(c.Context(), id); rErr == nil {
			rawSessions, _ = refreshed["sessions"].([]domain.CBTLiveSession)
		}
		syncedSessions := make([]domain.CBTStudentSession, 0, len(rawSessions))
		for _, ls := range rawSessions {
			if strings.EqualFold(strings.TrimSpace(ls.Status), "SUBMITTED") {
				syncedSessions = append(syncedSessions, ls.CBTStudentSession)
			}
		}
		syncExamSessionsToRapor(c.Context(), exam, syncedSessions)
	}

	formattedSessions := []fiber.Map{}

	for _, s := range rawSessions {
		var formattedLogs []fiber.Map
		for _, l := range s.Violations {
			formattedLogs = append(formattedLogs, fiber.Map{
				"id":               l.ID,
				"session_id":       l.SessionID,
				"sessionId":        l.SessionID,
				"student_id":       l.StudentID,
				"studentId":        l.StudentID,
				"type":             l.ViolationType,
				"violation_type":   l.ViolationType,
				"description":      l.Details,
				"details":          l.Details,
				"duration_seconds": l.DurationSeconds,
				"created_at":       l.CreatedAt,
				"timestamp":        l.CreatedAt,
			})
		}

		formattedAnswers := fiber.Map{}
		for qId, a := range s.Answers {
			formattedAnswers[qId] = fiber.Map{
				"id":              a.ID,
				"question_id":     a.QuestionID,
				"questionId":      a.QuestionID,
				"selected_option": a.SelectedOption,
				"selectedOption":  a.SelectedOption,
				"essay_answer":    a.EssayAnswer,
				"essayAnswer":     a.EssayAnswer,
				"is_doubtful":     a.IsDoubtful,
				"isDoubtful":      a.IsDoubtful,
				"score_obtained":  a.ScoreObtained,
				"scoreObtained":   a.ScoreObtained,
			}
		}

		formattedSessions = append(formattedSessions, fiber.Map{
			"id":              s.ID,
			"sessionId":       s.ID,
			"exam_id":         s.ExamID,
			"examId":          s.ExamID,
			"student_id":      s.StudentID,
			"studentId":       s.StudentID,
			"student_name":    s.StudentName,
			"studentName":     s.StudentName,
			"nisn":            s.StudentNISN,
			"student_nisn":    s.StudentNISN,
			"class_code":      s.ClassCode,
			"className":       s.ClassCode,
			"started_at":      s.StartedAt,
			"status":          s.Status,
			"violation_count": s.ViolationCount,
			"violationsCount": s.ViolationCount,
			"score":           s.Score,
			"violations":      formattedLogs,
			"answers":         formattedAnswers,
		})
	}

	return c.Status(http.StatusOK).JSON(responses.Success(fiber.Map{
		"exam_id":  id,
		"sessions": formattedSessions,
		"total":    len(formattedSessions),
	}, "Data proctoring real-time dimuat"))
}
