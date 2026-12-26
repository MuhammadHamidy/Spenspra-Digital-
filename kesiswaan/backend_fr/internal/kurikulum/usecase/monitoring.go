package usecase

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
	"github.com/spenspra/kesiswaan-be/internal/ssoclient"
)

const maxKurikulumUploadBytes = 15 * 1024 * 1024

var allowedUploadExts = map[string]string{
	".pdf":  "application/pdf",
	".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
	".doc":  "application/msword",
	".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
	".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
	".txt":  "text/plain; charset=utf-8",
	".md":   "text/markdown; charset=utf-8",
}

var unsafeFilenameRe = regexp.MustCompile(`[^a-zA-Z0-9._-]+`)

func wibLocation() *time.Location {
	return time.FixedZone("WIB", 7*3600)
}

func resolveUploadRoot() string {
	if root := strings.TrimSpace(os.Getenv("UPLOAD_ROOT")); root != "" {
		return root
	}
	return "uploads"
}

func sanitizeUploadFilename(name string) string {
	base := filepath.Base(strings.TrimSpace(name))
	if base == "" || base == "." || base == "/" {
		base = "dokumen"
	}
	cleaned := unsafeFilenameRe.ReplaceAllString(base, "_")
	if len(cleaned) > 120 {
		ext := filepath.Ext(cleaned)
		cleaned = cleaned[:120-len(ext)] + ext
	}
	return cleaned
}

func parseAssignmentDueDate(raw string) (time.Time, error) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return time.Time{}, errors.New("tenggat waktu penugasan wajib diisi")
	}
	if t, err := time.Parse(time.RFC3339, trimmed); err == nil {
		return t.UTC(), nil
	}
	loc := wibLocation()
	for _, layout := range []string{"2006-01-02T15:04:05", "2006-01-02T15:04", "2006-01-02 15:04"} {
		if t, err := time.ParseInLocation(layout, trimmed, loc); err == nil {
			return t.UTC(), nil
		}
	}
	if t, err := time.ParseInLocation("2006-01-02", trimmed, loc); err == nil {
		eod := time.Date(t.Year(), t.Month(), t.Day(), 23, 59, 59, 0, loc)
		return eod.UTC(), nil
	}
	return time.Time{}, errors.New("format tanggal tenggat tidak valid; gunakan YYYY-MM-DD atau ISO8601")
}

func (u *useCase) loadTeacherIdentities(ctx context.Context) ([]domain.TeacherIdentity, error) {
	if u.ssoClient == nil {
		return []domain.TeacherIdentity{}, nil
	}
	rawTeachers, err := u.ssoClient.ListTeachers(ctx, ssoclient.AuthHeaderFromContext(ctx))
	if err != nil {
		return nil, err
	}
	out := make([]domain.TeacherIdentity, 0, len(rawTeachers))
	for _, t := range rawTeachers {
		if strings.TrimSpace(t.FullName) == "" {
			continue
		}
		if strings.EqualFold(strings.TrimSpace(t.PersonType), "KEPALA_SEKOLAH") {
			continue
		}
		out = append(out, domain.TeacherIdentity{
			ID:       strings.TrimSpace(t.ID),
			Username: strings.TrimSpace(t.NIP),
			FullName: strings.TrimSpace(t.FullName),
			Nip:      strings.TrimSpace(t.NIP),
			Phone:    strings.TrimSpace(t.Phone),
		})
	}
	return out, nil
}

