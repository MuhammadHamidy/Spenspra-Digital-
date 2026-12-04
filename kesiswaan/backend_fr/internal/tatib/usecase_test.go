package tatib_test

import (
	"testing"

	"github.com/spenspra/kesiswaan-be/internal/middleware"
	"github.com/spenspra/kesiswaan-be/internal/tatib"
)

func TestNormalizeCategoryCode(t *testing.T) {
	if got := tatib.NormalizeCategoryCode("telat masuk 15 menit"); got != "TELAT_MASUK_15_MENIT" {
		t.Fatalf("expected TELAT_MASUK_15_MENIT, got %s", got)
	}
}

func TestNormalizeViolationLevelAndAchievementLevel(t *testing.T) {
	for _, lv := range []string{"ringan", "SEDANG", "Berat"} {
		if _, err := tatib.NormalizeViolationLevel(lv); err != nil {
			t.Fatalf("expected violation level %s valid, got %v", lv, err)
		}
	}
	if _, err := tatib.NormalizeViolationLevel("EKSTREM"); err == nil {
		t.Fatalf("expected invalid violation level error")
	}

	for _, ach := range []string{"SEKOLAH", "kecamatan", "Kabupaten", "PROVINSI", "NASIONAL"} {
		if _, err := tatib.NormalizeAchievementLevel(ach); err != nil {
			t.Fatalf("expected achievement level %s valid, got %v", ach, err)
		}
	}
	if _, err := tatib.NormalizeAchievementLevel("GALAKSI"); err == nil {
		t.Fatalf("expected invalid achievement level error")
	}
}

func TestEvaluatePointThreshold_Boundaries(t *testing.T) {
	a0 := tatib.EvaluatePointThreshold(10)
	if a0.Status != "AMAN" || a0.NotifyWalas {
		t.Fatalf("expected AMAN and notify=false for 10 points, got %+v", a0)
	}

	a25 := tatib.EvaluatePointThreshold(25)
	if a25.Status != "PEMBINAAN_WALAS" || !a25.NotifyWalas {
		t.Fatalf("expected PEMBINAAN_WALAS for 25 points, got %+v", a25)
	}

	a50 := tatib.EvaluatePointThreshold(50)
	if a50.Status != "PANGGILAN_ORANG_TUA" || !a50.NotifyWalas {
		t.Fatalf("expected PANGGILAN_ORANG_TUA for 50 points, got %+v", a50)
	}

	a75 := tatib.EvaluatePointThreshold(80)
	if a75.Status != "TINDAK_LANJUT_KHUSUS" || !a75.NotifyWalas {
		t.Fatalf("expected TINDAK_LANJUT_KHUSUS for 80 points, got %+v", a75)
	}
}

func TestCanManageDisciplineRBAC(t *testing.T) {
	for _, allowed := range []string{"GURU_BK", "GURU_TATIB", "TIM_TATIB", "KESISWAAN", "SUPER_ADMIN"} {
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
