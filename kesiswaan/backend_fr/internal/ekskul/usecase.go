package ekskul

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/middleware"
)

var (
	hhmmRegex = regexp.MustCompile(`^([01][0-9]|2[0-3]):[0-5][0-9]$`)
	wibZone   = time.FixedZone("WIB", 7*3600)
	dayLabels = map[int]string{
		1: "Senin",
		2: "Selasa",
		3: "Rabu",
		4: "Kamis",
		5: "Jumat",
		6: "Sabtu",
		7: "Minggu",
	}
)

func normalizeCoach(coachType, coachSsoID, coachName string) (string, string, string) {
	ct := strings.ToUpper(strings.TrimSpace(coachType))
	sid := strings.TrimSpace(coachSsoID)
	name := strings.TrimSpace(coachName)
	if ct == CoachTypeManual {
		return CoachTypeManual, "", name
	}
	if sid != "" {
		return CoachTypeSSO, sid, name
	}
	return CoachTypeManual, "", name
}

func parseScheduleDays(raw string) []int {
	if strings.TrimSpace(raw) == "" {
		return nil
	}
	seen := make(map[int]bool)
	out := make([]int, 0, 7)
	for _, part := range strings.Split(raw, ",") {
		p := strings.TrimSpace(part)
		if p == "" {
			continue
		}
		n, err := strconv.Atoi(p)
		if err != nil || n < 1 || n > 7 || seen[n] {
			continue
		}
		seen[n] = true
		out = append(out, n)
	}
	sort.Ints(out)
	return out
}

func joinScheduleDays(days []int) string {
	if len(days) == 0 {
		return ""
	}
	parts := make([]string, 0, len(days))
	for _, d := range days {
		parts = append(parts, strconv.Itoa(d))
	}
	return strings.Join(parts, ",")
}

func formatScheduleSummary(days []int, startTime, endTime string) string {
	if len(days) == 0 {
		return ""
	}
	names := make([]string, 0, len(days))
	for _, d := range days {
		if lbl, ok := dayLabels[d]; ok {
			names = append(names, lbl)
		}
	}
	var dayPart string
	switch len(names) {
	case 0:
		return ""
	case 1:
		dayPart = names[0]
	case 2:
		dayPart = names[0] + " & " + names[1]
	default:
		dayPart = strings.Join(names[:len(names)-1], ", ") + " & " + names[len(names)-1]
	}
	st := strings.TrimSpace(startTime)
	et := strings.TrimSpace(endTime)
	if st != "" && et != "" {
		return fmt.Sprintf("%s, %s - %s WIB", dayPart, st, et)
	}
	if st != "" {
		return fmt.Sprintf("%s, %s WIB", dayPart, st)
	}
	return dayPart
}

func validateScheduleFields(daysRaw, startTime, endTime, startDate, endDate string) (string, string, string, string, string, error) {
	days := parseScheduleDays(daysRaw)
	st := strings.TrimSpace(startTime)
	et := strings.TrimSpace(endTime)
	sd := strings.TrimSpace(startDate)
	ed := strings.TrimSpace(endDate)

	if st != "" && !hhmmRegex.MatchString(st) {
		return "", "", "", "", "", errors.New("format jam mulai tidak valid (gunakan HH:MM)")
	}
	if et != "" && !hhmmRegex.MatchString(et) {
		return "", "", "", "", "", errors.New("format jam selesai tidak valid (gunakan HH:MM)")
	}
	if st != "" && et != "" && et < st {
		return "", "", "", "", "", errors.New("jam selesai tidak boleh lebih awal dari jam mulai")
	}

	var sdParsed, edParsed time.Time
	var err error
	if sd != "" {
		sdParsed, err = time.Parse("2006-01-02", sd)
		if err != nil {
			return "", "", "", "", "", errors.New("tanggal mulai jadwal tidak valid (gunakan YYYY-MM-DD)")
		}
	}
	if ed != "" {
		edParsed, err = time.Parse("2006-01-02", ed)
		if err != nil {
			return "", "", "", "", "", errors.New("tanggal akhir jadwal tidak valid (gunakan YYYY-MM-DD)")
		}
	}
	if sd != "" && ed != "" && edParsed.Before(sdParsed) {
		return "", "", "", "", "", errors.New("tanggal akhir jadwal tidak boleh lebih awal dari tanggal mulai")
	}
	return joinScheduleDays(days), st, et, sd, ed, nil
}

