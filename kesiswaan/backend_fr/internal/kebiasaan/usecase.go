package kebiasaan

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"math"
	"sort"
	"strings"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/middleware"
	"github.com/spenspra/kesiswaan-be/internal/ssoclient"
)

const maxSignatureLen = 350000

type useCase struct {
	repo   Repository
	ssoDir StudentDirectory
}

func NewUseCase(repo Repository, ssoDir StudentDirectory) UseCase {
	return &useCase{repo: repo, ssoDir: ssoDir}
}

func newID(prefix string) string {
	b := make([]byte, 12)
	if _, err := rand.Read(b); err != nil {
		return fmt.Sprintf("%s-%d", prefix, time.Now().UnixNano())
	}
	return prefix + "-" + hex.EncodeToString(b)
}

func defaultAcademicYear(v string) string {
	v = strings.TrimSpace(v)
	if v != "" {
		return v
	}
	now := time.Now()
	y := now.Year()
	if now.Month() >= time.July {
		return fmt.Sprintf("%d/%d", y, y+1)
	}
	return fmt.Sprintf("%d/%d", y-1, y)
}

func defaultSemester(v string) string {
	v = strings.ToUpper(strings.TrimSpace(v))
	if v != "" {
		return v
	}
	if time.Now().Month() >= time.July {
		return "GANJIL"
	}
	return "GENAP"
}

// NormalizeWeekRange snaps any YYYY-MM-DD date to its ISO week Monday..Sunday range.
func NormalizeWeekRange(weekStartStr string) (weekStart, weekEnd, month string, weekOfMonth int) {
	now := time.Now()
	base := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.Local)
	if s := strings.TrimSpace(weekStartStr); s != "" {
		if parsed, err := time.ParseInLocation("2006-01-02", s, time.Local); err == nil {
			base = parsed
		}
	}
	wd := int(base.Weekday())
	// Convert Sunday (0) -> 6, Monday (1) -> 0, ... Saturday (6) -> 5
	offset := (wd + 6) % 7
	monday := base.AddDate(0, 0, -offset)
	sunday := monday.AddDate(0, 0, 6)
	weekStart = monday.Format("2006-01-02")
	weekEnd = sunday.Format("2006-01-02")
	month = monday.Format("2006-01")
	weekOfMonth = ((monday.Day() - 1) / 7) + 1
	return weekStart, weekEnd, month, weekOfMonth
}

// NormalizeHabitsAndScore ensures all 7 canonical habits and 7 day keys exist and calculates progress.
func NormalizeHabitsAndScore(input map[string]HabitEntry) (map[string]HabitEntry, int, int, int) {
	out := make(map[string]HabitEntry, len(HabitKeys))
	checked := 0
	possible := len(HabitKeys) * len(DayKeys)

	for _, hk := range HabitKeys {
		days := make(map[string]bool, len(DayKeys))
		note := ""
		if entry, ok := input[hk]; ok {
			note = strings.TrimSpace(entry.Note)
			for _, dk := range DayKeys {
				if entry.Days != nil && entry.Days[dk] {
					days[dk] = true
					checked++
				} else {
					days[dk] = false
				}
			}
		} else {
			for _, dk := range DayKeys {
				days[dk] = false
			}
		}
		out[hk] = HabitEntry{
			Days: days,
			Note: note,
		}
	}

	pct := 0
	if possible > 0 {
		pct = int(math.Round(float64(checked) * 100.0 / float64(possible)))
	}
	return out, checked, possible, pct
}

// ValidateSignatureDataURL allows empty string or PNG/JPEG base64 data URL within size limit.
func ValidateSignatureDataURL(raw string) (string, error) {
	s := strings.TrimSpace(raw)
	if s == "" {
		return "", nil
	}
	if !strings.HasPrefix(s, "data:image/png;base64,") && !strings.HasPrefix(s, "data:image/jpeg;base64,") {
		return "", errors.New("format tanda tangan digital tidak valid (harus PNG/JPEG)")
	}
	if len(s) > maxSignatureLen {
		return "", errors.New("ukuran tanda tangan digital terlalu besar (maksimal ~350KB)")
	}
	return s, nil
}

func computeJournalStatus(isParentSigned, isTeacherSigned bool) string {
	if isTeacherSigned {
		return StatusValidated
	}
	if isParentSigned {
		return StatusWaitingValidation
	}
	return StatusDraft
}