func (u *useCase) UploadDocument(
	ctx context.Context,
	actorID, actorName string,
	req domain.UploadDocumentRequest,
	originalFilename string,
	payload []byte,
) (*domain.TeachingDocument, error) {
	if len(payload) == 0 {
		return nil, errors.New("file dokumen tidak boleh kosong")
	}
	if len(payload) > maxKurikulumUploadBytes {
		return nil, errors.New("ukuran file melebihi batas maksimal 15 MB")
	}

	docType, err := domain.NormalizeDocType(req.DocType)
	if err != nil {
		return nil, err
	}
	if strings.TrimSpace(req.Title) == "" {
		return nil, errors.New("judul dokumen wajib diisi")
	}
	subjCode := strings.ToUpper(strings.TrimSpace(req.SubjectCode))
	subjName := strings.TrimSpace(req.SubjectName)
	if subjCode == "" {
		subjCode = "UMUM"
	}
	if subjName == "" {
		if subjCode == "UMUM" {
			subjName = "Umum / Lintas Mapel"
		} else {
			subjName = subjCode
		}
	}

	safeName := sanitizeUploadFilename(originalFilename)
	ext := strings.ToLower(filepath.Ext(safeName))
	if _, ok := allowedUploadExts[ext]; !ok {
		return nil, errors.New("format file tidak didukung; gunakan PDF, DOCX, DOC, XLSX, PPTX, TXT, atau MD")
	}

	docID := newID("tdoc")
	storedName := fmt.Sprintf("%s_%s", docID, safeName)
	relPath := "kurikulum/" + storedName
	destDir := filepath.Join(resolveUploadRoot(), "kurikulum")
	if err := os.MkdirAll(destDir, 0o755); err != nil {
		return nil, fmt.Errorf("gagal menyiapkan direktori unggahan: %w", err)
	}
	destFile := filepath.Join(destDir, storedName)
	if err := os.WriteFile(destFile, payload, 0o644); err != nil {
		return nil, fmt.Errorf("gagal menyimpan file unggahan: %w", err)
	}

	status := domain.StatusPublished
	if strings.EqualFold(strings.TrimSpace(req.Status), domain.StatusDraft) {
		status = domain.StatusDraft
	}

	fileNote := fmt.Sprintf("File terunggah: %s (%d KB)", safeName, (len(payload)+1023)/1024)
	if notes := strings.TrimSpace(req.Notes); notes != "" {
		fileNote = notes + " · " + fileNote
	}
	content := domain.TeachingDocumentContent{
		Identitas: domain.DocumentIdentity{
			MateriPokok: strings.TrimSpace(req.Title),
		},
		CatatanGuru: fileNote,
	}
	rawContent, _ := json.Marshal(content)

	grade := strings.TrimSpace(req.GradeLevel)
	if grade == "" {
		grade = "7"
	}

	now := time.Now()
	doc := &domain.TeachingDocument{
		ID:                docID,
		AcademicYear:      normalizeYear(req.AcademicYear),
		Semester:          normalizeSemester(req.Semester),
		SubjectCode:       subjCode,
		SubjectName:       subjName,
		GradeLevel:        grade,
		ClassTargets:      strings.TrimSpace(req.ClassTargets),
		TeacherSsoID:      strings.TrimSpace(actorID),
		TeacherName:       strings.TrimSpace(actorName),
		DocType:           docType,
		Title:             strings.TrimSpace(req.Title),
		ContentJSON:       rawContent,
		Status:            status,
		IsSharedReference: true,
		AIGenerated:       false,
		AIProvider:        "DIRECT_UPLOAD",
		ExportedFilePath:  relPath,
		Version:           1,
		CreatedAt:         now,
		UpdatedAt:         now,
	}

	if err := u.repo.Create(ctx, doc); err != nil {
		_ = os.Remove(destFile)
		return nil, err
	}
	return doc, nil
}

func (u *useCase) DownloadUploadedDocument(ctx context.Context, docID string) (string, string, []byte, error) {
	doc, err := u.repo.GetByID(ctx, docID)
	if err != nil {
		return "", "", nil, err
	}
	if doc == nil {
		return "", "", nil, errors.New("dokumen perangkat ajar tidak ditemukan")
	}

	rel := strings.TrimSpace(doc.ExportedFilePath)
	if rel == "" {
		return "", "", nil, errors.New("dokumen ini belum memiliki file lampiran terunggah")
	}

	cleaned := filepath.Clean(filepath.FromSlash(strings.TrimPrefix(rel, "/")))
	if strings.HasPrefix(cleaned, "..") || filepath.IsAbs(cleaned) {
		return "", "", nil, errors.New("jalur file dokumen tidak valid")
	}

	root := resolveUploadRoot()
	candidates := []string{
		filepath.Join(root, cleaned),
		cleaned,
	}

	var raw []byte
	var readErr error
	for _, path := range candidates {
		if b, err := os.ReadFile(path); err == nil {
			raw = b
			readErr = nil
			break
		} else {
			readErr = err
		}
	}
	if readErr != nil {
		return "", "", nil, fmt.Errorf("file lampiran tidak ditemukan di server: %w", readErr)
	}

	fileName := filepath.Base(cleaned)
	ext := strings.ToLower(filepath.Ext(fileName))
	contentType, ok := allowedUploadExts[ext]
	if !ok {
		contentType = "application/octet-stream"
	}
	return fileName, contentType, raw, nil
}

func (u *useCase) ListAssignments(ctx context.Context, academicYear, semester string, activeOnly bool) ([]domain.DocumentAssignment, error) {
	ay := ""
	if strings.TrimSpace(academicYear) != "" {
		ay = normalizeYear(academicYear)
	}
	sem := ""
	if strings.TrimSpace(semester) != "" {
		sem = normalizeSemester(semester)
	}
	return u.repo.ListAssignments(ctx, ay, sem, activeOnly)
}