func isoWeekday(w time.Weekday) int {
	if w == time.Sunday {
		return 7
	}
	return int(w)
}

type useCase struct {
	repo Repository
}

func NewUseCase(repo Repository) UseCase {
	return &useCase{repo: repo}
}

func newID(prefix string) string {
	b := make([]byte, 12)
	if _, err := rand.Read(b); err != nil {
		return fmt.Sprintf("%s-%d", prefix, time.Now().UnixNano())
	}
	return prefix + "-" + hex.EncodeToString(b)
}

func defaultYear(v string) string {
	v = strings.TrimSpace(v)
	if v == "" {
		now := time.Now()
		y := now.Year()
		if now.Month() >= time.July {
			return fmt.Sprintf("%d/%d", y, y+1)
		}
		return fmt.Sprintf("%d/%d", y-1, y)
	}
	return v
}

func defaultSemester(v string) string {
	v = strings.ToUpper(strings.TrimSpace(v))
	if v == "" {
		if time.Now().Month() >= time.July {
			return "GANJIL"
		}
		return "GENAP"
	}
	return v
}

func (u *useCase) ListExtracurriculars(ctx context.Context, studentID, nisn string, activeOnly bool) ([]ExtracurricularView, error) {
	items, err := u.repo.ListExtracurriculars(ctx, activeOnly)
	if err != nil {
		return nil, err
	}

	myMap := make(map[string]ExtracurricularEnrollment)
	if strings.TrimSpace(studentID) != "" || strings.TrimSpace(nisn) != "" {
		if mine, mErr := u.repo.ListStudentEnrollments(ctx, studentID, nisn); mErr == nil {
			for _, en := range mine {
				myMap[en.ExtracurricularID] = en
			}
		}
	}

	out := make([]ExtracurricularView, 0, len(items))
	for _, it := range items {
		approved, _ := u.repo.CountEnrollmentsByStatus(ctx, it.ID, StatusApproved)
		pending, _ := u.repo.CountEnrollmentsByStatus(ctx, it.ID, StatusPending)
		var myPtr *ExtracurricularEnrollment
		if found, ok := myMap[it.ID]; ok {
			copyEn := found
			myPtr = &copyEn
		}
		out = append(out, ExtracurricularView{
			Extracurricular: it,
			MemberCount:     approved,
			PendingCount:    pending,
			MyEnrollment:    myPtr,
		})
	}
	return out, nil
}

func (u *useCase) CreateExtracurricular(ctx context.Context, actorID string, req SaveExtracurricularRequest) (*Extracurricular, error) {
	name := strings.TrimSpace(req.Name)
	if name == "" {
		return nil, errors.New("nama ekstrakurikuler wajib diisi")
	}
	if req.Quota < 0 {
		return nil, errors.New("kuota ekstrakurikuler tidak boleh negatif")
	}
	schedDays, schedStart, schedEnd, schedStartDate, schedEndDate, err := validateScheduleFields(
		req.ScheduleDays, req.ScheduleStartTime, req.ScheduleEndTime, req.ScheduleStartDate, req.ScheduleEndDate,
	)
	if err != nil {
		return nil, err
	}
	schedInfo := strings.TrimSpace(req.ScheduleInfo)
	if schedInfo == "" && schedDays != "" {
		schedInfo = formatScheduleSummary(parseScheduleDays(schedDays), schedStart, schedEnd)
	}
	coachType, coachSsoID, coachName := normalizeCoach(req.CoachType, req.CoachSsoID, req.CoachName)

	active := true
	if req.IsActive != nil {
		active = *req.IsActive
	}
	now := time.Now()
	item := &Extracurricular{
		ID:                newID("eksk"),
		Name:              name,
		Category:          strings.TrimSpace(req.Category),
		Description:       strings.TrimSpace(req.Description),
		ScheduleInfo:      schedInfo,
		ScheduleDays:      schedDays,
		ScheduleStartTime: schedStart,
		ScheduleEndTime:   schedEnd,
		ScheduleStartDate: schedStartDate,
		ScheduleEndDate:   schedEndDate,
		Location:          strings.TrimSpace(req.Location),
		AdvisorSsoID:      strings.TrimSpace(req.AdvisorSsoID),
		AdvisorName:       strings.TrimSpace(req.AdvisorName),
		CoachType:         coachType,
		CoachSsoID:        coachSsoID,
		CoachName:         coachName,
		Quota:             req.Quota,
		IsActive:          active,
		CreatedBySsoID:    strings.TrimSpace(actorID),
		CreatedAt:         now,
		UpdatedAt:         now,
	}
	if err := u.repo.CreateExtracurricular(ctx, item); err != nil {
		return nil, err
	}
	return item, nil
}

