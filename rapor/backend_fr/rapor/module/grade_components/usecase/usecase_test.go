package usecase_test

import (
	"context"
	"math"
	"strings"
	"testing"

	"github.com/rapor/rapor-be/rapor/module/grade_components/domain"
	"github.com/rapor/rapor-be/rapor/module/grade_components/usecase"
	gradesDomain "github.com/rapor/rapor-be/rapor/module/grades/domain"
)

func almostEqual(a, b, tol float64) bool {
	return math.Abs(a-b) <= tol
}

func TestValidateComponentConfigs_RejectsNon100Total(t *testing.T) {
	items90 := []domain.ConfigItemInput{
		{ComponentCode: "TUGAS", ComponentLabel: "Tugas", WeightPct: 40, SourceType: domain.SourceManual},
		{ComponentCode: "UAS", ComponentLabel: "UAS", WeightPct: 50, SourceType: domain.SourceCbtUAS},
	}
	if err := domain.ValidateComponentConfigs(items90); err == nil {
		t.Fatalf("expected error when total weight is 90%%, got nil")
	}

	items110 := []domain.ConfigItemInput{
		{ComponentCode: "TUGAS", ComponentLabel: "Tugas", WeightPct: 60, SourceType: domain.SourceManual},
		{ComponentCode: "UAS", ComponentLabel: "UAS", WeightPct: 50, SourceType: domain.SourceCbtUAS},
	}
	if err := domain.ValidateComponentConfigs(items110); err == nil {
		t.Fatalf("expected error when total weight is 110%%, got nil")
	}
}

func TestValidateComponentConfigs_RejectsDuplicateCode(t *testing.T) {
	items := []domain.ConfigItemInput{
		{ComponentCode: "TUGAS", ComponentLabel: "Tugas 1", WeightPct: 50, SourceType: domain.SourceManual},
		{ComponentCode: "tugas", ComponentLabel: "Tugas 2", WeightPct: 50, SourceType: domain.SourceManual},
	}
	if err := domain.ValidateComponentConfigs(items); err == nil {
		t.Fatalf("expected error on duplicate component code, got nil")
	}
}

func TestValidateComponentConfigs_AcceptsValid100(t *testing.T) {
	items := []domain.ConfigItemInput{
		{ComponentCode: "TUGAS", ComponentLabel: "Tugas", WeightPct: 20, SourceType: domain.SourceManual},
		{ComponentCode: "KEAKTIFAN", ComponentLabel: "Keaktifan", WeightPct: 10, SourceType: domain.SourceManual},
		{ComponentCode: "UH", ComponentLabel: "Ulangan Harian", WeightPct: 20, SourceType: domain.SourceCbtUH},
		{ComponentCode: "UTS", ComponentLabel: "UTS", WeightPct: 20, SourceType: domain.SourceCbtUTS},
		{ComponentCode: "UAS", ComponentLabel: "UAS", WeightPct: 30, SourceType: domain.SourceCbtUAS},
	}
	if err := domain.ValidateComponentConfigs(items); err != nil {
		t.Fatalf("expected valid 100%% config to pass, got %v", err)
	}
}

