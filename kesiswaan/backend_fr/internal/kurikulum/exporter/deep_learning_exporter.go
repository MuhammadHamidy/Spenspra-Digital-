package exporter

import (
	"archive/zip"
	"bytes"
	_ "embed"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"html"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
)

//go:embed assets/logo_prambon.png
var schoolLogoPNG []byte

var (
	mdBoldRegex    = regexp.MustCompile(`\*\*(.*?)\*\*`)
	mdHeadingRegex = regexp.MustCompile(`(?m)^#{1,6}\s+`)
)

func cleanPlainText(s string) string {
	s = strings.TrimSpace(s)
	if s == "" || s == "<nil>" {
		return ""
	}
	s = mdBoldRegex.ReplaceAllString(s, "$1")
	s = mdHeadingRegex.ReplaceAllString(s, "")
	return strings.TrimSpace(s)
}

func formatIndonesianDate(t time.Time) string {
	months := []string{
		"", "Januari", "Februari", "Maret", "April", "Mei", "Juni",
		"Juli", "Agustus", "September", "Oktober", "November", "Desember",
	}
	m := int(t.Month())
	mName := "Januari"
	if m >= 1 && m < len(months) {
		mName = months[m]
	}
	return fmt.Sprintf("%02d %s %d", t.Day(), mName, t.Year())
}

func getStringValue(vals map[string]interface{}, key, fallback string) string {
	if vals != nil {
		if raw, ok := vals[key]; ok && raw != nil {
			s := cleanPlainText(formatValueForWord(raw))
			if s != "" {
				return s
			}
		}
	}
	return cleanPlainText(fallback)
}

func getStringListValue(vals map[string]interface{}, key string) []string {
	if vals == nil {
		return nil
	}
	raw, ok := vals[key]
	if !ok || raw == nil {
		return nil
	}
	items := normalizeStringSlice(raw)
	out := make([]string, 0, len(items))
	for _, it := range items {
		if c := cleanPlainText(it); c != "" {
			out = append(out, c)
		}
	}
	return out
}

func getTableRowsValue(vals map[string]interface{}, key string) []map[string]string {
	if vals == nil {
		return nil
	}
	raw, ok := vals[key]
	if !ok || raw == nil {
		return nil
	}
	b, err := json.Marshal(raw)
	if err != nil {
		return nil
	}
	var rows []map[string]interface{}
	if err := json.Unmarshal(b, &rows); err != nil {
		return nil
	}
	out := make([]map[string]string, 0, len(rows))
	for _, r := range rows {
		m := make(map[string]string, len(r))
		for k, v := range r {
			if v != nil {
				m[k] = cleanPlainText(formatValueForWord(v))
			}
		}
		out = append(out, m)
	}
	return out
}

func resolveDeepLearningContext(doc *domain.TeachingDocument, rawValues map[string]interface{}) (map[string]interface{}, string, string, string, string, string, string, string) {
	vals := make(map[string]interface{}, len(rawValues)+8)
	for k, v := range rawValues {
		vals[k] = v
	}
	var content domain.TeachingDocumentContent
	if doc != nil && len(doc.ContentJSON) > 0 {
		_ = json.Unmarshal(doc.ContentJSON, &content)
	}

	subj := getStringValue(vals, "mata_pelajaran", "")
	if subj == "" && doc != nil {
		subj = nonEmptyString(doc.SubjectName, doc.SubjectCode, "Mata Pelajaran")
	}
	teacher := "Guru Mata Pelajaran"
	if doc != nil && strings.TrimSpace(doc.TeacherName) != "" {
		teacher = strings.TrimSpace(doc.TeacherName)
	}
	penyusunTahun := getStringValue(vals, "penyusun_tahun", "")
	if penyusunTahun == "" {
		penyusunTahun = fmt.Sprintf("%s / %d", teacher, time.Now().Year())
	} else if !strings.Contains(penyusunTahun, "/") {
		penyusunTahun = fmt.Sprintf("%s / %d", penyusunTahun, time.Now().Year())
	}

	gradeRoman := "VII"
	if doc != nil && strings.TrimSpace(doc.GradeLevel) != "" {
		gradeRoman = domain.GradeToRoman(doc.GradeLevel)
	}
	kelasFase := getStringValue(vals, "kelas_fase", fmt.Sprintf("Kelas %s / Fase D", gradeRoman))
	alokasi := getStringValue(vals, "alokasi_waktu", content.Identitas.AlokasiWaktu)
	if alokasi == "" {
		alokasi = "4 JP (2 Pertemuan × 2 JP @40 menit)"
	}

	kepsekName := getStringValue(vals, "nama_kepala_sekolah", nonEmptyString(os.Getenv("SCHOOL_PRINCIPAL_NAME"), "Yekti Eriani, S.Pd., M.Pd."))
	kepsekNIP := getStringValue(vals, "nip_kepala_sekolah", nonEmptyString(os.Getenv("SCHOOL_PRINCIPAL_NIP"), "198308142009022008"))
	guruNIP := getStringValue(vals, "nip_guru", "-")

	return vals, subj, teacher, penyusunTahun, gradeRoman, kelasFase, alokasi, kepsekName + "||" + kepsekNIP + "||" + guruNIP
}

func nonEmptyString(vals ...string) string {
	for _, v := range vals {
		if t := strings.TrimSpace(v); t != "" {
			return t
		}
	}
	return ""
}

func tnrPara(text string, bold, italic bool, align string, sizeHalfPt, spaceBefore, spaceAfter, indentLeft int) string {
	if sizeHalfPt <= 0 {
		sizeHalfPt = 22 // 11pt
	}
	var pPr strings.Builder
	if align != "" {
		pPr.WriteString(fmt.Sprintf(`<w:jc w:val="%s"/>`, align))
	}
	if spaceBefore > 0 || spaceAfter >= 0 {
		pPr.WriteString(fmt.Sprintf(`<w:spacing w:before="%d" w:after="%d" w:line="264" w:lineRule="auto"/>`, spaceBefore, spaceAfter))
	}
	if indentLeft > 0 {
		pPr.WriteString(fmt.Sprintf(`<w:ind w:left="%d"/>`, indentLeft))
	}
	var rPr strings.Builder
	rPr.WriteString(`<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>`)
	if bold {
		rPr.WriteString(`<w:b/>`)
	}
	if italic {
		rPr.WriteString(`<w:i/>`)
	}
	rPr.WriteString(fmt.Sprintf(`<w:sz w:val="%d"/><w:szCs w:val="%d"/>`, sizeHalfPt, sizeHalfPt))

	lines := strings.Split(text, "\n")
	var runs strings.Builder
	for idx, line := range lines {
		if idx > 0 {
			runs.WriteString(`<w:r><w:br/></w:r>`)
		}
		runs.WriteString(fmt.Sprintf(`<w:r><w:rPr>%s</w:rPr><w:t xml:space="preserve">%s</w:t></w:r>`, rPr.String(), xmlEscape(line)))
	}
	return fmt.Sprintf(`<w:p><w:pPr>%s</w:pPr>%s</w:p>`, pPr.String(), runs.String())
}

