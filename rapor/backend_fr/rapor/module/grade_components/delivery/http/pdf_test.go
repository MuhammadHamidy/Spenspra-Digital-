package http

import (
	"strings"
	"testing"
	"time"

	"github.com/rapor/rapor-be/rapor/module/grade_components/domain"
)

func TestBuildGradeJournalPDF(t *testing.T) {
	emptyGrid := &domain.GridResponse{
		Scope: domain.ConfigScope{
			AcademicYear: "2026/2027",
			Semester:     "GANJIL",
			ClassName:    "VII-A",
			SubjectCode:  "BI",
			SubjectName:  "Bahasa Indonesia",
		},
		TotalWeight: 100,
		KKM:         75,
		Configs: []domain.GradeComponentConfig{
			{ComponentCode: "TUGAS", ComponentLabel: "Tugas", WeightPct: 30},
			{ComponentCode: "UAS", ComponentLabel: "UAS", WeightPct: 70},
		},
		Rows: []domain.StudentGridRow{},
	}
	emptyPDF, err := BuildGradeJournalPDF(emptyGrid, "SMP Negeri 1 Prambon", "Pak Hamid", time.Now())
	if err != nil {
		t.Fatalf("empty grade pdf error: %v", err)
	}
	if !strings.HasPrefix(string(emptyPDF), "%PDF-1.4") || !strings.Contains(string(emptyPDF), "%%EOF") {
		t.Fatalf("invalid empty grade pdf")
	}

	s1, s2, f1 := 85.0, 90.0, 88.5
	s3, s4, f2 := 60.0, 68.0, 65.6
	grid := &domain.GridResponse{
		Scope:       emptyGrid.Scope,
		TotalWeight: 100,
		KKM:         75,
		Configs:     emptyGrid.Configs,
		Rows: []domain.StudentGridRow{
			{
				StudentName:     "Ani Putri",
				NISN:            "0011223344",
				ComponentScores: map[string]*float64{"TUGAS": &s1, "UAS": &s2},
				FinalScore:      &f1,
				Predicate:       "A",
				IsPassed:        true,
			},
			{
				StudentName:     "Rizky",
				NISN:            "9988776655",
				ComponentScores: map[string]*float64{"TUGAS": &s3, "UAS": &s4},
				FinalScore:      &f2,
				Predicate:       "C",
				IsPassed:        false,
			},
		},
	}
	pdfBytes, err := BuildGradeJournalPDF(grid, "SMP Negeri 1 Prambon", "Pak Hamid", time.Now())
	if err != nil {
		t.Fatalf("filled grade pdf error: %v", err)
	}
	if !strings.HasPrefix(string(pdfBytes), "%PDF-1.4") || !strings.Contains(string(pdfBytes), "%%EOF") || len(pdfBytes) < 1000 {
		t.Fatalf("invalid filled grade pdf, len=%d", len(pdfBytes))
	}
}
