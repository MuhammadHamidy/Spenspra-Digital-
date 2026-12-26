package exporter

import (
	"archive/zip"
	"bytes"
	"encoding/xml"
	"fmt"
	"html"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
)

func xmlEscape(s string) string {
	var b bytes.Buffer
	_ = xml.EscapeText(&b, []byte(s))
	return b.String()
}

func wordParagraph(text string, bold bool, center bool, fontSizeHalfPt int) string {
	if fontSizeHalfPt <= 0 {
		fontSizeHalfPt = 22 // 11pt
	}
	jc := ""
	if center {
		jc = `<w:jc w:val="center"/>`
	}
	bTag := ""
	if bold {
		bTag = `<w:b/>`
	}
	return fmt.Sprintf(
		`<w:p><w:pPr>%s<w:spacing w:after="100"/></w:pPr><w:r><w:rPr>%s<w:sz w:val="%d"/></w:rPr><w:t xml:space="preserve">%s</w:t></w:r></w:p>`,
		jc, bTag, fontSizeHalfPt, xmlEscape(text),
	)
}

func BuildDocxBytes(doc *domain.TeachingDocument, content *domain.TeachingDocumentContent) ([]byte, error) {
	if doc == nil {
		return nil, fmt.Errorf("dokumen tidak boleh nil")
	}
	if content == nil {
		content = &domain.TeachingDocumentContent{}
	}

	var body strings.Builder
	// Kop Surat Resmi SMPN 1 Prambon (Boilerplate 0-token)
	body.WriteString(wordParagraph("PEMERINTAH KABUPATEN SIDOARJO — DINAS PENDIDIKAN DAN KEBUDAYAAN", true, true, 22))
	body.WriteString(wordParagraph("SMP NEGERI 1 PRAMBON", true, true, 30))
	body.WriteString(wordParagraph("PERANGKAT PEMBELAJARAN RESMI ("+doc.DocType+")", true, true, 24))
	body.WriteString(wordParagraph(strings.Repeat("=", 72), false, true, 18))

	body.WriteString(wordParagraph(doc.Title, true, false, 26))
	body.WriteString(wordParagraph(fmt.Sprintf("Mata Pelajaran: %s (%s) | Kelas/Tingkat: %s (%s)",
		doc.SubjectName, doc.SubjectCode, doc.GradeLevel, doc.ClassTargets), false, false, 22))
	teacherLabel := doc.TeacherName
	if strings.TrimSpace(content.Identitas.GuruNIP) != "" {
		teacherLabel = fmt.Sprintf("%s (NIP. %s)", doc.TeacherName, strings.TrimSpace(content.Identitas.GuruNIP))
	}
	body.WriteString(wordParagraph(fmt.Sprintf("Tahun Ajaran: %s | Semester: %s | Guru Pengampu: %s",
		doc.AcademicYear, doc.Semester, teacherLabel), false, false, 22))
	if content.Identitas.AlokasiWaktu != "" || content.Identitas.MateriPokok != "" {
		body.WriteString(wordParagraph(fmt.Sprintf("Alokasi Waktu: %s | Materi Pokok: %s | Fase: %s",
			content.Identitas.AlokasiWaktu, content.Identitas.MateriPokok, content.Identitas.Fase), false, false, 22))
	}

	if strings.TrimSpace(content.CapaianPembelajaran) != "" {
		body.WriteString(wordParagraph("A. CAPAIAN PEMBELAJARAN (CP)", true, false, 24))
		body.WriteString(wordParagraph(content.CapaianPembelajaran, false, false, 22))
	}

	if len(content.TujuanPembelajaran) > 0 {
		body.WriteString(wordParagraph("B. TUJUAN PEMBELAJARAN (TP)", true, false, 24))
		for idx, tp := range content.TujuanPembelajaran {
			body.WriteString(wordParagraph(fmt.Sprintf("%d. %s", idx+1, tp), false, false, 22))
		}
	}

	if len(content.AlurTujuan) > 0 {
		body.WriteString(wordParagraph("C. ALUR TUJUAN PEMBELAJARAN (ATP)", true, false, 24))
		for idx, item := range content.AlurTujuan {
			body.WriteString(wordParagraph(fmt.Sprintf("%d. %s", idx+1, item), false, false, 22))
		}
	}

	if len(content.KegiatanAwal) > 0 || len(content.KegiatanInti) > 0 || len(content.KegiatanPenutup) > 0 {
		body.WriteString(wordParagraph("D. LANGKAH KEGIATAN PEMBELAJARAN", true, false, 24))
		if len(content.KegiatanAwal) > 0 {
			body.WriteString(wordParagraph("1. Pendahuluan", true, false, 22))
			for _, s := range content.KegiatanAwal {
				body.WriteString(wordParagraph("- "+s, false, false, 22))
			}
		}
		if len(content.KegiatanInti) > 0 {
			body.WriteString(wordParagraph("2. Kegiatan Inti", true, false, 22))
			for _, s := range content.KegiatanInti {
				body.WriteString(wordParagraph("- "+s, false, false, 22))
			}
		}
		if len(content.KegiatanPenutup) > 0 {
			body.WriteString(wordParagraph("3. Penutup", true, false, 22))
			for _, s := range content.KegiatanPenutup {
				body.WriteString(wordParagraph("- "+s, false, false, 22))
			}
		}
	}

	if strings.TrimSpace(content.AsesmenFormatif) != "" || strings.TrimSpace(content.AsesmenSumatif) != "" {
		body.WriteString(wordParagraph("E. ASESMEN & RUBRIK PENILAIAN", true, false, 24))
		if strings.TrimSpace(content.AsesmenFormatif) != "" {
			body.WriteString(wordParagraph("Asesmen Formatif: "+content.AsesmenFormatif, false, false, 22))
		}
		if strings.TrimSpace(content.AsesmenSumatif) != "" {
			body.WriteString(wordParagraph("Asesmen Sumatif: "+content.AsesmenSumatif, false, false, 22))
		}
	}

	if len(content.BobotPenilaian) > 0 {
		body.WriteString(wordParagraph("F. SKEMA BOBOT PENILAIAN E-RAPOR (TOTAL 100%)", true, false, 24))
		for _, w := range content.BobotPenilaian {
			body.WriteString(wordParagraph(fmt.Sprintf("- %s (%s): %.0f%% [%s]",
				w.ComponentLabel, w.ComponentCode, w.WeightPct, w.SourceType), false, false, 22))
		}
	}

	if strings.TrimSpace(content.RpeRingkasan) != "" || strings.TrimSpace(content.ProtaRingkasan) != "" || strings.TrimSpace(content.PromesRingkasan) != "" {
		body.WriteString(wordParagraph("G. RPE / PROTA / PROMES", true, false, 24))
		if content.RpeRingkasan != "" {
			body.WriteString(wordParagraph("RPE: "+content.RpeRingkasan, false, false, 22))
		}
		if content.ProtaRingkasan != "" {
			body.WriteString(wordParagraph("Prota: "+content.ProtaRingkasan, false, false, 22))
		}
		if content.PromesRingkasan != "" {
			body.WriteString(wordParagraph("Promes: "+content.PromesRingkasan, false, false, 22))
		}
	}

	body.WriteString(wordParagraph(" ", false, false, 22))
	body.WriteString(wordParagraph(fmt.Sprintf("Prambon, %s — Guru Mata Pelajaran: %s",
		time.Now().Format("02 January 2006"), doc.TeacherName), false, false, 22))

	documentXML := fmt.Sprintf(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    %s
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/>
    </w:sectPr>
  </w:body>
</w:document>`, body.String())

	contentTypesXML := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`

	relsXML := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`

	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	files := map[string]string{
		"[Content_Types].xml": contentTypesXML,
		"_rels/.rels":         relsXML,
		"word/document.xml":   documentXML,
	}
	for name, val := range files {
		w, err := zw.Create(name)
		if err != nil {
			_ = zw.Close()
			return nil, err
		}
		if _, err := w.Write([]byte(val)); err != nil {
			_ = zw.Close()
			return nil, err
		}
	}
	if err := zw.Close(); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

func resolveExportDir() string {
	if envDir := strings.TrimSpace(os.Getenv("KURIKULUM_EXPORT_DIR")); envDir != "" {
		return envDir
	}
	return filepath.Join("storage", "kurikulum_exports")
}

func SaveDocxToDisk(doc *domain.TeachingDocument, content *domain.TeachingDocumentContent) (string, []byte, error) {
	raw, err := BuildDocxBytes(doc, content)
	if err != nil {
		return "", nil, err
	}

	dir := resolveExportDir()
	_ = os.MkdirAll(dir, 0755)
	safeSubj := strings.ReplaceAll(strings.ToUpper(doc.SubjectCode), "/", "_")
	fileName := fmt.Sprintf("%s_%s_Kls%s_%s.docx", doc.DocType, safeSubj, doc.GradeLevel, doc.ID)
	fullPath := filepath.Join(dir, fileName)
	if writeErr := os.WriteFile(fullPath, raw, 0644); writeErr != nil {
		// Tetap kembalikan bytes untuk download meski volume read-only
		return "", raw, nil
	}
	return fullPath, raw, nil
}

func BuildPrintableHTML(doc *domain.TeachingDocument, content *domain.TeachingDocumentContent) string {
	if doc == nil {
		return ""
	}
	if content == nil {
		content = &domain.TeachingDocumentContent{}
	}
	esc := html.EscapeString

	listItems := func(items []string) string {
		if len(items) == 0 {
			return "<p>-</p>"
		}
		var b strings.Builder
		b.WriteString("<ol>")
		for _, it := range items {
			b.WriteString("<li>")
			b.WriteString(esc(it))
			b.WriteString("</li>")
		}
		b.WriteString("</ol>")
		return b.String()
	}

	var weightsHTML strings.Builder
	if len(content.BobotPenilaian) > 0 {
		weightsHTML.WriteString("<h3>F. Skema Bobot Penilaian e-Rapor</h3><table><thead><tr><th>Kode</th><th>Komponen</th><th>Sumber</th><th>Bobot</th></tr></thead><tbody>")
		for _, w := range content.BobotPenilaian {
			weightsHTML.WriteString(fmt.Sprintf("<tr><td>%s</td><td>%s</td><td>%s</td><td>%.0f%%</td></tr>",
				esc(w.ComponentCode), esc(w.ComponentLabel), esc(w.SourceType), w.WeightPct))
		}
		weightsHTML.WriteString("</tbody></table>")
	}

	return fmt.Sprintf(`<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8"/>
<title>%s — SMPN 1 Prambon</title>
<style>
  body { font-family: Arial, sans-serif; color: #172033; margin: 32px; line-height: 1.5; }
  .kop { text-align: center; border-bottom: 3px double #172033; padding-bottom: 12px; margin-bottom: 20px; }
  .kop h1 { margin: 4px 0; font-size: 20px; }
  .kop p { margin: 2px 0; font-size: 12px; }
  h2 { color: #4B3B78; margin-top: 0; }
  h3 { color: #30264F; margin-top: 18px; border-bottom: 1px solid #E5E7EB; padding-bottom: 4px; }
  table { width: 100%%; border-collapse: collapse; margin-top: 8px; font-size: 13px; }
  th, td { border: 1px solid #E5E7EB; padding: 6px 10px; text-align: left; }
  th { background: #F8F9FC; }
  @media print { button.no-print { display: none; } }
</style>
</head>
<body>
  <button class="no-print" onclick="window.print()" style="padding:8px 14px;background:#4B3B78;color:#fff;border:0;border-radius:6px;cursor:pointer;margin-bottom:16px;">Cetak / Simpan PDF</button>
  <div class="kop">
    <p>PEMERINTAH KABUPATEN SIDOARJO · DINAS PENDIDIKAN DAN KEBUDAYAAN</p>
    <h1>SMP NEGERI 1 PRAMBON</h1>
    <p>DOKUMEN PERANGKAT PEMBELAJARAN (%s)</p>
  </div>
  <h2>%s</h2>
  <table>
    <tr><th>Mata Pelajaran</th><td>%s (%s)</td><th>Tahun Ajaran / Semester</th><td>%s / %s</td></tr>
    <tr><th>Tingkat / Kelas</th><td>Kelas %s (%s)</td><th>Guru Pengampu</th><td>%s</td></tr>
    <tr><th>Materi Pokok</th><td>%s</td><th>Alokasi Waktu</th><td>%s</td></tr>
  </table>
  <h3>A. Capaian Pembelajaran (CP)</h3>
  <p>%s</p>
  <h3>B. Tujuan Pembelajaran (TP)</h3>
  %s
  <h3>C. Alur Tujuan Pembelajaran (ATP)</h3>
  %s
  <h3>D. Langkah Pembelajaran</h3>
  <p><strong>Pendahuluan:</strong></p>%s
  <p><strong>Kegiatan Inti:</strong></p>%s
  <p><strong>Penutup:</strong></p>%s
  <h3>E. Asesmen</h3>
  <p><strong>Formatif:</strong> %s</p>
  <p><strong>Sumatif:</strong> %s</p>
  %s
</body>
</html>`,
		esc(doc.Title), esc(doc.DocType), esc(doc.Title),
		esc(doc.SubjectName), esc(doc.SubjectCode), esc(doc.AcademicYear), esc(doc.Semester),
		esc(doc.GradeLevel), esc(doc.ClassTargets), esc(doc.TeacherName),
		esc(content.Identitas.MateriPokok), esc(content.Identitas.AlokasiWaktu),
		esc(content.CapaianPembelajaran),
		listItems(content.TujuanPembelajaran),
		listItems(content.AlurTujuan),
		listItems(content.KegiatanAwal),
		listItems(content.KegiatanInti),
		listItems(content.KegiatanPenutup),
		esc(content.AsesmenFormatif),
		esc(content.AsesmenSumatif),
		weightsHTML.String(),
	)
}
