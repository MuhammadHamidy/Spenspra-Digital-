package domain

import (
	"sort"
	"strings"
	"time"
)

type TeacherFolderFilter struct {
	AcademicYear  string
	Semester      string
	Search        string
	Status        string // "" | "all" | "complete" | "incomplete"
	DocType       string
	ActorID       string
	ActorUsername string
	ActorName     string
	ActorRole     string
}

type TeacherFolderDocItem struct {
	ID               string    `json:"id"`
	Title            string    `json:"title"`
	DocType          string    `json:"doc_type"`
	Status           string    `json:"status"`
	SubjectCode      string    `json:"subject_code"`
	SubjectName      string    `json:"subject_name"`
	GradeLevel       string    `json:"grade_level"`
	ClassTargets     string    `json:"class_targets,omitempty"`
	ExportedFilePath string    `json:"exported_file_path,omitempty"`
	IsUploaded       bool      `json:"is_uploaded"`
	Version          int       `json:"version"`
	UpdatedAt        time.Time `json:"updated_at"`
}

type TeacherFolderSummary struct {
	TeacherSsoID      string                 `json:"teacher_sso_id"`
	TeacherName       string                 `json:"teacher_name"`
	Nip               string                 `json:"nip,omitempty"`
	Phone             string                 `json:"phone,omitempty"`
	CourseNames       []string               `json:"course_names"`
	TotalDocs         int                    `json:"total_docs"`
	PublishedDocs     int                    `json:"published_docs"`
	DraftDocs         int                    `json:"draft_docs"`
	UploadedDocs      int                    `json:"uploaded_docs"`
	CategoryCounts    map[string]int         `json:"category_counts"`
	RequiredDocTypes  []string               `json:"required_doc_types"`
	CompletedDocTypes []string               `json:"completed_doc_types"`
	MissingDocTypes   []string               `json:"missing_doc_types"`
	CompletedCount    int                    `json:"completed_count"`
	RequiredCount     int                    `json:"required_count"`
	ProgressPercent   float64                `json:"progress_percent"`
	IsComplete        bool                   `json:"is_complete"`
	LastUpdatedAt     *time.Time             `json:"last_updated_at,omitempty"`
	Documents         []TeacherFolderDocItem `json:"documents"`
}

type TeacherFoldersSummaryStats struct {
	TotalTeachers      int      `json:"total_teachers"`
	CompleteTeachers   int      `json:"complete_teachers"`
	IncompleteTeachers int      `json:"incomplete_teachers"`
	OverallPercent     float64  `json:"overall_percent"`
	TotalDocuments     int      `json:"total_documents"`
	RequiredDocTypes   []string `json:"required_doc_types"`
	RequirePublished   bool     `json:"require_published"`
	AssignmentID       string   `json:"assignment_id,omitempty"`
	AssignmentTitle    string   `json:"assignment_title,omitempty"`
}

type TeacherFoldersResponse struct {
	AcademicYear string                     `json:"academic_year"`
	Semester     string                     `json:"semester"`
	Summary      TeacherFoldersSummaryStats `json:"summary"`
	Folders      []TeacherFolderSummary     `json:"folders"`
	GeneratedAt  time.Time                  `json:"generated_at"`
}

