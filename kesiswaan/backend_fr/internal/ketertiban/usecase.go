package ketertiban

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"
)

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

func todayDate(v string) string {
	v = strings.TrimSpace(v)
	if v != "" {
		return v
	}
	return time.Now().Format("2006-01-02")
}

func (u *useCase) ListCategories(ctx context.Context, activeOnly bool) ([]DisciplineCategory, error) {
	return u.repo.ListCategories(ctx, activeOnly)
}

func (u *useCase) CreateCategory(ctx context.Context, actorID, actorName string, req SaveCategoryRequest) (*DisciplineCategory, error) {
	name := strings.TrimSpace(req.CategoryName)
	if name == "" {
		return nil, errors.New("nama jenis pelanggaran wajib diisi")
	}
	code := NormalizeCategoryCode(req.Code)
	if code == "" {
		b := make([]byte, 3)
		if _, err := rand.Read(b); err != nil {
			code = fmt.Sprintf("PLG-%d", time.Now().UnixNano()%1000000)
		} else {
			code = "PLG-" + strings.ToUpper(hex.EncodeToString(b))
		}
	}
	rawLevel := strings.TrimSpace(req.Level)
	if rawLevel == "" {
		rawLevel = LevelRingan
	}
	level, err := NormalizeViolationLevel(rawLevel)
	if err != nil {
		return nil, err
	}
	if req.DefaultPoints < 0 {
		return nil, errors.New("poin pelanggaran tidak boleh negatif")
	}

	active := true
	if req.IsActive != nil {
		active = *req.IsActive
	}
	now := time.Now()
	cat := &DisciplineCategory{
		ID:             newID("dcat"),
		Code:           code,
		CategoryName:   name,
		Level:          level,
		DefaultPoints:  req.DefaultPoints,
		Description:    strings.TrimSpace(req.Description),
		ManagedBySsoID: strings.TrimSpace(actorID),
		ManagedByName:  strings.TrimSpace(actorName),
		IsActive:       active,
		CreatedAt:      now,
		UpdatedAt:      now,
	}
	if err := u.repo.CreateCategory(ctx, cat); err != nil {
		msg := strings.ToLower(err.Error())
		if strings.Contains(msg, "duplicate") || strings.Contains(msg, "unique") {
			return nil, errors.New("kode jenis pelanggaran sudah digunakan, silakan gunakan kode lain")
		}
		return nil, err
	}
	return cat, nil
}

func (u *useCase) UpdateCategory(ctx context.Context, id string, req SaveCategoryRequest) (*DisciplineCategory, error) {
	cat, err := u.repo.GetCategoryByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if cat == nil {
		return nil, errors.New("kategori pelanggaran tidak ditemukan")
	}

	if c := NormalizeCategoryCode(req.Code); c != "" {
		cat.Code = c
	}
	if n := strings.TrimSpace(req.CategoryName); n != "" {
		cat.CategoryName = n
	}
	if strings.TrimSpace(req.Level) != "" {
		lvl, err := NormalizeViolationLevel(req.Level)
		if err != nil {
			return nil, err
		}
		cat.Level = lvl
	}
	if req.DefaultPoints >= 0 {
		cat.DefaultPoints = req.DefaultPoints
	}
	cat.Description = strings.TrimSpace(req.Description)
	if req.IsActive != nil {
		cat.IsActive = *req.IsActive
	}
	cat.UpdatedAt = time.Now()

	if err := u.repo.UpdateCategory(ctx, cat); err != nil {
		return nil, err
	}
	return cat, nil
}

func (u *useCase) DeleteCategory(ctx context.Context, id string) error {
	cat, err := u.repo.GetCategoryByID(ctx, id)
	if err != nil {
		return err
	}
	if cat == nil {
		return errors.New("kategori pelanggaran tidak ditemukan")
	}
	return u.repo.DeleteCategory(ctx, cat.ID)
}

func (u *useCase) GetSettings(ctx context.Context) (*DisciplineSettings, error) {
	cfg, err := u.repo.GetSettings(ctx)
	if err != nil || cfg == nil {
		return &DisciplineSettings{
			ID:               "default",
			RedThreshold:     100,
			WarningThreshold: 50,
		}, nil
	}
	return cfg, nil
}

