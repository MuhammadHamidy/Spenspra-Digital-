package domain

import (
	"database/sql/driver"
	"encoding/json"
	"fmt"
	"sort"
	"strings"
	"time"
)

const (
	TargetScopeAllTeachers = "ALL_TEACHERS"
	TargetScopeSelected    = "SELECTED"

	ReminderChannelInApp = "IN_APP"
	ReminderChannelBoth  = "IN_APP_WA"

	WAStatusSent    = "SENT"
	WAStatusFailed  = "FAILED"
	WAStatusSkipped = "SKIPPED"

	CellSubmittedOnTime = "SUBMITTED_ON_TIME"
	CellSubmittedLate   = "SUBMITTED_LATE"
	CellDraftOnly       = "DRAFT_ONLY"
	CellOverdue         = "OVERDUE"
	CellPending         = "PENDING"
)

// AllDocTypes lists canonical curriculum document types supported in monitoring.
var AllDocTypes = []string{
	DocTypeCover,
	DocTypeBedahCP,
	DocTypeAnalisisKompetensi,
	DocTypeAnalisisSKL,
	DocTypeJurnalMengajar,
	DocTypeKKTP,
	DocTypePemetaanPenilaian,
	DocTypeIPK,
	DocTypeRPE,
	DocTypePromes,
	DocTypeProta,
	DocTypeATP,
	DocTypeRPP,
	DocTypeModulAjar,
	DocTypeCP,
	DocTypeTP,
}

// StringSlice stores a slice of strings as a JSONB array in PostgreSQL.
type StringSlice []string

func (s StringSlice) Value() (driver.Value, error) {
	if s == nil {
		return "[]", nil
	}
	b, err := json.Marshal([]string(s))
	if err != nil {
		return nil, err
	}
	return string(b), nil
}

func (s *StringSlice) Scan(src interface{}) error {
	if src == nil {
		*s = []string{}
		return nil
	}
	var data []byte
	switch v := src.(type) {
	case []byte:
		data = v
	case string:
		data = []byte(v)
	default:
		return fmt.Errorf("unsupported type for StringSlice: %T", src)
	}
	if len(data) == 0 {
		*s = []string{}
		return nil
	}
	var out []string
	if err := json.Unmarshal(data, &out); err != nil {
		return err
	}
	*s = out
	return nil
}

func (StringSlice) GormDataType() string {
	return "jsonb"
}

type DocumentAssignment struct {
	ID               string      `gorm:"column:id;type:varchar(64);primaryKey" json:"id"`
	Title            string      `gorm:"column:title;type:varchar(255);not null" json:"title"`
	Description      string      `gorm:"column:description;type:text;not null;default:''" json:"description"`
	AcademicYear     string      `gorm:"column:academic_year;type:varchar(32);not null;default:''" json:"academic_year"`
	Semester         string      `gorm:"column:semester;type:varchar(16);not null;default:'1'" json:"semester"`
	RequiredDocTypes StringSlice `gorm:"column:required_doc_types;type:jsonb;not null;default:'[]'" json:"required_doc_types"`
	TargetScope      string      `gorm:"column:target_scope;type:varchar(32);not null;default:'ALL_TEACHERS'" json:"target_scope"`
	TargetTeacherIDs StringSlice `gorm:"column:target_teacher_ids;type:jsonb;not null;default:'[]'" json:"target_teacher_ids"`
	SubjectCode      string      `gorm:"column:subject_code;type:varchar(64);not null;default:''" json:"subject_code"`
	GradeLevel       string      `gorm:"column:grade_level;type:varchar(16);not null;default:''" json:"grade_level"`
	DueDate          time.Time   `gorm:"column:due_date;not null" json:"due_date"`
	RequirePublished bool        `gorm:"column:require_published;not null;default:false" json:"require_published"`
	IsActive         bool        `gorm:"column:is_active;not null;default:true" json:"is_active"`
	CreatedBySsoID   string      `gorm:"column:created_by_sso_id;type:varchar(128);not null;default:''" json:"created_by_sso_id"`
	CreatedByName    string      `gorm:"column:created_by_name;type:varchar(255);not null;default:''" json:"created_by_name"`
	CreatedAt        time.Time   `gorm:"column:created_at;autoCreateTime" json:"created_at"`
	UpdatedAt        time.Time   `gorm:"column:updated_at;autoUpdateTime" json:"updated_at"`
}

