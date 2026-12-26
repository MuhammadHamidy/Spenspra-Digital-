package executive

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"sort"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/spenspra/kesiswaan-be/internal/middleware"
	"github.com/spenspra/kesiswaan-be/internal/ssoclient"
	"gorm.io/gorm"
)

const bkPrivacyNote = "Data konseling BK tidak ditampilkan per siswa."

type AttendanceDayStat struct {
	Date         string  `json:"date"`
	DayLabel     string  `json:"day_label"`
	PresentCount int     `json:"present_count"`
	TotalCount   int     `json:"total_count"`
	Percent      float64 `json:"percent"`
}

type StudentAttendanceSummary struct {
	HasData       bool                `json:"has_data"`
	LatestDate    string              `json:"latest_date,omitempty"`
	LatestPercent float64             `json:"latest_percent"`
	PreviousDate  string              `json:"previous_date,omitempty"`
	DeltaPercent  *float64            `json:"delta_percent,omitempty"`
	Daily5Days    []AttendanceDayStat `json:"daily_5_days"`
}

type TeacherPresenceSummary struct {
	HasData                 bool `json:"has_data"`
	CompletedTeachers       int  `json:"completed_teachers"`
	ScheduledTeachers       int  `json:"scheduled_teachers"`
	PendingTeachers         int  `json:"pending_teachers"`
	UnfinishedJournalsCount int  `json:"unfinished_journals_count"`
	ClosedWithJournalCount  int  `json:"closed_with_journal_count"`
	TotalJournalsCount      int  `json:"total_journals_count"`
}

type SubjectCompletenessStat struct {
	SubjectName    string  `json:"subject_name"`
	CompletedCount int     `json:"completed_count"`
	TotalCount     int     `json:"total_count"`
	Percent        float64 `json:"percent"`
}

type CurriculumSummary struct {
	HasData                   bool                      `json:"has_data"`
	CompleteTeachers          int                       `json:"complete_teachers"`
	TotalTeachers             int                       `json:"total_teachers"`
	IncompleteTeachers        int                       `json:"incomplete_teachers"`
	OverdueTeachers           int                       `json:"overdue_teachers"`
	PendingPrincipalApprovals int                       `json:"pending_principal_approvals"`
	PublishedDocs             int                       `json:"published_docs"`
	TotalDocs                 int                       `json:"total_docs"`
	BySubject                 []SubjectCompletenessStat `json:"by_subject"`
}

type AchievementItem struct {
	ID          string `json:"id"`
	Title       string `json:"title"`
	Level       string `json:"level"`
	StudentName string `json:"student_name"`
	ClassName   string `json:"class_name"`
	AchievedAt  string `json:"achieved_at"`
}

type KesiswaanSummary struct {
	AchievementsCount      int               `json:"achievements_count"`
	ViolationsCount        int               `json:"violations_count"`
	HighPointStudentsCount int               `json:"high_point_students_count"`
	HighPointThreshold     int               `json:"high_point_threshold"`
	RecentAchievements     []AchievementItem `json:"recent_achievements"`
	BKPrivacyNote          string            `json:"bk_privacy_note"`
}

type ActivityItem struct {
	Kind      string `json:"kind"`
	Title     string `json:"title"`
	Subtitle  string `json:"subtitle,omitempty"`
	Timestamp string `json:"timestamp"`
}

type ExecutiveSummary struct {
	Period            string                   `json:"period"`
	PeriodLabel       string                   `json:"period_label"`
	StartDate         string                   `json:"start_date"`
	EndDate           string                   `json:"end_date"`
	AcademicYear      string                   `json:"academic_year"`
	Semester          string                   `json:"semester"`
	GeneratedAt       time.Time                `json:"generated_at"`
	StudentAttendance StudentAttendanceSummary `json:"student_attendance"`
	TeacherPresence   TeacherPresenceSummary   `json:"teacher_presence"`
	Curriculum        CurriculumSummary        `json:"curriculum"`
	Kesiswaan         KesiswaanSummary         `json:"kesiswaan"`
	RecentActivities  []ActivityItem           `json:"recent_activities"`
}