func (u *useCase) UpdateSettings(ctx context.Context, actorID, actorName string, req UpdateDisciplineSettingsRequest) (*DisciplineSettings, error) {
	if req.RedThreshold < 10 || req.RedThreshold > 10000 {
		return nil, errors.New("batas poin status merah harus antara 10 sampai 10.000")
	}
	warn := req.WarningThreshold
	if warn <= 0 || warn >= req.RedThreshold {
		warn = req.RedThreshold / 2
		if warn < 1 {
			warn = 1
		}
	}
	cfg := &DisciplineSettings{
		ID:               "default",
		RedThreshold:     req.RedThreshold,
		WarningThreshold: warn,
		IsConfigured:     true,
		UpdatedBySsoID:   strings.TrimSpace(actorID),
		UpdatedByName:    strings.TrimSpace(actorName),
		UpdatedAt:        time.Now(),
	}
	if err := u.repo.SaveSettings(ctx, cfg); err != nil {
		return nil, err
	}
	return cfg, nil
}

func (u *useCase) ListViolations(ctx context.Context, f ViolationFilter) ([]StudentViolation, error) {
	return u.repo.ListViolations(ctx, f)
}

func (u *useCase) GetMyViolations(ctx context.Context, studentID, nisn, academicYear, semester string) (*StudentViolationRecap, error) {
	list, err := u.repo.ListViolations(ctx, ViolationFilter{
		StudentID:    studentID,
		NISN:         nisn,
		AcademicYear: academicYear,
		Semester:     semester,
	})
	if err != nil {
		return nil, err
	}

	totalPoints := 0
	for _, v := range list {
		totalPoints += v.Points
	}

	cfg, _ := u.GetSettings(ctx)
	return &StudentViolationRecap{
		TotalPoints:    totalPoints,
		TotalCount:     len(list),
		ThresholdAlert: EvaluatePointThresholdWithConfig(totalPoints, cfg.RedThreshold, cfg.WarningThreshold),
		Violations:     list,
	}, nil
}

func (u *useCase) RecordViolation(ctx context.Context, actorID, actorName string, req RecordViolationRequest) (*RecordViolationResponse, error) {
	cfg, _ := u.GetSettings(ctx)
	if cfg == nil || !cfg.IsConfigured {
		return nil, errors.New("batas toleransi poin pelanggaran belum diatur. Atur dan simpan batas toleransi terlebih dahulu sebelum mencatat pelanggaran siswa")
	}
	if strings.TrimSpace(req.StudentSsoID) == "" || strings.TrimSpace(req.StudentName) == "" {
		return nil, errors.New("identitas siswa wajib dipilih terlebih dahulu")
	}
	if strings.TrimSpace(req.CategoryID) == "" {
		return nil, errors.New("kategori pelanggaran wajib dipilih dari katalog")
	}

	cat, err := u.repo.GetCategoryByID(ctx, req.CategoryID)
	if err != nil {
		return nil, err
	}
	if cat == nil {
		return nil, errors.New("kategori pelanggaran tidak ditemukan di katalog")
	}

	points := cat.DefaultPoints
	if req.Points != nil && *req.Points >= 0 {
		points = *req.Points
	}

	reporterID := strings.TrimSpace(req.ReporterTeacherSsoID)
	if reporterID == "" {
		reporterID = strings.TrimSpace(actorID)
	}
	reporterName := strings.TrimSpace(req.ReporterTeacherName)
	if reporterName == "" {
		reporterName = strings.TrimSpace(actorName)
	}

	actionTaken := strings.TrimSpace(req.ActionTaken)
	if actionTaken == "" {
		actionTaken = strings.TrimSpace(req.PunishmentNotes)
	}

	year := defaultYear(req.AcademicYear)
	sem := defaultSemester(req.Semester)
	now := time.Now()
	violation := &StudentViolation{
		ID:              newID("viol"),
		AcademicYear:    year,
		Semester:        sem,
		StudentSsoID:    strings.TrimSpace(req.StudentSsoID),
		StudentNISN:     strings.TrimSpace(req.StudentNISN),
		StudentName:     strings.TrimSpace(req.StudentName),
		ClassName:       strings.TrimSpace(req.ClassName),
		CategoryID:      cat.ID,
		CategoryCode:    cat.Code,
		CategoryName:    cat.CategoryName,
		Level:           cat.Level,
		Points:          points,
		IncidentDate:    todayDate(req.IncidentDate),
		Description:     strings.TrimSpace(req.Description),
		ActionTaken:     actionTaken,
		EvidenceURL:     strings.TrimSpace(req.EvidenceURL),
		RecordedBySsoID: reporterID,
		RecordedByName:  reporterName,
		CreatedAt:       now,
		UpdatedAt:       now,
	}

	if err := u.repo.CreateViolation(ctx, violation); err != nil {
		return nil, err
	}

	cfg, _ = u.GetSettings(ctx)
	totalPoints, _ := u.repo.SumStudentPoints(ctx, violation.StudentSsoID, violation.StudentNISN, year, sem)
	return &RecordViolationResponse{
		Violation:      violation,
		ThresholdAlert: EvaluatePointThresholdWithConfig(totalPoints, cfg.RedThreshold, cfg.WarningThreshold),
	}, nil
}

