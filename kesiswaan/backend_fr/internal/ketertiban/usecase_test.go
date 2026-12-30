package ketertiban_test

import (
	"context"
	"testing"

	"github.com/spenspra/kesiswaan-be/internal/middleware"
	"github.com/spenspra/kesiswaan-be/internal/ketertiban"
)

func TestNormalizeCategoryCode(t *testing.T) {
	if got := ketertiban.NormalizeCategoryCode("telat masuk 15 menit"); got != "TELAT_MASUK_15_MENIT" {
		t.Fatalf("expected TELAT_MASUK_15_MENIT, got %s", got)
	}
}

func TestNormalizeViolationLevelAndAchievementLevel(t *testing.T) {
	for _, lv := range []string{"ringan", "SEDANG", "Berat"} {
		if _, err := ketertiban.NormalizeViolationLevel(lv); err != nil {
			t.Fatalf("expected violation level %s valid, got %v", lv, err)
		}
	}
	if _, err := ketertiban.NormalizeViolationLevel("EKSTREM"); err == nil {
		t.Fatalf("expected invalid violation level error")
	}

	for _, ach := range []string{"SEKOLAH", "kecamatan", "Kabupaten", "PROVINSI", "NASIONAL"} {
		if _, err := ketertiban.NormalizeAchievementLevel(ach); err != nil {
			t.Fatalf("expected achievement level %s valid, got %v", ach, err)
		}
	}
	if _, err := ketertiban.NormalizeAchievementLevel("GALAKSI"); err == nil {
		t.Fatalf("expected invalid achievement level error")
	}
}

func TestEvaluatePointThreshold_Boundaries(t *testing.T) {
	a0 := ketertiban.EvaluatePointThreshold(10)
	if a0.Status != "AMAN" || a0.NotifyWalas || a0.IsRedStatus || a0.RedThreshold != 100 {
		t.Fatalf("expected AMAN and notify=false for 10 points (default red=100), got %+v", a0)
	}

	a25 := ketertiban.EvaluatePointThreshold(25)
	if a25.Status != "PEMBINAAN_WALAS" || !a25.NotifyWalas || a25.IsRedStatus {
		t.Fatalf("expected PEMBINAAN_WALAS for 25 points, got %+v", a25)
	}

	a50 := ketertiban.EvaluatePointThreshold(50)
	if a50.Status != "PANGGILAN_ORANG_TUA" || !a50.NotifyWalas || a50.IsRedStatus {
		t.Fatalf("expected PANGGILAN_ORANG_TUA for 50 points, got %+v", a50)
	}

	a100 := ketertiban.EvaluatePointThreshold(100)
	if a100.Status != "STATUS_MERAH" || !a100.NotifyWalas || !a100.IsRedStatus {
		t.Fatalf("expected STATUS_MERAH and IsRedStatus=true for 100 points, got %+v", a100)
	}
}

func TestEvaluatePointThresholdWithConfig_Dynamic(t *testing.T) {
	customLow := ketertiban.EvaluatePointThresholdWithConfig(35, 60, 30)
	if customLow.Status != "PANGGILAN_ORANG_TUA" || customLow.IsRedStatus || customLow.RedThreshold != 60 {
		t.Fatalf("expected PANGGILAN_ORANG_TUA at 35 with red=60, warn=30, got %+v", customLow)
	}

	customRed := ketertiban.EvaluatePointThresholdWithConfig(60, 60, 30)
	if customRed.Status != "STATUS_MERAH" || !customRed.IsRedStatus {
		t.Fatalf("expected STATUS_MERAH at 60 with red=60, got %+v", customRed)
	}
}