func BuildTeacherFolders(
	teachers []TeacherIdentity,
	docs []TeachingDocument,
	requiredDocTypes []string,
	requirePublished bool,
	assignment *DocumentAssignment,
) (TeacherFoldersSummaryStats, []TeacherFolderSummary) {
	reqTypes := NormalizeRequiredDocTypes(requiredDocTypes)
	if len(reqTypes) == 0 {
		reqTypes = []string{DocTypeRPP, DocTypeModulAjar, DocTypeRPE}
	}

	knownIDs := make(map[string]bool, len(teachers)*2)
	folderTeachers := make([]TeacherIdentity, 0, len(teachers))
	for _, t := range teachers {
		if id := strings.ToLower(strings.TrimSpace(t.ID)); id != "" {
			knownIDs[id] = true
		}
		if un := strings.ToLower(strings.TrimSpace(t.Username)); un != "" {
			knownIDs[un] = true
		}
		folderTeachers = append(folderTeachers, t)
	}

	// Sertakan guru sintetis jika ada dokumen milik guru yang tidak ada pada daftar SSO saat ini.
	extraTeachers := make(map[string]TeacherIdentity)
	for _, doc := range docs {
		matched := false
		for _, t := range folderTeachers {
			if DocMatchesTeacher(doc, t, knownIDs) {
				matched = true
				break
			}
		}
		if matched {
			continue
		}
		idKey := strings.ToLower(strings.TrimSpace(doc.TeacherSsoID))
		nameKey := NormalizeTeacherKey(doc.TeacherName)
		key := idKey
		if key == "" {
			key = "name:" + nameKey
		}
		if key == "" || key == "name:" {
			continue
		}
		if _, exists := extraTeachers[key]; !exists {
			displayName := strings.TrimSpace(doc.TeacherName)
			if displayName == "" {
				displayName = strings.TrimSpace(doc.TeacherSsoID)
			}
			extraTeachers[key] = TeacherIdentity{
				ID:       strings.TrimSpace(doc.TeacherSsoID),
				FullName: displayName,
			}
			if idKey != "" {
				knownIDs[idKey] = true
			}
		}
	}
	for _, et := range extraTeachers {
		folderTeachers = append(folderTeachers, et)
	}

	folders := make([]TeacherFolderSummary, 0, len(folderTeachers))
	completeTeachers := 0
	totalDocsCount := 0
	sumPercent := 0.0

	for _, t := range folderTeachers {
		var teacherDocs []TeachingDocument
		for _, d := range docs {
			if DocMatchesTeacher(d, t, knownIDs) {
				teacherDocs = append(teacherDocs, d)
			}
		}

		sort.Slice(teacherDocs, func(i, j int) bool {
			ti := teacherDocs[i].UpdatedAt
			if ti.IsZero() {
				ti = teacherDocs[i].CreatedAt
			}
			tj := teacherDocs[j].UpdatedAt
			if tj.IsZero() {
				tj = teacherDocs[j].CreatedAt
			}
			return ti.After(tj)
		})

		catCounts := make(map[string]int)
		qualifyingCat := make(map[string]bool)
		publishedCnt := 0
		draftCnt := 0
		uploadedCnt := 0
		items := make([]TeacherFolderDocItem, 0, len(teacherDocs))
		courseSet := make(map[string]bool)
		for _, c := range t.CourseNames {
			if trimmed := strings.TrimSpace(c); trimmed != "" {
				courseSet[trimmed] = true
			}
		}

		var lastUpdated *time.Time
		for _, d := range teacherDocs {
			dt := normalizeDocTypeSafe(d.DocType)
			catCounts[dt]++
			isPub := strings.EqualFold(strings.TrimSpace(d.Status), StatusPublished)
			if isPub {
				publishedCnt++
			} else {
				draftCnt++
			}
			isUp := strings.HasPrefix(strings.TrimSpace(d.ExportedFilePath), "kurikulum/")
			if isUp {
				uploadedCnt++
			}
			if !requirePublished || isPub {
				qualifyingCat[dt] = true
			}
			if sName := strings.TrimSpace(d.SubjectName); sName != "" {
				courseSet[sName] = true
			}
			ts := d.UpdatedAt
			if ts.IsZero() {
				ts = d.CreatedAt
			}
			if !ts.IsZero() && (lastUpdated == nil || ts.After(*lastUpdated)) {
				cp := ts
				lastUpdated = &cp
			}
			ver := d.Version
			if ver <= 0 {
				ver = 1
			}
			items = append(items, TeacherFolderDocItem{
				ID:               d.ID,
				Title:            d.Title,
				DocType:          dt,
				Status:           d.Status,
				SubjectCode:      d.SubjectCode,
				SubjectName:      d.SubjectName,
				GradeLevel:       d.GradeLevel,
				ClassTargets:     d.ClassTargets,
				ExportedFilePath: d.ExportedFilePath,
				IsUploaded:       isUp,
				Version:          ver,
				UpdatedAt:        ts,
			})
		}

		completedCats := make([]string, 0, len(reqTypes))
		missingCats := make([]string, 0)
		for _, rdt := range reqTypes {
			if qualifyingCat[rdt] {
				completedCats = append(completedCats, rdt)
			} else {
				missingCats = append(missingCats, rdt)
			}
		}

		pct := 0.0
		if len(reqTypes) > 0 {
			pct = float64(len(completedCats)) * 100.0 / float64(len(reqTypes))
		}
		isComplete := len(reqTypes) > 0 && len(completedCats) == len(reqTypes)
		if isComplete {
			completeTeachers++
		}
		sumPercent += pct
		totalDocsCount += len(items)

		courseNames := make([]string, 0, len(courseSet))
		for c := range courseSet {
			courseNames = append(courseNames, c)
		}
		sort.Strings(courseNames)

		folders = append(folders, TeacherFolderSummary{
			TeacherSsoID:      t.ID,
			TeacherName:       t.FullName,
			Nip:               t.Nip,
			Phone:             t.Phone,
			CourseNames:       courseNames,
			TotalDocs:         len(items),
			PublishedDocs:     publishedCnt,
			DraftDocs:         draftCnt,
			UploadedDocs:      uploadedCnt,
			CategoryCounts:    catCounts,
			RequiredDocTypes:  reqTypes,
			CompletedDocTypes: completedCats,
			MissingDocTypes:   missingCats,
			CompletedCount:    len(completedCats),
			RequiredCount:     len(reqTypes),
			ProgressPercent:   pct,
			IsComplete:        isComplete,
			LastUpdatedAt:     lastUpdated,
			Documents:         items,
		})
	}

	sort.Slice(folders, func(i, j int) bool {
		return strings.ToLower(folders[i].TeacherName) < strings.ToLower(folders[j].TeacherName)
	})

	overallPct := 0.0
	if len(folders) > 0 {
		overallPct = sumPercent / float64(len(folders))
	}
	stats := TeacherFoldersSummaryStats{
		TotalTeachers:      len(folders),
		CompleteTeachers:   completeTeachers,
		IncompleteTeachers: len(folders) - completeTeachers,
		OverallPercent:     overallPct,
		TotalDocuments:     totalDocsCount,
		RequiredDocTypes:   reqTypes,
		RequirePublished:   requirePublished,
	}
	if assignment != nil {
		stats.AssignmentID = assignment.ID
		stats.AssignmentTitle = assignment.Title
	}
	return stats, folders
}