func (u *useCase) DeleteViolation(ctx context.Context, id string) error {
	if strings.TrimSpace(id) == "" {
		return errors.New("id catatan pelanggaran wajib diisi")
	}
	return u.repo.DeleteViolation(ctx, id)
}

func (u *useCase) GetDisciplineSummary(ctx context.Context, academicYear, semester string) (*DisciplineSummary, error) {
	sum, err := u.repo.GetDisciplineSummary(ctx, academicYear, semester)
	if err != nil || sum == nil {
		return sum, err
	}
	cfg, _ := u.GetSettings(ctx)
	sum.RedThreshold = cfg.RedThreshold
	sum.WarningThreshold = cfg.WarningThreshold
	sum.IsConfigured = cfg.IsConfigured

	standings, sErr := u.repo.ListStudentStandings(ctx, academicYear, semester)
	if sErr == nil {
		redStudents := make([]StudentDisciplineStanding, 0)
		for i := range standings {
			alert := EvaluatePointThresholdWithConfig(standings[i].TotalPoints, cfg.RedThreshold, cfg.WarningThreshold)
			standings[i].IsRedStatus = alert.IsRedStatus
			standings[i].Status = alert.Status
			if alert.IsRedStatus {
				redStudents = append(redStudents, standings[i])
			}
		}
		sum.StudentStandings = standings
		sum.RedStudents = redStudents
		sum.RedAlertCount = len(redStudents)
	}
	return sum, nil
}

func (u *useCase) ListAchievements(ctx context.Context, f AchievementFilter) ([]StudentAchievement, error) {
	return u.repo.ListAchievements(ctx, f)
}

func (u *useCase) GetMyAchievements(ctx context.Context, studentID, nisn string) ([]StudentAchievement, error) {
	return u.repo.ListAchievements(ctx, AchievementFilter{
		StudentID: studentID,
		NISN:      nisn,
	})
}

func normalizeAchievementCategoryType(raw string) string {
	s := strings.ToUpper(strings.TrimSpace(raw))
	if s == "AKADEMIK" || s == "ACADEMIC" {
		return "AKADEMIK"
	}
	return "NON_AKADEMIK"
}

func (u *useCase) RecordAchievement(ctx context.Context, actorID, actorName string, req SaveAchievementRequest) (*StudentAchievement, error) {
	if strings.TrimSpace(req.StudentSsoID) == "" || strings.TrimSpace(req.StudentName) == "" {
		return nil, errors.New("siswa peraih prestasi wajib dipilih")
	}
	if strings.TrimSpace(req.Title) == "" {
		return nil, errors.New("judul prestasi/kejuaraan wajib diisi")
	}
	lvl, err := NormalizeAchievementLevel(req.Level)
	if err != nil {
		return nil, err
	}

	now := time.Now()
	ach := &StudentAchievement{
		ID:                  newID("achv"),
		AcademicYear:        defaultYear(req.AcademicYear),
		Semester:            defaultSemester(req.Semester),
		StudentSsoID:        strings.TrimSpace(req.StudentSsoID),
		StudentNISN:         strings.TrimSpace(req.StudentNISN),
		StudentName:         strings.TrimSpace(req.StudentName),
		ClassName:           strings.TrimSpace(req.ClassName),
		CategoryType:        normalizeAchievementCategoryType(req.CategoryType),
		SubjectCode:         strings.TrimSpace(req.SubjectCode),
		SubjectName:         strings.TrimSpace(req.SubjectName),
		ExtracurricularID:   strings.TrimSpace(req.ExtracurricularID),
		ExtracurricularName: strings.TrimSpace(req.ExtracurricularName),
		TargetApproverSsoID: strings.TrimSpace(req.TargetApproverSsoID),
		TargetApproverName:  strings.TrimSpace(req.TargetApproverName),
		Title:               strings.TrimSpace(req.Title),
		Level:               lvl,
		RankOrPredicate:     strings.TrimSpace(req.RankOrPredicate),
		AchievedDate:        todayDate(req.AchievedDate),
		Organizer:           strings.TrimSpace(req.Organizer),
		CertificateURL:      strings.TrimSpace(req.CertificateURL),
		CertificateFileName: strings.TrimSpace(req.CertificateFileName),
		CertificateMimeType: strings.TrimSpace(req.CertificateMimeType),
		Notes:               strings.TrimSpace(req.Notes),
		ApprovalStatus:      ApprovalApproved,
		SubmittedByRole:     "GURU",
		SubmittedBySsoID:    strings.TrimSpace(actorID),
		SubmittedByName:     strings.TrimSpace(actorName),
		ReviewedAt:          &now,
		VerifiedBySsoID:     strings.TrimSpace(actorID),
		VerifiedByName:      strings.TrimSpace(actorName),
		CreatedAt:           now,
		UpdatedAt:           now,
	}

	if err := u.repo.CreateAchievement(ctx, ach); err != nil {
		return nil, err
	}
	return ach, nil
}