func (u *useCase) validateAndBuildAssignment(req domain.SaveAssignmentRequest) (title, ay, sem, scope string, reqTypes, targetIDs []string, due time.Time, isActive bool, err error) {
	title = strings.TrimSpace(req.Title)
	if title == "" {
		err = errors.New("judul penugasan wajib diisi")
		return
	}

	if len(req.RequiredDocTypes) == 0 {
		err = errors.New("pilih minimal satu jenis dokumen yang wajib dikumpulkan")
		return
	}
	reqTypes = make([]string, 0, len(req.RequiredDocTypes))
	seen := make(map[string]bool)
	for _, rawType := range req.RequiredDocTypes {
		norm, normErr := domain.NormalizeDocType(rawType)
		if normErr != nil {
			err = normErr
			return
		}
		if !seen[norm] {
			seen[norm] = true
			reqTypes = append(reqTypes, norm)
		}
	}

	due, err = parseAssignmentDueDate(req.DueDate)
	if err != nil {
		return
	}

	if strings.TrimSpace(req.AcademicYear) != "" {
		ay = normalizeYear(req.AcademicYear)
	}
	if strings.TrimSpace(req.Semester) != "" {
		sem = normalizeSemester(req.Semester)
	}

	scope = domain.TargetScopeAllTeachers
	if strings.EqualFold(strings.TrimSpace(req.TargetScope), domain.TargetScopeSelected) && len(req.TargetTeacherIDs) > 0 {
		scope = domain.TargetScopeSelected
		for _, tid := range req.TargetTeacherIDs {
			if tr := strings.TrimSpace(tid); tr != "" {
				targetIDs = append(targetIDs, tr)
			}
		}
	}

	isActive = true
	if req.IsActive != nil {
		isActive = *req.IsActive
	}
	return
}

func (u *useCase) CreateAssignment(ctx context.Context, actorID, actorName string, req domain.SaveAssignmentRequest) (*domain.DocumentAssignment, error) {
	title, ay, sem, scope, reqTypes, targetIDs, due, isActive, err := u.validateAndBuildAssignment(req)
	if err != nil {
		return nil, err
	}

	now := time.Now()
	a := &domain.DocumentAssignment{
		ID:               newID("kassign"),
		Title:            title,
		Description:      strings.TrimSpace(req.Description),
		AcademicYear:     ay,
		Semester:         sem,
		RequiredDocTypes: domain.StringSlice(reqTypes),
		TargetScope:      scope,
		TargetTeacherIDs: domain.StringSlice(targetIDs),
		SubjectCode:      strings.ToUpper(strings.TrimSpace(req.SubjectCode)),
		GradeLevel:       strings.TrimSpace(req.GradeLevel),
		DueDate:          due,
		RequirePublished: req.RequirePublished,
		IsActive:         isActive,
		CreatedBySsoID:   strings.TrimSpace(actorID),
		CreatedByName:    strings.TrimSpace(actorName),
		CreatedAt:        now,
		UpdatedAt:        now,
	}
	if err := u.repo.CreateAssignment(ctx, a); err != nil {
		return nil, err
	}
	return a, nil
}

func (u *useCase) UpdateAssignment(ctx context.Context, id string, req domain.SaveAssignmentRequest) (*domain.DocumentAssignment, error) {
	existing, err := u.repo.GetAssignmentByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if existing == nil {
		return nil, errors.New("penugasan perangkat ajar tidak ditemukan")
	}

	title, ay, sem, scope, reqTypes, targetIDs, due, isActive, err := u.validateAndBuildAssignment(req)
	if err != nil {
		return nil, err
	}

	existing.Title = title
	existing.Description = strings.TrimSpace(req.Description)
	existing.AcademicYear = ay
	existing.Semester = sem
	existing.RequiredDocTypes = domain.StringSlice(reqTypes)
	existing.TargetScope = scope
	existing.TargetTeacherIDs = domain.StringSlice(targetIDs)
	existing.SubjectCode = strings.ToUpper(strings.TrimSpace(req.SubjectCode))
	existing.GradeLevel = strings.TrimSpace(req.GradeLevel)
	existing.DueDate = due
	existing.RequirePublished = req.RequirePublished
	existing.IsActive = isActive
	existing.UpdatedAt = time.Now()

	if err := u.repo.UpdateAssignment(ctx, existing); err != nil {
		return nil, err
	}
	return existing, nil
}

func (u *useCase) DeleteAssignment(ctx context.Context, id string) error {
	return u.repo.DeleteAssignment(ctx, id)
}

