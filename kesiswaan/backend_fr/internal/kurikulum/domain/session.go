package domain

import (
	"context"
	"encoding/json"
	"fmt"
	"sort"
	"strings"
	"time"
)

const (
	SessionStageBrainstorm = "brainstorm"
	SessionStageSiapSusun  = "siap_susun"
	SessionStageTersusun   = "tersusun"
	SessionStageRevisi     = "revisi"
)

type TeacherScheduleRow struct {
	SubjectCode  string `json:"subject_code" gorm:"column:subject_code"`
	SubjectName  string `json:"subject_name" gorm:"column:subject_name"`
	ClassName    string `json:"class_name" gorm:"column:class_name"`
	DayOfWeek    int    `json:"day_of_week" gorm:"column:day_of_week"`
	PeriodNumber int    `json:"period_number" gorm:"column:period_number"`
	StartTime    string `json:"start_time" gorm:"column:start_time"`
	EndTime      string `json:"end_time" gorm:"column:end_time"`
	AcademicYear string `json:"academic_year" gorm:"column:academic_year"`
	Semester     string `json:"semester" gorm:"column:semester"`
}

type TeachingScheduleSummary struct {
	SubjectCode       string   `json:"subject_code"`
	SubjectName       string   `json:"subject_name"`
	GradeLevel        string   `json:"grade_level"`
	ClassNames        []string `json:"class_names"`
	WeeklyJP          int      `json:"weekly_jp"`
	TotalLoadJP       int      `json:"total_load_jp,omitempty"`
	SessionsPerWeek   int      `json:"sessions_per_week"`
	JPSource          string   `json:"jp_source,omitempty"`
	AssignmentSource  string   `json:"assignment_source,omitempty"`
	AlokasiWaktuLabel string   `json:"alokasi_waktu_label"`
	ScheduleSlots     []string `json:"schedule_slots,omitempty"`
}

type TeachingAssignmentInput struct {
	CourseCode  string
	CourseName  string
	ClassCode   string
	GradeLevel  string
	TeacherID   string
	DosenID     string
	TeacherName string
}

type CalendarEventBrief struct {
	Title     string `json:"title"`
	Category  string `json:"category"`
	StartDate string `json:"start_date"`
	EndDate   string `json:"end_date"`
}

type CalendarSummary struct {
	EffectiveWeeksEstimate int                  `json:"effective_weeks_estimate"`
	TotalWeeks             int                  `json:"total_weeks,omitempty"`
	NonEffectiveWeeks      int                  `json:"non_effective_weeks,omitempty"`
	Verified               bool                 `json:"verified,omitempty"`
	Source                 string               `json:"source,omitempty"`
	ImportantEvents        []CalendarEventBrief `json:"important_events"`
}

type MasterSubjectBrief struct {
	ID         string         `json:"id,omitempty"`
	Code       string         `json:"code"`
	Name       string         `json:"name"`
	DefaultJP  int            `json:"default_jp,omitempty"`
	JPPerGrade map[string]int `json:"jp_per_grade,omitempty"`
}

type MasterClassBrief struct {
	Code       string `json:"code"`
	Name       string `json:"name"`
	GradeLevel string `json:"grade_level"`
	Homeroom   string `json:"homeroom,omitempty"`
}

type TeachingContextResponse struct {
	SchoolName      string                    `json:"school_name"`
	SchoolAddress   string                    `json:"school_address,omitempty"`
	PrincipalName   string                    `json:"principal_name,omitempty"`
	PrincipalNIP    string                    `json:"principal_nip,omitempty"`
	TeacherID       string                    `json:"teacher_id"`
	TeacherName     string                    `json:"teacher_name"`
	TeacherNIP      string                    `json:"teacher_nip,omitempty"`
	AcademicYear    string                    `json:"academic_year"`
	Semester        string                    `json:"semester"`
	PeriodStartDate string                    `json:"period_start_date,omitempty"`
	PeriodEndDate   string                    `json:"period_end_date,omitempty"`
	KKM             int                       `json:"kkm,omitempty"`
	MinutesPerJP    int                       `json:"minutes_per_jp"`
	MyTeaching      []TeachingScheduleSummary `json:"my_teaching"`
	AllSubjects     []MasterSubjectBrief      `json:"all_subjects"`
	AllClasses      []MasterClassBrief        `json:"all_classes"`
	Calendar        CalendarSummary           `json:"calendar"`
	MasterDefaults  map[string]string         `json:"master_defaults"`
}