func TestCalculateWeightedFinalScore_MultipleItemsAndWeights(t *testing.T) {
	configs := domain.DefaultComponentConfigs(domain.ConfigScope{
		AcademicYear: "2026/2027",
		Semester:     "GANJIL",
		SubjectCode:  "MAT",
		ClassName:    "7A",
	})

	// TUGAS avg: (80 + 90) / 2 = 85 -> * 20% = 17.0
	// KEAKTIFAN: 90 -> * 10% = 9.0
	// UH: 75 -> * 20% = 15.0
	// UTS: 80 -> * 20% = 16.0
	// UAS: 88 -> * 30% = 26.4
	// Total = 83.40 -> Predicate B (>= 76, < 86), isPassed true (KKM 75)
	details := []domain.GradeDetail{
		{ComponentCode: "TUGAS", ItemLabel: "Tugas 1", Score: 80},
		{ComponentCode: "TUGAS", ItemLabel: "Tugas 2", Score: 90},
		{ComponentCode: "KEAKTIFAN", ItemLabel: "Utama", Score: 90},
		{ComponentCode: "UH", ItemLabel: "UH 1", Score: 75},
		{ComponentCode: "UTS", ItemLabel: "Utama", Score: 80},
		{ComponentCode: "UAS", ItemLabel: "Utama", Score: 88},
	}

	finalScore, compAvgs, predicate, isPassed := domain.CalculateWeightedFinalScore(configs, details, 75)
	if finalScore == nil {
		t.Fatalf("expected non-nil final score")
	}
	if !almostEqual(*finalScore, 83.40, 0.001) {
		t.Fatalf("expected finalScore 83.40, got %.2f", *finalScore)
	}
	if compAvgs["TUGAS"] == nil || !almostEqual(*compAvgs["TUGAS"], 85.0, 0.001) {
		t.Fatalf("expected TUGAS average 85.0, got %v", compAvgs["TUGAS"])
	}
	if predicate != "B" {
		t.Fatalf("expected predicate B, got %s", predicate)
	}
	if !isPassed {
		t.Fatalf("expected isPassed = true against KKM 75")
	}
}

func TestCalculateWeightedFinalScore_EmptyAndPartial(t *testing.T) {
	configs := domain.DefaultComponentConfigs(domain.ConfigScope{SubjectCode: "BIN", ClassName: "8A"})

	finalEmpty, _, predEmpty, passEmpty := domain.CalculateWeightedFinalScore(configs, nil, 75)
	if finalEmpty != nil || predEmpty != "-" || passEmpty {
		t.Fatalf("expected empty details -> nil score, '-' predicate, false pass; got %v %s %v", finalEmpty, predEmpty, passEmpty)
	}

	// Only TUGAS 100 (weight 20%) -> 20.00 -> Predicate D, not passed
	partial := []domain.GradeDetail{{ComponentCode: "TUGAS", ItemLabel: "Tugas 1", Score: 100}}
	finalPartial, _, predPartial, passPartial := domain.CalculateWeightedFinalScore(configs, partial, 75)
	if finalPartial == nil || !almostEqual(*finalPartial, 20.0, 0.001) {
		t.Fatalf("expected partial score 20.0, got %v", finalPartial)
	}
	if predPartial != "D" || passPartial {
		t.Fatalf("expected predicate D and pass=false, got %s %v", predPartial, passPartial)
	}
}

func fptr(v float64) *float64 { return &v }

type mockGradeCompRepo struct {
	configs      []domain.GradeComponentConfig
	details      []domain.GradeDetail
	students     []domain.StudentAccountRef
	finalGrades  []gradesDomain.StudentGrade
	uasConvCfg   *domain.UASConversionConfig
	courses      map[string][2]string
}

func (m *mockGradeCompRepo) GetConfigs(ctx context.Context, scope domain.ConfigScope) ([]domain.GradeComponentConfig, error) {
	return m.configs, nil
}

func (m *mockGradeCompRepo) ReplaceConfigs(ctx context.Context, scope domain.ConfigScope, configs []domain.GradeComponentConfig) error {
	m.configs = configs
	return nil
}

func (m *mockGradeCompRepo) GetDetailsByScope(ctx context.Context, scope domain.ConfigScope) ([]domain.GradeDetail, error) {
	return m.details, nil
}

func (m *mockGradeCompRepo) ListClassStudents(ctx context.Context, className string) ([]domain.StudentAccountRef, error) {
	return m.students, nil
}

