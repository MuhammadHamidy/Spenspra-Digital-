package sikap_test

import (
	"context"
	"strings"
	"testing"

	"github.com/spenspra/kesiswaan-be/internal/sikap"
)

type mockSikapRepo struct {
	items map[string]*sikap.StudentAttitudeJournal
}

func newMockSikapRepo() *mockSikapRepo {
	return &mockSikapRepo{items: make(map[string]*sikap.StudentAttitudeJournal)}
}

func (m *mockSikapRepo) List(ctx context.Context, filter sikap.AttitudeFilter) ([]sikap.StudentAttitudeJournal, error) {
	out := make([]sikap.StudentAttitudeJournal, 0)
	for _, it := range m.items {
		if filter.ClassName != "" && !strings.EqualFold(it.ClassName, filter.ClassName) {
			continue
		}
		if filter.Aspect != "" && !strings.EqualFold(it.Aspect, filter.Aspect) {
			continue
		}
		if filter.Predicate != "" && !strings.EqualFold(it.Predicate, filter.Predicate) {
			continue
		}
		out = append(out, *it)
	}
	return out, nil
}

func (m *mockSikapRepo) ListByStudent(ctx context.Context, studentSsoID, nisn string, filter sikap.AttitudeFilter) ([]sikap.StudentAttitudeJournal, error) {
	out := make([]sikap.StudentAttitudeJournal, 0)
	if strings.TrimSpace(studentSsoID) == "" && strings.TrimSpace(nisn) == "" {
		return out, nil
	}
	for _, it := range m.items {
		matchID := studentSsoID != "" && it.StudentSsoID == studentSsoID
		matchNISN := nisn != "" && it.StudentNISN != "" && it.StudentNISN == nisn
		if !matchID && !matchNISN {
			continue
		}
		if filter.Aspect != "" && !strings.EqualFold(it.Aspect, filter.Aspect) {
			continue
		}
		if filter.Predicate != "" && !strings.EqualFold(it.Predicate, filter.Predicate) {
			continue
		}
		out = append(out, *it)
	}
	return out, nil
}

func (m *mockSikapRepo) GetByID(ctx context.Context, id string) (*sikap.StudentAttitudeJournal, error) {
	it, ok := m.items[id]
	if !ok {
		return nil, nil
	}
	cp := *it
	return &cp, nil
}

func (m *mockSikapRepo) Create(ctx context.Context, entry *sikap.StudentAttitudeJournal) error {
	cp := *entry
	m.items[entry.ID] = &cp
	return nil
}

func (m *mockSikapRepo) Update(ctx context.Context, entry *sikap.StudentAttitudeJournal) error {
	cp := *entry
	m.items[entry.ID] = &cp
	return nil
}

func (m *mockSikapRepo) Delete(ctx context.Context, id string) error {
	delete(m.items, id)
	return nil
}

func TestCreateValidation(t *testing.T) {
	uc := sikap.NewUseCase(newMockSikapRepo())
	ctx := context.Background()

	cases := []struct {
		name string
		req  sikap.SaveAttitudeJournalRequest
	}{
		{"missing student", sikap.SaveAttitudeJournalRequest{AttitudeTrait: "Disiplin", BehaviorNote: "Datang tepat waktu"}},
		{"missing trait", sikap.SaveAttitudeJournalRequest{StudentName: "Budi", BehaviorNote: "Datang tepat waktu"}},
		{"missing note", sikap.SaveAttitudeJournalRequest{StudentName: "Budi", AttitudeTrait: "Disiplin"}},
		{"invalid aspect", sikap.SaveAttitudeJournalRequest{StudentName: "Budi", AttitudeTrait: "Disiplin", BehaviorNote: "Baik", Aspect: "LAINNYA"}},
		{"invalid predicate", sikap.SaveAttitudeJournalRequest{StudentName: "Budi", AttitudeTrait: "Disiplin", BehaviorNote: "Baik", Predicate: "BURUK"}},
		{"invalid date", sikap.SaveAttitudeJournalRequest{StudentName: "Budi", AttitudeTrait: "Disiplin", BehaviorNote: "Baik", JournalDate: "26-12-2026"}},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if _, err := uc.Create(ctx, "guru-1", "Pak Hamid", "GURU", tc.req); err == nil {
				t.Fatalf("expected validation error for case %s, got nil", tc.name)
			}
		})
	}
}