type ConsultativeOption struct {
	ID       string `json:"id"`
	Label    string `json:"label"`
	Category string `json:"category,omitempty"`
	Reason   string `json:"reason"`
}

type AISessionMessage struct {
	ID         string               `json:"id"`
	Role       string               `json:"role"` // "user" | "assistant"
	Content    string               `json:"content"`
	Options    []ConsultativeOption `json:"options,omitempty"`
	Questions  []string             `json:"questions,omitempty"`
	ActionType string               `json:"action_type,omitempty"`
	CreatedAt  time.Time            `json:"created_at"`
}

type AISession struct {
	ID              string          `json:"id" gorm:"column:id;primaryKey"`
	GuruID          string          `json:"guru_id" gorm:"column:guru_id"`
	GuruName        string          `json:"guru_name" gorm:"column:guru_name"`
	DocumentID      *string         `json:"document_id,omitempty" gorm:"column:document_id"`
	TemplateID      *string         `json:"template_id,omitempty" gorm:"column:template_id"`
	DocType         string          `json:"doc_type" gorm:"column:doc_type"`
	AcademicYear    string          `json:"academic_year" gorm:"column:academic_year"`
	Semester        string          `json:"semester" gorm:"column:semester"`
	SubjectCode     string          `json:"subject_code" gorm:"column:subject_code"`
	SubjectName     string          `json:"subject_name" gorm:"column:subject_name"`
	GradeLevel      string          `json:"grade_level" gorm:"column:grade_level"`
	ClassTargets    string          `json:"class_targets" gorm:"column:class_targets"`
	Topic           string          `json:"topic" gorm:"column:topic"`
	Stage           string          `json:"stage" gorm:"column:stage"`
	MessagesJSON    json.RawMessage `json:"messages_json" gorm:"column:messages_json;type:jsonb;default:'[]'"`
	DecisionsJSON   json.RawMessage `json:"decisions_json" gorm:"column:decisions_json;type:jsonb;default:'{}'"`
	DraftValuesJSON json.RawMessage `json:"draft_values_json" gorm:"column:draft_values_json;type:jsonb;default:'{}'"`
	CreatedAt       time.Time       `json:"created_at" gorm:"column:created_at"`
	UpdatedAt       time.Time       `json:"updated_at" gorm:"column:updated_at"`
}

func (AISession) TableName() string { return "kurikulum.ai_sessions" }

type CreateSessionRequest struct {
	DocumentID   *string `json:"document_id,omitempty"`
	TemplateID   *string `json:"template_id,omitempty"`
	DocType      string  `json:"doc_type"`
	AcademicYear string  `json:"academic_year"`
	Semester     string  `json:"semester"`
	SubjectCode  string  `json:"subject_code"`
	SubjectName  string  `json:"subject_name"`
	GradeLevel   string  `json:"grade_level"`
	ClassTargets string  `json:"class_targets"`
	Topic        string  `json:"topic"`
	InitialNote  string  `json:"initial_note"`
}

type SessionMessageRequest struct {
	Message             string `json:"message"`
	SelectedOptionID    string `json:"selected_option_id,omitempty"`
	SelectedOptionLabel string `json:"selected_option_label,omitempty"`
}

type SessionMessageResponse struct {
	Session          *AISession        `json:"session"`
	AssistantMessage AISessionMessage  `json:"assistant_message"`
	Decisions        map[string]string `json:"decisions,omitempty"`
	ReadyToFill      bool              `json:"ready_to_fill"`
	Provider         string            `json:"provider"`
	Model            string            `json:"model"`
	TokensUsed       int               `json:"tokens_used"`
	InputTokens      int               `json:"input_tokens,omitempty"`
	OutputTokens     int               `json:"output_tokens,omitempty"`
	PointsUsed       int               `json:"points_used"`
	FromAI           bool              `json:"from_ai"`
	Notice           string            `json:"notice,omitempty"`
	Quota            *AIQuotaInfo      `json:"quota,omitempty"`
}

type FillTemplateRequest struct {
	TemplateID       *string `json:"template_id,omitempty"`
	ExtraInstruction string  `json:"extra_instruction,omitempty"`
	ApplyToDocument  bool    `json:"apply_to_document"`
}