func (DocumentAssignment) TableName() string {
	return "kurikulum.document_assignments"
}

type AssignmentReminder struct {
	ID              string      `gorm:"column:id;type:varchar(64);primaryKey" json:"id"`
	AssignmentID    string      `gorm:"column:assignment_id;type:varchar(64);not null" json:"assignment_id"`
	TeacherSsoID    string      `gorm:"column:teacher_sso_id;type:varchar(128);not null;default:''" json:"teacher_sso_id"`
	TeacherName     string      `gorm:"column:teacher_name;type:varchar(255);not null;default:''" json:"teacher_name"`
	TeacherPhone    string      `gorm:"column:teacher_phone;type:varchar(64);not null;default:''" json:"teacher_phone"`
	MissingDocTypes StringSlice `gorm:"column:missing_doc_types;type:jsonb;not null;default:'[]'" json:"missing_doc_types"`
	Message         string      `gorm:"column:message;type:text;not null;default:''" json:"message"`
	Channel         string      `gorm:"column:channel;type:varchar(32);not null;default:'IN_APP'" json:"channel"`
	WAStatus        string      `gorm:"column:wa_status;type:varchar(32);not null;default:'SKIPPED'" json:"wa_status"`
	WAError         string      `gorm:"column:wa_error;type:text;not null;default:''" json:"wa_error"`
	SentBySsoID     string      `gorm:"column:sent_by_sso_id;type:varchar(128);not null;default:''" json:"sent_by_sso_id"`
	SentByName      string      `gorm:"column:sent_by_name;type:varchar(255);not null;default:''" json:"sent_by_name"`
	SentAt          time.Time   `gorm:"column:sent_at;autoCreateTime" json:"sent_at"`
	ReadAt          *time.Time  `gorm:"column:read_at" json:"read_at,omitempty"`
}

func (AssignmentReminder) TableName() string {
	return "kurikulum.assignment_reminders"
}

type SaveAssignmentRequest struct {
	Title            string   `json:"title"`
	Description      string   `json:"description"`
	AcademicYear     string   `json:"academic_year"`
	Semester         string   `json:"semester"`
	RequiredDocTypes []string `json:"required_doc_types"`
	TargetScope      string   `json:"target_scope"`
	TargetTeacherIDs []string `json:"target_teacher_ids"`
	SubjectCode      string   `json:"subject_code"`
	GradeLevel       string   `json:"grade_level"`
	DueDate          string   `json:"due_date"`
	RequirePublished bool     `json:"require_published"`
	IsActive         *bool    `json:"is_active"`
}

type SendReminderRequest struct {
	TeacherSsoIDs []string `json:"teacher_sso_ids"`
	Message       string   `json:"message"`
	SendWA        bool     `json:"send_wa"`
}

type UploadDocumentRequest struct {
	AcademicYear string `json:"academic_year"`
	Semester     string `json:"semester"`
	SubjectCode  string `json:"subject_code"`
	SubjectName  string `json:"subject_name"`
	GradeLevel   string `json:"grade_level"`
	ClassTargets string `json:"class_targets"`
	DocType      string `json:"doc_type"`
	Title        string `json:"title"`
	Notes        string `json:"notes"`
	Status       string `json:"status"`
}

type ChecklistFilter struct {
	AssignmentID   string
	AcademicYear   string
	Semester       string
	SubjectCode    string
	Search         string
	OnlyIncomplete bool
}

type TeacherIdentity struct {
	ID          string
	Username    string
	FullName    string
	Nip         string
	Phone       string
	CourseNames []string
}

type ChecklistCellDoc struct {
	ID               string    `json:"id"`
	Title            string    `json:"title"`
	DocType          string    `json:"doc_type"`
	Status           string    `json:"status"`
	SubjectName      string    `json:"subject_name"`
	GradeLevel       string    `json:"grade_level"`
	ExportedFilePath string    `json:"exported_file_path,omitempty"`
	IsUploaded       bool      `json:"is_uploaded"`
	UpdatedAt        time.Time `json:"updated_at"`
}