func (u *useCase) GetMonitoringChecklist(ctx context.Context, filter domain.ChecklistFilter) (*domain.MonitoringChecklistResponse, error) {
	ay := ""
	if strings.TrimSpace(filter.AcademicYear) != "" {
		ay = normalizeYear(filter.AcademicYear)
	}
	sem := ""
	if strings.TrimSpace(filter.Semester) != "" {
		sem = normalizeSemester(filter.Semester)
	}

	assignments, err := u.repo.ListAssignments(ctx, ay, sem, false)
	if err != nil {
		return nil, err
	}

	teachers, err := u.loadTeacherIdentities(ctx)
	if err != nil {
		return nil, fmt.Errorf("gagal memuat daftar guru: %w", err)
	}

	var activeAssign *domain.DocumentAssignment
	if strings.TrimSpace(filter.AssignmentID) != "" {
		for i := range assignments {
			if assignments[i].ID == strings.TrimSpace(filter.AssignmentID) {
				activeAssign = &assignments[i]
				break
			}
		}
		if activeAssign == nil {
			a, err := u.repo.GetAssignmentByID(ctx, filter.AssignmentID)
			if err == nil && a != nil {
				activeAssign = a
			}
		}
	}
	if activeAssign == nil && len(assignments) > 0 {
		for i := range assignments {
			if assignments[i].IsActive {
				activeAssign = &assignments[i]
				break
			}
		}
		if activeAssign == nil {
			activeAssign = &assignments[0]
		}
	}

	if activeAssign == nil {
		return &domain.MonitoringChecklistResponse{
			Assignment:  nil,
			Assignments: assignments,
			Summary: domain.ChecklistSummary{
				TotalTeachers: len(teachers),
			},
			Rows:        []domain.TeacherChecklistRow{},
			Teachers:    teachers,
			GeneratedAt: time.Now(),
		}, nil
	}

	docs, err := u.repo.ListDocuments(ctx, domain.DocumentFilter{
		AcademicYear: activeAssign.AcademicYear,
		Semester:     activeAssign.Semester,
		SubjectCode:  filter.SubjectCode,
	})
	if err != nil {
		return nil, err
	}

	reminders, err := u.repo.ListRemindersByAssignment(ctx, activeAssign.ID)
	if err != nil {
		return nil, err
	}

	summary, rows := domain.ComputeTeacherChecklist(activeAssign, teachers, docs, reminders, time.Now())

	search := strings.ToLower(strings.TrimSpace(filter.Search))
	if search != "" || filter.OnlyIncomplete {
		filtered := make([]domain.TeacherChecklistRow, 0, len(rows))
		for _, r := range rows {
			if filter.OnlyIncomplete && r.IsComplete {
				continue
			}
			if search != "" {
				haystack := strings.ToLower(r.TeacherName + " " + r.Nip + " " + strings.Join(r.CourseNames, " "))
				if !strings.Contains(haystack, search) {
					continue
				}
			}
			filtered = append(filtered, r)
		}
		rows = filtered
	}

	return &domain.MonitoringChecklistResponse{
		Assignment:  activeAssign,
		Assignments: assignments,
		Summary:     summary,
		Rows:        rows,
		Teachers:    teachers,
		GeneratedAt: time.Now(),
	}, nil
}

func (u *useCase) SendReminders(ctx context.Context, assignmentID, actorID, actorName string, req domain.SendReminderRequest) ([]domain.AssignmentReminder, error) {
	assignment, err := u.repo.GetAssignmentByID(ctx, assignmentID)
	if err != nil {
		return nil, err
	}
	if assignment == nil {
		return nil, errors.New("penugasan tidak ditemukan")
	}

	teachers, err := u.loadTeacherIdentities(ctx)
	if err != nil {
		return nil, err
	}
	docs, err := u.repo.ListDocuments(ctx, domain.DocumentFilter{
		AcademicYear: assignment.AcademicYear,
		Semester:     assignment.Semester,
	})
	if err != nil {
		return nil, err
	}
	existingRems, _ := u.repo.ListRemindersByAssignment(ctx, assignment.ID)

	_, rows := domain.ComputeTeacherChecklist(assignment, teachers, docs, existingRems, time.Now())

	targetMap := make(map[string]bool)
	for _, tid := range req.TeacherSsoIDs {
		if k := strings.ToLower(strings.TrimSpace(tid)); k != "" {
			targetMap[k] = true
		}
	}

	var recipients []domain.TeacherChecklistRow
	for _, r := range rows {
		if len(targetMap) > 0 {
			if targetMap[strings.ToLower(r.TeacherSsoID)] || targetMap[domain.NormalizeTeacherKey(r.TeacherName)] {
				recipients = append(recipients, r)
			}
			continue
		}
		if !r.IsComplete {
			recipients = append(recipients, r)
		}
	}

	if len(recipients) == 0 {
		return []domain.AssignmentReminder{}, errors.New("tidak ada guru yang memenuhi kriteria pengingat")
	}

	dueStr := assignment.DueDate.In(wibLocation()).Format("02 Jan 2006")
	customMsg := strings.TrimSpace(req.Message)
	now := time.Now()
	sent := make([]domain.AssignmentReminder, 0, len(recipients))

	for _, r := range recipients {
		missingList := r.MissingDocTypes
		if len(missingList) == 0 {
			missingList = []string(assignment.RequiredDocTypes)
		}
		msg := customMsg
		if msg == "" {
			msg = fmt.Sprintf(
				"Yth. %s, mohon melengkapi perangkat ajar yang belum dikumpulkan (%s) pada penugasan \"%s\" sebelum tenggat %s. Silakan unggah melalui menu Kurikulum -> Perangkat Ajar.",
				r.TeacherName,
				strings.Join(missingList, ", "),
				assignment.Title,
				dueStr,
			)
		}

		channel := domain.ReminderChannelInApp
		waStatus := domain.WAStatusSkipped
		waErrStr := ""

		if req.SendWA {
			channel = domain.ReminderChannelBoth
			if u.waGateway == nil {
				waErrStr = "gateway WhatsApp tidak dikonfigurasi"
			} else if strings.TrimSpace(r.Phone) == "" {
				waErrStr = "nomor WhatsApp guru belum tersedia"
			} else {
				waText := fmt.Sprintf("[SMPN 1 Prambon - Pengingat Perangkat Ajar]\n%s\n\nKekurangan: %s\nPengingat oleh: %s",
					msg, strings.Join(missingList, ", "), actorName)
				if _, sendErr := u.waGateway.Send(ctx, r.Phone, waText); sendErr != nil {
					waStatus = domain.WAStatusFailed
					waErrStr = sendErr.Error()
				} else {
					waStatus = domain.WAStatusSent
				}
			}
		}

		rem := domain.AssignmentReminder{
			ID:              newID("krem"),
			AssignmentID:    assignment.ID,
			TeacherSsoID:    r.TeacherSsoID,
			TeacherName:     r.TeacherName,
			TeacherPhone:    r.Phone,
			MissingDocTypes: domain.StringSlice(missingList),
			Message:         msg,
			Channel:         channel,
			WAStatus:        waStatus,
			WAError:         waErrStr,
			SentBySsoID:     strings.TrimSpace(actorID),
			SentByName:      strings.TrimSpace(actorName),
			SentAt:          now,
		}
		if err := u.repo.CreateReminder(ctx, &rem); err != nil {
			return sent, err
		}
		sent = append(sent, rem)
	}

	return sent, nil
}

