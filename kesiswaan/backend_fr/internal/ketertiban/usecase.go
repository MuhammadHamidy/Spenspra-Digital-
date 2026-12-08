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
		return "2026/2027"
	}
	return v
}

func defaultSemester(v string) string {
	v = strings.ToUpper(strings.TrimSpace(v))
	if v == "" {
		return "GANJIL"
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
	code := NormalizeCategoryCode(req.Code)
	name := strings.TrimSpace(req.CategoryName)
	if code == "" || name == "" {
		return nil, errors.New("kode dan nama jenis pelanggaran wajib diisi")
	}
	level, err := NormalizeViolationLevel(req.Level)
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

	return &StudentViolationRecap{
		TotalPoints:    totalPoints,
		TotalCount:     len(list),
		ThresholdAlert: EvaluatePointThreshold(totalPoints),
		Violations:     list,
	}, nil
}

func (u *useCase) RecordViolation(ctx context.Context, actorID, actorName string, req RecordViolationRequest) (*RecordViolationResponse, error) {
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
		ActionTaken:     strings.TrimSpace(req.ActionTaken),
		EvidenceURL:     strings.TrimSpace(req.EvidenceURL),
		RecordedBySsoID: strings.TrimSpace(actorID),
		RecordedByName:  strings.TrimSpace(actorName),
		CreatedAt:       now,
		UpdatedAt:       now,
	}

	if err := u.repo.CreateViolation(ctx, violation); err != nil {
		return nil, err
	}

	totalPoints, _ := u.repo.SumStudentPoints(ctx, violation.StudentSsoID, violation.StudentNISN, year, sem)
	return &RecordViolationResponse{
		Violation:      violation,
		ThresholdAlert: EvaluatePointThreshold(totalPoints),
	}, nil
}

func (u *useCase) DeleteViolation(ctx context.Context, id string) error {
	if strings.TrimSpace(id) == "" {
		return errors.New("id catatan pelanggaran wajib diisi")
	}
	return u.repo.DeleteViolation(ctx, id)
}

func (u *useCase) GetDisciplineSummary(ctx context.Context, academicYear, semester string) (*DisciplineSummary, error) {
	return u.repo.GetDisciplineSummary(ctx, academicYear, semester)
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
		ID:              newID("achv"),
		AcademicYear:    defaultYear(req.AcademicYear),
		Semester:        defaultSemester(req.Semester),
		StudentSsoID:    strings.TrimSpace(req.StudentSsoID),
		StudentNISN:     strings.TrimSpace(req.StudentNISN),
		StudentName:     strings.TrimSpace(req.StudentName),
		ClassName:       strings.TrimSpace(req.ClassName),
		Title:           strings.TrimSpace(req.Title),
		Level:           lvl,
		RankOrPredicate: strings.TrimSpace(req.RankOrPredicate),
		AchievedDate:    todayDate(req.AchievedDate),
		Organizer:       strings.TrimSpace(req.Organizer),
		CertificateURL:  strings.TrimSpace(req.CertificateURL),
		Notes:           strings.TrimSpace(req.Notes),
		VerifiedBySsoID: strings.TrimSpace(actorID),
		VerifiedByName:  strings.TrimSpace(actorName),
		CreatedAt:       now,
		UpdatedAt:       now,
	}

	if err := u.repo.CreateAchievement(ctx, ach); err != nil {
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