type FillTemplateResponse struct {
	Session      *AISession             `json:"session"`
	Values       map[string]interface{} `json:"values"`
	FilledKeys   []string               `json:"filled_keys"`
	Provider     string                 `json:"provider"`
	Model        string                 `json:"model"`
	TokensUsed   int                    `json:"tokens_used"`
	InputTokens  int                    `json:"input_tokens,omitempty"`
	OutputTokens int                    `json:"output_tokens,omitempty"`
	PointsUsed   int                    `json:"points_used"`
	FromAI       bool                   `json:"from_ai"`
	Notice       string                 `json:"notice,omitempty"`
	Quota        *AIQuotaInfo           `json:"quota,omitempty"`
}

type ReviseFieldRequest struct {
	FieldKey        string                 `json:"field_key"`
	Instruction     string                 `json:"instruction"`
	CurrentValues   map[string]interface{} `json:"current_values,omitempty"`
	ApplyToDocument bool                   `json:"apply_to_document"`
}

type ReviseFieldResponse struct {
	Session      *AISession   `json:"session"`
	FieldKey     string       `json:"field_key"`
	NewValue     interface{}  `json:"new_value"`
	Explanation  string       `json:"explanation,omitempty"`
	Provider     string       `json:"provider"`
	Model        string       `json:"model"`
	TokensUsed   int          `json:"tokens_used"`
	InputTokens  int          `json:"input_tokens,omitempty"`
	OutputTokens int          `json:"output_tokens,omitempty"`
	PointsUsed   int          `json:"points_used"`
	FromAI       bool         `json:"from_ai"`
	Notice       string       `json:"notice,omitempty"`
	Quota        *AIQuotaInfo `json:"quota,omitempty"`
}

type ConsistencyIssue struct {
	FieldKey   string `json:"field_key"`
	FieldLabel string `json:"field_label"`
	Severity   string `json:"severity"` // "tinggi" | "sedang" | "saran"
	Message    string `json:"message"`
	Suggestion string `json:"suggestion"`
}

type ConsistencyReport struct {
	Score   int                `json:"score"`
	Summary string             `json:"summary"`
	Issues  []ConsistencyIssue `json:"issues"`
}

type CheckConsistencyRequest struct {
	Values map[string]interface{} `json:"values,omitempty"`
}

type CheckConsistencyResponse struct {
	Report       ConsistencyReport `json:"report"`
	Provider     string            `json:"provider"`
	Model        string            `json:"model"`
	TokensUsed   int               `json:"tokens_used"`
	InputTokens  int               `json:"input_tokens,omitempty"`
	OutputTokens int               `json:"output_tokens,omitempty"`
	PointsUsed   int               `json:"points_used"`
	FromAI       bool              `json:"from_ai"`
	Notice       string            `json:"notice,omitempty"`
	Quota        *AIQuotaInfo      `json:"quota,omitempty"`
}

type BrainstormInput struct {
	Session         AISession
	Schema          *TemplateSchema
	TeachingContext *TeachingContextResponse
	History         []AISessionMessage
	Decisions       map[string]string
	UserMessage     string
	SelectedOption  string
}

type BrainstormOutput struct {
	Reply              string               `json:"reply"`
	Stage              string               `json:"stage"`
	ClarifyingQuestions []string            `json:"clarifying_questions"`
	Options            []ConsultativeOption `json:"options"`
	SummaryDecisions   map[string]string    `json:"summary_decisions"`
	ReadyToFill        bool                 `json:"ready_to_fill"`
}

type FillTemplateInput struct {
	Session          AISession
	Schema           *TemplateSchema
	TeachingContext  *TeachingContextResponse
	History          []AISessionMessage
	Decisions        map[string]string
	ExistingValues   map[string]interface{}
	MasterDefaults   map[string]string
	ExtraInstruction string
}

type FillTemplateOutput struct {
	Values map[string]interface{} `json:"values"`
}

type ReviseFieldInput struct {
	Session         AISession
	Field           TemplateField
	CurrentValue    interface{}
	Instruction     string
	TeachingContext *TeachingContextResponse
	Decisions       map[string]string
}

type ReviseFieldOutput struct {
	Value       interface{} `json:"value"`
	Explanation string      `json:"explanation"`
}

type ConsistencyInput struct {
	Session         AISession
	Schema          *TemplateSchema
	TeachingContext *TeachingContextResponse
	Values          map[string]interface{}
}

