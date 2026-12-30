package kebiasaan_test

import (
	"context"
	"strings"
	"testing"

	"github.com/spenspra/kesiswaan-be/internal/kebiasaan"
	"github.com/spenspra/kesiswaan-be/internal/ssoclient"
)

type memRepo struct {
	items map[string]*kebiasaan.StudentHabitJournal
}

func newMemRepo() *memRepo {
	return &memRepo{items: make(map[string]*kebiasaan.StudentHabitJournal)}
}

func (m *memRepo) GetByID(ctx context.Context, id string) (*kebiasaan.StudentHabitJournal, error) {
	if j, ok := m.items[id]; ok {
		cp := *j
		return &cp, nil
	}
	return nil, nil
}

func (m *memRepo) GetByStudentAndWeek(ctx context.Context, studentID, nisn, weekStart string) (*kebiasaan.StudentHabitJournal, error) {
	for _, j := range m.items {
		if j.WeekStart == weekStart && (j.StudentSsoID == studentID || (nisn != "" && j.StudentNISN == nisn)) {
			cp := *j
			return &cp, nil
		}
	}
	return nil, nil
}

func (m *memRepo) ListByStudent(ctx context.Context, studentID, nisn, academicYear, semester string) ([]kebiasaan.StudentHabitJournal, error) {
	out := []kebiasaan.StudentHabitJournal{}
	for _, j := range m.items {
		if j.StudentSsoID == studentID || (nisn != "" && j.StudentNISN == nisn) {
			out = append(out, *j)
		}
	}
	return out, nil
}

func (m *memRepo) ListByWeekAndClass(ctx context.Context, weekStart, className string) ([]kebiasaan.StudentHabitJournal, error) {
	out := []kebiasaan.StudentHabitJournal{}
	for _, j := range m.items {
		if j.WeekStart == weekStart && (className == "" || strings.EqualFold(j.ClassName, className)) {
			out = append(out, *j)
		}
	}
	return out, nil
}

func (m *memRepo) ListByDateRangeAndClass(ctx context.Context, dateFrom, dateTo, className string) ([]kebiasaan.StudentHabitJournal, error) {
	out := []kebiasaan.StudentHabitJournal{}
	for _, j := range m.items {
		if dateFrom != "" && j.WeekEnd < dateFrom {
			continue
		}
		if dateTo != "" && j.WeekStart > dateTo {
			continue
		}
		if className != "" && !strings.EqualFold(j.ClassName, className) {
			continue
		}
		out = append(out, *j)
	}
	return out, nil
}

func (m *memRepo) Upsert(ctx context.Context, j *kebiasaan.StudentHabitJournal) error {
	cp := *j
	m.items[j.ID] = &cp
	return nil
}

type fakeSSO struct {
	students  []ssoclient.Person
	positions []ssoclient.SchoolPosition
}

func (f *fakeSSO) ListStudentsByClass(ctx context.Context, authHeader, className string) ([]ssoclient.Person, error) {
	return f.students, nil
}

func (f *fakeSSO) ListMyPositions(ctx context.Context, authHeader string) ([]ssoclient.SchoolPosition, error) {
	return f.positions, nil
}

func (f *fakeSSO) FindStudent(ctx context.Context, authHeader, idOrNISNOrBarcode string) (*ssoclient.Person, error) {
	for i := range f.students {
		st := &f.students[i]
		if strings.EqualFold(st.ID, idOrNISNOrBarcode) || strings.EqualFold(st.NISN, idOrNISNOrBarcode) {
			return st, nil
		}
	}
	return nil, nil
}

func (f *fakeSSO) FindHomeroomTeacherForClass(ctx context.Context, authHeader, className string) (string, string) {
	for _, p := range f.positions {
		if strings.EqualFold(p.PositionCode, "WALI_KELAS") && strings.EqualFold(p.EffectiveScope(), className) {
			return p.UserID, p.UserFullName
		}
	}
	return "", ""
}