func (u *useCase) ListReminders(ctx context.Context, assignmentID string) ([]domain.AssignmentReminder, error) {
	return u.repo.ListRemindersByAssignment(ctx, assignmentID)
}

func (u *useCase) GetMyTasksAndReminders(ctx context.Context, actorID, actorUsername, actorName string) (*domain.MyTasksResponse, error) {
	assignments, err := u.repo.ListAssignments(ctx, "", "", true)
	if err != nil {
		return nil, err
	}

	reminders, err := u.repo.ListRemindersForTeacher(ctx, actorID, actorName, 25)
	if err != nil {
		return nil, err
	}
	unreadCount := 0
	for _, r := range reminders {
		if r.ReadAt == nil {
			unreadCount++
		}
	}

	// Load all docs without teacher filter first, then match reliably by ID, Username, or FullName.
	allDocs, err := u.repo.ListDocuments(ctx, domain.DocumentFilter{})
	if err != nil {
		return nil, err
	}

	self := domain.TeacherIdentity{
		ID:       strings.TrimSpace(actorID),
		Username: strings.TrimSpace(actorUsername),
		FullName: strings.TrimSpace(actorName),
	}

	// Build known IDs map from directory if available so fallback matching stays strict.
	teachers, _ := u.loadTeacherIdentities(ctx)
	knownIDs := make(map[string]bool, len(teachers)*2)
	for _, t := range teachers {
		if id := strings.ToLower(strings.TrimSpace(t.ID)); id != "" {
			knownIDs[id] = true
		}
		if un := strings.ToLower(strings.TrimSpace(t.Username)); un != "" {
			knownIDs[un] = true
		}
		if (self.ID != "" && strings.EqualFold(self.ID, t.ID)) ||
			(self.Username != "" && strings.EqualFold(self.Username, t.Username)) ||
			(self.FullName != "" && domain.NormalizeTeacherKey(self.FullName) == domain.NormalizeTeacherKey(t.FullName)) {
			if self.ID == "" {
				self.ID = t.ID
			}
			if self.Username == "" {
				self.Username = t.Username
			}
			if self.FullName == "" {
				self.FullName = t.FullName
			}
		}
	}

	var myDocs []domain.TeachingDocument
	for _, d := range allDocs {
		if domain.DocMatchesTeacher(d, self, knownIDs) {
			myDocs = append(myDocs, d)
		}
	}

	now := time.Now()
	tasks := make([]domain.MyTaskAssignment, 0, len(assignments))
	for i := range assignments {
		a := &assignments[i]
		if !domain.AssignmentTargetsTeacher(a, self) {
			continue
		}
		reqTypes := domain.NormalizeRequiredDocTypes(a.RequiredDocTypes)
		if len(reqTypes) == 0 {
			reqTypes = []string{domain.DocTypeRPP, domain.DocTypeModulAjar, domain.DocTypeRPE}
		}
		var periodDocs []domain.TeachingDocument
		for _, d := range myDocs {
			if a.AcademicYear != "" && d.AcademicYear != "" && !strings.EqualFold(a.AcademicYear, d.AcademicYear) {
				continue
			}
			if a.Semester != "" && d.Semester != "" && !strings.EqualFold(a.Semester, d.Semester) {
				continue
			}
			periodDocs = append(periodDocs, d)
		}

		cells := make(map[string]domain.ChecklistCell, len(reqTypes))
		missing := make([]string, 0)
		completed := 0
		hasOverdue := false
		for _, dt := range reqTypes {
			cell := domain.EvaluateTeacherDocCell(periodDocs, dt, a, now)
			cells[dt] = cell
			switch cell.Status {
			case domain.CellSubmittedOnTime, domain.CellSubmittedLate:
				completed++
			case domain.CellOverdue:
				missing = append(missing, dt)
				hasOverdue = true
			case domain.CellDraftOnly:
				missing = append(missing, dt)
				if !a.DueDate.IsZero() && now.After(a.DueDate) {
					hasOverdue = true
				}
			default:
				missing = append(missing, dt)
			}
		}

		pct := float64(completed) * 100.0 / float64(len(reqTypes))
		tasks = append(tasks, domain.MyTaskAssignment{
			Assignment:      *a,
			CompletedCount:  completed,
			RequiredCount:   len(reqTypes),
			ProgressPercent: pct,
			IsComplete:      completed == len(reqTypes),
			HasOverdue:      hasOverdue,
			MissingDocTypes: missing,
			Cells:           cells,
		})
	}

	return &domain.MyTasksResponse{
		Assignments: tasks,
		Reminders:   reminders,
		UnreadCount: unreadCount,
	}, nil
}

