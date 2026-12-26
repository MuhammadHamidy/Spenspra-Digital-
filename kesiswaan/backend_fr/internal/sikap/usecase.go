package sikap

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/middleware"
)

type useCase struct {
	repo Repository
}

func NewUseCase(repo Repository) UseCase {
	return &useCase{repo: repo}
}

func newID(prefix string) string {
	b := make([]byte, 8)
	if _, err := rand.Read(b); err != nil {
		return fmt.Sprintf("%s_%d", prefix, time.Now().UnixNano())
	}
	return prefix + "_" + hex.EncodeToString(b)
}

func defaultAcademicPeriod(now time.Time) (string, string) {
	year := now.Year()
	month := now.Month()
	if month >= time.July {
		return fmt.Sprintf("%d/%d", year, year+1), "GANJIL"
	}
	return fmt.Sprintf("%d/%d", year-1, year), "GENAP"
}

func normalizeAspect(raw string) (string, error) {
	clean := strings.ToUpper(strings.TrimSpace(raw))
	if clean == "" {
		return AspectSosial, nil
	}
	switch clean {
	case AspectSpiritual, AspectSosial:
		return clean, nil
	default:
		return "", errors.New("aspek sikap harus bernilai SPIRITUAL atau SOSIAL")
	}
}

func normalizePredicate(raw string) (string, error) {
	clean := strings.ToUpper(strings.TrimSpace(raw))
	clean = strings.ReplaceAll(clean, " ", "_")
	if clean == "" {
		return PredicateSangatBaik, nil
	}
	switch clean {
	case PredicateSangatBaik, "POSITIF", "PERILAKU_SANGAT_BAIK":
		return PredicateSangatBaik, nil
	case PredicateBaik:
		return PredicateBaik, nil
	case PredicatePerluBimbingan, "TIDAK_BAIK", "PERILAKU_TIDAK_BAIK", "KURANG_BAIK", "NEGATIF":
		return PredicatePerluBimbingan, nil
	default:
		return "", errors.New("kategori perilaku harus bernilai SANGAT_BAIK (Perilaku Sangat Baik) atau PERLU_BIMBINGAN (Perilaku Tidak Baik)")
	}
}

func normalizeJournalDate(raw string) (string, error) {
	clean := strings.TrimSpace(raw)
	if clean == "" {
		return time.Now().Format("2006-01-02"), nil
	}
	if _, err := time.Parse("2006-01-02", clean); err != nil {
		return "", errors.New("format tanggal jurnal sikap harus YYYY-MM-DD")
	}
	return clean, nil
}

func computeSummary(entries []StudentAttitudeJournal) AttitudeSummary {
	summary := AttitudeSummary{Total: len(entries)}
	for _, e := range entries {
		switch strings.ToUpper(strings.TrimSpace(e.Predicate)) {
		case PredicateSangatBaik:
			summary.SangatBaik++
		case PredicateBaik:
			summary.Baik++
		case PredicatePerluBimbingan:
			summary.PerluBimbingan++
		}
		switch strings.ToUpper(strings.TrimSpace(e.Aspect)) {
		case AspectSpiritual:
			summary.Spiritual++
		case AspectSosial:
			summary.Sosial++
		}
	}
	return summary
}

func canModifyEntry(existing *StudentAttitudeJournal, actorID, actorRole string) bool {
	if existing == nil {
		return false
	}
	if actorID != "" && strings.TrimSpace(existing.RecordedBySsoID) == strings.TrimSpace(actorID) {
		return true
	}
	role := strings.ToUpper(strings.TrimSpace(actorRole))
	if role == "SUPER_ADMIN" {
		return true
	}
	return middleware.CanManageDiscipline(role)
}

func (u *useCase) List(ctx context.Context, filter AttitudeFilter) (*AttitudeJournalListResponse, error) {
	entries, err := u.repo.List(ctx, filter)
	if err != nil {
		return nil, err
	}
	if entries == nil {
		entries = []StudentAttitudeJournal{}
	}
	return &AttitudeJournalListResponse{
		Summary: computeSummary(entries),
		Entries: entries,
	}, nil
}

func (u *useCase) GetMyRecap(ctx context.Context, studentSsoID, nisn string, filter AttitudeFilter) (*AttitudeJournalListResponse, error) {
	entries, err := u.repo.ListByStudent(ctx, studentSsoID, nisn, filter)
	if err != nil {
		return nil, err
	}
	if entries == nil {
		entries = []StudentAttitudeJournal{}
	}
	return &AttitudeJournalListResponse{
		Summary: computeSummary(entries),
		Entries: entries,
	}, nil
}