func (m *mockGradeCompRepo) UpsertDetailsAndSyncFinalGrades(ctx context.Context, details []domain.GradeDetail, deletes []domain.DetailDeleteKey, finalGrades []gradesDomain.StudentGrade) error {
	for _, del := range deletes {
		kept := make([]domain.GradeDetail, 0, len(m.details))
		for _, cur := range m.details {
			if cur.StudentID == del.StudentID && strings.EqualFold(cur.ComponentCode, del.ComponentCode) && cur.ItemLabel == del.ItemLabel {
				continue
			}
			kept = append(kept, cur)
		}
		m.details = kept
	}
	for _, d := range details {
		replaced := false
		for i := range m.details {
			if m.details[i].StudentID == d.StudentID && strings.EqualFold(m.details[i].ComponentCode, d.ComponentCode) && m.details[i].ItemLabel == d.ItemLabel {
				m.details[i] = d
				replaced = true
				break
			}
		}
		if !replaced {
			m.details = append(m.details, d)
		}
	}
	for _, fg := range finalGrades {
		replaced := false
		for i := range m.finalGrades {
			if m.finalGrades[i].StudentID == fg.StudentID && strings.EqualFold(m.finalGrades[i].SubjectCode, fg.SubjectCode) && strings.EqualFold(m.finalGrades[i].AssessmentType, fg.AssessmentType) {
				m.finalGrades[i] = fg
				replaced = true
				break
			}
		}
		if !replaced {
			m.finalGrades = append(m.finalGrades, fg)
		}
	}
	return nil
}

func (m *mockGradeCompRepo) ResolveStudentIdentity(ctx context.Context, userID, fallbackNISN string) (*domain.StudentAccountRef, error) {
	for i := range m.students {
		if m.students[i].ID == userID {
			return &m.students[i], nil
		}
	}
	return nil, nil
}

func (m *mockGradeCompRepo) GetDetailsByStudent(ctx context.Context, studentIDs []string, nisn, academicYear, semester string) ([]domain.GradeDetail, error) {
	var out []domain.GradeDetail
	for _, d := range m.details {
		for _, sid := range studentIDs {
			if d.StudentID == sid {
				out = append(out, d)
				break
			}
		}
	}
	return out, nil
}

func (m *mockGradeCompRepo) GetConfigsByClass(ctx context.Context, className, academicYear, semester string) ([]domain.GradeComponentConfig, error) {
	return m.configs, nil
}

func (m *mockGradeCompRepo) GetLegacyGradesByStudent(ctx context.Context, studentIDs []string, nisn, academicYear, semester string) ([]*gradesDomain.StudentGrade, error) {
	var out []*gradesDomain.StudentGrade
	for i := range m.finalGrades {
		g := m.finalGrades[i]
		for _, sid := range studentIDs {
			if g.StudentID == sid {
				copyG := g
				out = append(out, &copyG)
				break
			}
		}
	}
	return out, nil
}

func (m *mockGradeCompRepo) GetUASConversionConfig(ctx context.Context, scope domain.ConfigScope) (*domain.UASConversionConfig, error) {
	return m.uasConvCfg, nil
}

func (m *mockGradeCompRepo) UpsertUASConversionConfig(ctx context.Context, cfg *domain.UASConversionConfig) error {
	m.uasConvCfg = cfg
	return nil
}

func (m *mockGradeCompRepo) DeleteUASConversionConfig(ctx context.Context, scope domain.ConfigScope) error {
	m.uasConvCfg = nil
	return nil
}

func (m *mockGradeCompRepo) GetLegacyGradesByScope(ctx context.Context, scope domain.ConfigScope, assessmentType string) ([]*gradesDomain.StudentGrade, error) {
	var out []*gradesDomain.StudentGrade
	for i := range m.finalGrades {
		if strings.EqualFold(m.finalGrades[i].AssessmentType, assessmentType) {
			copyG := m.finalGrades[i]
			out = append(out, &copyG)
		}
	}
	return out, nil
}

func (m *mockGradeCompRepo) ResolveCourse(ctx context.Context, codeOrID, name string) (string, string, bool) {
	if m.courses != nil {
		if v, ok := m.courses[strings.ToLower(strings.TrimSpace(codeOrID))]; ok {
			return v[0], v[1], true
		}
		if v, ok := m.courses[strings.ToLower(strings.TrimSpace(name))]; ok {
			return v[0], v[1], true
		}
	}
	return "", "", false
}