type ChecklistCell struct {
	DocType      string            `json:"doc_type"`
	Status       string            `json:"status"`
	MatchedCount int               `json:"matched_count"`
	LatestDoc    *ChecklistCellDoc `json:"latest_doc,omitempty"`
	UpdatedAt    *time.Time        `json:"updated_at,omitempty"`
}

type TeacherChecklistRow struct {
	TeacherSsoID      string                   `json:"teacher_sso_id"`
	TeacherName       string                   `json:"teacher_name"`
	Nip               string                   `json:"nip,omitempty"`
	Phone             string                   `json:"phone,omitempty"`
	CourseNames       []string                 `json:"course_names"`
	CompletedCount    int                      `json:"completed_count"`
	RequiredCount     int                      `json:"required_count"`
	ProgressPercent   float64                  `json:"progress_percent"`
	IsComplete        bool                     `json:"is_complete"`
	HasOverdue        bool                     `json:"has_overdue"`
	MissingDocTypes   []string                 `json:"missing_doc_types"`
	DraftOnlyDocTypes []string                 `json:"draft_only_doc_types"`
	Cells             map[string]ChecklistCell `json:"cells"`
	LastReminderAt    *time.Time               `json:"last_reminder_at,omitempty"`
	ReminderCount     int                      `json:"reminder_count"`
}

type DocTypeProgressStat struct {
	DocType        string  `json:"doc_type"`
	SubmittedCount int     `json:"submitted_count"`
	DraftCount     int     `json:"draft_count"`
	MissingCount   int     `json:"missing_count"`
	TargetCount    int     `json:"target_count"`
	Percent        float64 `json:"percent"`
}

type ChecklistSummary struct {
	TotalTeachers      int                   `json:"total_teachers"`
	CompleteTeachers   int                   `json:"complete_teachers"`
	IncompleteTeachers int                   `json:"incomplete_teachers"`
	OverdueTeachers    int                   `json:"overdue_teachers"`
	OverallPercent     float64               `json:"overall_percent"`
	DocTypeStats       []DocTypeProgressStat `json:"doc_type_stats"`
	RemindersSentCount int                   `json:"reminders_sent_count"`
}

type MonitoringChecklistResponse struct {
	Assignment  *DocumentAssignment   `json:"assignment"`
	Assignments []DocumentAssignment  `json:"assignments"`
	Summary     ChecklistSummary      `json:"summary"`
	Rows        []TeacherChecklistRow `json:"rows"`
	Teachers    []TeacherIdentity     `json:"teachers"`
	GeneratedAt time.Time             `json:"generated_at"`
}

type MyTaskAssignment struct {
	Assignment      DocumentAssignment       `json:"assignment"`
	CompletedCount  int                      `json:"completed_count"`
	RequiredCount   int                      `json:"required_count"`
	ProgressPercent float64                  `json:"progress_percent"`
	IsComplete      bool                     `json:"is_complete"`
	HasOverdue      bool                     `json:"has_overdue"`
	MissingDocTypes []string                 `json:"missing_doc_types"`
	Cells           map[string]ChecklistCell `json:"cells"`
}

type MyTasksResponse struct {
	Assignments []MyTaskAssignment   `json:"assignments"`
	Reminders   []AssignmentReminder `json:"reminders"`
	UnreadCount int                  `json:"unread_count"`
}

// NormalizeTeacherKey normalizes teacher names/identifiers for reliable fallback matching.
func NormalizeTeacherKey(s string) string {
	fields := strings.Fields(strings.ToLower(strings.TrimSpace(s)))
	return strings.Join(fields, " ")
}

func normalizeDocTypeSafe(raw string) string {
	norm, err := NormalizeDocType(raw)
	if err == nil {
		return norm
	}
	return strings.ToUpper(strings.TrimSpace(raw))
}

// NormalizeRequiredDocTypes deduplicates and validates a list of requested doc types.
func NormalizeRequiredDocTypes(raw []string) []string {
	seen := make(map[string]bool)
	out := make([]string, 0, len(raw))
	for _, dt := range raw {
		norm := normalizeDocTypeSafe(dt)
		if !seen[norm] {
			seen[norm] = true
			out = append(out, norm)
		}
	}
	return out
}