type PerpusReportRow struct {
	Month  string `json:"month"`
	Visits int64  `json:"visits"`
	Loans  int64  `json:"loans"`
}

type CBTReportRow struct {
	Label        string  `json:"label"`
	AverageScore float64 `json:"average_score"`
	AttemptCount int     `json:"attempt_count"`
}

type ReportPDFRequest struct {
	Period        string           `json:"period"`
	PeriodLabel   string           `json:"period_label"`
	SchoolName    string           `json:"school_name"`
	PrincipalName string           `json:"principal_name"`
	PerpusVisits  int64            `json:"perpus_visits"`
	PerpusOverdue int64            `json:"perpus_overdue"`
	PerpusTrend   []PerpusReportRow `json:"perpus_trend"`
	CBTScores     []CBTReportRow   `json:"cbt_scores"`
	LiteraryCount int64            `json:"literary_count"`
	Summary       *ExecutiveSummary `json:"-"`
}

func NormalizePeriod(raw string, now time.Time) (code, label string, startDate, endDate time.Time) {
	loc := now.Location()
	today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, loc)
	endDate = time.Date(now.Year(), now.Month(), now.Day(), 23, 59, 59, 0, loc)

	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "week", "minggu":
		return "week", "Minggu ini", today.AddDate(0, 0, -6), endDate
	case "month", "bulan":
		return "month", "Bulan ini", time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, loc), endDate
	default:
		month := now.Month()
		startMonth := time.January
		if month >= time.July {
			startMonth = time.July
		}
		return "semester", "Semester ini", time.Date(now.Year(), startMonth, 1, 0, 0, 0, 0, loc), endDate
	}
}

func defaultAcademicPeriod(now time.Time) (string, string) {
	y := now.Year()
	if now.Month() >= time.July {
		return fmt.Sprintf("%d/%d", y, y+1), "GANJIL"
	}
	return fmt.Sprintf("%d/%d", y-1, y), "GENAP"
}

func shortIndoDay(wd time.Weekday) string {
	switch wd {
	case time.Monday:
		return "Sen"
	case time.Tuesday:
		return "Sel"
	case time.Wednesday:
		return "Rab"
	case time.Thursday:
		return "Kam"
	case time.Friday:
		return "Jum"
	case time.Saturday:
		return "Sab"
	default:
		return "Min"
	}
}

func round1(v float64) float64 {
	return math.Round(v*10) / 10
}

type attendanceRecord struct {
	SessionDate string `gorm:"column:session_date"`
	Status      string `gorm:"column:status"`
}