func (u *useCase) Create(ctx context.Context, actorID, actorName, actorRole string, req SaveAttitudeJournalRequest) (*StudentAttitudeJournal, error) {
	studentName := strings.TrimSpace(req.StudentName)
	if studentName == "" {
		return nil, errors.New("nama siswa wajib dipilih")
	}
	trait := strings.TrimSpace(req.AttitudeTrait)
	if trait == "" {
		return nil, errors.New("butir sikap wajib diisi")
	}
	note := strings.TrimSpace(req.BehaviorNote)
	if note == "" {
		return nil, errors.New("catatan perilaku atau observasi sikap wajib diisi")
	}

	aspect, err := normalizeAspect(req.Aspect)
	if err != nil {
		return nil, err
	}
	predicate, err := normalizePredicate(req.Predicate)
	if err != nil {
		return nil, err
	}
	journalDate, err := normalizeJournalDate(req.JournalDate)
	if err != nil {
		return nil, err
	}

	now := time.Now()
	defYear, defSem := defaultAcademicPeriod(now)
	academicYear := strings.TrimSpace(req.AcademicYear)
	if academicYear == "" {
		academicYear = defYear
	}
	semester := strings.ToUpper(strings.TrimSpace(req.Semester))
	if semester == "" {
		semester = defSem
	}

	subjectName := strings.TrimSpace(req.SubjectName)
	if subjectName == "" {
		subjectName = "Umum / Pembiasaan"
	}

	recorderName := strings.TrimSpace(actorName)
	if recorderName == "" {
		recorderName = "Guru"
	}

	entry := &StudentAttitudeJournal{
		ID:              newID("skp"),
		AcademicYear:    academicYear,
		Semester:        semester,
		JournalDate:     journalDate,
		LessonTime:      strings.TrimSpace(req.LessonTime),
		LessonJournalID: strings.TrimSpace(req.LessonJournalID),
		StudentSsoID:    strings.TrimSpace(req.StudentSsoID),
		StudentNISN:     strings.TrimSpace(req.StudentNISN),
		StudentName:     studentName,
		ClassName:       strings.TrimSpace(req.ClassName),
		SubjectCode:     strings.TrimSpace(req.SubjectCode),
		SubjectName:     subjectName,
		Aspect:          aspect,
		AttitudeTrait:   trait,
		Predicate:       predicate,
		BehaviorNote:    note,
		FollowUp:        strings.TrimSpace(req.FollowUp),
		RecordedBySsoID: strings.TrimSpace(actorID),
		RecordedByName:  recorderName,
		RecordedByRole:  strings.ToUpper(strings.TrimSpace(actorRole)),
		CreatedAt:       now,
		UpdatedAt:       now,
	}

	if err := u.repo.Create(ctx, entry); err != nil {
		return nil, err
	}
	return entry, nil
}

func (u *useCase) Update(ctx context.Context, actorID, actorName, actorRole, id string, req SaveAttitudeJournalRequest) (*StudentAttitudeJournal, error) {
	cleanID := strings.TrimSpace(id)
	if cleanID == "" {
		return nil, errors.New("id jurnal sikap wajib diisi")
	}

	existing, err := u.repo.GetByID(ctx, cleanID)
	if err != nil {
		return nil, err
	}
	if existing == nil {
		return nil, errors.New("jurnal penilaian sikap tidak ditemukan")
	}
	if !canModifyEntry(existing, actorID, actorRole) {
		return nil, errors.New("anda hanya dapat mengubah catatan sikap yang anda buat sendiri")
	}

	if v := strings.TrimSpace(req.StudentName); v != "" {
		existing.StudentName = v
	}
	if req.StudentSsoID != "" {
		existing.StudentSsoID = strings.TrimSpace(req.StudentSsoID)
	}
	if req.StudentNISN != "" {
		existing.StudentNISN = strings.TrimSpace(req.StudentNISN)
	}
	if strings.TrimSpace(req.ClassName) != "" {
		existing.ClassName = strings.TrimSpace(req.ClassName)
	}

	trait := strings.TrimSpace(req.AttitudeTrait)
	if trait == "" {
		return nil, errors.New("butir sikap wajib diisi")
	}
	note := strings.TrimSpace(req.BehaviorNote)
	if note == "" {
		return nil, errors.New("catatan perilaku atau observasi sikap wajib diisi")
	}

	aspect, err := normalizeAspect(req.Aspect)
	if err != nil {
		return nil, err
	}
	predicate, err := normalizePredicate(req.Predicate)
	if err != nil {
		return nil, err
	}
	if strings.TrimSpace(req.JournalDate) != "" {
		journalDate, err := normalizeJournalDate(req.JournalDate)
		if err != nil {
			return nil, err
		}
		existing.JournalDate = journalDate
	}
	existing.LessonTime = strings.TrimSpace(req.LessonTime)
	if strings.TrimSpace(req.LessonJournalID) != "" {
		existing.LessonJournalID = strings.TrimSpace(req.LessonJournalID)
	}

	if v := strings.TrimSpace(req.AcademicYear); v != "" {
		existing.AcademicYear = v
	}
	if v := strings.ToUpper(strings.TrimSpace(req.Semester)); v != "" {
		existing.Semester = v
	}

	subjectName := strings.TrimSpace(req.SubjectName)
	if subjectName == "" {
		subjectName = "Umum / Pembiasaan"
	}

	existing.SubjectCode = strings.TrimSpace(req.SubjectCode)
	existing.SubjectName = subjectName
	existing.Aspect = aspect
	existing.AttitudeTrait = trait
	existing.Predicate = predicate
	existing.BehaviorNote = note
	existing.FollowUp = strings.TrimSpace(req.FollowUp)
	existing.UpdatedAt = time.Now()

	if err := u.repo.Update(ctx, existing); err != nil {
		return nil, err
	}
	return existing, nil
}

func (u *useCase) Delete(ctx context.Context, actorID, actorRole, id string) error {
	cleanID := strings.TrimSpace(id)
	if cleanID == "" {
		return errors.New("id jurnal sikap wajib diisi")
	}

	existing, err := u.repo.GetByID(ctx, cleanID)
	if err != nil {
		return err
	}
	if existing == nil {
		return errors.New("jurnal penilaian sikap tidak ditemukan")
	}
	if !canModifyEntry(existing, actorID, actorRole) {
		return errors.New("anda hanya dapat menghapus catatan sikap yang anda buat sendiri")
	}
	return u.repo.Delete(ctx, cleanID)
}