func TestCanManageDisciplineRBAC(t *testing.T) {
	for _, allowed := range []string{"GURU_BK", "GURU_TATIB", "TIM_TATIB", "TIM_KETERTIBAN", "KESISWAAN", "ADMIN", "ADMIN_SEKOLAH", "SUPER_ADMIN"} {
		if !middleware.CanManageDiscipline(allowed) {
			t.Fatalf("expected role %s to manage discipline", allowed)
		}
	}
	for _, denied := range []string{"SISWA", "PUSTAKAWAN", "GURU"} {
		if middleware.CanManageDiscipline(denied) {
			t.Fatalf("did not expect role %s to manage discipline catalog/violations", denied)
		}
	}
	if !middleware.CanRecordAchievement("GURU") || !middleware.CanRecordAchievement("WALI_KELAS") {
		t.Fatalf("expected GURU & WALI_KELAS to record student achievements")
	}
}

type mockKetertibanRepo struct {
	achievements map[string]*ketertiban.StudentAchievement
	settings     *ketertiban.DisciplineSettings
}

func (m *mockKetertibanRepo) ListCategories(ctx context.Context, activeOnly bool) ([]ketertiban.DisciplineCategory, error) {
	return nil, nil
}
func (m *mockKetertibanRepo) GetCategoryByID(ctx context.Context, id string) (*ketertiban.DisciplineCategory, error) {
	if id == "cat-1" {
		return &ketertiban.DisciplineCategory{ID: "cat-1", Code: "TELAT", CategoryName: "Terlambat", Level: "RINGAN", DefaultPoints: 10}, nil
	}
	return nil, nil
}
func (m *mockKetertibanRepo) CreateCategory(ctx context.Context, cat *ketertiban.DisciplineCategory) error {
	return nil
}
func (m *mockKetertibanRepo) UpdateCategory(ctx context.Context, cat *ketertiban.DisciplineCategory) error {
	return nil
}
func (m *mockKetertibanRepo) DeleteCategory(ctx context.Context, id string) error { return nil }
func (m *mockKetertibanRepo) GetSettings(ctx context.Context) (*ketertiban.DisciplineSettings, error) {
	if m.settings != nil {
		return m.settings, nil
	}
	return &ketertiban.DisciplineSettings{ID: "default", RedThreshold: 100, WarningThreshold: 50, IsConfigured: true}, nil
}
func (m *mockKetertibanRepo) SaveSettings(ctx context.Context, cfg *ketertiban.DisciplineSettings) error {
	m.settings = cfg
	return nil
}
func (m *mockKetertibanRepo) ListStudentStandings(ctx context.Context, academicYear, semester string) ([]ketertiban.StudentDisciplineStanding, error) {
	return nil, nil
}
func (m *mockKetertibanRepo) ListViolations(ctx context.Context, f ketertiban.ViolationFilter) ([]ketertiban.StudentViolation, error) {
	return nil, nil
}
func (m *mockKetertibanRepo) CreateViolation(ctx context.Context, v *ketertiban.StudentViolation) error {
	return nil
}
func (m *mockKetertibanRepo) DeleteViolation(ctx context.Context, id string) error { return nil }
func (m *mockKetertibanRepo) SumStudentPoints(ctx context.Context, studentID, nisn, academicYear, semester string) (int, error) {
	return 0, nil
}
func (m *mockKetertibanRepo) GetDisciplineSummary(ctx context.Context, academicYear, semester string) (*ketertiban.DisciplineSummary, error) {
	return &ketertiban.DisciplineSummary{}, nil
}
func (m *mockKetertibanRepo) ListAchievements(ctx context.Context, f ketertiban.AchievementFilter) ([]ketertiban.StudentAchievement, error) {
	return nil, nil
}
func (m *mockKetertibanRepo) GetAchievementByID(ctx context.Context, id string) (*ketertiban.StudentAchievement, error) {
	if m.achievements == nil {
		return nil, nil
	}
	return m.achievements[id], nil
}
func (m *mockKetertibanRepo) CreateAchievement(ctx context.Context, a *ketertiban.StudentAchievement) error {
	if m.achievements == nil {
		m.achievements = make(map[string]*ketertiban.StudentAchievement)
	}
	m.achievements[a.ID] = a
	return nil
}
func (m *mockKetertibanRepo) UpdateAchievement(ctx context.Context, a *ketertiban.StudentAchievement) error {
	if m.achievements == nil {
		m.achievements = make(map[string]*ketertiban.StudentAchievement)
	}
	m.achievements[a.ID] = a
	return nil
}
func (m *mockKetertibanRepo) DeleteAchievement(ctx context.Context, id string) error { return nil }

