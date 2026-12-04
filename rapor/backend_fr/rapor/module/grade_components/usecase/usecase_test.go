package usecase_test

import (
	"math"
	"testing"

	"github.com/rapor/rapor-be/rapor/module/grade_components/domain"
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