// DocMatchesTeacher checks if a TeachingDocument belongs to the target teacher.
// knownIDs maps lowercased teacher ID/username keys so non-matching IDs owned by another teacher never cross-match by name.
func DocMatchesTeacher(doc TeachingDocument, teacher TeacherIdentity, knownIDs map[string]bool) bool {
	docID := strings.ToLower(strings.TrimSpace(doc.TeacherSsoID))
	tID := strings.ToLower(strings.TrimSpace(teacher.ID))
	tUser := strings.ToLower(strings.TrimSpace(teacher.Username))

	if docID != "" {
		if (tID != "" && docID == tID) || (tUser != "" && docID == tUser) {
			return true
		}
		if knownIDs != nil && knownIDs[docID] {
			return false
		}
	}

	tName := NormalizeTeacherKey(teacher.FullName)
	docName := NormalizeTeacherKey(doc.TeacherName)
	return tName != "" && docName != "" && tName == docName
}

// EvaluateTeacherDocCell calculates submission status for a single (teacher, docType) cell.
func EvaluateTeacherDocCell(docs []TeachingDocument, docType string, assignment *DocumentAssignment, now time.Time) ChecklistCell {
	targetType := normalizeDocTypeSafe(docType)
	var qualifying []TeachingDocument
	var drafts []TeachingDocument

	for _, d := range docs {
		if normalizeDocTypeSafe(d.DocType) != targetType {
			continue
		}
		if assignment.SubjectCode != "" && !strings.EqualFold(strings.TrimSpace(d.SubjectCode), strings.TrimSpace(assignment.SubjectCode)) {
			continue
		}
		if assignment.GradeLevel != "" && !strings.EqualFold(strings.TrimSpace(d.GradeLevel), strings.TrimSpace(assignment.GradeLevel)) {
			continue
		}
		if assignment.RequirePublished && !strings.EqualFold(strings.TrimSpace(d.Status), StatusPublished) {
			drafts = append(drafts, d)
			continue
		}
		qualifying = append(qualifying, d)
	}

	toCellDoc := func(d TeachingDocument) *ChecklistCellDoc {
		t := d.UpdatedAt
		if t.IsZero() {
			t = d.CreatedAt
		}
		return &ChecklistCellDoc{
			ID:               d.ID,
			Title:            d.Title,
			DocType:          normalizeDocTypeSafe(d.DocType),
			Status:           d.Status,
			SubjectName:      d.SubjectName,
			GradeLevel:       d.GradeLevel,
			ExportedFilePath: d.ExportedFilePath,
			IsUploaded:       strings.HasPrefix(d.ExportedFilePath, "kurikulum/"),
			UpdatedAt:        t,
		}
	}

	if len(qualifying) > 0 {
		sort.Slice(qualifying, func(i, j int) bool {
			return qualifying[i].UpdatedAt.After(qualifying[j].UpdatedAt)
		})
		latest := qualifying[0]
		ts := latest.UpdatedAt
		if ts.IsZero() {
			ts = latest.CreatedAt
		}
		onTime := false
		for _, q := range qualifying {
			qt := q.CreatedAt
			if qt.IsZero() {
				qt = q.UpdatedAt
			}
			if assignment.DueDate.IsZero() || !qt.After(assignment.DueDate) {
				onTime = true
				break
			}
		}
		status := CellSubmittedLate
		if onTime {
			status = CellSubmittedOnTime
		}
		return ChecklistCell{
			DocType:      targetType,
			Status:       status,
			MatchedCount: len(qualifying),
			LatestDoc:    toCellDoc(latest),
			UpdatedAt:    &ts,
		}
	}

	if len(drafts) > 0 {
		sort.Slice(drafts, func(i, j int) bool {
			return drafts[i].UpdatedAt.After(drafts[j].UpdatedAt)
		})
		latest := drafts[0]
		ts := latest.UpdatedAt
		if ts.IsZero() {
			ts = latest.CreatedAt
		}
		return ChecklistCell{
			DocType:      targetType,
			Status:       CellDraftOnly,
			MatchedCount: len(drafts),
			LatestDoc:    toCellDoc(latest),
			UpdatedAt:    &ts,
		}
	}

	status := CellPending
	if !assignment.DueDate.IsZero() && now.After(assignment.DueDate) {
		status = CellOverdue
	}
	return ChecklistCell{
		DocType: targetType,
		Status:  status,
	}
}

