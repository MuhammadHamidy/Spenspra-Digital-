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

func (u *useCase) resolveAuthoritativeStudent(
	ctx context.Context,
	authHeader, studentID, nisn, fallbackName, fallbackClass string,
) (name, nisnOut, className, parentName, teacherID, teacherName string) {
	name = strings.TrimSpace(fallbackName)
	nisnOut = strings.TrimSpace(nisn)
	if nisnOut == "-" {
		nisnOut = ""
	}
	className = strings.TrimSpace(fallbackClass)

	if u.ssoDir != nil {
		var person *ssoclient.Person
		if strings.TrimSpace(studentID) != "" {
			if p, err := u.ssoDir.FindStudent(ctx, authHeader, studentID); err == nil && p != nil {
				person = p
			}
		}
		if person == nil && nisnOut != "" {
			if p, err := u.ssoDir.FindStudent(ctx, authHeader, nisnOut); err == nil && p != nil {
				person = p
			}
		}
		if person != nil {
			if v := strings.TrimSpace(person.FullName); v != "" {
				name = v
			}
			if v := strings.TrimSpace(person.NISN); v != "" {
				nisnOut = v
			}
			if v := strings.TrimSpace(person.ClassName); v != "" {
				className = v
			}
			parentName = strings.TrimSpace(person.ParentName)
		}
		if className != "" {
			teacherID, teacherName = u.ssoDir.FindHomeroomTeacherForClass(ctx, authHeader, className)
		}
	}
	return name, nisnOut, className, parentName, teacherID, teacherName
}

func (u *useCase) GetMyJournal(ctx context.Context, authHeader, studentID, nisn, studentName, className, weekStart string) (*StudentHabitJournal, error) {
	ws, we, month, wom := NormalizeWeekRange(weekStart)
	authName, authNISN, authClass, authParent, authTeacherID, authTeacherName := u.resolveAuthoritativeStudent(
		ctx, authHeader, studentID, nisn, studentName, className,
	)

	existing, err := u.repo.GetByStudentAndWeek(ctx, studentID, authNISN, ws)
	if err != nil {
		return nil, err
	}
	if existing != nil {
		if authName != "" {
			existing.StudentName = authName
		}
		if authNISN != "" {
			existing.StudentNISN = authNISN
		}
		if authClass != "" {
			existing.ClassName = authClass
		}
		if !existing.IsTeacherSigned {
			existing.HomeroomTeacherName = authTeacherName
			existing.HomeroomTeacherID = authTeacherID
		} else if authTeacherName != "" {
			existing.HomeroomTeacherName = authTeacherName
			if authTeacherID != "" {
				existing.HomeroomTeacherID = authTeacherID
			}
		}
		if strings.TrimSpace(existing.ParentName) == "" && authParent != "" {
			existing.ParentName = authParent
		}
		return existing, nil
	}
	habits, checked, possible, pct := NormalizeHabitsAndScore(nil)
	return &StudentHabitJournal{
		AcademicYear:        defaultAcademicYear(""),
		Semester:            defaultSemester(""),
		Month:               month,
		WeekOfMonth:         wom,
		WeekStart:           ws,
		WeekEnd:             we,
		StudentSsoID:        strings.TrimSpace(studentID),
		StudentNISN:         authNISN,
		StudentName:         authName,
		ClassName:           authClass,
		HomeroomTeacherID:   authTeacherID,
		HomeroomTeacherName: authTeacherName,
		ParentName:          authParent,
		Habits:              habits,
		TotalChecked:        checked,
		TotalPossible:       possible,
		CompletionPct:       pct,
		Status:              StatusDraft,
	}, nil
}

func (u *useCase) ListMyHistory(ctx context.Context, studentID, nisn, academicYear, semester string) ([]StudentHabitJournal, error) {
	return u.repo.ListByStudent(ctx, studentID, nisn, academicYear, semester)
}