func (u *useCase) MarkReminderRead(ctx context.Context, reminderID, actorID, actorName string) error {
	return u.repo.MarkReminderRead(ctx, reminderID, actorID, actorName)
}

func canViewAllTeacherFolders(role string) bool {
	r := strings.ToUpper(strings.TrimSpace(role))
	switch r {
	case "ADMIN", "SUPER_ADMIN", "WAKA_KURIKULUM", "KEPALA_SEKOLAH", "PRINCIPAL", "WAKA_KESISWAAN", "KESISWAAN":
		return true
	default:
		return strings.Contains(r, "KEPALA")
	}
}

func matchesActorTeacher(t domain.TeacherIdentity, filter domain.TeacherFolderFilter) bool {
	aid := strings.TrimSpace(filter.ActorID)
	aun := strings.TrimSpace(filter.ActorUsername)
	if aid != "" && (strings.EqualFold(aid, strings.TrimSpace(t.ID)) || strings.EqualFold(aid, strings.TrimSpace(t.Username))) {
		return true
	}
	if aun != "" && (strings.EqualFold(aun, strings.TrimSpace(t.Username)) || strings.EqualFold(aun, strings.TrimSpace(t.ID)) || strings.EqualFold(aun, strings.TrimSpace(t.Nip))) {
		return true
	}
	aname := domain.NormalizeTeacherKey(filter.ActorName)
	return aname != "" && aname == domain.NormalizeTeacherKey(t.FullName)
}