func TestNormalizeWeekRange(t *testing.T) {
	// 2026-12-30 is Wednesday
	ws, we, month, wom := kebiasaan.NormalizeWeekRange("2026-12-30")
	if ws != "2026-12-28" || we != "2027-01-03" || month != "2026-12" || wom != 4 {
		t.Fatalf("unexpected week range for 2026-12-30: ws=%s we=%s month=%s wom=%d", ws, we, month, wom)
	}
}

func TestSaveValidateAndPreserveTeacherSignature(t *testing.T) {
	ctx := context.Background()
	repo := newMemRepo()
	sso := &fakeSSO{
		students: []ssoclient.Person{
			{ID: "stu-1", NISN: "001", FullName: "Budi Santoso", ClassName: "VIII-A"},
			{ID: "stu-2", NISN: "002", FullName: "Ayu Lestari", ClassName: "VIII-A"},
		},
		positions: []ssoclient.SchoolPosition{
			{ID: "pos-1", UserID: "guru-1", UserFullName: "Ibu Sari, S.Pd.", PositionCode: "WALI_KELAS", ScopeLabel: "VIII-A", IsActive: true},
		},
	}
	uc := kebiasaan.NewUseCase(repo, sso)

	const fakePNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="

	// 1. Invalid signature must be rejected
	if _, err := uc.SaveMyJournal(ctx, "", "stu-1", "001", "Budi Santoso", "VIII-A", kebiasaan.SaveStudentHabitRequest{
		WeekStart:           "2026-12-30",
		ParentSignatureData: "not-a-data-url",
	}); err == nil {
		t.Fatalf("expected invalid signature error")
	}

	// 2. Valid student save with spoofed identity => backend locks name, NISN, class, and homeroom teacher to Admin/SSO
	saved, err := uc.SaveMyJournal(ctx, "", "stu-1", "001", "Budi Santoso", "VIII-A", kebiasaan.SaveStudentHabitRequest{
		WeekStart:           "2026-12-30",
		StudentName:         "NAMA PALSU",
		StudentNISN:         "9999999999",
		ClassName:           "IX-Z",
		HomeroomTeacherName: "GURU PALSU",
		AbsenNumber:         "12",
		ParentName:          "Pak Santoso",
		Habits: map[string]kebiasaan.HabitEntry{
			"bangun_pagi": {Days: map[string]bool{"senin": true, "selasa": true, "rabu": true, "kamis": true, "jumat": true, "sabtu": true, "minggu": true}, Note: "05:00"},
		},
		ReflectionBest:      "Bangun pagi tepat waktu",
		ReflectionChallenge: "Tidur cepat karena tugas",
		ParentNote:          "Sudah disiplin",
		ParentSignatureData: fakePNG,
	})
	if err != nil {
		t.Fatalf("SaveMyJournal failed: %v", err)
	}
	if saved.StudentName != "Budi Santoso" || saved.StudentNISN != "001" || saved.ClassName != "VIII-A" || saved.HomeroomTeacherName != "Ibu Sari, S.Pd." {
		t.Fatalf("expected authoritative Admin identity, got name=%q nisn=%q class=%q walas=%q", saved.StudentName, saved.StudentNISN, saved.ClassName, saved.HomeroomTeacherName)
	}
	if saved.AbsenNumber != "12" || saved.ParentName != "Pak Santoso" || saved.ReflectionChallenge != "Tidur cepat karena tugas" {
		t.Fatalf("expected editable fields saved, got absen=%q parent=%q challenge=%q", saved.AbsenNumber, saved.ParentName, saved.ReflectionChallenge)
	}
	if saved.TotalChecked != 7 || saved.TotalPossible != 49 || saved.CompletionPct != 14 {
		t.Fatalf("unexpected score: checked=%d possible=%d pct=%d", saved.TotalChecked, saved.TotalPossible, saved.CompletionPct)
	}
	if saved.Status != kebiasaan.StatusWaitingValidation || !saved.IsParentSigned {
		t.Fatalf("expected MENUNGGU_VALIDASI with IsParentSigned=true, got status=%s signed=%v", saved.Status, saved.IsParentSigned)
	}

	// 3. Non-Wali-Kelas / wrong class must be denied
	if _, err := uc.GetMonitoring(ctx, "", "GURU", "", kebiasaan.MonitoringFilter{
		ClassName: "IX-B",
		WeekStart: "2026-12-30",
	}); err == nil {
		t.Fatalf("expected error when Wali Kelas VIII-A requests class IX-B")
	}
	noWalasSSO := &fakeSSO{students: sso.students, positions: nil}
	noWalasUC := kebiasaan.NewUseCase(repo, noWalasSSO)
	if _, err := noWalasUC.GetMonitoring(ctx, "", "ADMIN", "", kebiasaan.MonitoringFilter{
		ClassName: "VIII-A",
		WeekStart: "2026-12-30",
	}); err == nil {
		t.Fatalf("expected error when non-Wali-Kelas accesses monitoring")
	}
	if _, err := noWalasUC.ValidateJournal(ctx, "", "admin-1", "Admin", "ADMIN", "", saved.ID, kebiasaan.ValidateHabitJournalRequest{
		Validated: true,
	}); err == nil {
		t.Fatalf("expected error when non-Wali-Kelas validates journal")
	}

	// 4. Homeroom teacher validates with note and signature => TERVALIDASI
	validated, err := uc.ValidateJournal(ctx, "", "guru-1", "Ibu Sari", "GURU", "", saved.ID, kebiasaan.ValidateHabitJournalRequest{
		HomeroomTeacherName:  "Ibu Sari, S.Pd.",
		TeacherNote:          "Pertahankan kebiasaan baik!",
		TeacherSignatureData: fakePNG,
		Validated:            true,
	})
	if err != nil {
		t.Fatalf("ValidateJournal failed: %v", err)
	}
	if validated.Status != kebiasaan.StatusValidated || !validated.IsTeacherSigned || validated.TeacherNote != "Pertahankan kebiasaan baik!" {
		t.Fatalf("unexpected validated state: %+v", validated)
	}

	// 4. Subsequent student save must NOT erase teacher validation or signature
	resaved, err := uc.SaveMyJournal(ctx, "", "stu-1", "001", "Budi Santoso", "VIII-A", kebiasaan.SaveStudentHabitRequest{
		WeekStart:           "2026-12-30",
		ParentName:          "Pak Santoso",
		ReflectionFeeling:   "Senang sekali",
		ParentSignatureData: fakePNG,
	})
	if err != nil {
		t.Fatalf("resave failed: %v", err)
	}
	if !resaved.IsTeacherSigned || resaved.Status != kebiasaan.StatusValidated || resaved.TeacherNote != "Pertahankan kebiasaan baik!" {
		t.Fatalf("student save overwrote teacher validation: %+v", resaved)
	}

	// 5. Monitoring merges roster (stu-2 as BELUM_MENGISI) + supports date_from / date_to range
	mon, err := uc.GetMonitoring(ctx, "", "GURU", "", kebiasaan.MonitoringFilter{
		ClassName: "VIII-A",
		DateFrom:  "2026-12-28",
		DateTo:    "2027-01-03",
	})
	if err != nil {
		t.Fatalf("GetMonitoring failed: %v", err)
	}
	if mon.Summary.TotalStudents != 2 || mon.Summary.FilledCount != 1 || mon.Summary.NotFilledCount != 1 || mon.Summary.TeacherValidatedCount != 1 || mon.Summary.ParentSignedCount != 1 {
		t.Fatalf("unexpected monitoring summary: %+v", mon.Summary)
	}
	if mon.Rows[0].StudentName != "Ayu Lestari" || mon.Rows[0].Status != kebiasaan.StatusNotFilled {
		t.Fatalf("expected Ayu Lestari first with BELUM_MENGISI, got %+v", mon.Rows[0])
	}
}