func (u *useCase) UpdateExtracurricular(ctx context.Context, id string, req SaveExtracurricularRequest) (*Extracurricular, error) {
	item, err := u.repo.GetExtracurricularByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if item == nil {
		return nil, errors.New("ekstrakurikuler tidak ditemukan")
	}
	if n := strings.TrimSpace(req.Name); n != "" {
		item.Name = n
	}
	if req.Quota < 0 {
		return nil, errors.New("kuota ekstrakurikuler tidak boleh negatif")
	}
	schedDays, schedStart, schedEnd, schedStartDate, schedEndDate, err := validateScheduleFields(
		req.ScheduleDays, req.ScheduleStartTime, req.ScheduleEndTime, req.ScheduleStartDate, req.ScheduleEndDate,
	)
	if err != nil {
		return nil, err
	}
	schedInfo := strings.TrimSpace(req.ScheduleInfo)
	if schedInfo == "" && schedDays != "" {
		schedInfo = formatScheduleSummary(parseScheduleDays(schedDays), schedStart, schedEnd)
	}
	coachType, coachSsoID, coachName := normalizeCoach(req.CoachType, req.CoachSsoID, req.CoachName)

	item.Category = strings.TrimSpace(req.Category)
	item.Description = strings.TrimSpace(req.Description)
	item.ScheduleInfo = schedInfo
	item.ScheduleDays = schedDays
	item.ScheduleStartTime = schedStart
	item.ScheduleEndTime = schedEnd
	item.ScheduleStartDate = schedStartDate
	item.ScheduleEndDate = schedEndDate
	item.Location = strings.TrimSpace(req.Location)
	item.AdvisorSsoID = strings.TrimSpace(req.AdvisorSsoID)
	item.AdvisorName = strings.TrimSpace(req.AdvisorName)
	item.CoachType = coachType
	item.CoachSsoID = coachSsoID
	item.CoachName = coachName
	item.Quota = req.Quota
	if req.IsActive != nil {
		item.IsActive = *req.IsActive
	}
	item.UpdatedAt = time.Now()

	if err := u.repo.UpdateExtracurricular(ctx, item); err != nil {
		return nil, err
	}
	return item, nil
}

func (u *useCase) DeleteExtracurricular(ctx context.Context, id string) error {
	item, err := u.repo.GetExtracurricularByID(ctx, id)
	if err != nil {
		return err
	}
	if item == nil {
		return errors.New("ekstrakurikuler tidak ditemukan")
	}
	return u.repo.DeleteExtracurricular(ctx, item.ID)
}

func (u *useCase) ListMyEnrollments(ctx context.Context, studentID, nisn string) ([]ExtracurricularEnrollment, error) {
	return u.repo.ListStudentEnrollments(ctx, studentID, nisn)
}

func (u *useCase) ListEnrollments(ctx context.Context, f EnrollmentFilter) ([]ExtracurricularEnrollment, error) {
	return u.repo.ListEnrollments(ctx, f)
}

