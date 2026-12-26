package exporter

import (
	"archive/zip"
	"bytes"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
)

// SavedDraftFiles merangkum lokasi berkas DOCX dan PDF berversi di penyimpanan sekolah.
type SavedDraftFiles struct {
	FolderPath string
	BaseName   string
	DocxPath   string
	PdfPath    string
	DocxSize   int64
	PdfSize    int64
}

func xmlEsc(s string) string {
	s = strings.ReplaceAll(s, "&", "&amp;")
	s = strings.ReplaceAll(s, "<", "&lt;")
	s = strings.ReplaceAll(s, ">", "&gt;")
	s = strings.ReplaceAll(s, `"`, "&quot;")
	s = strings.ReplaceAll(s, "'", "&apos;")
	return s
}

func wRunsMultiline(text string, sizeHalfPt int, bold bool, colorHex string) string {
	clean := strings.ReplaceAll(strings.TrimSpace(text), "\r\n", "\n")
	if clean == "" {
		clean = "-"
	}
	bTag := ""
	if bold {
		bTag = "<w:b/>"
	}
	cTag := ""
	if colorHex != "" {
		cTag = fmt.Sprintf(`<w:color w:val="%s"/>`, colorHex)
	}
	rPr := fmt.Sprintf(`<w:rPr><w:rFonts w:ascii="Poppins" w:hAnsi="Poppins" w:cs="Poppins"/>%s%s<w:sz w:val="%d"/><w:szCs w:val="%d"/></w:rPr>`, bTag, cTag, sizeHalfPt, sizeHalfPt)
	lines := strings.Split(clean, "\n")
	var out strings.Builder
	for i, ln := range lines {
		if i > 0 {
			out.WriteString(`<w:r><w:br/></w:r>`)
		}
		out.WriteString(`<w:r>` + rPr + `<w:t xml:space="preserve">` + xmlEsc(ln) + `</w:t></w:r>`)
	}
	return out.String()
}

func wPara(text string, sizeHalfPt int, bold bool, align, colorHex string, spaceBefore, spaceAfter int) string {
	jc := ""
	if align != "" {
		jc = fmt.Sprintf(`<w:jc w:val="%s"/>`, align)
	}
	return fmt.Sprintf(`<w:p><w:pPr>%s<w:spacing w:before="%d" w:after="%d" w:line="260" w:lineRule="auto"/></w:pPr>%s</w:p>`,
		jc, spaceBefore, spaceAfter, wRunsMultiline(text, sizeHalfPt, bold, colorHex))
}

func wSectionBanner(title string) string {
	return fmt.Sprintf(`<w:tbl>
<w:tblPr><w:tblW w:w="10090" w:type="dxa"/><w:tblBorders><w:top w:val="none"/><w:right w:val="none"/><w:bottom w:val="none"/><w:left w:val="single" w:sz="24" w:space="0" w:color="5B4BA8"/></w:tblBorders></w:tblPr>
<w:tblGrid><w:gridCol w:w="10090"/></w:tblGrid>
<w:tr><w:tc>
<w:tcPr><w:tcW w:w="10090" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="EDEAF9"/><w:tcMar><w:top w:w="80" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:left w:w="140" w:type="dxa"/><w:right w:w="140" w:type="dxa"/></w:tcMar></w:tcPr>
%s
</w:tc></w:tr>
</w:tbl>`, wPara(title, 20, true, "left", "1E1B3A", 0, 0))
}

func wKVTable(rows [][2]string) string {
	var b strings.Builder
	b.WriteString(`<w:tbl><w:tblPr><w:tblW w:w="10090" w:type="dxa"/><w:tblBorders>` +
		`<w:top w:val="single" w:sz="4" w:space="0" w:color="D5D1EA"/>` +
		`<w:left w:val="single" w:sz="4" w:space="0" w:color="D5D1EA"/>` +
		`<w:bottom w:val="single" w:sz="4" w:space="0" w:color="D5D1EA"/>` +
		`<w:right w:val="single" w:sz="4" w:space="0" w:color="D5D1EA"/>` +
		`<w:insideH w:val="single" w:sz="4" w:space="0" w:color="D5D1EA"/>` +
		`<w:insideV w:val="single" w:sz="4" w:space="0" w:color="D5D1EA"/>` +
		`</w:tblBorders></w:tblPr><w:tblGrid><w:gridCol w:w="3000"/><w:gridCol w:w="7090"/></w:tblGrid>`)
	for _, row := range rows {
		b.WriteString(`<w:tr>`)
		b.WriteString(`<w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="F7F6FC"/><w:tcMar><w:top w:w="65" w:type="dxa"/><w:bottom w:w="65" w:type="dxa"/><w:left w:w="110" w:type="dxa"/><w:right w:w="110" w:type="dxa"/></w:tcMar></w:tcPr>`)
		b.WriteString(wPara(row[0], 18, true, "left", "403961", 0, 0))
		b.WriteString(`</w:tc>`)
		b.WriteString(`<w:tc><w:tcPr><w:tcW w:w="7090" w:type="dxa"/><w:tcMar><w:top w:w="65" w:type="dxa"/><w:bottom w:w="65" w:type="dxa"/><w:left w:w="110" w:type="dxa"/><w:right w:w="110" w:type="dxa"/></w:tcMar></w:tcPr>`)
		b.WriteString(wPara(valueOrDash(row[1]), 18, false, "left", "1E1B3A", 0, 0))
		b.WriteString(`</w:tc></w:tr>`)
	}
	b.WriteString(`</w:tbl>`)
	return b.String()
}

