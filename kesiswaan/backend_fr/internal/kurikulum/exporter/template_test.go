package exporter

import (
	"archive/zip"
	"bytes"
	"strings"
	"testing"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
)

func buildTestDocx(t *testing.T, extraFiles map[string]string) []byte {
	t.Helper()
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)

	files := map[string]string{
		"[Content_Types].xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`,
		"_rels/.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`,
		"word/styles.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/></w:style></w:styles>`,
		"word/theme/theme1.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="SpenspraTheme"/>`,
	}
	for k, v := range extraFiles {
		files[k] = v
	}

	for name, content := range files {
		w, err := zw.Create(name)
		if err != nil {
			t.Fatalf("create zip %s: %v", name, err)
		}
		if _, err := w.Write([]byte(content)); err != nil {
			t.Fatalf("write zip %s: %v", name, err)
		}
	}
	if err := zw.Close(); err != nil {
		t.Fatalf("close zip: %v", err)
	}
	return buf.Bytes()
}

func readZipText(t *testing.T, raw []byte, name string) string {
	t.Helper()
	zr, err := zip.NewReader(bytes.NewReader(raw), int64(len(raw)))
	if err != nil {
		t.Fatalf("open zip: %v", err)
	}
	for _, f := range zr.File {
		if f.Name == name {
			b, err := readZipEntryLimited(f)
			if err != nil {
				t.Fatalf("read %s: %v", name, err)
			}
			return string(b)
		}
	}
	t.Fatalf("zip entry %s not found", name)
	return ""
}

func TestValidateDocxZip_RejectsInvalidAndEmpty(t *testing.T) {
	if err := ValidateDocxZip(nil); err == nil {
		t.Fatalf("expected error on empty docx")
	}
	if err := ValidateDocxZip([]byte("not-a-zip")); err == nil {
		t.Fatalf("expected error on invalid zip")
	}
}

func TestParseAndRenderPlaceholderDocx_SplitRunsAndTableRows(t *testing.T) {
	// Simulasi run yang dipecah Microsoft Word: "{{mata_" + "pelajaran}}" dan placeholder tabel "{{tp_list.kode}}"
	docXML := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Mapel: {{mata_</w:t></w:r><w:proofErr w:type="spellStart"/><w:r><w:t>pelajaran}}</w:t></w:r></w:p>
    <w:p><w:r><w:t>Guru: {{guru_pengampu}} | Materi: {{materi_pokok}}</w:t></w:r></w:p>
    <w:tbl>
      <w:tr><w:tc><w:p><w:r><w:t>Kode TP</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Rumusan Tujuan</w:t></w:r></w:p></w:tc></w:tr>
      <w:tr><w:tc><w:p><w:r><w:t>{{tp_list.kode}}</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>{{tp_list.tujuan}}</w:t></w:r></w:p></w:tc></w:tr>
    </w:tbl>
    <w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>
  </w:body>
</w:document>`
	headerXML := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:r><w:t>{{nama_sekolah}}</w:t></w:r></w:p></w:hdr>`

	raw := buildTestDocx(t, map[string]string{
		"word/document.xml": docXML,
		"word/header1.xml":  headerXML,
	})

	parsed, err := ParseDocxTemplate(raw, domain.DocTypeModulAjar)
	if err != nil {
		t.Fatalf("ParseDocxTemplate failed: %v", err)
	}
	if parsed.Mode != domain.TemplateModePlaceholder {
		t.Fatalf("expected placeholder mode, got %s", parsed.Mode)
	}
	if len(parsed.Placeholders) < 5 {
		t.Fatalf("expected >=5 placeholders, got %v", parsed.Placeholders)
	}

	tpl := &domain.DocumentTemplate{
		ID:              "dtpl-1",
		Name:            "Modul Ajar Spenspra",
		DocType:         domain.DocTypeModulAjar,
		TemplateMode:    parsed.Mode,
		SourceDocxBytes: raw,
	}
	doc := &domain.TeachingDocument{
		ID:           "tdoc-1",
		SubjectCode:  "INF",
		SubjectName:  "Informatika & Berpikir Komputasional",
		TeacherName:  "Siti Aminah, S.Kom",
		GradeLevel:   "7",
		ClassTargets: "VII-A, VII-B",
		AcademicYear: "2026/2027",
		Semester:     "GANJIL",
		DocType:      domain.DocTypeModulAjar,
		Title:        "Algoritma Dasar",
	}
	values := map[string]interface{}{
		"materi_pokok": "Dekomposisi &\nPengenalan Pola <Dasar>",
		"tp_list": []map[string]string{
			{"kode": "TP 7.1", "tujuan": "Menjelaskan dekomposisi & algoritma."},
			{"kode": "TP 7.2", "tujuan": "Menyusun langkah terstruktur."},
		},
	}

	outBytes, err := RenderTemplateDocx(tpl, doc, parsed.Schema, values)
	if err != nil {
		t.Fatalf("RenderTemplateDocx failed: %v", err)
	}

	outDocXML := readZipText(t, outBytes, "word/document.xml")
	if err := validateXMLWellFormed(outDocXML); err != nil {
		t.Fatalf("rendered document.xml invalid XML: %v", err)
	}
	if !strings.Contains(outDocXML, "Informatika &amp; Berpikir Komputasional") {
		t.Fatalf("expected XML-escaped master subject name in document.xml, got: %s", outDocXML)
	}
	if !strings.Contains(outDocXML, "TP 7.1") || !strings.Contains(outDocXML, "TP 7.2") {
		t.Fatalf("expected both cloned table rows in output XML")
	}
	if !strings.Contains(outDocXML, "<w:br/>") {
		t.Fatalf("expected multiline newline converted to <w:br/>")
	}

	outHeaderXML := readZipText(t, outBytes, "word/header1.xml")
	if !strings.Contains(outHeaderXML, "SMP Negeri 1 Prambon") {
		t.Fatalf("expected header placeholder replaced with SMP Negeri 1 Prambon, got: %s", outHeaderXML)
	}
	// Pastikan styles.xml & theme1.xml tetap dipertahankan
	if !strings.Contains(readZipText(t, outBytes, "word/theme/theme1.xml"), "SpenspraTheme") {
		t.Fatalf("expected theme1.xml preserved")
	}
}