func (u *useCase) EnrollStudentSelf(ctx context.Context, actorID, actorName, actorNISN, actorClass string, req EnrollSelfRequest) (*ExtracurricularEnrollment, error) {
	if strings.TrimSpace(actorID) == "" {
		return nil, errors.New("identitas siswa tidak valid")
	}
	ekskul, err := u.repo.GetExtracurricularByID(ctx, req.ExtracurricularID)
	if err != nil {
		return nil, err
	}
	if ekskul == nil || !ekskul.IsActive {
		return nil, errors.New("ekstrakurikuler tidak ditemukan atau sedang tidak aktif")
	}

	existing, err := u.repo.FindStudentEnrollment(ctx, ekskul.ID, actorID, actorNISN)
	if err != nil {
		return nil, err
	}
	if existing != nil && existing.Status == StatusApproved {
		return existing, nil
	}

	if ekskul.Quota > 0 {
		approvedCount, err := u.repo.CountEnrollmentsByStatus(ctx, ekskul.ID, StatusApproved)
		if err != nil {
			return nil, err
		}
		if approvedCount >= int64(ekskul.Quota) {
			return nil, errors.New("kuota peserta ekstrakurikuler ini sudah penuh")
		}
	}

	studentName := strings.TrimSpace(req.StudentName)
	if studentName == "" {
		studentName = strings.TrimSpace(actorName)
	}
	studentNISN := strings.TrimSpace(req.StudentNISN)
	if studentNISN == "" {
		studentNISN = strings.TrimSpace(actorNISN)
	}
	className := strings.TrimSpace(req.ClassName)
	if className == "" {
		className = strings.TrimSpace(actorClass)
	}

	now := time.Now()
	id := newID("eksen")
	if existing != nil {
		id = existing.ID
	}
	en := &ExtracurricularEnrollment{
		ID:                  id,
		ExtracurricularID:   ekskul.ID,
		ExtracurricularName: ekskul.Name,
		AcademicYear:        defaultYear(req.AcademicYear),
		Semester:            defaultSemester(req.Semester),
		StudentSsoID:        strings.TrimSpace(actorID),
		StudentNISN:         studentNISN,
		StudentName:         studentName,
		ClassName:           className,
		Status:              StatusPending,
		EnrolledByRole:      "SISWA",
		EnrolledBySsoID:     strings.TrimSpace(actorID),
		EnrolledByName:      studentName,
		Notes:               strings.TrimSpace(req.Notes),
		CreatedAt:           now,
		UpdatedAt:           now,
	}
	if err := u.repo.UpsertEnrollment(ctx, en); err != nil {
		return nil, err
	}
	return en, nil
}

func (u *useCase) EnrollStudentByStaff(ctx context.Context, actorID, actorName string, req EnrollByStaffRequest) (*ExtracurricularEnrollment, error) {
	if strings.TrimSpace(req.StudentSsoID) == "" || strings.TrimSpace(req.StudentName) == "" {
		return nil, errors.New("identitas siswa wajib dipilih terlebih dahulu")
	}
	ekskul, err := u.repo.GetExtracurricularByID(ctx, req.ExtracurricularID)
	if err != nil {
		return nil, err
	}
	if ekskul == nil {
		return nil, errors.New("ekstrakurikuler tidak ditemukan")
	}

	existing, err := u.repo.FindStudentEnrollment(ctx, ekskul.ID, req.StudentSsoID, req.StudentNISN)
	if err != nil {
		return nil, err
	}
	if ekskul.Quota > 0 && (existing == nil || existing.Status != StatusApproved) {
		approvedCount, err := u.repo.CountEnrollmentsByStatus(ctx, ekskul.ID, StatusApproved)
		if err != nil {
			return nil, err
		}
		if approvedCount >= int64(ekskul.Quota) {
			return nil, errors.New("kuota peserta ekstrakurikuler ini sudah penuh")
		}
	}

	now := time.Now()
	id := newID("eksen")
	if existing != nil {
		id = existing.ID
	}
	en := &ExtracurricularEnrollment{
		ID:                  id,
		ExtracurricularID:   ekskul.ID,
		ExtracurricularName: ekskul.Name,
		AcademicYear:        defaultYear(req.AcademicYear),
		Semester:            defaultSemester(req.Semester),
		StudentSsoID:        strings.TrimSpace(req.StudentSsoID),
		StudentNISN:         strings.TrimSpace(req.StudentNISN),
		StudentName:         strings.TrimSpace(req.StudentName),
		ClassName:           strings.TrimSpace(req.ClassName),
		Status:              StatusApproved,
		EnrolledByRole:      "GURU",
		EnrolledBySsoID:     strings.TrimSpace(actorID),
		EnrolledByName:      strings.TrimSpace(actorName),
		Notes:               strings.TrimSpace(req.Notes),
		ReviewedBySsoID:     strings.TrimSpace(actorID),
		ReviewedByName:      strings.TrimSpace(actorName),
		CreatedAt:           now,
		UpdatedAt:           now,
	}
	if err := u.repo.UpsertEnrollment(ctx, en); err != nil {
		return nil, err
	}
	return en, nil
}