func tnrLabeledBullet(label, val string, indentLeft int) string {
	var pPr strings.Builder
	pPr.WriteString(`<w:spacing w:before="20" w:after="60" w:line="264" w:lineRule="auto"/>`)
	if indentLeft > 0 {
		pPr.WriteString(fmt.Sprintf(`<w:ind w:left="%d"/>`, indentLeft))
	}
	rFonts := `<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="22"/><w:szCs w:val="22"/>`
	return fmt.Sprintf(
		`<w:p><w:pPr>%s</w:pPr><w:r><w:rPr>%s<w:b/></w:rPr><w:t xml:space="preserve">%s</w:t></w:r><w:r><w:rPr>%s</w:rPr><w:t xml:space="preserve">%s</w:t></w:r></w:p>`,
		pPr.String(), rFonts, xmlEscape(label), rFonts, xmlEscape(val),
	)
}

func tnrSectionHeading(title string) string {
	return tnrPara(title, true, false, "left", 24, 180, 80, 0)
}

func tnrSubHeading(title string) string {
	return tnrPara(title, true, false, "left", 22, 120, 40, 0)
}

func logoDrawingXML() string {
	return `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="0" w:after="0"/></w:pPr><w:r><w:drawing>` +
		`<wp:inline distT="0" distB="0" distL="0" distR="0">` +
		`<wp:extent cx="680000" cy="680000"/>` +
		`<wp:effectExtent l="0" t="0" r="0" b="0"/>` +
		`<wp:docPr id="1" name="Logo SMPN 1 Prambon"/>` +
		`<wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>` +
		`<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">` +
		`<pic:pic>` +
		`<pic:nvPicPr><pic:cNvPr id="1" name="logo_prambon.png"/><pic:cNvPicPr/></pic:nvPicPr>` +
		`<pic:blipFill><a:blip r:embed="rIdLogo"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
		`<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="680000" cy="680000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>` +
		`</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`
}

func buildKopSuratXML() string {
	var b strings.Builder
	b.WriteString(`<w:tbl><w:tblPr><w:tblW w:w="9332" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>`)
	b.WriteString(`<w:top w:val="none"/><w:left w:val="none"/><w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/>`)
	b.WriteString(`<w:bottom w:val="double" w:sz="12" w:space="0" w:color="000000"/>`)
	b.WriteString(`</w:tblBorders></w:tblPr>`)
	b.WriteString(`<w:tblGrid><w:gridCol w:w="1380"/><w:gridCol w:w="7952"/></w:tblGrid><w:tr>`)

	// Kolom kiri: Logo sekolah inline (tidak menimpa teks)
	b.WriteString(`<w:tc><w:tcPr><w:tcW w:w="1380" w:type="dxa"/><w:vAlign w:val="center"/><w:tcMar><w:bottom w:w="100" w:type="dxa"/></w:tcMar></w:tcPr>`)
	b.WriteString(logoDrawingXML())
	b.WriteString(`</w:tc>`)

	// Kolom kanan: Kop Pemerintah & Sekolah
	b.WriteString(`<w:tc><w:tcPr><w:tcW w:w="7952" w:type="dxa"/><w:vAlign w:val="center"/><w:tcMar><w:bottom w:w="100" w:type="dxa"/></w:tcMar></w:tcPr>`)
	b.WriteString(tnrPara("PEMERINTAH KABUPATEN SIDOARJO", true, false, "center", 24, 0, 20, 0))
	b.WriteString(tnrPara("DINAS PENDIDIKAN DAN KEBUDAYAAN", true, false, "center", 24, 0, 20, 0))
	b.WriteString(tnrPara("SMP NEGERI 1 PRAMBON", true, false, "center", 32, 0, 20, 0))
	b.WriteString(tnrPara("Jalan Anggrek, Ds. Wirobiting, Kec. Prambon, Kab. Sidoarjo", false, false, "center", 20, 0, 40, 0))
	b.WriteString(`</w:tc>`)

	b.WriteString(`</w:tr></w:tbl>`)
	return b.String()
}

func buildStyledTableXML(headers []string, widths []int, rows [][]string) string {
	var b strings.Builder
	b.WriteString(`<w:tbl><w:tblPr><w:tblW w:w="9332" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>`)
	b.WriteString(`<w:top w:val="single" w:sz="6" w:space="0" w:color="334155"/>`)
	b.WriteString(`<w:left w:val="single" w:sz="6" w:space="0" w:color="334155"/>`)
	b.WriteString(`<w:bottom w:val="single" w:sz="6" w:space="0" w:color="334155"/>`)
	b.WriteString(`<w:right w:val="single" w:sz="6" w:space="0" w:color="334155"/>`)
	b.WriteString(`<w:insideH w:val="single" w:sz="4" w:space="0" w:color="64748B"/>`)
	b.WriteString(`<w:insideV w:val="single" w:sz="4" w:space="0" w:color="64748B"/>`)
	b.WriteString(`</w:tblBorders></w:tblPr><w:tblGrid>`)
	for _, w := range widths {
		b.WriteString(fmt.Sprintf(`<w:gridCol w:w="%d"/>`, w))
	}
	b.WriteString(`</w:tblGrid>`)

	// Header row
	b.WriteString(`<w:tr><w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>`)
	for idx, h := range headers {
		w := widths[idx]
		b.WriteString(fmt.Sprintf(`<w:tc><w:tcPr><w:tcW w:w="%d" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="E8EEF7"/><w:tcMar><w:top w:w="70" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:left w:w="90" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tcMar></w:tcPr>`, w))
		b.WriteString(tnrPara(h, true, false, "left", 20, 0, 20, 0))
		b.WriteString(`</w:tc>`)
	}
	b.WriteString(`</w:tr>`)

	for _, row := range rows {
		b.WriteString(`<w:tr><w:trPr><w:cantSplit/></w:trPr>`)
		for idx := range headers {
			val := ""
			if idx < len(row) {
				val = row[idx]
			}
			if strings.TrimSpace(val) == "" {
				val = "-"
			}
			w := widths[idx]
			b.WriteString(fmt.Sprintf(`<w:tc><w:tcPr><w:tcW w:w="%d" w:type="dxa"/><w:tcMar><w:top w:w="70" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:left w:w="90" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tcMar></w:tcPr>`, w))
			b.WriteString(tnrPara(val, false, false, "left", 20, 0, 20, 0))
			b.WriteString(`</w:tc>`)
		}
		b.WriteString(`</w:tr>`)
	}
	b.WriteString(`</w:tbl>`)
	return b.String()
}