func (u *useCase) ListTeacherFolders(ctx context.Context, filter domain.TeacherFolderFilter) (*domain.TeacherFoldersResponse, error) {
	ay := strings.TrimSpace(filter.AcademicYear)
	sem := strings.ToUpper(strings.TrimSpace(filter.Semester))
	if (ay == "" || sem == "") && u.ssoClient != nil {
		if period, pErr := u.ssoClient.GetAcademicPeriod(ctx); pErr == nil && period != nil {
			if ay == "" {
				ay = strings.TrimSpace(period.Year)
			}
			if sem == "" {
				sem = strings.ToUpper(strings.TrimSpace(period.Semester))
			}
		}
	}
	ay = normalizeYear(ay)
	sem = normalizeSemester(sem)

	teachers, tErr := u.loadTeacherIdentities(ctx)
	if tErr != nil {
		teachers = []domain.TeacherIdentity{}
	}

	canViewAll := canViewAllTeacherFolders(filter.ActorRole)
	docScope := "all"
	if !canViewAll {
		docScope = "mine"
		ownTeachers := make([]domain.TeacherIdentity, 0, 1)
		for _, t := range teachers {
			if matchesActorTeacher(t, filter) {
				ownTeachers = append(ownTeachers, t)
			}
		}
		if len(ownTeachers) == 0 {
			fallbackName := nonEmptyStr(strings.TrimSpace(filter.ActorName), strings.TrimSpace(filter.ActorUsername), "Guru")
			ownTeachers = append(ownTeachers, domain.TeacherIdentity{
				ID:       strings.TrimSpace(filter.ActorID),
				Username: strings.TrimSpace(filter.ActorUsername),
				FullName: fallbackName,
			})
		}
		teachers = ownTeachers
	}

	var activeAssign *domain.DocumentAssignment
	requiredTypes := []string{domain.DocTypeRPP, domain.DocTypeModulAjar, domain.DocTypeRPE}
	requirePublished := false
	if assignments, aErr := u.repo.ListAssignments(ctx, ay, sem, true); aErr == nil && len(assignments) > 0 {
		activeAssign = &assignments[0]
		if len(activeAssign.RequiredDocTypes) > 0 {
			requiredTypes = domain.NormalizeRequiredDocTypes(activeAssign.RequiredDocTypes)
		}
		requirePublished = activeAssign.RequirePublished
	}

	docs, err := u.repo.ListDocuments(ctx, domain.DocumentFilter{
		AcademicYear: ay,
		Semester:     sem,
		Scope:        docScope,
		TeacherID:    strings.TrimSpace(filter.ActorID),
		ActorRole:    strings.TrimSpace(filter.ActorRole),
	})
	if err != nil {
		return nil, err
	}

	summary, folders := domain.BuildTeacherFolders(teachers, docs, requiredTypes, requirePublished, activeAssign)

	search := strings.ToLower(strings.TrimSpace(filter.Search))
	statusFilter := strings.ToLower(strings.TrimSpace(filter.Status))
	docTypeFilter := strings.ToUpper(strings.TrimSpace(filter.DocType))
	if search != "" || (statusFilter != "" && statusFilter != "all") || docTypeFilter != "" {
		filtered := make([]domain.TeacherFolderSummary, 0, len(folders))
		for _, fld := range folders {
			if statusFilter == "complete" && !fld.IsComplete {
				continue
			}
			if statusFilter == "incomplete" && fld.IsComplete {
				continue
			}
			if docTypeFilter != "" && fld.CategoryCounts[docTypeFilter] == 0 {
				continue
			}
			if search != "" {
				parts := []string{fld.TeacherName, fld.Nip, strings.Join(fld.CourseNames, " ")}
				for _, doc := range fld.Documents {
					parts = append(parts, doc.Title, doc.SubjectName, doc.DocType)
				}
				if !strings.Contains(strings.ToLower(strings.Join(parts, " ")), search) {
					continue
				}
			}
			filtered = append(filtered, fld)
		}
		folders = filtered
	}

	return &domain.TeacherFoldersResponse{
		AcademicYear: ay,
		Semester:     sem,
		Summary:      summary,
		Folders:      folders,
		GeneratedAt:  time.Now(),
	}, nil
}

func (u *useCase) GetPublicKurikulumMeta(ctx context.Context) (*domain.KurikulumMetaResponse, error) {
	schoolName := nonEmptyStr(os.Getenv("SCHOOL_NAME"), "SMP Negeri 1 Prambon")
	activeAY := ""
	activeSem := ""
	var startDate, endDate string
	var periodYears []string
	if u.ssoClient != nil {
		if period, err := u.ssoClient.GetAcademicPeriod(ctx); err == nil && period != nil {
			activeAY = strings.TrimSpace(period.Year)
			activeSem = strings.ToUpper(strings.TrimSpace(period.Semester))
			startDate = strings.TrimSpace(period.StartDate)
			endDate = strings.TrimSpace(period.EndDate)
			periodYears = period.AcademicYears
		}
	}
	activeAY = normalizeYear(activeAY)
	activeSem = normalizeSemester(activeSem)

	yearSet := map[string]bool{activeAY: true}
	for _, y := range periodYears {
		if trimmed := strings.TrimSpace(y); trimmed != "" {
			yearSet[trimmed] = true
		}
	}
	if dbYears, err := u.repo.ListDistinctAcademicYears(ctx); err == nil {
		for _, y := range dbYears {
			if trimmed := strings.TrimSpace(y); trimmed != "" {
				yearSet[trimmed] = true
			}
		}
	}
	academicYears := make([]string, 0, len(yearSet))
	for y := range yearSet {
		academicYears = append(academicYears, y)
	}
	sort.Slice(academicYears, func(i, j int) bool {
		return academicYears[i] > academicYears[j]
	})

	return &domain.KurikulumMetaResponse{
		SchoolProfile: domain.SchoolProfileMeta{
			Name: schoolName,
		},
		ActivePeriod: domain.AcademicPeriodMeta{
			AcademicYear: activeAY,
			Semester:     activeSem,
			StartDate:    startDate,
			EndDate:      endDate,
		},
		AcademicYears:           academicYears,
		Semesters:               domain.CanonicalSemesters(),
		GradeLevels:             domain.BuildGradeLevelsFromClasses(nil),
		DocTypes:                domain.CanonicalDocTypes(),
		DocStatuses:             domain.CanonicalDocStatuses(),
		DefaultRequiredDocTypes: []string{domain.DocTypeRPP, domain.DocTypeModulAjar, domain.DocTypeRPE},
	}, nil
}