func TestCreateDefaultsAndSummary(t *testing.T) {
	uc := sikap.NewUseCase(newMockSikapRepo())
	ctx := context.Background()

	e1, err := uc.Create(ctx, "guru-1", "Pak Hamid", "GURU", sikap.SaveAttitudeJournalRequest{
		StudentSsoID:  "stu-1",
		StudentNISN:   "0011223344",
		StudentName:   "Ani Putri",
		ClassName:     "VII-A",
		Aspect:        "SPIRITUAL",
		AttitudeTrait: "Taat Beribadah",
		Predicate:     "SANGAT_BAIK",
		BehaviorNote:  "Memimpin doa bersama dengan khidmat.",
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if e1.SubjectName != "Umum / Pembiasaan" {
		t.Fatalf("expected default subject 'Umum / Pembiasaan', got %q", e1.SubjectName)
	}
	if e1.JournalDate == "" || e1.AcademicYear == "" || e1.Semester == "" {
		t.Fatalf("expected default date and academic period to be populated: %+v", e1)
	}

	_, err = uc.Create(ctx, "guru-2", "Bu Sari", "GURU", sikap.SaveAttitudeJournalRequest{
		StudentSsoID:  "stu-1",
		StudentNISN:   "0011223344",
		StudentName:   "Ani Putri",
		ClassName:     "VII-A",
		SubjectName:   "Matematika",
		Aspect:        "SOSIAL",
		AttitudeTrait: "Disiplin",
		Predicate:     "PERLU_BIMBINGAN",
		BehaviorNote:  "Terlambat mengumpulkan lembar kerja diskusi.",
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	_, err = uc.Create(ctx, "guru-2", "Bu Sari", "GURU", sikap.SaveAttitudeJournalRequest{
		StudentSsoID:  "stu-2",
		StudentNISN:   "9988776655",
		StudentName:   "Rizky",
		ClassName:     "VII-B",
		Aspect:        "SOSIAL",
		AttitudeTrait: "Gotong Royong",
		Predicate:     "BAIK",
		BehaviorNote:  "Aktif membantu piket kelas.",
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	all, err := uc.List(ctx, sikap.AttitudeFilter{})
	if err != nil {
		t.Fatalf("unexpected list error: %v", err)
	}
	if all.Summary.Total != 3 || all.Summary.SangatBaik != 1 || all.Summary.Baik != 1 || all.Summary.PerluBimbingan != 1 {
		t.Fatalf("unexpected summary: %+v", all.Summary)
	}
	if all.Summary.Spiritual != 1 || all.Summary.Sosial != 2 {
		t.Fatalf("unexpected aspect summary: %+v", all.Summary)
	}
}

func TestGetMyRecapIsolation(t *testing.T) {
	uc := sikap.NewUseCase(newMockSikapRepo())
	ctx := context.Background()

	_, _ = uc.Create(ctx, "guru-1", "Pak Hamid", "GURU", sikap.SaveAttitudeJournalRequest{
		StudentSsoID:  "stu-1",
		StudentNISN:   "0011223344",
		StudentName:   "Ani Putri",
		ClassName:     "VII-A",
		AttitudeTrait: "Jujur",
		Predicate:     "SANGAT_BAIK",
		BehaviorNote:  "Mengembalikan barang temuan.",
	})
	_, _ = uc.Create(ctx, "guru-1", "Pak Hamid", "GURU", sikap.SaveAttitudeJournalRequest{
		StudentSsoID:  "stu-2",
		StudentNISN:   "9988776655",
		StudentName:   "Rizky",
		ClassName:     "VII-B",
		AttitudeTrait: "Disiplin",
		Predicate:     "BAIK",
		BehaviorNote:  "Tepat waktu.",
	})

	byID, err := uc.GetMyRecap(ctx, "stu-1", "", sikap.AttitudeFilter{})
	if err != nil || len(byID.Entries) != 1 || byID.Entries[0].StudentName != "Ani Putri" {
		t.Fatalf("expected only Ani Putri by ID, got err=%v entries=%+v", err, byID.Entries)
	}

	byNISN, err := uc.GetMyRecap(ctx, "", "9988776655", sikap.AttitudeFilter{})
	if err != nil || len(byNISN.Entries) != 1 || byNISN.Entries[0].StudentName != "Rizky" {
		t.Fatalf("expected only Rizky by NISN, got err=%v entries=%+v", err, byNISN.Entries)
	}

	empty, err := uc.GetMyRecap(ctx, "", "", sikap.AttitudeFilter{})
	if err != nil || len(empty.Entries) != 0 {
		t.Fatalf("expected empty list when no student identifier supplied, got err=%v entries=%+v", err, empty.Entries)
	}
}

func TestUpdateAndDeleteOwnership(t *testing.T) {
	uc := sikap.NewUseCase(newMockSikapRepo())
	ctx := context.Background()

	entry, err := uc.Create(ctx, "guru-1", "Pak Hamid", "GURU", sikap.SaveAttitudeJournalRequest{
		StudentSsoID:  "stu-1",
		StudentName:   "Ani Putri",
		AttitudeTrait: "Santun",
		Predicate:     "BAIK",
		BehaviorNote:  "Menyapa guru dengan ramah.",
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	// Other plain teacher cannot update or delete
	if _, err := uc.Update(ctx, "guru-2", "Bu Sari", "GURU", entry.ID, sikap.SaveAttitudeJournalRequest{
		AttitudeTrait: "Santun",
		Predicate:     "SANGAT_BAIK",
		BehaviorNote:  "Diubah guru lain.",
	}); err == nil {
		t.Fatal("expected forbidden error when another teacher updates entry")
	}
	if err := uc.Delete(ctx, "guru-2", "GURU", entry.ID); err == nil {
		t.Fatal("expected forbidden error when another teacher deletes entry")
	}

	// Creator can update
	updated, err := uc.Update(ctx, "guru-1", "Pak Hamid", "GURU", entry.ID, sikap.SaveAttitudeJournalRequest{
		AttitudeTrait: "Santun",
		Predicate:     "SANGAT_BAIK",
		BehaviorNote:  "Sangat ramah kepada guru dan teman.",
		FollowUp:      "Apresiasi di depan kelas.",
	})
	if err != nil || updated.Predicate != sikap.PredicateSangatBaik {
		t.Fatalf("creator update failed: err=%v updated=%+v", err, updated)
	}

	// Admin/BK/Kesiswaan can delete
	if err := uc.Delete(ctx, "bk-1", "GURU_BK", entry.ID); err != nil {
		t.Fatalf("expected GURU_BK to be allowed to delete, got: %v", err)
	}
}

func TestLessonTimeAndAliases(t *testing.T) {
	uc := sikap.NewUseCase(newMockSikapRepo())
	ctx := context.Background()

	entry, err := uc.Create(ctx, "guru-1", "Pak Hamid", "GURU", sikap.SaveAttitudeJournalRequest{
		StudentSsoID:    "stu-1",
		StudentName:     "Budi",
		ClassName:       "VIII-A",
		SubjectName:     "IPA",
		LessonTime:      "JP 3-4 (08.20-09.40)",
		LessonJournalID: "jrn-123",
		Aspect:          "SOSIAL",
		AttitudeTrait:   "Disiplin",
		Predicate:       "TIDAK_BAIK",
		BehaviorNote:    "Tidak membawa buku catatan dan mengganggu teman saat praktik.",
		FollowUp:        "Teguran lisan dan pembinaan setelah jam pelajaran.",
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if entry.Predicate != sikap.PredicatePerluBimbingan {
		t.Fatalf("expected TIDAK_BAIK to map to %s, got %s", sikap.PredicatePerluBimbingan, entry.Predicate)
	}
	if entry.LessonTime != "JP 3-4 (08.20-09.40)" || entry.LessonJournalID != "jrn-123" {
		t.Fatalf("expected lesson time & journal id persisted, got %+v", entry)
	}
}

func TestBuildAttitudeJournalPDF(t *testing.T) {
	emptyBytes, err := sikap.BuildAttitudeJournalPDF(sikap.ExportPDFRequest{
		SchoolName: "SMP Negeri 1 Prambon",
		PrintedBy:  "Pak Hamid",
	})
	if err != nil {
		t.Fatalf("empty pdf error: %v", err)
	}
	emptyStr := string(emptyBytes)
	if !strings.HasPrefix(emptyStr, "%PDF-1.4") || !strings.Contains(emptyStr, "%%EOF") {
		t.Fatalf("invalid empty pdf header/footer")
	}

	entries := []sikap.StudentAttitudeJournal{
		{
			JournalDate:    "2026-12-26",
			LessonTime:     "JP 1-2",
			StudentName:    "Ani Putri",
			StudentNISN:    "0011223344",
			ClassName:      "VII-A",
			SubjectName:    "Bahasa Indonesia",
			Aspect:         sikap.AspectSosial,
			AttitudeTrait:  "Gotong Royong",
			Predicate:      sikap.PredicateSangatBaik,
			BehaviorNote:   "Membantu teman yang kesulitan memahami teks diskusi — sangat aktif.",
			FollowUp:       "Apresiasi lisan di kelas",
			RecordedByName: "Pak Hamid",
		},
		{
			JournalDate:    "2026-12-26",
			LessonTime:     "JP 3",
			StudentName:    "Rizky",
			StudentNISN:    "9988776655",
			ClassName:      "VII-B",
			SubjectName:    "Matematika",
			Aspect:         sikap.AspectSosial,
			AttitudeTrait:  "Disiplin",
			Predicate:      sikap.PredicatePerluBimbingan,
			BehaviorNote:   "Berbicara sendiri berulang kali saat penjelasan guru.",
			FollowUp:       "Diberi nasihat dan dipindahkan ke bangku depan.",
			RecordedByName: "Bu Sari",
		},
	}
	pdfBytes, err := sikap.BuildAttitudeJournalPDF(sikap.ExportPDFRequest{
		SchoolName:   "SMP Negeri 1 Prambon",
		AcademicYear: "2026/2027",
		Semester:     "GANJIL",
		Filter:       sikap.AttitudeFilter{ClassName: "VII-A"},
		Summary:      sikap.AttitudeSummary{Total: 2, SangatBaik: 1, PerluBimbingan: 1, Sosial: 2},
		Entries:      entries,
		PrintedBy:    "Pak Hamid",
	})
	if err != nil {
		t.Fatalf("filled pdf error: %v", err)
	}
	pdfStr := string(pdfBytes)
	if !strings.HasPrefix(pdfStr, "%PDF-1.4") || !strings.Contains(pdfStr, "%%EOF") || len(pdfBytes) < 1000 {
		t.Fatalf("invalid pdf output, len=%d", len(pdfBytes))
	}
}