func (m *mockGradeCompRepo) DeleteDetailsBySourceRef(ctx context.Context, sourceRefID, studentID string) ([]domain.GradeDetail, error) {
	var deleted []domain.GradeDetail
	var kept []domain.GradeDetail
	for _, d := range m.details {
		if d.SourceRefID == sourceRefID && (studentID == "" || d.StudentID == studentID) {
			deleted = append(deleted, d)
			continue
		}
		kept = append(kept, d)
	}
	m.details = kept
	return deleted, nil
}

func (m *mockGradeCompRepo) DeleteFinalGrade(ctx context.Context, academicYear, semester, subjectCode, studentID string) error {
	var kept []gradesDomain.StudentGrade
	for _, g := range m.finalGrades {
		if strings.EqualFold(g.AcademicYear, academicYear) &&
			strings.EqualFold(g.Semester, semester) &&
			strings.EqualFold(g.SubjectCode, subjectCode) &&
			g.StudentID == studentID &&
			strings.EqualFold(g.AssessmentType, "AKHIR") {
			continue
		}
		kept = append(kept, g)
	}
	m.finalGrades = kept
	return nil
}

func TestCalculateUASConversions_ImageSamplePreservesDecimals(t *testing.T) {
	// Contoh persis dari gambar pengguna: 80, 65, 69, 20, 60, 64; NH Min = 65, NH Max = 90
	items := []domain.UASRawEntryInput{
		{StudentID: "s1", StudentName: "Langit 1", RawScore: fptr(80)},
		{StudentID: "s2", StudentName: "Langit 2", RawScore: fptr(65)},
		{StudentID: "s3", StudentName: "Langit 3", RawScore: fptr(69)},
		{StudentID: "s4", StudentName: "Langit 4", RawScore: fptr(20)},
		{StudentID: "s5", StudentName: "Langit 5", RawScore: fptr(60)},
		{StudentID: "s6", StudentName: "Langit 6", RawScore: fptr(64)},
	}

	rows, ncMin, ncMax, participants, zeros, err := domain.CalculateUASConversions(items, 65, 90)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if participants != 6 || zeros != 0 {
		t.Fatalf("expected 6 participants and 0 zeros, got %d / %d", participants, zeros)
	}
	if ncMin == nil || ncMax == nil || !almostEqual(*ncMin, 20, 0.001) || !almostEqual(*ncMax, 80, 0.001) {
		t.Fatalf("expected ncMin=20, ncMax=80, got %v / %v", ncMin, ncMax)
	}

	expected := []float64{90.00, 83.75, 85.42, 65.00, 81.67, 83.33}
	for i, exp := range expected {
		if rows[i].ConvertedScore == nil || !almostEqual(*rows[i].ConvertedScore, exp, 0.001) {
			t.Fatalf("row %d: expected %.2f, got %v", i, exp, rows[i].ConvertedScore)
		}
		if !rows[i].IsConverted {
			t.Fatalf("row %d: expected IsConverted=true", i)
		}
	}
}