func (u *useCase) GetMyJournal(ctx context.Context, studentID, nisn, studentName, className, weekStart string) (*StudentHabitJournal, error) {
	ws, we, month, wom := NormalizeWeekRange(weekStart)
	existing, err := u.repo.GetByStudentAndWeek(ctx, studentID, nisn, ws)
	if err != nil {
		return nil, err
	}
	if existing != nil {
		return existing, nil
	}
	habits, checked, possible, pct := NormalizeHabitsAndScore(nil)
	return &StudentHabitJournal{
		AcademicYear:  defaultAcademicYear(""),
		Semester:      defaultSemester(""),
		Month:         month,
		WeekOfMonth:   wom,
		WeekStart:     ws,
		WeekEnd:       we,
		StudentSsoID:  strings.TrimSpace(studentID),
		StudentNISN:   strings.TrimSpace(nisn),
		StudentName:   strings.TrimSpace(studentName),
		ClassName:     strings.TrimSpace(className),
		Habits:        habits,
		TotalChecked:  checked,
		TotalPossible: possible,
		CompletionPct: pct,
		Status:        StatusDraft,
	}, nil
}

func (u *useCase) ListMyHistory(ctx context.Context, studentID, nisn, academicYear, semester string) ([]StudentHabitJournal, error) {
	return u.repo.ListByStudent(ctx, studentID, nisn, academicYear, semester)
}

func (u *useCase) SaveMyJournal(ctx context.Context, studentID, nisn, defaultName, defaultClass string, req SaveStudentHabitRequest) (*StudentHabitJournal, error) {
	sid := strings.TrimSpace(studentID)
	if sid == "" {
		return nil, errors.New("identitas siswa tidak ditemukan")
	}
	ws, we, month, wom := NormalizeWeekRange(req.WeekStart)

	cleanNISN := strings.TrimSpace(req.StudentNISN)
	if cleanNISN == "" || cleanNISN == "-" {
		cleanNISN = strings.TrimSpace(nisn)
	}
	cleanName := strings.TrimSpace(req.StudentName)
	if cleanName == "" {
		cleanName = strings.TrimSpace(defaultName)
	}
	cleanClass := strings.TrimSpace(req.ClassName)
	if cleanClass == "" {
		cleanClass = strings.TrimSpace(defaultClass)
	}

	parentSig, err := ValidateSignatureDataURL(req.ParentSignatureData)
	if err != nil {
		return nil, err
	}

	existing, err := u.repo.GetByStudentAndWeek(ctx, sid, cleanNISN, ws)
	if err != nil {
		return nil, err
	}

	now := time.Now()
	j := &StudentHabitJournal{
		ID:            newID("hab"),
		AcademicYear:  defaultAcademicYear(req.AcademicYear),
		Semester:      defaultSemester(req.Semester),
		Month:         month,
		WeekOfMonth:   wom,
		WeekStart:     ws,
		WeekEnd:       we,
		StudentSsoID:  sid,
		StudentNISN:   cleanNISN,
		StudentName:   cleanName,
		ClassName:     cleanClass,
		AbsenNumber:   strings.TrimSpace(req.AbsenNumber),
		CreatedAt:     now,
	}

	if existing != nil {
		j.ID = existing.ID
		j.CreatedAt = existing.CreatedAt
		// Security: always preserve homeroom teacher validation fields so students cannot overwrite them.
		j.TeacherNote = existing.TeacherNote
		j.TeacherSignatureData = existing.TeacherSignatureData
		j.TeacherSignedByID = existing.TeacherSignedByID
		j.TeacherSignedByName = existing.TeacherSignedByName
		j.TeacherSignedAt = existing.TeacherSignedAt
		j.IsTeacherSigned = existing.IsTeacherSigned
		j.HomeroomTeacherID = existing.HomeroomTeacherID
		j.HomeroomTeacherName = existing.HomeroomTeacherName
		j.ParentSignatureData = existing.ParentSignatureData
		j.ParentSignedAt = existing.ParentSignedAt
		j.IsParentSigned = existing.IsParentSigned
	}

	if htn := strings.TrimSpace(req.HomeroomTeacherName); htn != "" && !j.IsTeacherSigned {
		j.HomeroomTeacherName = htn
	}
	j.ParentName = strings.TrimSpace(req.ParentName)
	j.ReflectionBest = strings.TrimSpace(req.ReflectionBest)
	j.ReflectionImprove = strings.TrimSpace(req.ReflectionImprove)
	j.ReflectionFeeling = strings.TrimSpace(req.ReflectionFeeling)
	j.ParentNote = strings.TrimSpace(req.ParentNote)

	habits, checked, possible, pct := NormalizeHabitsAndScore(req.Habits)
	j.Habits = habits
	j.TotalChecked = checked
	j.TotalPossible = possible
	j.CompletionPct = pct

	if req.ClearParentSignature {
		j.ParentSignatureData = ""
		j.ParentSignedAt = nil
		j.IsParentSigned = false
	} else if parentSig != "" {
		if parentSig != j.ParentSignatureData || j.ParentSignedAt == nil {
			signedAt := now
			j.ParentSignedAt = &signedAt
		}
		j.ParentSignatureData = parentSig
		j.IsParentSigned = true
	}

	j.Status = computeJournalStatus(j.IsParentSigned, j.IsTeacherSigned)
	if err := u.repo.Upsert(ctx, j); err != nil {
		return nil, err
	}
	return j, nil
}