// ComputeAttendanceDays menghitung persentase kehadiran siswa 5 hari sekolah terakhir beserta selisih hari sebelumnya.
func ComputeAttendanceDays(rows []attendanceRecord) StudentAttendanceSummary {
	out := StudentAttendanceSummary{
		Daily5Days: []AttendanceDayStat{},
	}
	if len(rows) == 0 {
		return out
	}

	type agg struct {
		present int
		total   int
	}
	byDate := make(map[string]*agg)
	for _, r := range rows {
		d := strings.TrimSpace(r.SessionDate)
		if d == "" {
			continue
		}
		a, ok := byDate[d]
		if !ok {
			a = &agg{}
			byDate[d] = a
		}
		a.total++
		st := strings.ToUpper(strings.TrimSpace(r.Status))
		if st == "HADIR" || st == "TERLAMBAT" || st == "DISPENSASI" {
			a.present++
		}
	}

	allDates := make([]string, 0, len(byDate))
	for d := range byDate {
		allDates = append(allDates, d)
	}
	sort.Strings(allDates)

	weekdayStats := make([]AttendanceDayStat, 0, len(allDates))
	allStats := make([]AttendanceDayStat, 0, len(allDates))
	for _, d := range allDates {
		a := byDate[d]
		if a.total == 0 {
			continue
		}
		t, err := time.Parse("2006-01-02", d)
		dayLbl := d
		isWeekday := true
		if err == nil {
			dayLbl = shortIndoDay(t.Weekday())
			if t.Weekday() == time.Saturday || t.Weekday() == time.Sunday {
				isWeekday = false
			}
		}
		st := AttendanceDayStat{
			Date:         d,
			DayLabel:     dayLbl,
			PresentCount: a.present,
			TotalCount:   a.total,
			Percent:      round1(float64(a.present) * 100.0 / float64(a.total)),
		}
		allStats = append(allStats, st)
		if isWeekday {
			weekdayStats = append(weekdayStats, st)
		}
	}

	if len(allStats) == 0 {
		return out
	}
	out.HasData = true
	latest := allStats[len(allStats)-1]
	out.LatestDate = latest.Date
	out.LatestPercent = latest.Percent
	if len(allStats) >= 2 {
		prev := allStats[len(allStats)-2]
		out.PreviousDate = prev.Date
		delta := round1(latest.Percent - prev.Percent)
		out.DeltaPercent = &delta
	}

	series := weekdayStats
	if len(series) == 0 {
		series = allStats
	}
	if len(series) > 5 {
		series = series[len(series)-5:]
	}
	out.Daily5Days = series
	return out
}

type journalRecord struct {
	TeacherID    string `gorm:"column:teacher_id"`
	Status       string `gorm:"column:status"`
	TopicSummary string `gorm:"column:topic_summary"`
	CpTpRef      string `gorm:"column:cp_tp_ref"`
}

// ComputeTeacherPresence menghitung guru yang sudah membuka & menutup kelas (CLOSED)
// serta menulis jurnal mengajar (topic_summary atau cp_tp_ref tidak kosong).
func ComputeTeacherPresence(journals []journalRecord, scheduledTeacherIDs []string) TeacherPresenceSummary {
	completedSet := make(map[string]bool)
	journalTeacherSet := make(map[string]bool)
	closedWithJournal := 0
	unfinished := 0

	for _, j := range journals {
		tid := strings.ToLower(strings.TrimSpace(j.TeacherID))
		if tid != "" {
			journalTeacherSet[tid] = true
		}
		isClosed := strings.EqualFold(strings.TrimSpace(j.Status), "CLOSED")
		hasJournal := strings.TrimSpace(j.TopicSummary) != "" || strings.TrimSpace(j.CpTpRef) != ""
		if isClosed && hasJournal {
			closedWithJournal++
			if tid != "" {
				completedSet[tid] = true
			}
		} else {
			unfinished++
		}
	}

	scheduledSet := make(map[string]bool)
	for _, raw := range scheduledTeacherIDs {
		tid := strings.ToLower(strings.TrimSpace(raw))
		if tid != "" {
			scheduledSet[tid] = true
		}
	}
	if len(scheduledSet) == 0 {
		for tid := range journalTeacherSet {
			scheduledSet[tid] = true
		}
	}

	scheduled := len(scheduledSet)
	completed := 0
	for tid := range completedSet {
		if scheduledSet[tid] {
			completed++
		}
	}
	if completed == 0 && len(completedSet) > 0 && scheduled == 0 {
		completed = len(completedSet)
	}
	pending := scheduled - completed
	if pending < 0 {
		pending = 0
	}

	return TeacherPresenceSummary{
		HasData:                 scheduled > 0 || len(journals) > 0,
		CompletedTeachers:       completed,
		ScheduledTeachers:       scheduled,
		PendingTeachers:         pending,
		UnfinishedJournalsCount: unfinished,
		ClosedWithJournalCount:  closedWithJournal,
		TotalJournalsCount:      len(journals),
	}
}