func (u *useCase) ListPublicTeacherFolders(ctx context.Context, filter domain.TeacherFolderFilter) (*domain.TeacherFoldersResponse, error) {
	ay := strings.TrimSpace(filter.AcademicYear)
	sem := strings.ToUpper(strings.TrimSpace(filter.Semester))
	if (ay == "" || sem == "") && u.ssoClient != nil {
		if period, pErr := u.ssoClient.GetAcademicPeriod(ctx); pErr == nil && period != nil {
			if ay == "" {
				ay = strings.TrimSpace(period.Year)
			}
			if sem == "" {
				sem = strings.ToUpper(strings.TrimSpace(period.Semester))
			}
		}
	}
	ay = normalizeYear(ay)
	sem = normalizeSemester(sem)

	var teachers []domain.TeacherIdentity
	if u.ssoClient != nil {
		if list, err := u.ssoClient.ListPublicTeachers(ctx); err == nil {
			for _, t := range list {
				if strings.TrimSpace(t.FullName) == "" {
					continue
				}
				teachers = append(teachers, domain.TeacherIdentity{
					ID:       strings.TrimSpace(t.ID),
					FullName: strings.TrimSpace(t.FullName),
				})
			}
		}
	}
	if len(teachers) == 0 {
		if schedTeachers, err := u.repo.ListScheduleTeachers(ctx, ay, sem); err == nil && len(schedTeachers) > 0 {
			teachers = schedTeachers
		}
	}

	var activeAssign *domain.DocumentAssignment
	requiredTypes := []string{domain.DocTypeRPP, domain.DocTypeModulAjar, domain.DocTypeRPE}
	if assignments, aErr := u.repo.ListAssignments(ctx, ay, sem, true); aErr == nil && len(assignments) > 0 {
		activeAssign = &assignments[0]
		if len(activeAssign.RequiredDocTypes) > 0 {
			requiredTypes = domain.NormalizeRequiredDocTypes(activeAssign.RequiredDocTypes)
		}
	}

	docs, err := u.repo.ListDocuments(ctx, domain.DocumentFilter{
		AcademicYear: ay,
		Semester:     sem,
		Scope:        "shared",
	})
	if err != nil {
		return nil, err
	}

	summary, folders := domain.BuildTeacherFolders(teachers, docs, requiredTypes, true, activeAssign)
	for i := range folders {
		folders[i].Nip = ""
		folders[i].Phone = ""
	}

	search := strings.ToLower(strings.TrimSpace(filter.Search))
	statusFilter := strings.ToLower(strings.TrimSpace(filter.Status))
	docTypeFilter := strings.ToUpper(strings.TrimSpace(filter.DocType))
	if search != "" || (statusFilter != "" && statusFilter != "all") || docTypeFilter != "" {
		filtered := make([]domain.TeacherFolderSummary, 0, len(folders))
		for _, fld := range folders {
			if statusFilter == "complete" && !fld.IsComplete {
				continue
			}
			if statusFilter == "incomplete" && fld.IsComplete {
				continue
			}
			if docTypeFilter != "" && fld.CategoryCounts[docTypeFilter] == 0 {
				continue
			}
			if search != "" {
				parts := []string{fld.TeacherName, strings.Join(fld.CourseNames, " ")}
				for _, doc := range fld.Documents {
					parts = append(parts, doc.Title, doc.SubjectName, doc.DocType)
				}
				if !strings.Contains(strings.ToLower(strings.Join(parts, " ")), search) {
					continue
				}
			}
			filtered = append(filtered, fld)
		}
		folders = filtered
	}

	return &domain.TeacherFoldersResponse{
		AcademicYear: ay,
		Semester:     sem,
		Summary:      summary,
		Folders:      folders,
		GeneratedAt:  time.Now(),
	}, nil
}

func (u *useCase) DownloadPublicUploadedDocument(ctx context.Context, docID string) (string, string, []byte, error) {
	doc, err := u.repo.GetByID(ctx, docID)
	if err != nil {
		return "", "", nil, err
	}
	if doc == nil || !strings.EqualFold(strings.TrimSpace(doc.Status), domain.StatusPublished) || !doc.IsSharedReference {
		return "", "", nil, errors.New("dokumen tidak tersedia untuk akses publik")
	}
	return u.DownloadUploadedDocument(ctx, docID)
}

func (u *useCase) ExportPublicDocument(ctx context.Context, docID, format string) (string, string, []byte, error) {
	doc, err := u.repo.GetByID(ctx, docID)
	if err != nil {
		return "", "", nil, err
	}
	if doc == nil || !strings.EqualFold(strings.TrimSpace(doc.Status), domain.StatusPublished) || !doc.IsSharedReference {
		return "", "", nil, errors.New("dokumen tidak tersedia untuk akses publik")
	}
	fileName, contentType, payload, _, expErr := u.ExportDocument(ctx, docID, format)
	return fileName, contentType, payload, expErr
}