// AssignmentTargetsTeacher reports whether an assignment applies to a given teacher.
func AssignmentTargetsTeacher(assignment *DocumentAssignment, teacher TeacherIdentity) bool {
	if assignment == nil {
		return false
	}
	if assignment.TargetScope != TargetScopeSelected || len(assignment.TargetTeacherIDs) == 0 {
		return true
	}
	tID := strings.TrimSpace(teacher.ID)
	tUser := strings.TrimSpace(teacher.Username)
	for _, target := range assignment.TargetTeacherIDs {
		trimmed := strings.TrimSpace(target)
		if trimmed == "" {
			continue
		}
		if (tID != "" && strings.EqualFold(trimmed, tID)) ||
			(tUser != "" && strings.EqualFold(trimmed, tUser)) ||
			strings.EqualFold(trimmed, teacher.FullName) {
			return true
		}
	}
	return false
}

// ComputeTeacherChecklist evaluates an assignment against target teachers, teaching documents, and reminder history.
func ComputeTeacherChecklist(
	assignment *DocumentAssignment,
	teachers []TeacherIdentity,
	docs []TeachingDocument,
	reminders []AssignmentReminder,
	now time.Time,
) (ChecklistSummary, []TeacherChecklistRow) {
	if assignment == nil {
		return ChecklistSummary{}, []TeacherChecklistRow{}
	}

	reqTypes := NormalizeRequiredDocTypes(assignment.RequiredDocTypes)
	if len(reqTypes) == 0 {
		reqTypes = []string{DocTypeRPP, DocTypeModulAjar, DocTypeRPE}
	}

	knownIDs := make(map[string]bool, len(teachers)*2)
	targetTeachers := make([]TeacherIdentity, 0, len(teachers))
	for _, t := range teachers {
		if id := strings.ToLower(strings.TrimSpace(t.ID)); id != "" {
			knownIDs[id] = true
		}
		if u := strings.ToLower(strings.TrimSpace(t.Username)); u != "" {
			knownIDs[u] = true
		}
		if AssignmentTargetsTeacher(assignment, t) {
			targetTeachers = append(targetTeachers, t)
		}
	}

	// Filter docs to matching academic period if assignment specifies one.
	periodDocs := make([]TeachingDocument, 0, len(docs))
	for _, d := range docs {
		if assignment.AcademicYear != "" && d.AcademicYear != "" && !strings.EqualFold(strings.TrimSpace(d.AcademicYear), strings.TrimSpace(assignment.AcademicYear)) {
			continue
		}
		if assignment.Semester != "" && d.Semester != "" && !strings.EqualFold(strings.TrimSpace(d.Semester), strings.TrimSpace(assignment.Semester)) {
			continue
		}
		periodDocs = append(periodDocs, d)
	}

	type remStats struct {
		count int
		last  *time.Time
	}
	remByTeacher := make(map[string]*remStats)
	for _, r := range reminders {
		keys := []string{
			strings.ToLower(strings.TrimSpace(r.TeacherSsoID)),
			NormalizeTeacherKey(r.TeacherName),
		}
		for _, k := range keys {
			if k == "" {
				continue
			}
			st, ok := remByTeacher[k]
			if !ok {
				st = &remStats{}
				remByTeacher[k] = st
			}
			st.count++
			t := r.SentAt
			if st.last == nil || t.After(*st.last) {
				st.last = &t
			}
		}
	}

	docStatMap := make(map[string]*DocTypeProgressStat, len(reqTypes))
	for _, dt := range reqTypes {
		docStatMap[dt] = &DocTypeProgressStat{
			DocType:     dt,
			TargetCount: len(targetTeachers),
		}
	}

	rows := make([]TeacherChecklistRow, 0, len(targetTeachers))
	totalCells := len(targetTeachers) * len(reqTypes)
	totalCompletedCells := 0
	completeTeachers := 0
	overdueTeachers := 0

	for _, teacher := range targetTeachers {
		var teacherDocs []TeachingDocument
		for _, d := range periodDocs {
			if DocMatchesTeacher(d, teacher, knownIDs) {
				teacherDocs = append(teacherDocs, d)
			}
		}

		cells := make(map[string]ChecklistCell, len(reqTypes))
		missing := make([]string, 0)
		draftOnly := make([]string, 0)
		completed := 0
		hasOverdue := false

		for _, dt := range reqTypes {
			cell := EvaluateTeacherDocCell(teacherDocs, dt, assignment, now)
			cells[dt] = cell
			stat := docStatMap[dt]
			switch cell.Status {
			case CellSubmittedOnTime, CellSubmittedLate:
				completed++
				totalCompletedCells++
				stat.SubmittedCount++
			case CellDraftOnly:
				draftOnly = append(draftOnly, dt)
				missing = append(missing, dt)
				stat.DraftCount++
				stat.MissingCount++
				if !assignment.DueDate.IsZero() && now.After(assignment.DueDate) {
					hasOverdue = true
				}
			case CellOverdue:
				missing = append(missing, dt)
				stat.MissingCount++
				hasOverdue = true
			default:
				missing = append(missing, dt)
				stat.MissingCount++
			}
		}

		pct := 0.0
		if len(reqTypes) > 0 {
			pct = float64(completed) * 100.0 / float64(len(reqTypes))
		}
		isComplete := completed == len(reqTypes)
		if isComplete {
			completeTeachers++
		}
		if hasOverdue {
			overdueTeachers++
		}

		var remCount int
		var lastRem *time.Time
		if st := remByTeacher[strings.ToLower(strings.TrimSpace(teacher.ID))]; st != nil {
			remCount = st.count
			lastRem = st.last
		} else if st := remByTeacher[strings.ToLower(strings.TrimSpace(teacher.Username))]; st != nil {
			remCount = st.count
			lastRem = st.last
		} else if st := remByTeacher[NormalizeTeacherKey(teacher.FullName)]; st != nil {
			remCount = st.count
			lastRem = st.last
		}

		rows = append(rows, TeacherChecklistRow{
			TeacherSsoID:      teacher.ID,
			TeacherName:       teacher.FullName,
			Nip:               teacher.Nip,
			Phone:             teacher.Phone,
			CourseNames:       teacher.CourseNames,
			CompletedCount:    completed,
			RequiredCount:     len(reqTypes),
			ProgressPercent:   pct,
			IsComplete:        isComplete,
			HasOverdue:        hasOverdue,
			MissingDocTypes:   missing,
			DraftOnlyDocTypes: draftOnly,
			Cells:             cells,
			LastReminderAt:    lastRem,
			ReminderCount:     remCount,
		})
	}

	sort.Slice(rows, func(i, j int) bool {
		if rows[i].HasOverdue != rows[j].HasOverdue {
			return rows[i].HasOverdue
		}
		if rows[i].ProgressPercent != rows[j].ProgressPercent {
			return rows[i].ProgressPercent < rows[j].ProgressPercent
		}
		return strings.ToLower(rows[i].TeacherName) < strings.ToLower(rows[j].TeacherName)
	})

	docStats := make([]DocTypeProgressStat, 0, len(reqTypes))
	for _, dt := range reqTypes {
		st := docStatMap[dt]
		if st.TargetCount > 0 {
			st.Percent = float64(st.SubmittedCount) * 100.0 / float64(st.TargetCount)
		}
		docStats = append(docStats, *st)
	}

	overallPct := 0.0
	if totalCells > 0 {
		overallPct = float64(totalCompletedCells) * 100.0 / float64(totalCells)
	}

	summary := ChecklistSummary{
		TotalTeachers:      len(targetTeachers),
		CompleteTeachers:   completeTeachers,
		IncompleteTeachers: len(targetTeachers) - completeTeachers,
		OverdueTeachers:    overdueTeachers,
		OverallPercent:     overallPct,
		DocTypeStats:       docStats,
		RemindersSentCount: len(reminders),
	}

	return summary, rows
}
