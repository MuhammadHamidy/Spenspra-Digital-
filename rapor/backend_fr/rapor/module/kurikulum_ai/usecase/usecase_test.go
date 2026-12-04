package usecase_test

import (
	"archive/zip"
	"bytes"
	"strings"
	"testing"

	"github.com/rapor/rapor-be/rapor/module/kurikulum_ai/ai"
	"github.com/rapor/rapor-be/rapor/module/kurikulum_ai/domain"
	"github.com/rapor/rapor-be/rapor/module/kurikulum_ai/exporter"
)

func TestNormalizeDocTypeAndSection(t *testing.T) {
	for _, dt := range []string{"RPP", "modul_ajar", "RPE", "cp", "TP", "ATP", "PROTA", "PROMES"} {
		if _, err := domain.NormalizeDocType(dt); err != nil {
			t.Fatalf("expected doc type %s to be valid, got %v", dt, err)
		}
	}
	if _, err := domain.NormalizeDocType("SKRIPSI"); err == nil {
		t.Fatalf("expected invalid doc type to fail")
	}

	for _, sec := range []string{"CP_TP", "ATP", "KEGIATAN_INTI", "ASESMEN_RUBRIK", "BOBOT_NILAI", "RPE_PROTA_PROMES"} {
		if _, err := domain.NormalizeGenerateSection(sec); err != nil {
			t.Fatalf("expected section %s to be valid, got %v", sec, err)
		}
	}
}

func TestValidateWeightScheme_Requires100(t *testing.T) {
	bad := []domain.WeightSchemeItem{
		{ComponentCode: "TUGAS", ComponentLabel: "Tugas", WeightPct: 30},
		{ComponentCode: "UAS", ComponentLabel: "UAS", WeightPct: 50},
	}
	if err := domain.ValidateWeightScheme(bad); err == nil {
		t.Fatalf("expected total 80%% to fail validation")
	}

	good := []domain.WeightSchemeItem{
		{ComponentCode: "TUGAS", ComponentLabel: "Tugas", WeightPct: 20},
		{ComponentCode: "KEAKTIFAN", ComponentLabel: "Keaktifan", WeightPct: 10},
		{ComponentCode: "UH", ComponentLabel: "Ulangan Harian", WeightPct: 20},
		{ComponentCode: "UTS", ComponentLabel: "UTS", WeightPct: 20},
		{ComponentCode: "UAS", ComponentLabel: "UAS", WeightPct: 30},
	}
	if err := domain.ValidateWeightScheme(good); err != nil {
		t.Fatalf("expected valid 100%% weight scheme to pass, got %v", err)
	}
}

func TestBuildModularPrompt_CompactTokenBudget(t *testing.T) {
	prompt, budget := domain.BuildModularPrompt(domain.GenerateSectionRequest{
		DocType:     "RPP",
		Section:     domain.SectionCPTP,
		SubjectCode: "MAT",
		SubjectName: "Matematika",
		GradeLevel:  "7",
		Semester:    "GANJIL",
		Topic:       "Bilangan Bulat",
	})
	if budget > 900 || budget < 300 {
		t.Fatalf("expected compact token budget (300-900), got %d", budget)
	}
	if !strings.Contains(prompt, "Matematika") || !strings.Contains(prompt, "Bilangan Bulat") {
		t.Fatalf("expected prompt to include subject & topic, got: %s", prompt)
	}
}

func TestLocalTemplateFallback_GeneratesStructuredJSON(t *testing.T) {
	data := ai.BuildLocalTemplateSection(domain.GenerateSectionRequest{
		Section:     domain.SectionBobotNilai,
		SubjectCode: "IPA",
		SubjectName: "IPA Terpadu",
		GradeLevel:  "8",
	})
	rawWeights, ok := data["bobot_penilaian"].([]map[string]interface{})
	if !ok || len(rawWeights) == 0 {
		t.Fatalf("expected local fallback to produce bobot_penilaian list")
	}
	total := 0
	for _, w := range rawWeights {
		if pct, ok := w["weight_pct"].(int); ok {
			total += pct
		}
	}
	if total != 100 {
		t.Fatalf("expected fallback weight total = 100, got %d", total)
	}
}

func TestDocxExporter_ValidZipWithLetterhead(t *testing.T) {
	doc := &domain.TeachingDocument{
		ID:           "tdoc-test-1",
		AcademicYear: "2026/2027",
		Semester:     "GANJIL",
		SubjectCode:  "BIN",
		SubjectName:  "Bahasa Indonesia",
		GradeLevel:   "7",
		ClassTargets: "7A, 7B",
		TeacherName:  "Budi Santoso, S.Pd",
		DocType:      "RPP",
		Title:        "RPP Teks Deskripsi Pertemuan 1",
	}
	content := &domain.TeachingDocumentContent{
		CapaianPembelajaran: "Peserta didik mampu memahami struktur teks deskripsi.",
		TujuanPembelajaran:  []string{"Mengidentifikasi ciri umum teks deskripsi."},
	}

	raw, err := exporter.BuildDocxBytes(doc, content)
	if err != nil {
		t.Fatalf("expected valid docx bytes, got error: %v", err)
	}
	zr, err := zip.NewReader(bytes.NewReader(raw), int64(len(raw)))
	if err != nil {
		t.Fatalf("expected valid zip archive for docx, got error: %v", err)
	}

	hasDocXML := false
	for _, f := range zr.File {
		if f.Name == "word/document.xml" {
			hasDocXML = true
			rc, _ := f.Open()
			var buf bytes.Buffer
			_, _ = buf.ReadFrom(rc)
			_ = rc.Close()
			if !strings.Contains(buf.String(), "SMP NEGERI 1 PRAMBON") {
				t.Fatalf("expected SMPN 1 Prambon letterhead in word/document.xml")
			}
		}
	}
	if !hasDocXML {
		t.Fatalf("expected word/document.xml inside generated docx")
	}
}