// ExtractGradeFromClassCode menormalkan kode rombel/tingkat menjadi "7", "8", atau "9".
func ExtractGradeFromClassCode(classCode string) string {
	up := strings.ToUpper(strings.TrimSpace(classCode))
	up = strings.TrimSpace(strings.TrimPrefix(up, "KELAS"))
	switch {
	case strings.HasPrefix(up, "IX") || strings.HasPrefix(up, "9"):
		return "9"
	case strings.HasPrefix(up, "VIII") || strings.HasPrefix(up, "8"):
		return "8"
	case strings.HasPrefix(up, "VII") || strings.HasPrefix(up, "7"):
		return "7"
	default:
		return "7"
	}
}

func inferGradeLevelFromClassName(className string) string {
	return ExtractGradeFromClassCode(className)
}

func resolveSubjectJP(courses []MasterSubjectBrief, code, name, grade string) (int, string, string) {
	cUp := strings.ToUpper(strings.TrimSpace(code))
	nLow := strings.ToLower(strings.TrimSpace(name))
	for _, c := range courses {
		match := (cUp != "" && strings.EqualFold(strings.TrimSpace(c.Code), cUp)) ||
			(nLow != "" && strings.EqualFold(strings.TrimSpace(c.Name), nLow))
		if !match {
			continue
		}
		if g := ExtractGradeFromClassCode(grade); g != "" && len(c.JPPerGrade) > 0 {
			if v := c.JPPerGrade[g]; v > 0 {
				return v, "master_mapel_tingkat", c.Name
			}
		}
		if c.DefaultJP > 0 {
			return c.DefaultJP, "master_mapel", c.Name
		}
		return 0, "", c.Name
	}
	return 0, "", ""
}

// BuildTeachingSummariesFromAssignments mengelompokkan rombel guru dari Daftar Penugasan Guru Pengampu.
// JP perangkat ajar diambil per 1 rombel dari MasterSubjectBrief (JP per tingkat bila ada, selain itu DefaultJP/SKS)
// dan TIDAK dibagi jumlah guru maupun dikalikan jumlah rombel.
func BuildTeachingSummariesFromAssignments(
	assignments []TeachingAssignmentInput,
	courses []MasterSubjectBrief,
	minutesPerJP int,
) []TeachingScheduleSummary {
	if minutesPerJP <= 0 {
		minutesPerJP = 40
	}
	type groupAgg struct {
		subjectCode string
		subjectName string
		gradeLevel  string
		classSet    map[string]bool
	}
	groups := make(map[string]*groupAgg)
	for _, a := range assignments {
		code := strings.ToUpper(strings.TrimSpace(a.CourseCode))
		name := strings.TrimSpace(a.CourseName)
		if code == "" && name == "" {
			continue
		}
		if code == "" {
			code = NormalizeCode(name)
		}
		grade := strings.TrimSpace(a.GradeLevel)
		if grade == "" {
			grade = ExtractGradeFromClassCode(a.ClassCode)
		} else {
			grade = ExtractGradeFromClassCode(grade)
		}
		key := code + "|" + grade
		g, ok := groups[key]
		if !ok {
			g = &groupAgg{
				subjectCode: code,
				subjectName: name,
				gradeLevel:  grade,
				classSet:    make(map[string]bool),
			}
			groups[key] = g
		}
		if g.subjectName == "" && name != "" {
			g.subjectName = name
		}
		cls := strings.TrimSpace(a.ClassCode)
		if cls != "" {
			g.classSet[cls] = true
		}
	}

	out := make([]TeachingScheduleSummary, 0, len(groups))
	for _, g := range groups {
		classes := make([]string, 0, len(g.classSet))
		for cls := range g.classSet {
			classes = append(classes, cls)
		}
		sort.Strings(classes)

		jp, jpSource, masterName := resolveSubjectJP(courses, g.subjectCode, g.subjectName, g.gradeLevel)
		if g.subjectName == "" && masterName != "" {
			g.subjectName = masterName
		}
		label := ""
		if jp > 0 {
			label = fmt.Sprintf("%d JP / minggu (%d menit/JP)", jp, minutesPerJP)
		}
		totalLoad := 0
		if jp > 0 && len(classes) > 0 {
			totalLoad = jp * len(classes)
		}
		out = append(out, TeachingScheduleSummary{
			SubjectCode:       g.subjectCode,
			SubjectName:       g.subjectName,
			GradeLevel:        g.gradeLevel,
			ClassNames:        classes,
			WeeklyJP:          jp,
			TotalLoadJP:       totalLoad,
			JPSource:          jpSource,
			AssignmentSource:  "penugasan_pengampu",
			AlokasiWaktuLabel: label,
		})
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].GradeLevel != out[j].GradeLevel {
			return out[i].GradeLevel < out[j].GradeLevel
		}
		return out[i].SubjectCode < out[j].SubjectCode
	})
	return out
}