func (u *useCase) SubmitStudentAchievement(ctx context.Context, actorID, actorName, actorNISN, actorClass string, req SaveAchievementRequest) (*StudentAchievement, error) {
	if strings.TrimSpace(actorID) == "" {
		return nil, errors.New("identitas siswa tidak valid")
	}
	if strings.TrimSpace(req.Title) == "" {
		return nil, errors.New("judul prestasi/kejuaraan wajib diisi")
	}
	lvl, err := NormalizeAchievementLevel(req.Level)
	if err != nil {
		return nil, err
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
	ach := &StudentAchievement{
		ID:                  newID("achv"),
		AcademicYear:        defaultYear(req.AcademicYear),
		Semester:            defaultSemester(req.Semester),
		StudentSsoID:        strings.TrimSpace(actorID),
		StudentNISN:         studentNISN,
		StudentName:         studentName,
		ClassName:           className,
		CategoryType:        normalizeAchievementCategoryType(req.CategoryType),
		SubjectCode:         strings.TrimSpace(req.SubjectCode),
		SubjectName:         strings.TrimSpace(req.SubjectName),
		ExtracurricularID:   strings.TrimSpace(req.ExtracurricularID),
		ExtracurricularName: strings.TrimSpace(req.ExtracurricularName),
		TargetApproverSsoID: strings.TrimSpace(req.TargetApproverSsoID),
		TargetApproverName:  strings.TrimSpace(req.TargetApproverName),
		Title:               strings.TrimSpace(req.Title),
		Level:               lvl,
		RankOrPredicate:     strings.TrimSpace(req.RankOrPredicate),
		AchievedDate:        todayDate(req.AchievedDate),
		Organizer:           strings.TrimSpace(req.Organizer),
		CertificateURL:      strings.TrimSpace(req.CertificateURL),
		CertificateFileName: strings.TrimSpace(req.CertificateFileName),
		CertificateMimeType: strings.TrimSpace(req.CertificateMimeType),
		Notes:               strings.TrimSpace(req.Notes),
		ApprovalStatus:      ApprovalPending,
		SubmittedByRole:     "SISWA",
		SubmittedBySsoID:    strings.TrimSpace(actorID),
		SubmittedByName:     studentName,
		CreatedAt:           now,
		UpdatedAt:           now,
	}

	if err := u.repo.CreateAchievement(ctx, ach); err != nil {
		return nil, err
	}
	return ach, nil
}

func (u *useCase) ReviewAchievement(ctx context.Context, actorID, actorName, id string, req ReviewAchievementRequest) (*StudentAchievement, error) {
	ach, err := u.repo.GetAchievementByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if ach == nil {
		return nil, errors.New("catatan prestasi tidak ditemukan")
	}
	status := strings.ToUpper(strings.TrimSpace(req.Status))
	if status != ApprovalApproved && status != ApprovalRejected {
		return nil, errors.New("status persetujuan prestasi harus APPROVED atau REJECTED")
	}
	now := time.Now()
	ach.ApprovalStatus = status
	ach.RejectionReason = strings.TrimSpace(req.RejectionReason)
	if status == ApprovalApproved {
		ach.RejectionReason = ""
	}
	ach.VerifiedBySsoID = strings.TrimSpace(actorID)
	ach.VerifiedByName = strings.TrimSpace(actorName)
	ach.ReviewedAt = &now
	ach.UpdatedAt = now
	if err := u.repo.UpdateAchievement(ctx, ach); err != nil {
		return nil, err
	}
	return ach, nil
}

func (u *useCase) DeleteAchievement(ctx context.Context, id string) error {
	if strings.TrimSpace(id) == "" {
		return errors.New("id catatan prestasi wajib diisi")
	}
	return u.repo.DeleteAchievement(ctx, id)
}