// collectCurriculumTeacherSet menyusun daftar guru yang wajib perangkat ajar.
// Akun ber-person_type KEPALA_SEKOLAH dikecualikan kecuali memiliki jadwal mengajar aktif.
func collectCurriculumTeacherSet(schedTeacherIDs []string, ssoTeachers []ssoclient.Person) map[string]bool {
	totalTeachersSet := make(map[string]bool)
	for _, tid := range schedTeacherIDs {
		if k := strings.ToLower(strings.TrimSpace(tid)); k != "" {
			totalTeachersSet[k] = true
		}
	}
	for _, t := range ssoTeachers {
		k := strings.ToLower(strings.TrimSpace(t.ID))
		if k == "" {
			continue
		}
		if strings.EqualFold(strings.TrimSpace(t.PersonType), "KEPALA_SEKOLAH") {
			continue
		}
		totalTeachersSet[k] = true
	}
	return totalTeachersSet
}

type Handler struct {
	db        *gorm.DB
	ssoClient *ssoclient.Client
}

func NewHandler(db *gorm.DB, ssoClient *ssoclient.Client) *Handler {
	return &Handler{db: db, ssoClient: ssoClient}
}

func requireStaff(c *fiber.Ctx) error {
	if !middleware.IsStaffRole(middleware.ActorRole(c)) {
		return c.Status(http.StatusForbidden).JSON(middleware.FailResponse("FORBIDDEN", "akses ditolak: hanya staf sekolah yang diizinkan"))
	}
	return c.Next()
}

func (h *Handler) RegisterRoutes(app *fiber.App, authMw *middleware.AuthMiddleware) {
	api := app.Group("/api/kesiswaan/executive", authMw.Authenticate(), requireStaff)
	api.Get("/summary", h.GetSummary)
	api.Post("/report.pdf", h.DownloadReportPDF)
}