func (u *useCase) SaveMyJournal(ctx context.Context, authHeader, studentID, nisn, defaultName, defaultClass string, req SaveStudentHabitRequest) (*StudentHabitJournal, error) {
	sid := strings.TrimSpace(studentID)
	if sid == "" {
		return nil, errors.New("identitas siswa tidak ditemukan")
	}
	ws, we, month, wom := NormalizeWeekRange(req.WeekStart)

	authName, authNISN, authClass, authParent, authTeacherID, authTeacherName := u.resolveAuthoritativeStudent(
		ctx, authHeader, sid, nisn, defaultName, defaultClass,
	)

	parentSig, err := ValidateSignatureDataURL(req.ParentSignatureData)
	if err != nil {
		return nil, err
	}

	existing, err := u.repo.GetByStudentAndWeek(ctx, sid, authNISN, ws)
	if err != nil {
		return nil, err
	}

	now := time.Now()
	j := &StudentHabitJournal{
		ID:                  newID("hab"),
		AcademicYear:        defaultAcademicYear(req.AcademicYear),
		Semester:            defaultSemester(req.Semester),
		Month:               month,
		WeekOfMonth:         wom,
		WeekStart:           ws,
		WeekEnd:             we,
		StudentSsoID:        sid,
		StudentNISN:         authNISN,
		StudentName:         authName,
		ClassName:           authClass,
		HomeroomTeacherID:   authTeacherID,
		HomeroomTeacherName: authTeacherName,
		AbsenNumber:         strings.TrimSpace(req.AbsenNumber),
		CreatedAt:           now,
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
		if existing.IsTeacherSigned {
			if j.HomeroomTeacherID == "" {
				j.HomeroomTeacherID = existing.HomeroomTeacherID
			}
			if j.HomeroomTeacherName == "" {
				j.HomeroomTeacherName = existing.HomeroomTeacherName
			}
		}
		j.ParentSignatureData = existing.ParentSignatureData
		j.ParentSignedAt = existing.ParentSignedAt
		j.IsParentSigned = existing.IsParentSigned
	}

	parentName := strings.TrimSpace(req.ParentName)
	if parentName == "" {
		parentName = authParent
	}
	j.ParentName = parentName
	j.ReflectionBest = strings.TrimSpace(req.ReflectionBest)
	j.ReflectionChallenge = strings.TrimSpace(req.ReflectionChallenge)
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

func (u *useCase) resolveHomeroomClasses(ctx context.Context, authHeader, actorRole, actorClassName string) []string {
	seen := make(map[string]bool)
	out := make([]string, 0)
	add := func(cls string) {
		trimmed := strings.TrimSpace(cls)
		key := strings.ToUpper(trimmed)
		if trimmed != "" && !seen[key] {
			seen[key] = true
			out = append(out, trimmed)
		}
	}
	if u.ssoDir != nil {
		if positions, err := u.ssoDir.ListMyPositions(ctx, authHeader); err == nil {
			for _, p := range positions {
				if strings.EqualFold(strings.TrimSpace(p.PositionCode), "WALI_KELAS") {
					add(p.EffectiveScope())
				}
			}
		}
	}
	if len(out) == 0 && strings.EqualFold(strings.TrimSpace(actorRole), "WALI_KELAS") {
		add(actorClassName)
	}
	return out
}

func classMatchesAny(target string, allowed []string) bool {
	tVariants := ssoclient.BuildClassVariants(target)
	if len(tVariants) == 0 {
		return false
	}
	tSet := make(map[string]bool, len(tVariants))
	for _, v := range tVariants {
		tSet[strings.ToUpper(strings.TrimSpace(v))] = true
	}
	for _, a := range allowed {
		for _, v := range ssoclient.BuildClassVariants(a) {
			if tSet[strings.ToUpper(strings.TrimSpace(v))] {
				return true
			}
		}
	}
	return false
}

func (u *useCase) GetByID(ctx context.Context, authHeader, actorID, actorNISN, actorRole, actorClassName, id string) (*StudentHabitJournal, error) {
	j, err := u.repo.GetByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if j == nil {
		return nil, errors.New("jurnal 7 kebiasaan tidak ditemukan")
	}
	if middleware.IsStaffRole(actorRole) {
		allowed := u.resolveHomeroomClasses(ctx, authHeader, actorRole, actorClassName)
		if len(allowed) == 0 || !classMatchesAny(j.ClassName, allowed) {
			return nil, errors.New("akses ditolak: Anda hanya dapat melihat jurnal siswa pada kelas perwalian Anda")
		}
		return j, nil
	}
	isOwnerID := strings.TrimSpace(actorID) != "" && j.StudentSsoID == strings.TrimSpace(actorID)
	isOwnerNISN := strings.TrimSpace(actorNISN) != "" && actorNISN != "-" && j.StudentNISN == strings.TrimSpace(actorNISN)
	if !isOwnerID && !isOwnerNISN {
		return nil, errors.New("akses ditolak: Anda hanya dapat melihat jurnal milik Anda sendiri")
	}
	return j, nil
}

func (u *useCase) ValidateJournal(ctx context.Context, authHeader, actorID, actorName, actorRole, actorClassName, id string, req ValidateHabitJournalRequest) (*StudentHabitJournal, error) {
	j, err := u.repo.GetByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if j == nil {
		return nil, errors.New("jurnal 7 kebiasaan tidak ditemukan")
	}

	allowed := u.resolveHomeroomClasses(ctx, authHeader, actorRole, actorClassName)
	if len(allowed) == 0 || !classMatchesAny(j.ClassName, allowed) {
		return nil, errors.New("akses ditolak: hanya Wali Kelas yang bersangkutan yang dapat memvalidasi jurnal kelas ini")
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

func (u *useCase) GetMonitoring(ctx context.Context, authHeader, actorRole, actorClassName string, filter MonitoringFilter) (*MonitoringResponse, error) {
	allowed := u.resolveHomeroomClasses(ctx, authHeader, actorRole, actorClassName)
	if len(allowed) == 0 {
		return nil, errors.New("akses ditolak: monitoring Jurnal 7 Kebiasaan (KAIH) hanya tersedia untuk Wali Kelas")
	}

	ws, we, month, wom := NormalizeWeekRange(filter.WeekStart)
	dateFrom := strings.TrimSpace(filter.DateFrom)
	dateTo := strings.TrimSpace(filter.DateTo)
	if dateFrom == "" && dateTo == "" {
		dateFrom = ws
		dateTo = we
	} else if dateFrom != "" && dateTo == "" {
		dateTo = dateFrom
	} else if dateFrom == "" && dateTo != "" {
		dateFrom = dateTo
	}
	if dateFrom > dateTo {
		dateFrom, dateTo = dateTo, dateFrom
	}
	className := strings.TrimSpace(filter.ClassName)
	if className == "" {
		className = allowed[0]
	} else if !classMatchesAny(className, allowed) {
		return nil, errors.New("akses ditolak: Anda hanya dapat memonitor kelas perwalian Anda sendiri")
	}

	journals, err := u.repo.ListByDateRangeAndClass(ctx, dateFrom, dateTo, className)
	if err != nil {
		return nil, err
	}

	// Keep the latest journal per student as primary, and aggregate checked totals across multi-week ranges.
	type studentRollup struct {
		latest        *StudentHabitJournal
		totalChecked  int
		totalPossible int
	}
	byID := make(map[string]*studentRollup, len(journals))
	byNISN := make(map[string]*studentRollup, len(journals))
	matchedJournalIDs := make(map[string]bool, len(journals))
	for i := range journals {
		j := &journals[i]
		var roll *studentRollup
		if j.StudentSsoID != "" {
			roll = byID[strings.ToLower(j.StudentSsoID)]
		}
		if roll == nil && j.StudentNISN != "" && j.StudentNISN != "-" {
			roll = byNISN[strings.ToLower(j.StudentNISN)]
		}
		if roll == nil {
			roll = &studentRollup{latest: j}
			if j.StudentSsoID != "" {
				byID[strings.ToLower(j.StudentSsoID)] = roll
			}
			if j.StudentNISN != "" && j.StudentNISN != "-" {
				byNISN[strings.ToLower(j.StudentNISN)] = roll
			}
		} else if j.WeekStart > roll.latest.WeekStart {
			roll.latest = j
		}
		roll.totalChecked += j.TotalChecked
		possible := j.TotalPossible
		if possible <= 0 {
			possible = len(HabitKeys) * len(DayKeys)
		}
		roll.totalPossible += possible
	}

	var roster []ssoclient.Person
	if u.ssoDir != nil {
		if people, sErr := u.ssoDir.ListStudentsByClass(ctx, authHeader, className); sErr == nil {
			roster = people
		}
	}

	allRows := make([]MonitoringStudentRow, 0, len(roster)+len(journals))
	for _, st := range roster {
		var roll *studentRollup
		if st.ID != "" {
			roll = byID[strings.ToLower(st.ID)]
		}
		if roll == nil && st.NISN != "" && st.NISN != "-" {
			roll = byNISN[strings.ToLower(st.NISN)]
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
		if roll != nil && roll.latest != nil {
			j := roll.latest
			matchedJournalIDs[j.ID] = true
			if j.ParentName != "" {
				row.ParentName = j.ParentName
			}
			row.Status = j.Status
			row.TotalChecked = roll.totalChecked
			row.TotalPossible = roll.totalPossible
			if roll.totalPossible > 0 {
				row.CompletionPct = int(math.Round(float64(roll.totalChecked) * 100.0 / float64(roll.totalPossible)))
			}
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
		var roll *studentRollup
		if j.StudentSsoID != "" {
			roll = byID[strings.ToLower(j.StudentSsoID)]
		}
		if roll == nil && j.StudentNISN != "" && j.StudentNISN != "-" {
			roll = byNISN[strings.ToLower(j.StudentNISN)]
		}
		if roll != nil && roll.latest != nil && roll.latest.ID != j.ID {
			continue
		}
		matchedJournalIDs[j.ID] = true
		tc, tp := j.TotalChecked, j.TotalPossible
		if roll != nil {
			tc, tp = roll.totalChecked, roll.totalPossible
		}
		pct := j.CompletionPct
		if tp > 0 {
			pct = int(math.Round(float64(tc) * 100.0 / float64(tp)))
		}
		allRows = append(allRows, MonitoringStudentRow{
			StudentSsoID:    j.StudentSsoID,
			StudentNISN:     j.StudentNISN,
			StudentName:     j.StudentName,
			ClassName:       j.ClassName,
			ParentName:      j.ParentName,
			Status:          j.Status,
			TotalChecked:    tc,
			TotalPossible:   tp,
			CompletionPct:   pct,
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
		DateFrom:    dateFrom,
		DateTo:      dateTo,
		Month:       month,
		WeekOfMonth: wom,
		ClassName:   className,
		Summary:     sum,
		Rows:        filtered,
	}, nil
}