func TestCalculateUASConversions_ZeroExcludedAndSameValueSingleScore(t *testing.T) {
	items := []domain.UASRawEntryInput{
		{StudentID: "s1", StudentName: "Ikut 1", RawScore: fptr(80)},
		{StudentID: "s2", StudentName: "Ikut 2", RawScore: fptr(20)},
		{StudentID: "s3", StudentName: "Tidak Ujian", RawScore: fptr(0)},
		{StudentID: "s4", StudentName: "Kosong", RawScore: nil},
	}
	rows, ncMin, ncMax, participants, zeros, err := domain.CalculateUASConversions(items, 65, 90)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if participants != 2 || zeros != 1 {
		t.Fatalf("expected 2 participants, 1 zero, got %d / %d", participants, zeros)
	}
	// Nilai 0 tidak menarik ncMin menjadi 0
	if !almostEqual(*ncMin, 20, 0.001) || !almostEqual(*ncMax, 80, 0.001) {
		t.Fatalf("expected ncMin=20, ncMax=80, got %.2f / %.2f", *ncMin, *ncMax)
	}
	if rows[2].ConvertedScore == nil || *rows[2].ConvertedScore != 0 || rows[2].IsConverted || rows[2].ExcludedReason != "TIDAK_UJIAN" {
		t.Fatalf("expected zero student to remain 0 unconverted, got %+v", rows[2])
	}
	if rows[3].ConvertedScore != nil || rows[3].ExcludedReason != "BELUM_ADA_NILAI" {
		t.Fatalf("expected nil student to stay nil, got %+v", rows[3])
	}

	// Kasus ncMax == ncMin -> tetap 1 nilai asli
	sameItems := []domain.UASRawEntryInput{
		{StudentID: "s1", StudentName: "Sama 1", RawScore: fptr(72)},
		{StudentID: "s2", StudentName: "Sama 2", RawScore: fptr(72)},
	}
	sameRows, _, _, _, _, err := domain.CalculateUASConversions(sameItems, 65, 90)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !almostEqual(*sameRows[0].ConvertedScore, 72, 0.001) || sameRows[0].IsConverted {
		t.Fatalf("expected same ncMin==ncMax to preserve single raw score 72, got %+v", sameRows[0])
	}

	// Validasi NH Min >= NH Max ditolak
	if _, _, _, _, _, err := domain.CalculateUASConversions(items, 90, 90); err == nil {
		t.Fatalf("expected error when nhMin >= nhMax")
	}
}