func TestAchievementSubmissionAndApprovalWorkflow(t *testing.T) {
	ctx := context.Background()
	repo := &mockKetertibanRepo{}
	uc := ketertiban.NewUseCase(repo)

	// 1. Siswa mengajukan prestasi -> PENDING
	sub, err := uc.SubmitStudentAchievement(ctx, "stu-1", "Andi", "1001", "VIII-A", ketertiban.SaveAchievementRequest{
		Title: "Juara 1 OSN Matematika",
		Level: "KABUPATEN",
	})
	if err != nil {
		t.Fatalf("SubmitStudentAchievement failed: %v", err)
	}
	if sub.ApprovalStatus != ketertiban.ApprovalPending || sub.SubmittedByRole != "SISWA" || sub.VerifiedByName != "" {
		t.Fatalf("expected PENDING student submission, got %+v", sub)
	}

	// 2. Guru mendaftarkan langsung -> langsung APPROVED tanpa siswa menyetujui
	direct, err := uc.RecordAchievement(ctx, "guru-1", "Ibu Siti", ketertiban.SaveAchievementRequest{
		StudentSsoID: "stu-2",
		StudentName:  "Budi",
		Title:        "Juara 2 Pidato Bahasa Indonesia",
		Level:        "PROVINSI",
	})
	if err != nil {
		t.Fatalf("RecordAchievement failed: %v", err)
	}
	if direct.ApprovalStatus != ketertiban.ApprovalApproved || direct.SubmittedByRole != "GURU" || direct.VerifiedByName != "Ibu Siti" {
		t.Fatalf("expected immediate APPROVED teacher registration, got %+v", direct)
	}

	// 3. Guru/Kesiswaan menyetujui ajuan siswa -> APPROVED
	approved, err := uc.ReviewAchievement(ctx, "kes-1", "Waka Kesiswaan", sub.ID, ketertiban.ReviewAchievementRequest{
		Status: ketertiban.ApprovalApproved,
	})
	if err != nil {
		t.Fatalf("ReviewAchievement APPROVED failed: %v", err)
	}
	if approved.ApprovalStatus != ketertiban.ApprovalApproved || approved.VerifiedByName != "Waka Kesiswaan" {
		t.Fatalf("expected APPROVED after review, got %+v", approved)
	}

	// 4. Penolakan dengan alasan -> REJECTED
	rejected, err := uc.ReviewAchievement(ctx, "kes-1", "Waka Kesiswaan", sub.ID, ketertiban.ReviewAchievementRequest{
		Status:          ketertiban.ApprovalRejected,
		RejectionReason: "Piagam belum terbaca jelas",
	})
	if err != nil {
		t.Fatalf("ReviewAchievement REJECTED failed: %v", err)
	}
	if rejected.ApprovalStatus != ketertiban.ApprovalRejected || rejected.RejectionReason != "Piagam belum terbaca jelas" {
		t.Fatalf("expected REJECTED with reason, got %+v", rejected)
	}
}