func (u *useCase) ReviewEnrollment(ctx context.Context, actorID, actorName, id string, req ReviewEnrollmentRequest) (*ExtracurricularEnrollment, error) {
	en, err := u.repo.GetEnrollmentByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if en == nil {
		return nil, errors.New("data pendaftaran ekstrakurikuler tidak ditemukan")
	}

	status := strings.ToUpper(strings.TrimSpace(req.Status))
	if status != StatusApproved && status != StatusRejected {
		return nil, errors.New("status persetujuan harus APPROVED atau REJECTED")
	}

	if status == StatusApproved && en.Status != StatusApproved {
		if ekskul, eErr := u.repo.GetExtracurricularByID(ctx, en.ExtracurricularID); eErr == nil && ekskul != nil && ekskul.Quota > 0 {
			approvedCount, _ := u.repo.CountEnrollmentsByStatus(ctx, ekskul.ID, StatusApproved)
			if approvedCount >= int64(ekskul.Quota) {
				return nil, errors.New("kuota peserta ekstrakurikuler ini sudah penuh")
			}
		}
	}

	en.Status = status
	if strings.TrimSpace(req.Notes) != "" {
		en.Notes = strings.TrimSpace(req.Notes)
	}
	en.ReviewedBySsoID = strings.TrimSpace(actorID)
	en.ReviewedByName = strings.TrimSpace(actorName)
	en.UpdatedAt = time.Now()
	if err := u.repo.UpsertEnrollment(ctx, en); err != nil {
		return nil, err
	}
	return en, nil
}

func (u *useCase) RemoveEnrollment(ctx context.Context, actorID, actorRole, id string) error {
	en, err := u.repo.GetEnrollmentByID(ctx, id)
	if err != nil {
		return err
	}
	if en == nil {
		return errors.New("data pendaftaran ekstrakurikuler tidak ditemukan")
	}
	if !middleware.IsStaffRole(actorRole) && !strings.EqualFold(en.StudentSsoID, actorID) {
		return errors.New("akses ditolak: hanya dapat membatalkan pendaftaran milik sendiri")
	}
	return u.repo.DeleteEnrollment(ctx, en.ID)
}

func resolveSessionTimes(ek *Extracurricular, rawStart, rawEnd string) (string, string, error) {
	st := strings.TrimSpace(rawStart)
	et := strings.TrimSpace(rawEnd)
	if st == "" {
		if ek != nil && ek.ScheduleStartTime != "" {
			st = ek.ScheduleStartTime
		} else {
			st = "14:00"
		}
	}
	if et == "" {
		if ek != nil && ek.ScheduleEndTime != "" {
			et = ek.ScheduleEndTime
		} else {
			et = "16:00"
		}
	}
	if !hhmmRegex.MatchString(st) || !hhmmRegex.MatchString(et) {
		return "", "", errors.New("format jam tidak valid (gunakan HH:MM)")
	}
	if et < st {
		return "", "", errors.New("jam selesai tidak boleh lebih awal dari jam mulai")
	}
	return st, et, nil
}

func buildCalendarDescription(baseDesc string, ek *Extracurricular) string {
	parts := make([]string, 0, 3)
	if d := strings.TrimSpace(baseDesc); d != "" {
		parts = append(parts, d)
	}
	if ek != nil {
		if strings.TrimSpace(ek.AdvisorName) != "" {
			parts = append(parts, "Pembina: "+strings.TrimSpace(ek.AdvisorName))
		}
		if strings.TrimSpace(ek.CoachName) != "" {
			label := "Pelatih: " + strings.TrimSpace(ek.CoachName)
			if strings.ToUpper(strings.TrimSpace(ek.CoachType)) == CoachTypeManual && strings.TrimSpace(ek.CoachSsoID) == "" {
				label += " (Pelatih Luar)"
			}
			parts = append(parts, label)
		}
	}
	return strings.Join(parts, "\n")
}