func (h *Handler) BuildSummary(ctx context.Context, authHeader, periodRaw string) (*ExecutiveSummary, error) {
	now := time.Now()
	code, label, startTime, endTime := NormalizePeriod(periodRaw, now)
	startStr := startTime.Format("2006-01-02")
	endStr := endTime.Format("2006-01-02")

	academicYear, semester := defaultAcademicPeriod(now)
	if h.ssoClient != nil {
		if ap, err := h.ssoClient.GetAcademicPeriod(ctx); err == nil && ap != nil {
			if strings.TrimSpace(ap.Year) != "" {
				academicYear = strings.TrimSpace(ap.Year)
			}
			if strings.TrimSpace(ap.Semester) != "" {
				semester = strings.ToUpper(strings.TrimSpace(ap.Semester))
			}
		}
	}

	summary := &ExecutiveSummary{
		Period:       code,
		PeriodLabel:  label,
		StartDate:    startStr,
		EndDate:      endStr,
		AcademicYear: academicYear,
		Semester:     semester,
		GeneratedAt:  now,
		StudentAttendance: StudentAttendanceSummary{
			Daily5Days: []AttendanceDayStat{},
		},
		Curriculum: CurriculumSummary{
			BySubject: []SubjectCompletenessStat{},
		},
		Kesiswaan: KesiswaanSummary{
			HighPointThreshold: 25,
			RecentAchievements: []AchievementItem{},
			BKPrivacyNote:      bkPrivacyNote,
		},
		RecentActivities: []ActivityItem{},
	}

	// 1. Kehadiran siswa (lesson_attendances JOIN lesson_journals; fallback qr_attendances JOIN qr_sessions)
	var attRows []attendanceRecord
	_ = h.db.WithContext(ctx).
		Table("presensi.lesson_attendances AS la").
		Select("lj.session_date, la.status").
		Joins("JOIN presensi.lesson_journals AS lj ON lj.id = la.journal_id").
		Where("lj.session_date >= ? AND lj.session_date <= ?", startStr, endStr).
		Scan(&attRows).Error
	if len(attRows) == 0 {
		_ = h.db.WithContext(ctx).
			Table("presensi.qr_attendances AS qa").
			Select("qs.session_date, qa.status").
			Joins("JOIN presensi.qr_sessions AS qs ON qs.id = qa.session_id").
			Where("qs.session_date >= ? AND qs.session_date <= ? AND UPPER(qa.status) <> 'PENDING'", startStr, endStr).
			Scan(&attRows).Error
	}
	summary.StudentAttendance = ComputeAttendanceDays(attRows)

	// 2. Guru sudah presensi = buka & tutup kelas (CLOSED) + menulis jurnal mengajar
	var jRows []journalRecord
	_ = h.db.WithContext(ctx).
		Table("presensi.lesson_journals").
		Select("COALESCE(NULLIF(recorded_by_teacher_id, ''), scheduled_teacher_id) AS teacher_id, status, topic_summary, cp_tp_ref").
		Where("session_date >= ? AND session_date <= ?", startStr, endStr).
		Scan(&jRows).Error

	var schedTeacherIDs []string
	_ = h.db.WithContext(ctx).
		Table("presensi.lesson_schedules").
		Where("is_active = true").
		Where("academic_year = ? AND UPPER(semester) = UPPER(?)", academicYear, semester).
		Distinct("teacher_sso_id").
		Pluck("teacher_sso_id", &schedTeacherIDs).Error
	if len(schedTeacherIDs) == 0 {
		_ = h.db.WithContext(ctx).
			Table("presensi.lesson_schedules").
			Where("is_active = true").
			Distinct("teacher_sso_id").
			Pluck("teacher_sso_id", &schedTeacherIDs).Error
	}
	summary.TeacherPresence = ComputeTeacherPresence(jRows, schedTeacherIDs)

	// 3. Kurikulum / Perangkat ajar
	type docRow struct {
		ID                      string    `gorm:"column:id"`
		Title                   string    `gorm:"column:title"`
		DocType                 string    `gorm:"column:doc_type"`
		SubjectName             string    `gorm:"column:subject_name"`
		SubjectCode             string    `gorm:"column:subject_code"`
		GradeLevel              string    `gorm:"column:grade_level"`
		TeacherSsoID            string    `gorm:"column:teacher_sso_id"`
		TeacherName             string    `gorm:"column:teacher_name"`
		Status                  string    `gorm:"column:status"`
		WorkflowStage           string    `gorm:"column:workflow_stage"`
		PrincipalApprovalStatus string    `gorm:"column:principal_approval_status"`
		UpdatedAt               time.Time `gorm:"column:updated_at"`
	}
	var docs []docRow
	_ = h.db.WithContext(ctx).
		Table("kurikulum.teaching_documents").
		Select("id, title, doc_type, subject_name, subject_code, grade_level, teacher_sso_id, teacher_name, status, COALESCE(workflow_stage,'') AS workflow_stage, COALESCE(principal_approval_status,'') AS principal_approval_status, updated_at").
		Order("updated_at DESC").
		Scan(&docs).Error

	var ssoTeachers []ssoclient.Person
	if h.ssoClient != nil {
		if teachers, err := h.ssoClient.ListTeachers(ctx, authHeader); err == nil {
			ssoTeachers = teachers
		}
	}
	principalIDs := make(map[string]bool)
	for _, t := range ssoTeachers {
		if strings.EqualFold(strings.TrimSpace(t.PersonType), "KEPALA_SEKOLAH") {
			if k := strings.ToLower(strings.TrimSpace(t.ID)); k != "" {
				principalIDs[k] = true
			}
		}
	}
	totalTeachersSet := collectCurriculumTeacherSet(schedTeacherIDs, ssoTeachers)

	publishedTeacherSet := make(map[string]bool)
	pendingApprovals := 0
	publishedDocs := 0
	for _, d := range docs {
		tid := strings.ToLower(strings.TrimSpace(d.TeacherSsoID))
		if tid != "" && (!principalIDs[tid] || totalTeachersSet[tid]) {
			totalTeachersSet[tid] = true
		}
		isPublished := strings.EqualFold(d.Status, "PUBLISHED") || strings.EqualFold(d.WorkflowStage, "tersimpan")
		if isPublished {
			publishedDocs++
			if tid != "" && (!principalIDs[tid] || totalTeachersSet[tid]) {
				publishedTeacherSet[tid] = true
			}
		}
		dt := strings.ToUpper(strings.TrimSpace(d.DocType))
		if (dt == "MODUL_AJAR" || dt == "RPP") && isPublished && strings.EqualFold(d.PrincipalApprovalStatus, "PENDING") {
			pendingApprovals++
		}
	}

	// Cek penugasan aktif jika ada untuk menghitung kelengkapan per guru dengan akurat
	type assignRow struct {
		ID               string          `gorm:"column:id"`
		RequiredDocTypes json.RawMessage `gorm:"column:required_doc_types"`
		DueDate          time.Time       `gorm:"column:due_date"`
		RequirePublished bool            `gorm:"column:require_published"`
	}
	var activeAssign assignRow
	hasAssign := h.db.WithContext(ctx).
		Table("kurikulum.document_assignments").
		Select("id, required_doc_types, due_date, require_published").
		Where("is_active = true").
		Order("due_date ASC, updated_at DESC").
		Limit(1).
		Scan(&activeAssign).RowsAffected > 0

	completeTeachers := len(publishedTeacherSet)
	overdueTeachers := 0
	if hasAssign {
		var reqTypes []string
		_ = json.Unmarshal(activeAssign.RequiredDocTypes, &reqTypes)
		if len(reqTypes) > 0 {
			isPastDue := now.After(activeAssign.DueDate)
			docsByTeacher := make(map[string]map[string]bool)
			for _, d := range docs {
				tid := strings.ToLower(strings.TrimSpace(d.TeacherSsoID))
				if tid == "" {
					continue
				}
				isReady := !activeAssign.RequirePublished || strings.EqualFold(d.Status, "PUBLISHED") || strings.EqualFold(d.WorkflowStage, "tersimpan")
				if !isReady {
					continue
				}
				if docsByTeacher[tid] == nil {
					docsByTeacher[tid] = make(map[string]bool)
				}
				docsByTeacher[tid][strings.ToUpper(strings.TrimSpace(d.DocType))] = true
			}
			completeTeachers = 0
			for tid := range totalTeachersSet {
				have := docsByTeacher[tid]
				allDone := true
				for _, rt := range reqTypes {
					if !have[strings.ToUpper(strings.TrimSpace(rt))] {
						allDone = false
						break
					}
				}
				if allDone {
					completeTeachers++
				} else if isPastDue {
					overdueTeachers++
				}
			}
		}
	}

	// Kelengkapan perangkat ajar per mata pelajaran
	type schedSubjRow struct {
		SubjectName  string `gorm:"column:subject_name"`
		SubjectCode  string `gorm:"column:subject_code"`
		TeacherSsoID string `gorm:"column:teacher_sso_id"`
	}
	var schedSubjs []schedSubjRow
	_ = h.db.WithContext(ctx).
		Table("presensi.lesson_schedules").
		Select("subject_name, subject_code, teacher_sso_id").
		Where("is_active = true").
		Scan(&schedSubjs).Error

	subjAllTeachers := make(map[string]map[string]bool)
	subjDoneTeachers := make(map[string]map[string]bool)
	addSubjMap := func(m map[string]map[string]bool, name, tid string) {
		name = strings.TrimSpace(name)
		tid = strings.ToLower(strings.TrimSpace(tid))
		if name == "" || tid == "" {
			return
		}
		if m[name] == nil {
			m[name] = make(map[string]bool)
		}
		m[name][tid] = true
	}
	for _, s := range schedSubjs {
		name := strings.TrimSpace(s.SubjectName)
		if name == "" {
			name = strings.TrimSpace(s.SubjectCode)
		}
		addSubjMap(subjAllTeachers, name, s.TeacherSsoID)
	}
	for _, d := range docs {
		name := strings.TrimSpace(d.SubjectName)
		if name == "" {
			name = strings.TrimSpace(d.SubjectCode)
		}
		addSubjMap(subjAllTeachers, name, d.TeacherSsoID)
		if strings.EqualFold(d.Status, "PUBLISHED") || strings.EqualFold(d.WorkflowStage, "tersimpan") {
			addSubjMap(subjDoneTeachers, name, d.TeacherSsoID)
		}
	}

	bySubject := make([]SubjectCompletenessStat, 0, len(subjAllTeachers))
	for subj, teachers := range subjAllTeachers {
		total := len(teachers)
		if total == 0 {
			continue
		}
		done := 0
		for tid := range teachers {
			if subjDoneTeachers[subj][tid] {
				done++
			}
		}
		bySubject = append(bySubject, SubjectCompletenessStat{
			SubjectName:    subj,
			CompletedCount: done,
			TotalCount:     total,
			Percent:        round1(float64(done) * 100.0 / float64(total)),
		})
	}
	sort.Slice(bySubject, func(i, j int) bool {
		if bySubject[i].Percent != bySubject[j].Percent {
			return bySubject[i].Percent > bySubject[j].Percent
		}
		return bySubject[i].SubjectName < bySubject[j].SubjectName
	})
	if len(bySubject) > 8 {
		bySubject = bySubject[:8]
	}

	totalTeachers := len(totalTeachersSet)
	incompleteTeachers := totalTeachers - completeTeachers
	if incompleteTeachers < 0 {
		incompleteTeachers = 0
	}
	summary.Curriculum = CurriculumSummary{
		HasData:                   totalTeachers > 0 || len(docs) > 0,
		CompleteTeachers:          completeTeachers,
		TotalTeachers:             totalTeachers,
		IncompleteTeachers:        incompleteTeachers,
		OverdueTeachers:           overdueTeachers,
		PendingPrincipalApprovals: pendingApprovals,
		PublishedDocs:             publishedDocs,
		TotalDocs:                 len(docs),
		BySubject:                 bySubject,
	}

	// 4. Kesiswaan (prestasi, pelanggaran, siswa poin >= ambang; tanpa data konseling BK individual)
	warningThreshold := 25
	var cfgRow struct {
		WarningThreshold int `gorm:"column:warning_threshold"`
	}
	if h.db.WithContext(ctx).Table("discipline_settings").Select("warning_threshold").Limit(1).Scan(&cfgRow).RowsAffected > 0 && cfgRow.WarningThreshold > 0 {
		warningThreshold = cfgRow.WarningThreshold
	}
	summary.Kesiswaan.HighPointThreshold = warningThreshold

	var achCount, vioCount int64
	_ = h.db.WithContext(ctx).
		Table("student_achievements").
		Where("created_at >= ? AND created_at <= ?", startTime, endTime).
		Count(&achCount).Error
	_ = h.db.WithContext(ctx).
		Table("student_violations").
		Where("created_at >= ? AND created_at <= ?", startTime, endTime).
		Count(&vioCount).Error

	var highPointCount int64
	_ = h.db.WithContext(ctx).
		Raw(`SELECT COUNT(*) FROM (
			SELECT COALESCE(NULLIF(student_sso_id,''), student_nisn) AS sk, SUM(points) AS tp
			FROM student_violations
			GROUP BY sk
			HAVING SUM(points) >= ?
		) sub`, warningThreshold).
		Scan(&highPointCount).Error

	summary.Kesiswaan.AchievementsCount = int(achCount)
	summary.Kesiswaan.ViolationsCount = int(vioCount)
	summary.Kesiswaan.HighPointStudentsCount = int(highPointCount)

	type achRow struct {
		ID          string    `gorm:"column:id"`
		Title       string    `gorm:"column:title"`
		Level       string    `gorm:"column:level"`
		StudentName string    `gorm:"column:student_name"`
		ClassName   string    `gorm:"column:class_name"`
		AchievedAt  string    `gorm:"column:achieved_at"`
		CreatedAt   time.Time `gorm:"column:created_at"`
	}
	var recentAch []achRow
	_ = h.db.WithContext(ctx).
		Table("student_achievements").
		Select("id, title, level, student_name, class_name, COALESCE(achieved_at::text, created_at::date::text) AS achieved_at, created_at").
		Order("created_at DESC").
		Limit(5).
		Scan(&recentAch).Error

	for _, a := range recentAch {
		summary.Kesiswaan.RecentAchievements = append(summary.Kesiswaan.RecentAchievements, AchievementItem{
			ID:          a.ID,
			Title:       a.Title,
			Level:       a.Level,
			StudentName: a.StudentName,
			ClassName:   a.ClassName,
			AchievedAt:  a.AchievedAt,
		})
	}

	// 5. Aktivitas terbaru (non-BK)
	type stampedActivity struct {
		item ActivityItem
		at   time.Time
	}
	acts := make([]stampedActivity, 0, 10)
	for _, d := range docs {
		if strings.EqualFold(d.Status, "PUBLISHED") || strings.EqualFold(d.WorkflowStage, "tersimpan") {
			acts = append(acts, stampedActivity{
				item: ActivityItem{
					Kind:      "perangkat",
					Title:     fmt.Sprintf("%s diterbitkan", strings.TrimSpace(d.Title)),
					Subtitle:  strings.TrimSpace(d.TeacherName),
					Timestamp: d.UpdatedAt.Format(time.RFC3339),
				},
				at: d.UpdatedAt,
			})
			if len(acts) >= 4 {
				break
			}
		}
	}
	for _, a := range recentAch {
		acts = append(acts, stampedActivity{
			item: ActivityItem{
				Kind:      "prestasi",
				Title:     fmt.Sprintf("%s — %s", a.StudentName, a.Title),
				Subtitle:  fmt.Sprintf("Tingkat %s", a.Level),
				Timestamp: a.CreatedAt.Format(time.RFC3339),
			},
			at: a.CreatedAt,
		})
	}
	sort.Slice(acts, func(i, j int) bool { return acts[i].at.After(acts[j].at) })
	if len(acts) > 6 {
		acts = acts[:6]
	}
	for _, sa := range acts {
		summary.RecentActivities = append(summary.RecentActivities, sa.item)
	}

	return summary, nil
}