func TestApplyUASConversion_SusulanAndRecapPrivacy(t *testing.T) {
	ctx := context.Background()
	repo := &mockGradeCompRepo{
		students: []domain.StudentAccountRef{
			{ID: "stu-1", NISN: "001", FullName: "Ahmad", ClassName: "8A"},
			{ID: "stu-2", NISN: "002", FullName: "Budi", ClassName: "8A"},
			{ID: "stu-3", NISN: "003", FullName: "Citra", ClassName: "8A"},
		},
		details: []domain.GradeDetail{
			{ID: "d1", AcademicYear: "2026/2027", Semester: "GANJIL", SubjectCode: "MAT", ClassName: "8A", StudentID: "stu-1", ComponentCode: "TUGAS", ItemLabel: domain.DefaultItemLabel, Score: 80},
			{ID: "d2", AcademicYear: "2026/2027", Semester: "GANJIL", SubjectCode: "MAT", ClassName: "8A", StudentID: "stu-1", ComponentCode: "KEAKTIFAN", ItemLabel: domain.DefaultItemLabel, Score: 90},
			{ID: "d3", AcademicYear: "2026/2027", Semester: "GANJIL", SubjectCode: "MAT", ClassName: "8A", StudentID: "stu-1", ComponentCode: "UH", ItemLabel: domain.DefaultItemLabel, Score: 80},
			{ID: "d4", AcademicYear: "2026/2027", Semester: "GANJIL", SubjectCode: "MAT", ClassName: "8A", StudentID: "stu-1", ComponentCode: "UTS", ItemLabel: domain.DefaultItemLabel, Score: 80},
		},
	}

	uc := usecase.NewUseCase(repo)
	res, err := uc.ApplyUASConversion(ctx, domain.ApplyUASConversionRequest{
		AcademicYear: "2026/2027",
		Semester:     "GANJIL",
		SubjectCode:  "MAT",
		SubjectName:  "Matematika",
		ClassName:    "8A",
		NHMin:        65,
		NHMax:        90,
		Items: []domain.UASRawEntryInput{
			{StudentID: "stu-1", StudentNISN: "001", StudentName: "Ahmad", RawScore: fptr(65)},
			{StudentID: "stu-2", StudentNISN: "002", StudentName: "Budi", RawScore: fptr(80)},
			{StudentID: "stu-3", StudentNISN: "003", StudentName: "Citra", RawScore: fptr(0)},
		},
	}, "guru-1", "Bu Guru")
	if err != nil {
		t.Fatalf("ApplyUASConversion failed: %v", err)
	}
	if !almostEqual(*res.NCMin, 65, 0.001) || !almostEqual(*res.NCMax, 80, 0.001) {
		t.Fatalf("expected NCMin=65, NCMax=80, got %v / %v", res.NCMin, res.NCMax)
	}

	// stu-1: ncMin=65 -> NK=65, stu-2: ncMax=80 -> NK=90, stu-3: 0 tetap 0
	// Nilai Akhir stu-1: 80*0.2 + 90*0.1 + 80*0.2 + 80*0.2 + 65*0.3 = 16 + 9 + 16 + 16 + 19.5 = 76.5
	var akhirStu1 *gradesDomain.StudentGrade
	var pasStu1 *gradesDomain.StudentGrade
	for i := range repo.finalGrades {
		g := &repo.finalGrades[i]
		if g.StudentID == "stu-1" && g.AssessmentType == "AKHIR" {
			akhirStu1 = g
		}
		if g.StudentID == "stu-1" && g.AssessmentType == "PAS" {
			pasStu1 = g
		}
	}
	if akhirStu1 == nil || !almostEqual(akhirStu1.Score, 76.5, 0.001) {
		t.Fatalf("expected AKHIR stu-1 = 76.5, got %+v", akhirStu1)
	}
	if pasStu1 == nil || !almostEqual(pasStu1.Score, 65.0, 0.001) {
		t.Fatalf("expected PAS raw archive stu-1 = 65.0, got %+v", pasStu1)
	}

	// Siswa mengikuti susulan: Citra (sebelumnya 0) kini mendapat nilai asli 40 via SaveBulkDetails
	gridAfterSusulan, err := uc.SaveBulkDetails(ctx, domain.BulkSaveDetailsRequest{
		AcademicYear: "2026/2027",
		Semester:     "GANJIL",
		SubjectCode:  "MAT",
		SubjectName:  "Matematika",
		ClassName:    "8A",
		Items: []domain.DetailItemInput{
			{StudentID: "stu-3", StudentNISN: "003", StudentName: "Citra", ComponentCode: "UAS", Score: fptr(40)},
		},
	}, "guru-1", "Bu Guru")
	if err != nil {
		t.Fatalf("SaveBulkDetails susulan failed: %v", err)
	}

	// Sekarang ncMin = 40, ncMax = 80; stu-1 (raw 65): 65 + (25/40)*25 = 80.63; stu-3 (raw 40): 65.00
	var stu1Grid, stu3Grid *domain.StudentGridRow
	for i := range gridAfterSusulan.Rows {
		r := &gridAfterSusulan.Rows[i]
		if r.StudentID == "stu-1" {
			stu1Grid = r
		}
		if r.StudentID == "stu-3" {
			stu3Grid = r
		}
	}
	if stu1Grid == nil || stu1Grid.ComponentScores["UAS"] == nil || !almostEqual(*stu1Grid.ComponentScores["UAS"], 80.63, 0.001) {
		t.Fatalf("expected stu-1 converted UAS after susulan = 80.63, got %+v", stu1Grid)
	}
	if stu1Grid.RawComponentScores["UAS"] == nil || !almostEqual(*stu1Grid.RawComponentScores["UAS"], 65.0, 0.001) {
		t.Fatalf("expected stu-1 raw UAS preserved as 65.0, got %+v", stu1Grid.RawComponentScores)
	}
	if stu3Grid == nil || stu3Grid.ComponentScores["UAS"] == nil || !almostEqual(*stu3Grid.ComponentScores["UAS"], 65.0, 0.001) {
		t.Fatalf("expected stu-3 susulan converted UAS = 65.0, got %+v", stu3Grid)
	}

	// Rekap siswa hanya melihat nilai terkonversi (80.63)
	recap, err := uc.GetStudentRecap(ctx, "stu-1", "001", "8A", "2026/2027", "GANJIL", 75)
	if err != nil {
		t.Fatalf("GetStudentRecap failed: %v", err)
	}
	if len(recap.Subjects) == 0 || recap.Subjects[0].Components["UAS"] == nil || !almostEqual(*recap.Subjects[0].Components["UAS"], 80.63, 0.001) {
		t.Fatalf("expected student recap UAS = 80.63, got %+v", recap.Subjects)
	}
}