func (u *useCase) ListSessions(ctx context.Context, f SessionFilter) ([]ExtracurricularSession, error) {
	return u.repo.ListSessions(ctx, f)
}

func (u *useCase) CreateSession(ctx context.Context, actorID, actorName string, req SaveSessionRequest) (*ExtracurricularSession, error) {
	ek, err := u.repo.GetExtracurricularByID(ctx, req.ExtracurricularID)
	if err != nil {
		return nil, err
	}
	if ek == nil {
		return nil, errors.New("ekstrakurikuler tidak ditemukan")
	}
	dateStr := strings.TrimSpace(req.SessionDate)
	if _, err := time.Parse("2006-01-02", dateStr); err != nil {
		return nil, errors.New("tanggal sesi tidak valid (gunakan YYYY-MM-DD)")
	}
	st, et, err := resolveSessionTimes(ek, req.StartTime, req.EndTime)
	if err != nil {
		return nil, err
	}
	title := strings.TrimSpace(req.Title)
	if title == "" {
		if req.IsCancelled {
			title = "[Diliburkan] Latihan " + ek.Name
		} else {
			title = "Latihan " + ek.Name
		}
	}
	location := strings.TrimSpace(req.Location)
	if location == "" {
		location = ek.Location
	}
	now := time.Now()
	s := &ExtracurricularSession{
		ID:                  newID("eksses"),
		ExtracurricularID:   ek.ID,
		ExtracurricularName: ek.Name,
		Title:               title,
		SessionDate:         dateStr,
		StartTime:           st,
		EndTime:             et,
		Location:            location,
		Notes:               strings.TrimSpace(req.Notes),
		IsCancelled:         req.IsCancelled,
		CreatedBySsoID:      strings.TrimSpace(actorID),
		CreatedByName:       strings.TrimSpace(actorName),
		CreatedAt:           now,
		UpdatedAt:           now,
	}
	if err := u.repo.CreateSession(ctx, s); err != nil {
		return nil, err
	}
	return s, nil
}

func (u *useCase) UpdateSession(ctx context.Context, id string, req SaveSessionRequest) (*ExtracurricularSession, error) {
	s, err := u.repo.GetSessionByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if s == nil {
		return nil, errors.New("jadwal sesi ekstrakurikuler tidak ditemukan")
	}
	ekID := strings.TrimSpace(req.ExtracurricularID)
	if ekID == "" {
		ekID = s.ExtracurricularID
	}
	ek, err := u.repo.GetExtracurricularByID(ctx, ekID)
	if err != nil {
		return nil, err
	}
	if ek == nil {
		return nil, errors.New("ekstrakurikuler tidak ditemukan")
	}
	dateStr := strings.TrimSpace(req.SessionDate)
	if dateStr == "" {
		dateStr = s.SessionDate
	}
	if _, err := time.Parse("2006-01-02", dateStr); err != nil {
		return nil, errors.New("tanggal sesi tidak valid (gunakan YYYY-MM-DD)")
	}
	st, et, err := resolveSessionTimes(ek, req.StartTime, req.EndTime)
	if err != nil {
		return nil, err
	}
	title := strings.TrimSpace(req.Title)
	if title == "" {
		if req.IsCancelled {
			title = "[Diliburkan] Latihan " + ek.Name
		} else {
			title = "Latihan " + ek.Name
		}
	}
	location := strings.TrimSpace(req.Location)
	if location == "" {
		location = ek.Location
	}

	s.ExtracurricularID = ek.ID
	s.ExtracurricularName = ek.Name
	s.Title = title
	s.SessionDate = dateStr
	s.StartTime = st
	s.EndTime = et
	s.Location = location
	s.Notes = strings.TrimSpace(req.Notes)
	s.IsCancelled = req.IsCancelled
	s.UpdatedAt = time.Now()
	if err := u.repo.UpdateSession(ctx, s); err != nil {
		return nil, err
	}
	return s, nil
}