func (u *useCase) GetByID(ctx context.Context, actorID, actorNISN, actorRole, id string) (*StudentHabitJournal, error) {
	j, err := u.repo.GetByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if j == nil {
		return nil, errors.New("jurnal 7 kebiasaan tidak ditemukan")
	}
	if middleware.IsStaffRole(actorRole) {
		return j, nil
	}
	isOwnerID := strings.TrimSpace(actorID) != "" && j.StudentSsoID == strings.TrimSpace(actorID)
	isOwnerNISN := strings.TrimSpace(actorNISN) != "" && actorNISN != "-" && j.StudentNISN == strings.TrimSpace(actorNISN)
	if !isOwnerID && !isOwnerNISN {
		return nil, errors.New("akses ditolak: Anda hanya dapat melihat jurnal milik Anda sendiri")
	}
	return j, nil
}

func (u *useCase) ValidateJournal(ctx context.Context, actorID, actorName, id string, req ValidateHabitJournalRequest) (*StudentHabitJournal, error) {
	j, err := u.repo.GetByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if j == nil {
		return nil, errors.New("jurnal 7 kebiasaan tidak ditemukan")
	}

	sig, err := ValidateSignatureDataURL(req.TeacherSignatureData)
	if err != nil {
		return nil, err
	}

	now := time.Now()
	if htn := strings.TrimSpace(req.HomeroomTeacherName); htn != "" {
		j.HomeroomTeacherName = htn
	} else if strings.TrimSpace(actorName) != "" {
		j.HomeroomTeacherName = strings.TrimSpace(actorName)
	}
	j.HomeroomTeacherID = strings.TrimSpace(actorID)
	j.TeacherNote = strings.TrimSpace(req.TeacherNote)

	if req.ClearTeacherSignature {
		j.TeacherSignatureData = ""
		j.TeacherSignedAt = nil
		j.TeacherSignedByID = ""
		j.TeacherSignedByName = ""
		j.IsTeacherSigned = false
	} else if sig != "" {
		j.TeacherSignatureData = sig
		j.TeacherSignedByID = strings.TrimSpace(actorID)
		j.TeacherSignedByName = j.HomeroomTeacherName
		signedAt := now
		j.TeacherSignedAt = &signedAt
		j.IsTeacherSigned = true
	} else if req.Validated {
		j.TeacherSignedByID = strings.TrimSpace(actorID)
		j.TeacherSignedByName = j.HomeroomTeacherName
		if j.TeacherSignedAt == nil {
			signedAt := now
			j.TeacherSignedAt = &signedAt
		}
		j.IsTeacherSigned = true
	}

	j.Status = computeJournalStatus(j.IsParentSigned, j.IsTeacherSigned || req.Validated)
	if err := u.repo.Upsert(ctx, j); err != nil {
		return nil, err
	}
	return j, nil
}