func TestGetStudentSemesterHistory_ChronologicalAndCumulative(t *testing.T) {
	ctx := context.Background()
	repo := &mockGradeCompRepo{
		finalGrades: []gradesDomain.StudentGrade{
			{
				StudentID: "stu-1", NISN: "001", StudentName: "Ahmad", ClassName: "8A",
				SubjectCode: "MAT", SubjectName: "Matematika", AssessmentType: "AKHIR",
				AcademicYear: "2026/2027", Semester: "GANJIL", Score: 90,
			},
			{
				StudentID: "stu-1", NISN: "001", StudentName: "Ahmad", ClassName: "7A",
				SubjectCode: "MAT", SubjectName: "Matematika", AssessmentType: "AKHIR",
				AcademicYear: "2025/2026", Semester: "GENAP", Score: 80,
			},
			{
				StudentID: "stu-1", NISN: "001", StudentName: "Ahmad", ClassName: "7A",
				SubjectCode: "MAT", SubjectName: "Matematika", AssessmentType: "AKHIR",
				AcademicYear: "2025/2026", Semester: "GANJIL", Score: 70,
			},
		},
	}

	uc := usecase.NewUseCase(repo)
	hist, err := uc.GetStudentSemesterHistory(ctx, "stu-1", "001", "8A", 75)
	if err != nil {
		t.Fatalf("GetStudentSemesterHistory failed: %v", err)
	}
	if hist.TotalSemesters != 3 || len(hist.Semesters) != 3 {
		t.Fatalf("expected 3 semesters, got %+v", hist)
	}
	if hist.Semesters[0].AcademicYear != "2025/2026" || hist.Semesters[0].Semester != "GANJIL" ||
		hist.Semesters[1].Semester != "GENAP" ||
		hist.Semesters[2].AcademicYear != "2026/2027" {
		t.Fatalf("unexpected semester ordering: %+v", hist.Semesters)
	}
	if hist.CumulativeAverage == nil || !almostEqual(*hist.CumulativeAverage, 80.0, 0.001) {
		t.Fatalf("expected cumulative average 80.0, got %v", hist.CumulativeAverage)
	}
}