func wLogoDrawing(relID string) string {
	return fmt.Sprintf(`<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="0" w:after="0"/></w:pPr><w:r><w:drawing>`+
		`<wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">`+
		`<wp:extent cx="685800" cy="685800"/>`+
		`<wp:docPr id="1" name="LogoSMPN1Prambon"/>`+
		`<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">`+
		`<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">`+
		`<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">`+
		`<pic:nvPicPr><pic:cNvPr id="0" name="logo.png"/><pic:cNvPicPr/></pic:nvPicPr>`+
		`<pic:blipFill><a:blip r:embed="%s" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>`+
		`<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="685800" cy="685800"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>`+
		`</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`, relID)
}

func buildDraftDocumentXML(draft domain.DraftRancangan, hasLogo bool) string {
	isLKPD := isLKPDType(draft.DocType)
	ver := draft.Version
	if ver <= 0 {
		ver = 1
	}
	docLabel := "MODUL AJAR PEMBELAJARAN MENDALAM"
	if isLKPD {
		docLabel = "LEMBAR KERJA PESERTA DIDIK (LKPD)"
	}

	var body strings.Builder

	// Kop Resmi SMP Negeri 1 Prambon
	body.WriteString(`<w:tbl><w:tblPr><w:tblW w:w="10090" w:type="dxa"/><w:tblBorders>` +
		`<w:top w:val="none"/><w:left w:val="none"/><w:right w:val="none"/>` +
		`<w:bottom w:val="double" w:sz="12" w:space="0" w:color="1E1B3A"/>` +
		`<w:insideH w:val="none"/><w:insideV w:val="none"/></w:tblBorders></w:tblPr>` +
		`<w:tblGrid><w:gridCol w:w="1400"/><w:gridCol w:w="8690"/></w:tblGrid><w:tr>`)
	body.WriteString(`<w:tc><w:tcPr><w:tcW w:w="1400" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>`)
	if hasLogo {
		body.WriteString(wLogoDrawing("rIdLogo"))
	} else {
		body.WriteString(wPara("", 16, false, "center", "1E1B3A", 0, 0))
	}
	body.WriteString(`</w:tc><w:tc><w:tcPr><w:tcW w:w="8690" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>`)
	body.WriteString(wPara("PEMERINTAH KABUPATEN SIDOARJO", 20, false, "center", "1E1B3A", 0, 20))
	body.WriteString(wPara("SMP NEGERI 1 PRAMBON", 28, true, "center", "1E1B3A", 0, 20))
	body.WriteString(wPara("Jalan Raya Prambon No. 1, Sidoarjo, Jawa Timur", 17, false, "center", "5F5B78", 0, 60))
	body.WriteString(`</w:tc></w:tr></w:tbl>`)

	body.WriteString(wPara(docLabel, 24, true, "center", "5B4BA8", 180, 40))
	body.WriteString(wPara(valueOrDash(draft.Title), 22, true, "center", "1E1B3A", 0, 40))
	body.WriteString(wPara(fmt.Sprintf("Versi Dokumen: v%d", ver), 16, false, "center", "5F5B78", 0, 140))

	// I. Identitas
	body.WriteString(wSectionBanner("I. IDENTITAS MODUL"))
	body.WriteString(wPara("", 8, false, "left", "1E1B3A", 0, 40))
	guruLine := valueOrDash(draft.Identitas.Guru)
	if strings.TrimSpace(draft.Identitas.NIP) != "" {
		guruLine += " (NIP. " + strings.TrimSpace(draft.Identitas.NIP) + ")"
	}
	body.WriteString(wKVTable([][2]string{
		{"Satuan Pendidikan", draft.Identitas.Sekolah},
		{"Guru Pengampu", guruLine},
		{"Mata Pelajaran", draft.Identitas.Mapel},
		{"Kelas / Fase", fmt.Sprintf("Kelas %s / %s", valueOrDash(draft.Identitas.Tingkat), valueOrDash(draft.Identitas.Fase))},
		{"Tahun Ajaran / Semester", fmt.Sprintf("%s / %s", valueOrDash(draft.Identitas.Tahun), valueOrDash(draft.Identitas.Semester))},
		{"Alokasi Waktu", draft.Identitas.JP},
		{"Topik / Elemen", draft.Identitas.Topik},
		{"Target Peserta Didik", draft.Identitas.TargetSiswa},
	}))
	body.WriteString(wPara("", 10, false, "left", "1E1B3A", 0, 80))

	// II. CP & Tujuan
	body.WriteString(wSectionBanner("II. CAPAIAN PEMBELAJARAN & TUJUAN PEMBELAJARAN"))
	if strings.EqualFold(draft.CP.Status, "found") && strings.TrimSpace(draft.CP.Text) != "" {
		body.WriteString(wPara("Rujukan CP Resmi: "+valueOrDash(draft.CP.Ref), 18, true, "left", "5B4BA8", 80, 30))
		body.WriteString(wPara(draft.CP.Text, 18, false, "left", "1E1B3A", 0, 80))
	} else {
		body.WriteString(wPara("Catatan CP: CP resmi untuk mata pelajaran ini belum tersedia pada tabel rujukan sekolah (tidak dikarang oleh AI).", 18, false, "left", "C4161C", 80, 80))
	}
	body.WriteString(wPara("Tujuan Pembelajaran:", 19, true, "left", "1E1B3A", 40, 20))
	body.WriteString(wPara(valueOrDash(draft.Tujuan), 18, false, "left", "1E1B3A", 0, 120))

	if !isLKPD {
		// III. Komponen Utama
		body.WriteString(wSectionBanner("III. KOMPONEN UTAMA PEMBELAJARAN MENDALAM"))
		body.WriteString(wPara("", 8, false, "left", "1E1B3A", 0, 40))
		body.WriteString(wKVTable([][2]string{
			{"Model Pembelajaran", draft.Komponen.Model},
			{"Metode Pembelajaran", draft.Komponen.Metode},
			{"Pendekatan & Diferensiasi", draft.Komponen.Pendekatan},
			{"Materi Esensial", draft.Komponen.MateriEsensial},
		}))
		body.WriteString(wPara("", 10, false, "left", "1E1B3A", 0, 80))

		// IV. Langkah Pembelajaran
		body.WriteString(wSectionBanner("IV. LANGKAH PEMBELAJARAN PER PERTEMUAN"))
		if len(draft.Pertemuan) == 0 {
			body.WriteString(wPara("Belum ada rincian pertemuan.", 18, false, "left", "5F5B78", 80, 100))
		} else {
			for i, m := range draft.Pertemuan {
				no := m.Nomor
				if no <= 0 {
					no = i + 1
				}
				body.WriteString(wPara(fmt.Sprintf("Pertemuan %d (%s) — %s", no, valueOrDash(m.JP), valueOrDash(m.Fokus)), 19, true, "left", "5B4BA8", 100, 30))
				rows := [][2]string{}
				if strings.TrimSpace(m.Tujuan) != "" {
					rows = append(rows, [2]string{"Tujuan Pertemuan", m.Tujuan})
				}
				if strings.TrimSpace(m.Materi) != "" {
					rows = append(rows, [2]string{"Materi", m.Materi})
				}
				rows = append(rows, [2]string{"Alur Kegiatan", m.Kegiatan})
				if strings.TrimSpace(m.Asesmen) != "" {
					rows = append(rows, [2]string{"Asesmen Pertemuan", m.Asesmen})
				}
				body.WriteString(wKVTable(rows))
			}
		}
		body.WriteString(wPara("", 10, false, "left", "1E1B3A", 0, 80))

		// V. Asesmen
		body.WriteString(wSectionBanner("V. ASESMEN & RUBRIK PENILAIAN"))
		body.WriteString(wPara("", 8, false, "left", "1E1B3A", 0, 40))
		asesmenRows := [][2]string{
			{"Asesmen Diagnostik", draft.Asesmen.Diagnostik},
			{"Asesmen Formatif", draft.Asesmen.Formatif},
			{"Asesmen Sumatif", draft.Asesmen.Sumatif},
		}
		if strings.TrimSpace(draft.Asesmen.RubrikRingkas) != "" {
			asesmenRows = append(asesmenRows, [2]string{"Ringkasan Rubrik", draft.Asesmen.RubrikRingkas})
		}
		body.WriteString(wKVTable(asesmenRows))
		body.WriteString(wPara("", 10, false, "left", "1E1B3A", 0, 80))
	}

	// Lampiran LKPD
	lkpdTitle := "LAMPIRAN: LEMBAR KERJA PESERTA DIDIK (LKPD)"
	if isLKPD {
		lkpdTitle = "III. LEMBAR KERJA PESERTA DIDIK (LKPD)"
	}
	body.WriteString(wSectionBanner(lkpdTitle))
	body.WriteString(wPara("", 8, false, "left", "1E1B3A", 0, 40))
	lkpdRows := [][2]string{
		{"Judul LKPD", draft.LKPD.Judul},
	}
	if strings.TrimSpace(draft.LKPD.Bacaan) != "" {
		lkpdRows = append(lkpdRows, [2]string{"Bahan Bacaan / Stimulus", draft.LKPD.Bacaan})
	}
	lkpdRows = append(lkpdRows, [2]string{"Petunjuk Kerja", draft.LKPD.Petunjuk})
	lkpdRows = append(lkpdRows, [2]string{"Tugas / Aktivitas", draft.LKPD.Tugas})
	if strings.TrimSpace(draft.LKPD.Refleksi) != "" {
		lkpdRows = append(lkpdRows, [2]string{"Pertanyaan Reflektif", draft.LKPD.Refleksi})
	}
	body.WriteString(wKVTable(lkpdRows))
	body.WriteString(wPara("", 12, false, "left", "1E1B3A", 0, 120))

	// Blok Pengesahan Dua Kolom
	kepsekNama := valueOrDash(draft.Pengesahan.KepsekNama)
	if kepsekNama == "-" {
		kepsekNama = "Yekti Eriani, S.Pd., M.Pd."
	}
	kepsekNIP := valueOrDash(draft.Pengesahan.KepsekNIP)
	if kepsekNIP == "-" {
		kepsekNIP = "198308142009022008"
	}
	sigCode := strings.TrimSpace(draft.Pengesahan.SignatureCode)
	sigLabel := "(Menunggu TTD Kepala Sekolah)"
	sigColor := "8F5300"
	if isLKPD {
		sigLabel = "(Dokumen LKPD)"
		sigColor = "5F5B78"
	} else if sigCode != "" {
		sigLabel = "TTD Elektronik Sah\n" + sigCode
		sigColor = "12714A"
	}

	body.WriteString(`<w:tbl><w:tblPr><w:tblW w:w="10090" w:type="dxa"/><w:tblBorders>` +
		`<w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/>` +
		`<w:insideH w:val="none"/><w:insideV w:val="none"/></w:tblBorders></w:tblPr>` +
		`<w:tblGrid><w:gridCol w:w="5045"/><w:gridCol w:w="5045"/></w:tblGrid><w:tr>`)

	body.WriteString(`<w:tc><w:tcPr><w:tcW w:w="5045" w:type="dxa"/></w:tcPr>`)
	body.WriteString(wPara("Mengetahui,", 18, false, "center", "1E1B3A", 40, 0))
	body.WriteString(wPara("Kepala SMP Negeri 1 Prambon", 18, false, "center", "1E1B3A", 0, 120))
	body.WriteString(wPara(sigLabel, 16, sigCode != "", "center", sigColor, 60, 160))
	body.WriteString(wPara(kepsekNama, 18, true, "center", "1E1B3A", 0, 0))
	body.WriteString(wPara("NIP. "+kepsekNIP, 17, false, "center", "5F5B78", 0, 0))
	body.WriteString(`</w:tc>`)

	body.WriteString(`<w:tc><w:tcPr><w:tcW w:w="5045" w:type="dxa"/></w:tcPr>`)
	body.WriteString(wPara(fmt.Sprintf("Prambon, %s %s", valueOrDash(draft.Identitas.Semester), valueOrDash(draft.Identitas.Tahun)), 18, false, "center", "1E1B3A", 40, 0))
	body.WriteString(wPara("Guru Mata Pelajaran", 18, false, "center", "1E1B3A", 0, 120))
	body.WriteString(wPara(" ", 16, false, "center", "5F5B78", 60, 160))
	body.WriteString(wPara(valueOrDash(draft.Identitas.Guru), 18, true, "center", "1E1B3A", 0, 0))
	body.WriteString(wPara("NIP. "+valueOrDash(draft.Identitas.NIP), 17, false, "center", "5F5B78", 0, 0))
	body.WriteString(`</w:tc></w:tr></w:tbl>`)

	body.WriteString(`<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="907" w:right="907" w:bottom="907" w:left="907" w:header="450" w:footer="450" w:gutter="0"/></w:sectPr>`)

	return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
		`<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ` +
		`xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
		`<w:body>` + body.String() + `</w:body></w:document>`
}

// BuildDraftDocxBytes menghasilkan arsip OOXML .docx resmi lengkap dengan logo SMPN 1 Prambon.
func BuildDraftDocxBytes(draft domain.DraftRancangan) ([]byte, error) {
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	hasLogo := len(schoolLogoPNG) > 0

	addFile := func(name string, data []byte) error {
		w, err := zw.Create(name)
		if err != nil {
			return err
		}
		_, err = w.Write(data)
		return err
	}

	pngType := ""
	logoRel := ""
	if hasLogo {
		pngType = `<Default Extension="png" ContentType="image/png"/>`
		logoRel = `<Relationship Id="rIdLogo" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo.png"/>`
	}

	contentTypes := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
		`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
		`<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
		`<Default Extension="xml" ContentType="application/xml"/>` + pngType +
		`<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>` +
		`</Types>`

	rootRels := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
		`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
		`<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>` +
		`</Relationships>`

	docRels := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
		`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` + logoRel + `</Relationships>`

	if err := addFile("[Content_Types].xml", []byte(contentTypes)); err != nil {
		return nil, err
	}
	if err := addFile("_rels/.rels", []byte(rootRels)); err != nil {
		return nil, err
	}
	if err := addFile("word/_rels/document.xml.rels", []byte(docRels)); err != nil {
		return nil, err
	}
	if hasLogo {
		if err := addFile("word/media/logo.png", schoolLogoPNG); err != nil {
			return nil, err
		}
	}
	if err := addFile("word/document.xml", []byte(buildDraftDocumentXML(draft, hasLogo))); err != nil {
		return nil, err
	}
	if err := zw.Close(); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

// SaveDraftFilesToFolder menyimpan pasangan berkas DOCX dan PDF ke struktur folder perangkat ajar sekolah.
func SaveDraftFilesToFolder(draft domain.DraftRancangan) (SavedDraftFiles, error) {
	baseRoot := strings.TrimSpace(os.Getenv("KURIKULUM_STORAGE_DIR"))
	if baseRoot == "" {
		baseRoot = filepath.Join(".", "storage")
	}

	relDirs, baseName := domain.DocumentFolderParts(draft)
	dirParts := append([]string{baseRoot}, relDirs...)
	targetDir := filepath.Join(dirParts...)
	if err := os.MkdirAll(targetDir, 0o755); err != nil {
		return SavedDraftFiles{}, fmt.Errorf("gagal membuat folder penyimpanan perangkat ajar: %w", err)
	}

	docxBytes, err := BuildDraftDocxBytes(draft)
	if err != nil {
		return SavedDraftFiles{}, fmt.Errorf("gagal membuat berkas DOCX: %w", err)
	}
	pdfBytes, err := BuildDraftPDFBytes(draft)
	if err != nil {
		return SavedDraftFiles{}, fmt.Errorf("gagal membuat berkas PDF: %w", err)
	}

	docxPath := filepath.Join(targetDir, baseName+".docx")
	pdfPath := filepath.Join(targetDir, baseName+".pdf")

	if err := os.WriteFile(docxPath, docxBytes, 0o644); err != nil {
		return SavedDraftFiles{}, fmt.Errorf("gagal menyimpan berkas DOCX: %w", err)
	}
	if err := os.WriteFile(pdfPath, pdfBytes, 0o644); err != nil {
		return SavedDraftFiles{}, fmt.Errorf("gagal menyimpan berkas PDF: %w", err)
	}

	return SavedDraftFiles{
		FolderPath: domain.BuildDocumentFolderPath(draft),
		BaseName:   baseName,
		DocxPath:   docxPath,
		PdfPath:    pdfPath,
		DocxSize:   int64(len(docxBytes)),
		PdfSize:    int64(len(pdfBytes)),
	}, nil
}