func (h *Handler) GetSummary(c *fiber.Ctx) error {
	res, err := h.BuildSummary(c.Context(), c.Get("Authorization"), c.Query("period", "semester"))
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(middleware.FailResponse("EXECUTIVE_SUMMARY_ERROR", err.Error()))
	}
	return c.Status(http.StatusOK).JSON(middleware.SuccessResponse(res, "Ringkasan sekolah berhasil dimuat"))
}

func (h *Handler) DownloadReportPDF(c *fiber.Ctx) error {
	var req ReportPDFRequest
	_ = c.BodyParser(&req)
	summary, err := h.BuildSummary(c.Context(), c.Get("Authorization"), req.Period)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(middleware.FailResponse("EXECUTIVE_REPORT_ERROR", err.Error()))
	}
	req.Summary = summary
	if strings.TrimSpace(req.PeriodLabel) == "" {
		req.PeriodLabel = summary.PeriodLabel
	}
	if strings.TrimSpace(req.SchoolName) == "" {
		req.SchoolName = "SMP Negeri 1 Prambon"
	}
	if strings.TrimSpace(req.PrincipalName) == "" {
		req.PrincipalName = middleware.ActorName(c)
	}

	pdfBytes, err := BuildExecutiveReportPDF(req)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(middleware.FailResponse("EXECUTIVE_PDF_ERROR", err.Error()))
	}

	fileName := fmt.Sprintf("Laporan_Sekolah_%s_%s.pdf", summary.Period, time.Now().Format("20060102"))
	c.Set("Content-Type", "application/pdf")
	c.Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, fileName))
	return c.Send(pdfBytes)
}