// BuildDeepLearningDocx menghasilkan dokumen DOCX resmi Pembelajaran Mendalam berkop SMPN 1 Prambon + 12 komponen + 5 lampiran.
func BuildDeepLearningDocx(doc *domain.TeachingDocument, rawValues map[string]interface{}) ([]byte, error) {
	if len(schoolLogoPNG) == 0 {
		return nil, fmt.Errorf("aset logo sekolah tidak tersedia")
	}

	vals, subj, teacher, penyusunTahun, gradeRoman, kelasFase, alokasi, signPacked := resolveDeepLearningContext(doc, rawValues)
	signParts := strings.Split(signPacked, "||")
	kepsekName, kepsekNIP, guruNIP := signParts[0], signParts[1], signParts[2]

	docType := domain.DocTypeModulAjar
	if doc != nil && strings.TrimSpace(doc.DocType) != "" {
		docType = strings.ToUpper(strings.TrimSpace(doc.DocType))
	}
	mainTitle := "MODUL AJAR PEMBELAJARAN MENDALAM (DEEP LEARNING)"
	if docType == domain.DocTypeRPP {
		mainTitle = "RPP PEMBELAJARAN MENDALAM (DEEP LEARNING)"
	}

	elemenTopik := getStringValue(vals, "elemen_topik", "Materi Pokok "+subj)
	targetPeserta := getStringValue(vals, "target_peserta_didik", "Peserta Didik Reguler/Tipikal")
	tujuanPembelajaran := getStringValue(vals, "tujuan_pembelajaran", "-")
	modelPembelajaran := getStringValue(vals, "model_pembelajaran", "Problem-Based Learning (PBL)")
	metodePembelajaran := getStringValue(vals, "metode_pembelajaran", "Diskusi kelompok, tanya jawab, dan presentasi.")
	rumusProduk := getStringValue(vals, "rumus_nilai_produk", "Nilai Akhir = (Total (Skor Komponen × Bobot) / 4) × 100")

	var body strings.Builder

	// Kop Surat Resmi
	body.WriteString(buildKopSuratXML())
	body.WriteString(tnrPara(mainTitle, true, false, "center", 28, 180, 40, 0))
	body.WriteString(tnrPara(fmt.Sprintf("%s KELAS %s", strings.ToUpper(subj), gradeRoman), true, false, "center", 24, 0, 160, 0))

	// I. IDENTITAS MODUL
	body.WriteString(tnrSectionHeading("I. IDENTITAS MODUL"))
	body.WriteString(tnrLabeledBullet("• Mata Pelajaran: ", subj, 240))
	body.WriteString(tnrLabeledBullet("• Penyusun / Tahun: ", penyusunTahun, 240))
	body.WriteString(tnrLabeledBullet("• Kelas / Fase Capaian: ", kelasFase, 240))
	body.WriteString(tnrLabeledBullet("• Elemen / Topik: ", elemenTopik, 240))
	body.WriteString(tnrLabeledBullet("• Alokasi Waktu: ", alokasi, 240))
	body.WriteString(tnrLabeledBullet("• Target Peserta Didik: ", targetPeserta, 240))
	body.WriteString(tnrLabeledBullet("• Tujuan Pembelajaran: ", tujuanPembelajaran, 240))

	// II. KOMPONEN UTAMA MODUL AJAR (1-9)
	body.WriteString(tnrSectionHeading("II. KOMPONEN UTAMA MODUL AJAR"))
	writeListComponent := func(heading string, items []string) {
		body.WriteString(tnrSubHeading(heading))
		if len(items) == 0 {
			body.WriteString(tnrPara("• -", false, false, "left", 22, 0, 40, 360))
			return
		}
		for _, item := range items {
			body.WriteString(tnrPara("• "+item, false, false, "left", 22, 0, 40, 360))
		}
	}

	writeListComponent("1. Dimensi Profil Lulusan", getStringListValue(vals, "dimensi_profil_lulusan"))
	body.WriteString(tnrSubHeading("2. Model Pembelajaran"))
	body.WriteString(tnrPara("• "+modelPembelajaran, false, false, "left", 22, 0, 40, 360))
	body.WriteString(tnrSubHeading("3. Metode Pembelajaran"))
	body.WriteString(tnrPara("• "+metodePembelajaran, false, false, "left", 22, 0, 40, 360))
	writeListComponent("4. Pendekatan Pembelajaran", getStringListValue(vals, "pendekatan_pembelajaran"))
	writeListComponent("5. Mitra Pembelajaran", getStringListValue(vals, "mitra_pembelajaran"))
	writeListComponent("6. Lingkungan Pembelajaran & Pemanfaatan Digital", getStringListValue(vals, "lingkungan_pembelajaran"))
	writeListComponent("7. Sarana dan Prasarana Pembelajaran", getStringListValue(vals, "sarana_prasarana"))

	pemantik := getStringListValue(vals, "pertanyaan_pemantik")
	body.WriteString(tnrSubHeading("8. Pertanyaan Pemantik"))
	for i, q := range pemantik {
		body.WriteString(tnrPara(fmt.Sprintf("%d. %s", i+1, q), false, false, "left", 22, 0, 40, 360))
	}
	writeListComponent("9. Materi Esensial Pembelajaran", getStringListValue(vals, "materi_esensial"))

	// III. LANGKAH-LANGKAH PEMBELAJARAN
	body.WriteString(tnrSectionHeading("III. LANGKAH-LANGKAH PEMBELAJARAN (" + alokasi + ")"))
	langkahRows := getTableRowsValue(vals, "langkah_pertemuan")
	for idx, row := range langkahRows {
		pTitle := nonEmptyString(row["pertemuan"], fmt.Sprintf("PERTEMUAN %d", idx+1))
		body.WriteString(tnrPara(pTitle, true, false, "left", 22, 140, 20, 0))
		if fokus := strings.TrimSpace(row["fokus"]); fokus != "" {
			body.WriteString(tnrLabeledBullet("Fokus: ", fokus, 0))
		}
		if pend := strings.TrimSpace(row["pendahuluan"]); pend != "" {
			body.WriteString(tnrPara("A. Pendahuluan", true, false, "left", 22, 60, 20, 0))
			body.WriteString(tnrPara(pend, false, false, "left", 22, 0, 40, 240))
		}
		body.WriteString(tnrPara("B. Kegiatan Inti", true, false, "left", 22, 60, 20, 0))
		if mem := strings.TrimSpace(row["inti_memahami"]); mem != "" {
			body.WriteString(tnrPara("• Memahami (Understanding):", true, false, "left", 22, 20, 20, 240))
			body.WriteString(tnrPara(mem, false, false, "left", 22, 0, 40, 480))
		}
		if meng := strings.TrimSpace(row["inti_mengaplikasi"]); meng != "" {
			body.WriteString(tnrPara("• Mengaplikasi (Applying):", true, false, "left", 22, 20, 20, 240))
			body.WriteString(tnrPara(meng, false, false, "left", 22, 0, 40, 480))
		}
		if meref := strings.TrimSpace(row["inti_merefleksi"]); meref != "" {
			body.WriteString(tnrPara("• Merefleksi (Reflecting):", true, false, "left", 22, 20, 20, 240))
			body.WriteString(tnrPara(meref, false, false, "left", 22, 0, 40, 480))
		}
		if pen := strings.TrimSpace(row["penutup"]); pen != "" {
			body.WriteString(tnrPara("C. Penutup", true, false, "left", 22, 60, 20, 0))
			body.WriteString(tnrPara(pen, false, false, "left", 22, 0, 80, 240))
		}
	}

	// IV. PENILAIAN / ASESMEN
	body.WriteString(tnrSectionHeading("IV. PENILAIAN / ASESMEN"))
	writeListComponent("1. Asesmen Diagnostik", getStringListValue(vals, "asesmen_diagnostik"))
	writeListComponent("2. Asesmen Formatif", getStringListValue(vals, "asesmen_formatif"))
	writeListComponent("3. Asesmen Sumatif", getStringListValue(vals, "asesmen_sumatif"))

	// V. REFLEKSI PEMBELAJARAN
	body.WriteString(tnrSectionHeading("V. REFLEKSI PEMBELAJARAN"))
	body.WriteString(tnrSubHeading("A. Refleksi Guru"))
	for i, rg := range getStringListValue(vals, "refleksi_guru") {
		body.WriteString(tnrPara(fmt.Sprintf("%d. %s", i+1, rg), false, false, "left", 22, 0, 40, 360))
	}
	body.WriteString(tnrSubHeading("B. Refleksi Peserta Didik"))
	for i, rs := range getStringListValue(vals, "refleksi_peserta_didik") {
		body.WriteString(tnrPara(fmt.Sprintf("%d. %s", i+1, rs), false, false, "left", 22, 0, 40, 360))
	}

	// Page Break sebelum Lampiran
	body.WriteString(`<w:p><w:r><w:br w:type="page"/></w:r></w:p>`)
	body.WriteString(tnrPara("LAMPIRAN-LAMPIRAN MODUL AJAR", true, false, "center", 26, 40, 120, 0))

	// LAMPIRAN 1: LKPD
	body.WriteString(tnrSectionHeading("LAMPIRAN 1: LEMBAR KERJA PESERTA DIDIK (LKPD)"))
	lkpdRows := getTableRowsValue(vals, "lampiran_lkpd")
	for idx, row := range lkpdRows {
		judul := nonEmptyString(row["judul_lkpd"], fmt.Sprintf("LKPD %d (PERTEMUAN %d)", idx+1, idx+1))
		body.WriteString(tnrPara(judul, true, false, "left", 22, 120, 40, 0))
		body.WriteString(tnrPara("• Nama Kelompok: .........................................................", false, false, "left", 22, 0, 20, 240))
		body.WriteString(tnrPara("• Anggota Kelompok: 1. ...................  2. ...................  3. ...................  4. ...................", false, false, "left", 22, 0, 20, 240))
		body.WriteString(tnrPara(fmt.Sprintf("• Kelas / Pertemuan: %s / Pertemuan %d", gradeRoman, idx+1), false, false, "left", 22, 0, 60, 240))
		if bahan := strings.TrimSpace(row["teks_bahan"]); bahan != "" {
			body.WriteString(tnrLabeledBullet("Bahan Kajian / Stimulus: ", bahan, 0))
		}
		if pet := strings.TrimSpace(row["petunjuk_kerja"]); pet != "" {
			body.WriteString(tnrPara("PETUNJUK KERJA:", true, false, "left", 22, 60, 20, 0))
			body.WriteString(tnrPara(pet, false, false, "left", 22, 0, 40, 240))
		}
		if tugas := strings.TrimSpace(row["tugas_tabel"]); tugas != "" {
			body.WriteString(tnrPara("TUGAS & LEMBAR KERJA:", true, false, "left", 22, 60, 20, 0))
			body.WriteString(buildStyledTableXML(
				[]string{"No", "Komponen / Aspek Kerja (" + judul + ")", "Hasil Analisis / Jawaban Kelompok", "Bukti / Catatan"},
				[]int{700, 2700, 3432, 2500},
				[][]string{
					{"1", tugas, "", ""},
					{"2", "", "", ""},
					{"3", "", "", ""},
				},
			))
		}
		if refl := strings.TrimSpace(row["pertanyaan_reflektif"]); refl != "" {
			body.WriteString(tnrPara("Pertanyaan Reflektif Kelompok: "+refl, false, true, "left", 22, 60, 120, 0))
		}
	}

	// LAMPIRAN 2: RUBRIK DIAGNOSTIK KOGNITIF
	body.WriteString(tnrSectionHeading("LAMPIRAN 2: RUBRIK PERTANYAAN DIAGNOSTIK KOGNITIF"))
	diagSoal := getStringListValue(vals, "soal_diagnostik")
	if len(diagSoal) > 0 {
		body.WriteString(tnrPara("Soal Diagnostik Kognitif Awal (Diberikan di Pertemuan 1):", true, false, "left", 22, 20, 20, 0))
		for i, q := range diagSoal {
			body.WriteString(tnrPara(fmt.Sprintf("%d. %s", i+1, q), false, false, "left", 22, 0, 30, 240))
		}
	}
	diagRowsRaw := getTableRowsValue(vals, "rubrik_diagnostik")
	diagTable := make([][]string, 0, len(diagRowsRaw))
	for _, r := range diagRowsRaw {
		diagTable = append(diagTable, []string{r["kategori"], r["indikator"], r["tindak_lanjut"]})
	}
	if len(diagTable) > 0 {
		body.WriteString(tnrPara("Rubrik Penilaian & Tindak Lanjut Diagnostik Kognitif:", true, false, "left", 22, 80, 40, 0))
		body.WriteString(buildStyledTableXML(
			[]string{"Kategori Pemahaman", "Indikator Jawaban Peserta Didik", "Tindak Lanjut Pembelajaran"},
			[]int{2100, 3600, 3632},
			diagTable,
		))
	}

	// LAMPIRAN 3: RUBRIK KINERJA
	body.WriteString(tnrSectionHeading("LAMPIRAN 3: RUBRIK PENGAMATAN KINERJA (DISKUSI & PRESENTASI)"))
	kinerjaRaw := getTableRowsValue(vals, "rubrik_kinerja")
	kinerjaTable := make([][]string, 0, len(kinerjaRaw))
	for _, r := range kinerjaRaw {
		kinerjaTable = append(kinerjaTable, []string{r["indikator"], r["sangat_baik"], r["baik"], r["cukup"], r["perlu_bimbingan"]})
	}
	if len(kinerjaTable) > 0 {
		body.WriteString(buildStyledTableXML(
			[]string{"Indikator Kinerja", "Sangat Baik (4)", "Baik (3)", "Cukup (2)", "Perlu Bimbingan (1)"},
			[]int{1732, 2000, 1900, 1850, 1850},
			kinerjaTable,
		))
	}

	// LAMPIRAN 4: RUBRIK DIMENSI PROFIL LULUSAN
	body.WriteString(tnrSectionHeading("LAMPIRAN 4: RUBRIK DIMENSI PROFIL LULUSAN (PROFIL PELAJAR PANCASILA)"))
	profilRaw := getTableRowsValue(vals, "rubrik_profil_lulusan")
	profilTable := make([][]string, 0, len(profilRaw))
	for _, r := range profilRaw {
		profilTable = append(profilTable, []string{r["dimensi"], r["elemen"], r["sangat_baik"], r["baik"], r["cukup"], r["perlu_bimbingan"]})
	}
	if len(profilTable) > 0 {
		body.WriteString(buildStyledTableXML(
			[]string{"Dimensi", "Elemen / Indikator", "Sangat Baik (SB)", "Baik (B)", "Cukup (C)", "Perlu Bimbingan (PB)"},
			[]int{1200, 1732, 1700, 1600, 1550, 1550},
			profilTable,
		))
	}

	// LAMPIRAN 5: RUBRIK HASIL PRODUK
	body.WriteString(tnrSectionHeading("LAMPIRAN 5: RUBRIK PENGAMATAN HASIL PRODUK"))
	produkRaw := getTableRowsValue(vals, "rubrik_produk")
	produkTable := make([][]string, 0, len(produkRaw))
	for _, r := range produkRaw {
		produkTable = append(produkTable, []string{r["komponen"], r["bobot"], r["skor_4"], r["skor_3"], r["skor_2"], r["skor_1"]})
	}
	if len(produkTable) > 0 {
		body.WriteString(buildStyledTableXML(
			[]string{"Komponen Penilaian", "Bobot", "Skor 4 (Sangat Baik)", "Skor 3 (Baik)", "Skor 2 (Cukup)", "Skor 1 (Kurang)"},
			[]int{1732, 850, 1750, 1700, 1650, 1650},
			produkTable,
		))
	}
	body.WriteString(tnrPara("Rumus Perhitungan Nilai Akhir Produk:", true, false, "left", 22, 100, 20, 0))
	body.WriteString(tnrPara(rumusProduk, false, true, "left", 22, 0, 220, 240))

	// Blok Pengesahan 2 Kolom (Kepala Sekolah & Guru Mata Pelajaran)
	body.WriteString(`<w:tbl><w:tblPr><w:tblW w:w="9332" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>`)
	bNone := `<w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/>`
	body.WriteString(bNone)
	body.WriteString(`</w:tblBorders></w:tblPr><w:tblGrid><w:gridCol w:w="4666"/><w:gridCol w:w="4666"/></w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr>`)

	body.WriteString(`<w:tc><w:tcPr><w:tcW w:w="4666" w:type="dxa"/></w:tcPr>`)
	body.WriteString(tnrPara("Mengetahui,", false, false, "left", 22, 0, 20, 0))
	body.WriteString(tnrPara("Kepala Sekolah", false, false, "left", 22, 0, 560, 0))
	body.WriteString(tnrPara(kepsekName, true, false, "left", 22, 0, 20, 0))
	body.WriteString(tnrPara("NIP. "+kepsekNIP, false, false, "left", 22, 0, 20, 0))
	body.WriteString(`</w:tc>`)

	body.WriteString(`<w:tc><w:tcPr><w:tcW w:w="4666" w:type="dxa"/></w:tcPr>`)
	body.WriteString(tnrPara("Prambon, "+formatIndonesianDate(time.Now()), false, false, "left", 22, 0, 20, 900))
	body.WriteString(tnrPara("Guru Mata Pelajaran", false, false, "left", 22, 0, 560, 900))
	body.WriteString(tnrPara(teacher, true, false, "left", 22, 0, 20, 900))
	body.WriteString(tnrPara("NIP. "+guruNIP, false, false, "left", 22, 0, 20, 900))
	body.WriteString(`</w:tc>`)
	body.WriteString(`</w:tr></w:tbl>`)

	documentXML := fmt.Sprintf(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/picture/2006/picture">
  <w:body>
    %s
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1440"/>
    </w:sectPr>
  </w:body>
</w:document>`, body.String())

	if err := validateXMLWellFormed(documentXML); err != nil {
		return nil, fmt.Errorf("hasil XML word/document.xml tidak valid: %w", err)
	}

	contentTypesXML := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`

	relsXML := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`

	docRelsXML := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdLogo" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo_prambon.png"/>
</Relationships>`

	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	entries := []struct {
		name string
		data []byte
	}{
		{"[Content_Types].xml", []byte(contentTypesXML)},
		{"_rels/.rels", []byte(relsXML)},
		{"word/_rels/document.xml.rels", []byte(docRelsXML)},
		{"word/media/logo_prambon.png", schoolLogoPNG},
		{"word/document.xml", []byte(documentXML)},
	}
	for _, entry := range entries {
		w, err := zw.Create(entry.name)
		if err != nil {
			_ = zw.Close()
			return nil, err
		}
		if _, err := w.Write(entry.data); err != nil {
			_ = zw.Close()
			return nil, err
		}
	}
	if err := zw.Close(); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

// SaveDeepLearningDocxToDisk menyimpan dokumen Pembelajaran Mendalam DOCX dan mengembalikan bytes beserta path.
func SaveDeepLearningDocxToDisk(doc *domain.TeachingDocument, rawValues map[string]interface{}) (string, []byte, error) {
	raw, err := BuildDeepLearningDocx(doc, rawValues)
	if err != nil {
		return "", nil, err
	}
	dir := resolveExportDir()
	_ = os.MkdirAll(dir, 0755)
	safeSubj := "MODUL"
	grade := "7"
	docID := "preview"
	docType := domain.DocTypeModulAjar
	if doc != nil {
		if strings.TrimSpace(doc.SubjectCode) != "" {
			safeSubj = strings.ReplaceAll(strings.ToUpper(doc.SubjectCode), "/", "_")
		}
		if strings.TrimSpace(doc.GradeLevel) != "" {
			grade = doc.GradeLevel
		}
		if strings.TrimSpace(doc.ID) != "" {
			docID = doc.ID
		}
		if strings.TrimSpace(doc.DocType) != "" {
			docType = doc.DocType
		}
	}
	fileName := fmt.Sprintf("%s_%s_Kls%s_%s.docx", docType, safeSubj, grade, docID)
	fullPath := filepath.Join(dir, fileName)
	if writeErr := os.WriteFile(fullPath, raw, 0644); writeErr != nil {
		return "", raw, nil
	}
	return fullPath, raw, nil
}

// BuildDeepLearningHTML menghasilkan tampilan HTML cetak/PDF resmi berkop SMP Negeri 1 Prambon dengan logo tersemat.
func BuildDeepLearningHTML(doc *domain.TeachingDocument, rawValues map[string]interface{}) string {
	esc := html.EscapeString
	vals, subj, teacher, penyusunTahun, gradeRoman, kelasFase, alokasi, signPacked := resolveDeepLearningContext(doc, rawValues)
	signParts := strings.Split(signPacked, "||")
	kepsekName, kepsekNIP, guruNIP := signParts[0], signParts[1], signParts[2]

	docType := domain.DocTypeModulAjar
	if doc != nil && strings.TrimSpace(doc.DocType) != "" {
		docType = strings.ToUpper(strings.TrimSpace(doc.DocType))
	}
	mainTitle := "MODUL AJAR PEMBELAJARAN MENDALAM (DEEP LEARNING)"
	if docType == domain.DocTypeRPP {
		mainTitle = "RPP PEMBELAJARAN MENDALAM (DEEP LEARNING)"
	}

	elemenTopik := getStringValue(vals, "elemen_topik", "Materi Pokok "+subj)
	targetPeserta := getStringValue(vals, "target_peserta_didik", "Peserta Didik Reguler/Tipikal")
	tujuanPembelajaran := getStringValue(vals, "tujuan_pembelajaran", "-")
	modelPembelajaran := getStringValue(vals, "model_pembelajaran", "Problem-Based Learning (PBL)")
	metodePembelajaran := getStringValue(vals, "metode_pembelajaran", "Diskusi kelompok, tanya jawab, dan presentasi.")
	rumusProduk := getStringValue(vals, "rumus_nilai_produk", "Nilai Akhir = (Total (Skor Komponen × Bobot) / 4) × 100")

	logoB64 := base64.StdEncoding.EncodeToString(schoolLogoPNG)

	renderBullets := func(items []string) string {
		if len(items) == 0 {
			return "<ul><li>-</li></ul>"
		}
		var b strings.Builder
		b.WriteString("<ul>")
		for _, it := range items {
			b.WriteString("<li>")
			b.WriteString(strings.ReplaceAll(esc(it), "\n", "<br/>"))
			b.WriteString("</li>")
		}
		b.WriteString("</ul>")
		return b.String()
	}
	renderNumbered := func(items []string) string {
		if len(items) == 0 {
			return "<ol><li>-</li></ol>"
		}
		var b strings.Builder
		b.WriteString("<ol>")
		for _, it := range items {
			b.WriteString("<li>")
			b.WriteString(strings.ReplaceAll(esc(it), "\n", "<br/>"))
			b.WriteString("</li>")
		}
		b.WriteString("</ol>")
		return b.String()
	}
	renderTable := func(headers []string, rows [][]string) string {
		var b strings.Builder
		b.WriteString("<table><thead><tr>")
		for _, h := range headers {
			b.WriteString("<th>" + esc(h) + "</th>")
		}
		b.WriteString("</tr></thead><tbody>")
		for _, r := range rows {
			b.WriteString("<tr>")
			for idx := range headers {
				cell := "-"
				if idx < len(r) && strings.TrimSpace(r[idx]) != "" {
					cell = r[idx]
				}
				b.WriteString("<td>" + strings.ReplaceAll(esc(cell), "\n", "<br/>") + "</td>")
			}
			b.WriteString("</tr>")
		}
		b.WriteString("</tbody></table>")
		return b.String()
	}

	var langkahHTML strings.Builder
	for idx, row := range getTableRowsValue(vals, "langkah_pertemuan") {
		pTitle := nonEmptyString(row["pertemuan"], fmt.Sprintf("PERTEMUAN %d", idx+1))
		langkahHTML.WriteString(fmt.Sprintf(`<div class="meeting-block"><h4>%s</h4>`, esc(pTitle)))
		if fokus := strings.TrimSpace(row["fokus"]); fokus != "" {
			langkahHTML.WriteString(fmt.Sprintf(`<p><strong>Fokus:</strong> %s</p>`, esc(fokus)))
		}
		if pend := strings.TrimSpace(row["pendahuluan"]); pend != "" {
			langkahHTML.WriteString(fmt.Sprintf(`<p><strong>A. Pendahuluan</strong></p><div class="indent">%s</div>`, strings.ReplaceAll(esc(pend), "\n", "<br/>")))
		}
		langkahHTML.WriteString(`<p><strong>B. Kegiatan Inti</strong></p><div class="indent">`)
		if mem := strings.TrimSpace(row["inti_memahami"]); mem != "" {
			langkahHTML.WriteString(fmt.Sprintf(`<p><strong>• Memahami (Understanding):</strong><br/>%s</p>`, strings.ReplaceAll(esc(mem), "\n", "<br/>")))
		}
		if meng := strings.TrimSpace(row["inti_mengaplikasi"]); meng != "" {
			langkahHTML.WriteString(fmt.Sprintf(`<p><strong>• Mengaplikasi (Applying):</strong><br/>%s</p>`, strings.ReplaceAll(esc(meng), "\n", "<br/>")))
		}
		if meref := strings.TrimSpace(row["inti_merefleksi"]); meref != "" {
			langkahHTML.WriteString(fmt.Sprintf(`<p><strong>• Merefleksi (Reflecting):</strong><br/>%s</p>`, strings.ReplaceAll(esc(meref), "\n", "<br/>")))
		}
		langkahHTML.WriteString(`</div>`)
		if pen := strings.TrimSpace(row["penutup"]); pen != "" {
			langkahHTML.WriteString(fmt.Sprintf(`<p><strong>C. Penutup</strong></p><div class="indent">%s</div>`, strings.ReplaceAll(esc(pen), "\n", "<br/>")))
		}
		langkahHTML.WriteString(`</div>`)
	}

	var lkpdHTML strings.Builder
	for idx, row := range getTableRowsValue(vals, "lampiran_lkpd") {
		judul := nonEmptyString(row["judul_lkpd"], fmt.Sprintf("LKPD %d (PERTEMUAN %d)", idx+1, idx+1))
		lkpdHTML.WriteString(fmt.Sprintf(`<div class="lkpd-block"><h4>%s</h4>`, esc(judul)))
		lkpdHTML.WriteString(fmt.Sprintf(`<ul class="meta-lkpd"><li>Nama Kelompok: .........................................................</li><li>Anggota Kelompok: 1. ................... 2. ................... 3. ................... 4. ...................</li><li>Kelas / Pertemuan: %s / Pertemuan %d</li></ul>`, esc(gradeRoman), idx+1))
		if bahan := strings.TrimSpace(row["teks_bahan"]); bahan != "" {
			lkpdHTML.WriteString(fmt.Sprintf(`<p><strong>Bahan Kajian / Stimulus:</strong> %s</p>`, strings.ReplaceAll(esc(bahan), "\n", "<br/>")))
		}
		if pet := strings.TrimSpace(row["petunjuk_kerja"]); pet != "" {
			lkpdHTML.WriteString(fmt.Sprintf(`<p><strong>PETUNJUK KERJA:</strong></p><div class="indent">%s</div>`, strings.ReplaceAll(esc(pet), "\n", "<br/>")))
		}
		if tugas := strings.TrimSpace(row["tugas_tabel"]); tugas != "" {
			lkpdHTML.WriteString(`<p><strong>TUGAS &amp; LEMBAR KERJA:</strong></p>`)
			lkpdHTML.WriteString(renderTable(
				[]string{"No", "Komponen / Aspek Kerja", "Hasil Analisis / Jawaban Kelompok", "Bukti / Catatan"},
				[][]string{{"1", tugas, "", ""}, {"2", "", "", ""}, {"3", "", "", ""}},
			))
		}
		if refl := strings.TrimSpace(row["pertanyaan_reflektif"]); refl != "" {
			lkpdHTML.WriteString(fmt.Sprintf(`<p><em>Pertanyaan Reflektif Kelompok: %s</em></p>`, esc(refl)))
		}
		lkpdHTML.WriteString(`</div>`)
	}

	var diagRows, kinerjaRows, profilRows, produkRows [][]string
	for _, r := range getTableRowsValue(vals, "rubrik_diagnostik") {
		diagRows = append(diagRows, []string{r["kategori"], r["indikator"], r["tindak_lanjut"]})
	}
	for _, r := range getTableRowsValue(vals, "rubrik_kinerja") {
		kinerjaRows = append(kinerjaRows, []string{r["indikator"], r["sangat_baik"], r["baik"], r["cukup"], r["perlu_bimbingan"]})
	}
	for _, r := range getTableRowsValue(vals, "rubrik_profil_lulusan") {
		profilRows = append(profilRows, []string{r["dimensi"], r["elemen"], r["sangat_baik"], r["baik"], r["cukup"], r["perlu_bimbingan"]})
	}
	for _, r := range getTableRowsValue(vals, "rubrik_produk") {
		produkRows = append(produkRows, []string{r["komponen"], r["bobot"], r["skor_4"], r["skor_3"], r["skor_2"], r["skor_1"]})
	}

	return fmt.Sprintf(`<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8"/>
<title>%s — %s Kelas %s</title>
<style>
  @page { size: A4; margin: 1.8cm 1.8cm 1.8cm 2.2cm; }
  body { font-family: 'Times New Roman', Georgia, serif; color: #111827; max-width: 820px; margin: 24px auto; padding: 0 20px 40px; line-height: 1.48; font-size: 11pt; }
  .toolbar { margin-bottom: 18px; }
  .btn-print { padding: 9px 16px; background: #4B3B78; color: #fff; border: 0; border-radius: 6px; cursor: pointer; font-family: Arial, sans-serif; font-size: 12px; font-weight: bold; }
  .kop-table { width: 100%%; border-collapse: collapse; border-bottom: 3px double #000; margin-bottom: 16px; }
  .kop-table td { border: 0; padding: 0 4px 10px; vertical-align: middle; }
  .kop-logo { width: 84px; text-align: center; }
  .kop-logo img { width: 72px; height: 72px; object-fit: contain; display: block; margin: 0 auto; }
  .kop-text { text-align: center; }
  .kop-text p { margin: 1px 0; font-weight: bold; font-size: 12pt; }
  .kop-text h1 { margin: 2px 0; font-size: 16pt; letter-spacing: 0.3px; }
  .kop-text small { display: block; font-size: 10pt; font-weight: normal; }
  .doc-title { text-align: center; margin: 10px 0 14px; }
  .doc-title h2 { margin: 0 0 4px; font-size: 13.5pt; }
  .doc-title p { margin: 0; font-size: 12pt; font-weight: bold; }
  h3 { font-size: 12pt; margin: 18px 0 6px; text-transform: uppercase; }
  h4 { font-size: 11pt; margin: 10px 0 4px; }
  ul, ol { margin: 4px 0 8px 22px; padding-left: 8px; }
  li { margin-bottom: 3px; }
  .indent { margin-left: 18px; }
  .meeting-block, .lkpd-block { margin-bottom: 14px; padding-bottom: 6px; border-bottom: 1px dashed #CBD5E1; }
  table { width: 100%%; border-collapse: collapse; margin: 8px 0 12px; font-size: 10pt; }
  th, td { border: 1px solid #334155; padding: 6px 8px; text-align: left; vertical-align: top; }
  th { background: #E8EEF7; font-weight: bold; }
  .page-break { page-break-before: always; margin-top: 28px; border-top: 2px solid #E5E7EB; padding-top: 18px; }
  .sign-grid { width: 100%%; border-collapse: collapse; margin-top: 28px; }
  .sign-grid td { border: 0; width: 50%%; vertical-align: top; padding: 4px 12px; }
  .sign-space { height: 64px; }
  @media print { .toolbar { display: none; } body { margin: 0; padding: 0; max-width: none; } .page-break { border-top: 0; margin-top: 0; padding-top: 0; } }
</style>
</head>
<body>
  <div class="toolbar">
    <button class="btn-print" onclick="window.print()">Cetak / Simpan PDF</button>
  </div>

  <table class="kop-table">
    <tr>
      <td class="kop-logo"><img src="data:image/png;base64,%s" alt="Logo SMP Negeri 1 Prambon"/></td>
      <td class="kop-text">
        <p>PEMERINTAH KABUPATEN SIDOARJO</p>
        <p>DINAS PENDIDIKAN DAN KEBUDAYAAN</p>
        <h1>SMP NEGERI 1 PRAMBON</h1>
        <small>Jalan Anggrek, Ds. Wirobiting, Kec. Prambon, Kab. Sidoarjo</small>
      </td>
    </tr>
  </table>

  <div class="doc-title">
    <h2>%s</h2>
    <p>%s KELAS %s</p>
  </div>

  <h3>I. IDENTITAS MODUL</h3>
  <ul>
    <li><strong>Mata Pelajaran:</strong> %s</li>
    <li><strong>Penyusun / Tahun:</strong> %s</li>
    <li><strong>Kelas / Fase Capaian:</strong> %s</li>
    <li><strong>Elemen / Topik:</strong> %s</li>
    <li><strong>Alokasi Waktu:</strong> %s</li>
    <li><strong>Target Peserta Didik:</strong> %s</li>
    <li><strong>Tujuan Pembelajaran:</strong> %s</li>
  </ul>

  <h3>II. KOMPONEN UTAMA MODUL AJAR</h3>
  <h4>1. Dimensi Profil Lulusan</h4>
  %s
  <h4>2. Model Pembelajaran</h4>
  <ul><li>%s</li></ul>
  <h4>3. Metode Pembelajaran</h4>
  <ul><li>%s</li></ul>
  <h4>4. Pendekatan Pembelajaran</h4>
  %s
  <h4>5. Mitra Pembelajaran</h4>
  %s
  <h4>6. Lingkungan Pembelajaran &amp; Pemanfaatan Digital</h4>
  %s
  <h4>7. Sarana dan Prasarana Pembelajaran</h4>
  %s
  <h4>8. Pertanyaan Pemantik</h4>
  %s
  <h4>9. Materi Esensial Pembelajaran</h4>
  %s

  <h3>III. LANGKAH-LANGKAH PEMBELAJARAN (%s)</h3>
  %s

  <h3>IV. PENILAIAN / ASESMEN</h3>
  <h4>1. Asesmen Diagnostik</h4>
  %s
  <h4>2. Asesmen Formatif</h4>
  %s
  <h4>3. Asesmen Sumatif</h4>
  %s

  <h3>V. REFLEKSI PEMBELAJARAN</h3>
  <h4>A. Refleksi Guru</h4>
  %s
  <h4>B. Refleksi Peserta Didik</h4>
  %s

  <div class="page-break">
    <h2 style="text-align:center;font-size:13pt;margin-bottom:14px;">LAMPIRAN-LAMPIRAN MODUL AJAR</h2>

    <h3>LAMPIRAN 1: LEMBAR KERJA PESERTA DIDIK (LKPD)</h3>
    %s

    <h3>LAMPIRAN 2: RUBRIK PERTANYAAN DIAGNOSTIK KOGNITIF</h3>
    <p><strong>Soal Diagnostik Kognitif Awal:</strong></p>
    %s
    %s

    <h3>LAMPIRAN 3: RUBRIK PENGAMATAN KINERJA (DISKUSI &amp; PRESENTASI)</h3>
    %s

    <h3>LAMPIRAN 4: RUBRIK DIMENSI PROFIL LULUSAN (PROFIL PELAJAR PANCASILA)</h3>
    %s

    <h3>LAMPIRAN 5: RUBRIK PENGAMATAN HASIL PRODUK</h3>
    %s
    <p><strong>Rumus Perhitungan Nilai Akhir Produk:</strong><br/><em>%s</em></p>

    <table class="sign-grid">
      <tr>
        <td>
          Mengetahui,<br/>
          Kepala Sekolah
          <div class="sign-space"></div>
          <strong>%s</strong><br/>
          NIP. %s
        </td>
        <td style="padding-left:64px;">
          Prambon, %s<br/>
          Guru Mata Pelajaran
          <div class="sign-space"></div>
          <strong>%s</strong><br/>
          NIP. %s
        </td>
      </tr>
    </table>
  </div>
</body>
</html>`,
		esc(mainTitle), esc(subj), esc(gradeRoman),
		logoB64,
		esc(mainTitle), esc(strings.ToUpper(subj)), esc(gradeRoman),
		esc(subj), esc(penyusunTahun), esc(kelasFase), esc(elemenTopik), esc(alokasi), esc(targetPeserta), esc(tujuanPembelajaran),
		renderBullets(getStringListValue(vals, "dimensi_profil_lulusan")),
		esc(modelPembelajaran),
		esc(metodePembelajaran),
		renderBullets(getStringListValue(vals, "pendekatan_pembelajaran")),
		renderBullets(getStringListValue(vals, "mitra_pembelajaran")),
		renderBullets(getStringListValue(vals, "lingkungan_pembelajaran")),
		renderBullets(getStringListValue(vals, "sarana_prasarana")),
		renderNumbered(getStringListValue(vals, "pertanyaan_pemantik")),
		renderBullets(getStringListValue(vals, "materi_esensial")),
		esc(alokasi), langkahHTML.String(),
		renderBullets(getStringListValue(vals, "asesmen_diagnostik")),
		renderBullets(getStringListValue(vals, "asesmen_formatif")),
		renderBullets(getStringListValue(vals, "asesmen_sumatif")),
		renderNumbered(getStringListValue(vals, "refleksi_guru")),
		renderNumbered(getStringListValue(vals, "refleksi_peserta_didik")),
		lkpdHTML.String(),
		renderNumbered(getStringListValue(vals, "soal_diagnostik")),
		renderTable([]string{"Kategori Pemahaman", "Indikator Jawaban Peserta Didik", "Tindak Lanjut Pembelajaran"}, diagRows),
		renderTable([]string{"Indikator Kinerja", "Sangat Baik (4)", "Baik (3)", "Cukup (2)", "Perlu Bimbingan (1)"}, kinerjaRows),
		renderTable([]string{"Dimensi", "Elemen / Indikator", "Sangat Baik (SB)", "Baik (B)", "Cukup (C)", "Perlu Bimbingan (PB)"}, profilRows),
		renderTable([]string{"Komponen Penilaian", "Bobot", "Skor 4 (Sangat Baik)", "Skor 3 (Baik)", "Skor 2 (Cukup)", "Skor 1 (Kurang)"}, produkRows),
		esc(rumusProduk),
		esc(kepsekName), esc(kepsekNIP),
		esc(formatIndonesianDate(time.Now())), esc(teacher), esc(guruNIP),
	)
}
