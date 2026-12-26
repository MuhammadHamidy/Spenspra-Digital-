package exporter

import (
	"strings"
	"testing"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
)

func TestBuildExcelBytes_ContainsNIPAndKKTPData(t *testing.T) {
	doc := &domain.TeachingDocument{
		ID:           "doc-xls-1",
		DocType:      domain.DocTypeKKTP,
		Title:        "KKTP Bahasa Indonesia Kelas VII",
		SubjectCode:  "BIND",
		SubjectName:  "Bahasa Indonesia",
		GradeLevel:   "7",
		ClassTargets: "VII-A, VII-B",
		AcademicYear: "2026/2027",
		Semester:     "GANJIL",
		TeacherName:  "Hamid, S.Pd.",
	}
	content := &domain.TeachingDocumentContent{
		Identitas: domain.DocumentIdentity{
			GuruNIP:      "198705122015031002",
			AlokasiWaktu: "5 JP / Minggu",
		},
		BobotPenilaian: domain.CanonicalDefaultWeights(),
	}
	rawBytes, err := BuildExcelBytes(doc, content, map[string]interface{}{
		"kriteria_ketercapaian": "75 - 100 (Tuntas)",
	})
	if err != nil {
		t.Fatalf("unexpected BuildExcelBytes error: %v", err)
	}
	out := string(rawBytes)
	if !strings.Contains(out, "<Workbook") || !strings.Contains(out, "Hamid, S.Pd.") || !strings.Contains(out, "198705122015031002") {
		t.Fatalf("expected SpreadsheetML workbook with teacher name and NIP, got: %s", out[:min(300, len(out))])
	}
}