func TestToleranceGateAndAchievementCategoryRouting(t *testing.T) {
	ctx := context.Background()
	repo := &mockKetertibanRepo{
		settings: &ketertiban.DisciplineSettings{
			ID:               "default",
			RedThreshold:     100,
			WarningThreshold: 50,
			IsConfigured:     false,
		},
	}
	uc := ketertiban.NewUseCase(repo)

	// 1. Mencatat pelanggaran sebelum batas toleransi diset -> harus ditolak
	_, err := uc.RecordViolation(ctx, "guru-1", "Pak Budi", ketertiban.RecordViolationRequest{
		StudentSsoID: "stu-1",
		StudentName:  "Andi",
		ClassName:    "VII-A",
		CategoryID:   "cat-1",
	})
	if err == nil {
		t.Fatalf("expected error when tolerance settings are not configured yet")
	}

	// 2. Simpan batas toleransi -> berhasil mencatat pelanggaran
	_, err = uc.UpdateSettings(ctx, "tatib-1", "Bu Tatib", ketertiban.UpdateDisciplineSettingsRequest{
		RedThreshold:     80,
		WarningThreshold: 40,
	})
	if err != nil {
		t.Fatalf("UpdateSettings failed: %v", err)
	}
	recRes, err := uc.RecordViolation(ctx, "guru-1", "Pak Budi", ketertiban.RecordViolationRequest{
		StudentSsoID: "stu-1",
		StudentName:  "Andi",
		ClassName:    "VII-A",
		CategoryID:   "cat-1",
	})
	if err != nil || recRes == nil || recRes.Violation == nil {
		t.Fatalf("expected RecordViolation to succeed after configuring settings, err=%v", err)
	}

	// 3. Siswa mengirim prestasi Akademik -> tersimpan kategori, mapel, dan guru tujuan
	sub, err := uc.SubmitStudentAchievement(ctx, "stu-2", "Budi", "2002", "VIII-B", ketertiban.SaveAchievementRequest{
		Title:               "Juara 1 OSN IPA",
		Level:               "KABUPATEN",
		CategoryType:        "AKADEMIK",
		SubjectCode:         "IPA",
		SubjectName:         "Ilmu Pengetahuan Alam",
		TargetApproverSsoID: "guru-ipa-1",
		TargetApproverName:  "Ibu IPA",
		CertificateURL:      "/api/kesiswaan/achievements/certificates/cert-123.pdf",
		CertificateFileName: "piagam-osn.pdf",
		CertificateMimeType: "application/pdf",
	})
	if err != nil {
		t.Fatalf("SubmitStudentAchievement academic failed: %v", err)
	}
	if sub.CategoryType != "AKADEMIK" || sub.SubjectCode != "IPA" || sub.TargetApproverSsoID != "guru-ipa-1" || sub.CertificateFileName != "piagam-osn.pdf" {
		t.Fatalf("unexpected academic achievement metadata: %+v", sub)
	}
}

func TestCreateCategoryAutoCodeAndValidation(t *testing.T) {
	ctx := context.Background()
	repo := &mockKetertibanRepo{}
	uc := ketertiban.NewUseCase(repo)

	// 1. Nama kosong harus ditolak
	if _, err := uc.CreateCategory(ctx, "admin-1", "Admin Sekolah", ketertiban.SaveCategoryRequest{
		Code:          "TTB-01",
		CategoryName:  "   ",
		Level:         "RINGAN",
		DefaultPoints: 5,
	}); err == nil {
		t.Fatalf("expected error when category_name is empty")
	}

	// 2. Kode kosong harus auto-generate kode unik berawalan PLG-
	autoCat, err := uc.CreateCategory(ctx, "admin-1", "Admin Sekolah", ketertiban.SaveCategoryRequest{
		CategoryName:  "Terlambat masuk kelas",
		Level:         "",
		DefaultPoints: 5,
	})
	if err != nil {
		t.Fatalf("expected CreateCategory with empty code to succeed, got %v", err)
	}
	if len(autoCat.Code) <= 4 || autoCat.Code[:4] != "PLG-" {
		t.Fatalf("expected auto-generated code with prefix PLG-, got %q", autoCat.Code)
	}
	if autoCat.Level != ketertiban.LevelRingan {
		t.Fatalf("expected default level RINGAN, got %q", autoCat.Level)
	}

	// 3. Kode eksplisit dinormalisasi via NormalizeCategoryCode
	explicitCat, err := uc.CreateCategory(ctx, "admin-1", "Admin Sekolah", ketertiban.SaveCategoryRequest{
		Code:          "telat apel pagi",
		CategoryName:  "Terlambat apel pagi",
		Level:         "SEDANG",
		DefaultPoints: 15,
	})
	if err != nil {
		t.Fatalf("expected CreateCategory with explicit code to succeed, got %v", err)
	}
	if explicitCat.Code != "TELAT_APEL_PAGI" {
		t.Fatalf("expected normalized code TELAT_APEL_PAGI, got %q", explicitCat.Code)
	}
}
