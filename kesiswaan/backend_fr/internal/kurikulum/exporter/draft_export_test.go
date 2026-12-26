package exporter

import (
	"archive/zip"
	"bytes"
	"io"
	"os"
	"strings"
	"testing"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
)

func sampleExportDraft() domain.DraftRancangan {
	return domain.DraftRancangan{
		DocType: domain.DocTypeModulAjar,
		Title:   "Modul Ajar Bahasa Indonesia Kelas 9 - Teks Diskusi",
		Version: 2,
		Identitas: domain.DraftIdentitas{
			Sekolah:     "SMP Negeri 1 Prambon",
			Guru:        "Hamid, S.Pd.",
			NIP:         "199001012020121001",
			Mapel:       "Bahasa Indonesia",
			Tingkat:     "9",
			Fase:        "Fase D",
			Tahun:       "2026-2027",
			Semester:    "Ganjil",
			JP:          "4 JP (2 Pertemuan x 2 JP)",
			Topik:       "Teks Diskusi",
			TargetSiswa: "Peserta Didik Reguler/Tipikal",
		},
		CP: domain.DraftCP{
			Status: "found",
			Ref:    "Analisis Keterkaitan CP & TP SMPN 1 Prambon",
			Text:   "Menganalisis informasi berupa gagasan, pandangan, arahan, dan pesan dari berbagai tipe teks.",
		},
		Tujuan: "Peserta didik mampu mengidentifikasi struktur dan kebahasaan teks diskusi secara kritis.",
		Komponen: domain.DraftKomponen{
			Model:          "Problem-Based Learning",
			Metode:         "Diskusi kelompok dan Gallery Walk",
			Pendekatan:     "Pembelajaran Mendalam (Deep Learning)",
			MateriEsensial: "Isu, argumen pro, argumen kontra, dan simpulan.",
		},
		Pertemuan: []domain.DraftPertemuan{
			{
				Nomor:    1,
				JP:       "2 JP",
				Fokus:    "Menelaah struktur teks diskusi",
				Tujuan:   "Mengidentifikasi bagian isu, pro, kontra, dan simpulan.",
				Materi:   "Contoh teks diskusi lingkungan sekolah.",
				Kegiatan: "Pendahuluan: apersepsi.\nInti: diskusi kelompok menelaah teks.\nPenutup: refleksi bersama.",
				Asesmen:  "Observasi keaktifan dan lembar kerja kelompok.",
			},
		},
		Asesmen: domain.DraftAsesmen{
			Diagnostik:    "Tanya jawab pemantik awal.",
			Formatif:      "Rubrik diskusi kelompok.",
			Sumatif:       "Menulis teks diskusi singkat.",
			RubrikRingkas: "Isi, struktur, kebahasaan, ejaan.",
		},
		LKPD: domain.DraftLKPD{
			Judul:    "LKPD Telaah Teks Diskusi",
			Bacaan:   "Penggunaan gawai di lingkungan SMP.",
			Petunjuk: "Bacalah teks dengan saksama bersama kelompok.",
			Tugas:    "Catat dua argumen pro dan dua argumen kontra.",
			Refleksi: "Bagian mana yang paling menantang?",
		},
		Pengesahan: domain.DraftPengesahan{
			KepsekNama:    "Yekti Eriani, S.Pd., M.Pd.",
			KepsekNIP:     "198308142009022008",
			SignatureCode: "TTD-KS-SPENSPRA-ABCD1234",
		},
	}
}

func TestBuildDraftDocxBytes_ValidOOXMLZip(t *testing.T) {
	draft := sampleExportDraft()
	data, err := BuildDraftDocxBytes(draft)
	if err != nil {
		t.Fatalf("BuildDraftDocxBytes failed: %v", err)
	}
	zr, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		t.Fatalf("invalid DOCX zip archive: %v", err)
	}
	found := map[string]string{}
	for _, f := range zr.File {
		rc, err := f.Open()
		if err != nil {
			t.Fatalf("open zip entry %s: %v", f.Name, err)
		}
		b, _ := io.ReadAll(rc)
		_ = rc.Close()
		found[f.Name] = string(b)
	}
	for _, required := range []string{"[Content_Types].xml", "_rels/.rels", "word/document.xml", "word/_rels/document.xml.rels"} {
		if _, ok := found[required]; !ok {
			t.Fatalf("missing required DOCX part: %s", required)
		}
	}
	docXML := found["word/document.xml"]
	for _, want := range []string{"SMP NEGERI 1 PRAMBON", "Teks Diskusi", "TTD-KS-SPENSPRA-ABCD1234", "Yekti Eriani, S.Pd., M.Pd."} {
		if !strings.Contains(docXML, want) {
			t.Fatalf("expected word/document.xml to contain %q", want)
		}
	}
}

func TestBuildDraftPDFBytes_ValidPDF14(t *testing.T) {
	draft := sampleExportDraft()
	data, err := BuildDraftPDFBytes(draft)
	if err != nil {
		t.Fatalf("BuildDraftPDFBytes failed: %v", err)
	}
	s := string(data)
	if !strings.HasPrefix(s, "%PDF-1.4\n") {
		t.Fatalf("PDF must start with %%PDF-1.4 header")
	}
	if !strings.HasSuffix(strings.TrimSpace(s), "%%EOF") {
		t.Fatalf("PDF must end with %%EOF")
	}
	for _, want := range []string{"xref", "SMP NEGERI 1 PRAMBON", "Teks Diskusi", "TTD-KS-SPENSPRA-ABCD1234", "Halaman 1 /"} {
		if !strings.Contains(s, want) {
			t.Fatalf("expected PDF to contain %q", want)
		}
	}
}

func TestSaveDraftFilesToFolder(t *testing.T) {
	tmp := t.TempDir()
	t.Setenv("KURIKULUM_STORAGE_DIR", tmp)

	saved, err := SaveDraftFilesToFolder(sampleExportDraft())
	if err != nil {
		t.Fatalf("SaveDraftFilesToFolder failed: %v", err)
	}
	if saved.DocxSize <= 0 || saved.PdfSize <= 0 {
		t.Fatalf("expected non-empty saved files, got %+v", saved)
	}
	if !strings.HasSuffix(saved.DocxPath, "Modul Ajar - Teks Diskusi - v2.docx") {
		t.Fatalf("unexpected DOCX filename: %s", saved.DocxPath)
	}
	if !strings.HasSuffix(saved.PdfPath, "Modul Ajar - Teks Diskusi - v2.pdf") {
		t.Fatalf("unexpected PDF filename: %s", saved.PdfPath)
	}
	if _, err := os.Stat(saved.DocxPath); err != nil {
		t.Fatalf("DOCX file missing on disk: %v", err)
	}
	if _, err := os.Stat(saved.PdfPath); err != nil {
		t.Fatalf("PDF file missing on disk: %v", err)
	}
}