func TestParseAndRenderStructuredExampleDocx_BedahCPFixture(t *testing.T) {
	// Simulasi dokumen sekolah tanpa tag {{...}} seperti Bedah Capaian Pembelajaran Informatika SMP
	docXML := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>BEDAH CAPAIAN PEMBELAJARAN INFORMATIKA SMP</w:t></w:r></w:p>
    <w:p><w:r><w:rPr><w:b/></w:rPr><w:t>A. DASAR PEMBEDAHAN CP</w:t></w:r></w:p>
    <w:p><w:r><w:t>Pembagian kompetensi mempertimbangkan perkembangan berpikir peserta didik kelas VII-IX.</w:t></w:r></w:p>
    <w:p><w:r><w:rPr><w:b/></w:rPr><w:t>B. PEMETAAN TUJUAN PEMBELAJARAN</w:t></w:r></w:p>
    <w:tbl>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Kode TP</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Rumusan Tujuan Pembelajaran</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Lingkup Materi</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>TP 7.1</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Peserta didik memahami konsep berpikir komputasional.</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Berpikir Komputasional</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
    <w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>
  </w:body>
</w:document>`

	raw := buildTestDocx(t, map[string]string{
		"word/document.xml":  docXML,
		"word/numbering.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"/>`,
	})

	parsed, err := ParseDocxTemplate(raw, domain.DocTypeBedahCP)
	if err != nil {
		t.Fatalf("ParseDocxTemplate failed: %v", err)
	}
	if parsed.Mode != domain.TemplateModeStructuredExample {
		t.Fatalf("expected structured_example mode, got %s", parsed.Mode)
	}

	tpl := &domain.DocumentTemplate{
		ID:              "dtpl-cp",
		Name:            "Bedah CP Informatika SMP",
		DocType:         domain.DocTypeBedahCP,
		TemplateMode:    parsed.Mode,
		SourceDocxBytes: raw,
	}
	sample := BuildSampleValues(parsed.Schema, domain.DocTypeBedahCP)
	outDocx, err := RenderTemplateDocx(tpl, nil, parsed.Schema, sample)
	if err != nil {
		t.Fatalf("RenderTemplateDocx structured_example failed: %v", err)
	}

	outDocXML := readZipText(t, outDocx, "word/document.xml")
	if err := validateXMLWellFormed(outDocXML); err != nil {
		t.Fatalf("structured rendered document.xml invalid XML: %v", err)
	}
	if !strings.Contains(outDocXML, "SMP NEGERI 1 PRAMBON") || !strings.Contains(outDocXML, "Kode TP") {
		t.Fatalf("expected school header and table columns in rendered document.xml")
	}
	if !strings.Contains(readZipText(t, outDocx, "word/styles.xml"), "Heading1") {
		t.Fatalf("expected styles.xml preserved in structured_example export")
	}

	htmlOut := RenderTemplateHTML(tpl, nil, parsed.Schema, sample)
	if !strings.Contains(htmlOut, "<table") || !strings.Contains(htmlOut, "SMP NEGERI 1 PRAMBON") {
		t.Fatalf("expected printable HTML with table and letterhead")
	}
}