func (u *useCase) DeleteSession(ctx context.Context, id string) error {
	s, err := u.repo.GetSessionByID(ctx, id)
	if err != nil {
		return err
	}
	if s == nil {
		return errors.New("jadwal sesi ekstrakurikuler tidak ditemukan")
	}
	return u.repo.DeleteSession(ctx, s.ID)
}

func (u *useCase) ListCalendarEvents(ctx context.Context, studentID, nisn string, f CalendarFilter) ([]ExtracurricularCalendarEvent, error) {
	now := time.Now().In(wibZone)
	defaultFrom := time.Date(now.Year(), now.Month()-1, 1, 0, 0, 0, 0, wibZone)
	defaultTo := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, wibZone).AddDate(0, 3, 0)

	fromDate := defaultFrom
	if raw := strings.TrimSpace(f.FromDate); raw != "" {
		if parsed, err := time.ParseInLocation("2006-01-02", raw, wibZone); err == nil {
			fromDate = parsed
		}
	}
	toDate := defaultTo
	if raw := strings.TrimSpace(f.ToDate); raw != "" {
		if parsed, err := time.ParseInLocation("2006-01-02", raw, wibZone); err == nil {
			toDate = parsed
		}
	}
	if toDate.Before(fromDate) {
		fromDate, toDate = toDate, fromDate
	}
	// Batasi rentang maksimal 180 hari
	if toDate.Sub(fromDate) > 180*24*time.Hour {
		toDate = fromDate.AddDate(0, 0, 180)
	}
	fromStr := fromDate.Format("2006-01-02")
	toStr := toDate.Format("2006-01-02")

	ekskuls, err := u.repo.ListExtracurriculars(ctx, true)
	if err != nil {
		return nil, err
	}

	filterEkID := strings.TrimSpace(f.ExtracurricularID)
	ekMap := make(map[string]Extracurricular, len(ekskuls))
	filteredEkskuls := make([]Extracurricular, 0, len(ekskuls))
	for _, ek := range ekskuls {
		ekMap[ek.ID] = ek
		if filterEkID != "" && ek.ID != filterEkID {
			continue
		}
		filteredEkskuls = append(filteredEkskuls, ek)
	}

	enrollMap := make(map[string]string)
	if strings.TrimSpace(studentID) != "" || strings.TrimSpace(nisn) != "" {
		if mine, mErr := u.repo.ListStudentEnrollments(ctx, studentID, nisn); mErr == nil {
			for _, en := range mine {
				st := strings.ToUpper(strings.TrimSpace(en.Status))
				if st == StatusApproved || st == StatusPending {
					enrollMap[en.ExtracurricularID] = st
				}
			}
		}
	}

	sessions, err := u.repo.ListSessions(ctx, SessionFilter{
		ExtracurricularID: filterEkID,
		FromDate:          fromStr,
		ToDate:            toStr,
	})
	if err != nil {
		return nil, err
	}
	hasSessionByKey := make(map[string]bool, len(sessions))
	for _, s := range sessions {
		hasSessionByKey[s.ExtracurricularID+"|"+s.SessionDate] = true
	}

	out := make([]ExtracurricularCalendarEvent, 0)

	// 1. Ekspansi jadwal rutin mingguan
	for _, ek := range filteredEkskuls {
		enrollStatus := enrollMap[ek.ID]
		isEnrolled := enrollStatus != ""
		if f.EnrolledOnly && !isEnrolled {
			continue
		}
		days := parseScheduleDays(ek.ScheduleDays)
		if len(days) == 0 {
			continue
		}
		daySet := make(map[int]bool, len(days))
		for _, d := range days {
			daySet[d] = true
		}
		effFrom := fromDate
		if ek.ScheduleStartDate != "" {
			if p, err := time.ParseInLocation("2006-01-02", ek.ScheduleStartDate, wibZone); err == nil && p.After(effFrom) {
				effFrom = p
			}
		}
		effTo := toDate
		if ek.ScheduleEndDate != "" {
			if p, err := time.ParseInLocation("2006-01-02", ek.ScheduleEndDate, wibZone); err == nil && p.Before(effTo) {
				effTo = p
			}
		}
		if effTo.Before(effFrom) {
			continue
		}

		st := ek.ScheduleStartTime
		if st == "" {
			st = "14:00"
		}
		et := ek.ScheduleEndTime
		if et == "" {
			et = "16:00"
		}
		ct := ek.CoachType
		if ct == "" {
			if ek.CoachSsoID != "" {
				ct = CoachTypeSSO
			} else {
				ct = CoachTypeManual
			}
		}
		desc := buildCalendarDescription(ek.Description, &ek)
		ekCopy := ek
		for cur := effFrom; !cur.After(effTo); cur = cur.AddDate(0, 0, 1) {
			if !daySet[isoWeekday(cur.Weekday())] {
				continue
			}
			ds := cur.Format("2006-01-02")
			if hasSessionByKey[ek.ID+"|"+ds] {
				continue
			}
			out = append(out, ExtracurricularCalendarEvent{
				ID:                  "eksk-rutin-" + ekCopy.ID + "-" + ds,
				ExtracurricularID:   ekCopy.ID,
				ExtracurricularName: ekCopy.Name,
				Category:            "EKSKUL",
				EkskulCategory:      ekCopy.Category,
				Title:               "Latihan " + ekCopy.Name,
				Description:         desc,
				StartDate:           ds,
				EndDate:             ds,
				StartTime:           st,
				EndTime:             et,
				IsAllDay:            false,
				Location:            ekCopy.Location,
				CoachName:           ekCopy.CoachName,
				CoachType:           ct,
				AdvisorName:         ekCopy.AdvisorName,
				SourceType:          CalendarSourceRutin,
				IsCancelled:         false,
				IsEnrolled:          isEnrolled,
				EnrollmentStatus:    enrollStatus,
				Audience:            "SISWA",
			})
		}
	}

	// 2. Tambahkan sesi khusus / override tanggal tertentu
	for _, s := range sessions {
		enrollStatus := enrollMap[s.ExtracurricularID]
		isEnrolled := enrollStatus != ""
		if f.EnrolledOnly && !isEnrolled {
			continue
		}
		ek, ok := ekMap[s.ExtracurricularID]
		var ekPtr *Extracurricular
		ekCat := ""
		coachName := ""
		coachType := CoachTypeManual
		advisorName := ""
		if ok {
			ekCopy := ek
			ekPtr = &ekCopy
			ekCat = ek.Category
			coachName = ek.CoachName
			advisorName = ek.AdvisorName
			if ek.CoachType != "" {
				coachType = ek.CoachType
			} else if ek.CoachSsoID != "" {
				coachType = CoachTypeSSO
			}
		}
		baseDesc := s.Notes
		if s.IsCancelled && baseDesc == "" {
			baseDesc = "Latihan pada tanggal ini diliburkan oleh pembina/admin."
		}
		out = append(out, ExtracurricularCalendarEvent{
			ID:                  "eksk-ses-" + s.ID,
			SessionID:           s.ID,
			ExtracurricularID:   s.ExtracurricularID,
			ExtracurricularName: s.ExtracurricularName,
			Category:            "EKSKUL",
			EkskulCategory:      ekCat,
			Title:               s.Title,
			Description:         buildCalendarDescription(baseDesc, ekPtr),
			StartDate:           s.SessionDate,
			EndDate:             s.SessionDate,
			StartTime:           s.StartTime,
			EndTime:             s.EndTime,
			IsAllDay:            false,
			Location:            s.Location,
			CoachName:           coachName,
			CoachType:           coachType,
			AdvisorName:         advisorName,
			SourceType:          CalendarSourceKhusus,
			IsCancelled:         s.IsCancelled,
			IsEnrolled:          isEnrolled,
			EnrollmentStatus:    enrollStatus,
			Audience:            "SISWA",
		})
	}

	sort.Slice(out, func(i, j int) bool {
		if out[i].StartDate != out[j].StartDate {
			return out[i].StartDate < out[j].StartDate
		}
		if out[i].StartTime != out[j].StartTime {
			return out[i].StartTime < out[j].StartTime
		}
		return out[i].ExtracurricularName < out[j].ExtracurricularName
	})

	return out, nil
}