func TestSyncExternalDetails_ResolvesCourseAndMultiClassAndAveragesTugas(t *testing.T) {
	ctx := context.Background()
	repo := &mockGradeCompRepo{
		courses: map[string][2]string{
			"crs-bin": {"BI", "Bahasa Indonesia"},
		},
		students: []domain.StudentAccountRef{
			{ID: "stu-1", NISN: "1234", FullName: "hihu", ClassName: "VII-A"},
			{ID: "stu-2", NISN: "5678", FullName: "Budi", ClassName: "VII-B"},
		},
	}
	uc := usecase.NewUseCase(repo).(domain.ExternalSyncUseCase)

	res, err := uc.SyncExternalDetails(ctx, domain.BulkSaveDetailsRequest{
		AcademicYear: "2026/2027",
		Semester:     "GANJIL",
		SubjectCode:  "crs-bin",
		SubjectName:  "Bahasa Indonesia",
		Items: []domain.DetailItemInput{
			{StudentID: "stu-1", StudentNISN: "1234", StudentName: "hihu", ClassName: "Kelas VII-A", ComponentCode: "TUGAS", ItemLabel: "Tugas 1", Score: fptr(100), SourceRefID: "jurnal:c1"},
			{StudentID: "stu-1", StudentNISN: "1234", StudentName: "hihu", ClassName: "Kelas VII-A", ComponentCode: "TUGAS", ItemLabel: "Tugas 2", Score: fptr(75), SourceRefID: "jurnal:c2"},
			{StudentID: "stu-1", StudentNISN: "1234", StudentName: "hihu", ClassName: "Kelas VII-A", ComponentCode: "TUGAS", ItemLabel: "Tugas 3", Score: fptr(60), SourceRefID: "jurnal:c3"},
			{StudentID: "stu-2", StudentNISN: "5678", StudentName: "Budi", ClassName: "VII-B", ComponentCode: "UH", ItemLabel: "UH 1", Score: fptr(80), SourceRefID: "cbt_exam:ex1"},
		},
	})
	if err != nil {
		t.Fatalf("SyncExternalDetails failed: %v", err)
	}
	if res.SubjectCode != "BI" || res.SyncedClasses != 2 || res.SyncedItems != 4 {
		t.Fatalf("unexpected sync response: %+v", res)
	}

	// Verify TUGAS avg for stu-1: (100+75+60)/3 = 78.33
	baseUC := uc.(domain.UseCase)
	recap, err := baseUC.GetStudentRecap(ctx, "stu-1", "1234", "VII-A", "2026/2027", "GANJIL", 75)
	if err != nil {
		t.Fatalf("GetStudentRecap failed: %v", err)
	}
	if len(recap.Subjects) == 0 || recap.Subjects[0].Components["TUGAS"] == nil || !almostEqual(*recap.Subjects[0].Components["TUGAS"], 78.33, 0.01) {
		t.Fatalf("expected TUGAS average 78.33, got %+v", recap.Subjects)
	}
}

func TestDeleteSyncedSource_RecalculatesFinalGrade(t *testing.T) {
	ctx := context.Background()
	repo := &mockGradeCompRepo{
		students: []domain.StudentAccountRef{
			{ID: "stu-1", NISN: "1234", FullName: "hihu", ClassName: "VII-A"},
		},
	}
	uc := usecase.NewUseCase(repo).(domain.ExternalSyncUseCase)

	_, err := uc.SyncExternalDetails(ctx, domain.BulkSaveDetailsRequest{
		AcademicYear: "2026/2027",
		Semester:     "GANJIL",
		SubjectCode:  "BI",
		SubjectName:  "Bahasa Indonesia",
		ClassName:    "VII-A",
		Items: []domain.DetailItemInput{
			{StudentID: "stu-1", ComponentCode: "TUGAS", ItemLabel: "Tugas 1", Score: fptr(100), SourceRefID: "jurnal:c1"},
			{StudentID: "stu-1", ComponentCode: "UH", ItemLabel: "UH 1", Score: fptr(80), SourceRefID: "cbt_exam:ex1"},
		},
	})
	if err != nil {
		t.Fatalf("SyncExternalDetails failed: %v", err)
	}

	// Delete UH source -> only TUGAS 100 (weight 20%) remains -> AKHIR = 20.0
	delCount, err := uc.DeleteSyncedSource(ctx, "cbt_exam:ex1", "")
	if err != nil || delCount != 1 {
		t.Fatalf("DeleteSyncedSource failed: count=%d err=%v", delCount, err)
	}
	if len(repo.finalGrades) != 1 || !almostEqual(repo.finalGrades[0].Score, 20.0, 0.01) {
		t.Fatalf("expected recalculated AKHIR=20.0, got %+v", repo.finalGrades)
	}

	// Delete remaining TUGAS source -> no scores left -> AKHIR deleted
	delCount2, err := uc.DeleteSyncedSource(ctx, "jurnal:c1", "")
	if err != nil || delCount2 != 1 {
		t.Fatalf("DeleteSyncedSource second call failed: count=%d err=%v", delCount2, err)
	}
	if len(repo.finalGrades) != 0 {
		t.Fatalf("expected AKHIR deleted when all details removed, got %+v", repo.finalGrades)
	}
}