func indonesianDayName(day int) string {
	switch day {
	case 1:
		return "Senin"
	case 2:
		return "Selasa"
	case 3:
		return "Rabu"
	case 4:
		return "Kamis"
	case 5:
		return "Jumat"
	case 6:
		return "Sabtu"
	default:
		return "Hari " + fmt.Sprintf("%d", day)
	}
}

// BuildTeachingScheduleSummaries mengelompokkan baris jadwal mengajar guru menjadi ringkasan per mapel & tingkat.
func BuildTeachingScheduleSummaries(rows []TeacherScheduleRow) []TeachingScheduleSummary {
	type groupAgg struct {
		subjectCode string
		subjectName string
		gradeLevel  string
		classJP     map[string]int
		classDays   map[string]map[int]bool
		slots       map[string]bool
	}
	groups := make(map[string]*groupAgg)
	for _, r := range rows {
		code := strings.ToUpper(strings.TrimSpace(r.SubjectCode))
		name := strings.TrimSpace(r.SubjectName)
		if code == "" && name == "" {
			continue
		}
		if code == "" {
			code = NormalizeCode(name)
		}
		grade := inferGradeLevelFromClassName(r.ClassName)
		key := code + "|" + grade
		g, ok := groups[key]
		if !ok {
			g = &groupAgg{
				subjectCode: code,
				subjectName: name,
				gradeLevel:  grade,
				classJP:     make(map[string]int),
				classDays:   make(map[string]map[int]bool),
				slots:       make(map[string]bool),
			}
			groups[key] = g
		}
		if g.subjectName == "" && name != "" {
			g.subjectName = name
		}
		cls := strings.TrimSpace(r.ClassName)
		if cls != "" {
			g.classJP[cls]++
			if g.classDays[cls] == nil {
				g.classDays[cls] = make(map[int]bool)
			}
			if r.DayOfWeek > 0 {
				g.classDays[cls][r.DayOfWeek] = true
			}
			slot := fmt.Sprintf("%s: %s Jam %d", cls, indonesianDayName(r.DayOfWeek), r.PeriodNumber)
			if strings.TrimSpace(r.StartTime) != "" && strings.TrimSpace(r.EndTime) != "" {
				slot += fmt.Sprintf(" (%s-%s)", r.StartTime, r.EndTime)
			}
			g.slots[slot] = true
		}
	}

	out := make([]TeachingScheduleSummary, 0, len(groups))
	for _, g := range groups {
		classes := make([]string, 0, len(g.classJP))
		maxJP := 0
		maxDays := 0
		for cls, cnt := range g.classJP {
			classes = append(classes, cls)
			if cnt > maxJP {
				maxJP = cnt
			}
			if d := len(g.classDays[cls]); d > maxDays {
				maxDays = d
			}
		}
		sort.Strings(classes)
		if maxJP <= 0 {
			maxJP = 2
		}
		if maxDays <= 0 {
			maxDays = 1
		}
		slots := make([]string, 0, len(g.slots))
		for s := range g.slots {
			slots = append(slots, s)
		}
		sort.Strings(slots)
		out = append(out, TeachingScheduleSummary{
			SubjectCode:       g.subjectCode,
			SubjectName:       g.subjectName,
			GradeLevel:        g.gradeLevel,
			ClassNames:        classes,
			WeeklyJP:          maxJP,
			SessionsPerWeek:   maxDays,
			AlokasiWaktuLabel: fmt.Sprintf("%d JP / pekan (%d x 40 menit)", maxJP, maxJP),
			ScheduleSlots:     slots,
		})
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].GradeLevel != out[j].GradeLevel {
			return out[i].GradeLevel < out[j].GradeLevel
		}
		return out[i].SubjectCode < out[j].SubjectCode
	})
	return out
}

// suppress unused context import warning when interface lives in entity.go
var _ context.Context