func (u *useCase) GetMonitoring(ctx context.Context, authHeader string, filter MonitoringFilter) (*MonitoringResponse, error) {
	ws, we, month, wom := NormalizeWeekRange(filter.WeekStart)
	className := strings.TrimSpace(filter.ClassName)

	journals, err := u.repo.ListByWeekAndClass(ctx, ws, className)
	if err != nil {
		return nil, err
	}

	byID := make(map[string]*StudentHabitJournal, len(journals))
	byNISN := make(map[string]*StudentHabitJournal, len(journals))
	matchedJournalIDs := make(map[string]bool, len(journals))
	for i := range journals {
		j := &journals[i]
		if j.StudentSsoID != "" {
			byID[strings.ToLower(j.StudentSsoID)] = j
		}
		if j.StudentNISN != "" && j.StudentNISN != "-" {
			byNISN[strings.ToLower(j.StudentNISN)] = j
		}
	}

	var roster []ssoclient.Person
	if u.ssoDir != nil {
		if people, sErr := u.ssoDir.ListStudentsByClass(ctx, authHeader, className); sErr == nil {
			roster = people
		}
	}

	allRows := make([]MonitoringStudentRow, 0, len(roster)+len(journals))
	for _, st := range roster {
		var j *StudentHabitJournal
		if st.ID != "" {
			j = byID[strings.ToLower(st.ID)]
		}
		if j == nil && st.NISN != "" && st.NISN != "-" {
			j = byNISN[strings.ToLower(st.NISN)]
		}
		row := MonitoringStudentRow{
			StudentSsoID:  st.ID,
			StudentNISN:   st.NISN,
			StudentName:   st.FullName,
			ClassName:     st.ClassName,
			ParentName:    st.ParentName,
			Status:        StatusNotFilled,
			TotalPossible: len(HabitKeys) * len(DayKeys),
		}
		if j != nil {
			matchedJournalIDs[j.ID] = true
			if j.ParentName != "" {
				row.ParentName = j.ParentName
			}
			row.Status = j.Status
			row.TotalChecked = j.TotalChecked
			row.TotalPossible = j.TotalPossible
			row.CompletionPct = j.CompletionPct
			row.IsParentSigned = j.IsParentSigned
			row.IsTeacherSigned = j.IsTeacherSigned
			row.JournalID = j.ID
			row.Journal = j
		}
		allRows = append(allRows, row)
	}

	// Include any saved journals not present in the SSO roster list (fallback / historical)
	for i := range journals {
		j := &journals[i]
		if matchedJournalIDs[j.ID] {
			continue
		}
		allRows = append(allRows, MonitoringStudentRow{
			StudentSsoID:    j.StudentSsoID,
			StudentNISN:     j.StudentNISN,
			StudentName:     j.StudentName,
			ClassName:       j.ClassName,
			ParentName:      j.ParentName,
			Status:          j.Status,
			TotalChecked:    j.TotalChecked,
			TotalPossible:   j.TotalPossible,
			CompletionPct:   j.CompletionPct,
			IsParentSigned:  j.IsParentSigned,
			IsTeacherSigned: j.IsTeacherSigned,
			JournalID:       j.ID,
			Journal:         j,
		})
	}

	sort.SliceStable(allRows, func(i, j int) bool {
		return strings.ToLower(allRows[i].StudentName) < strings.ToLower(allRows[j].StudentName)
	})

	sum := MonitoringSummary{
		TotalStudents: len(allRows),
	}
	pctSum := 0
	for _, r := range allRows {
		if r.Status == StatusNotFilled {
			sum.NotFilledCount++
		} else {
			sum.FilledCount++
			pctSum += r.CompletionPct
		}
		if r.IsParentSigned {
			sum.ParentSignedCount++
		}
		if r.IsTeacherSigned || r.Status == StatusValidated {
			sum.TeacherValidatedCount++
		}
	}
	if sum.FilledCount > 0 {
		sum.AvgCompletionPct = int(math.Round(float64(pctSum) / float64(sum.FilledCount)))
	}

	statusFilter := strings.ToUpper(strings.TrimSpace(filter.Status))
	qLower := strings.ToLower(strings.TrimSpace(filter.Query))
	filtered := make([]MonitoringStudentRow, 0, len(allRows))
	for _, r := range allRows {
		if statusFilter != "" && strings.ToUpper(r.Status) != statusFilter {
			continue
		}
		if qLower != "" {
			match := strings.Contains(strings.ToLower(r.StudentName), qLower) ||
				strings.Contains(strings.ToLower(r.StudentNISN), qLower) ||
				strings.Contains(strings.ToLower(r.ClassName), qLower)
			if !match {
				continue
			}
		}
		filtered = append(filtered, r)
	}

	return &MonitoringResponse{
		WeekStart:   ws,
		WeekEnd:     we,
		Month:       month,
		WeekOfMonth: wom,
		ClassName:   className,
		Summary:     sum,
		Rows:        filtered,
	}, nil
}
