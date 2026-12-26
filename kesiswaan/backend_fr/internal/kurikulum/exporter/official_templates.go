package exporter

import (
	"archive/zip"
	"bytes"
	"fmt"
	"strings"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
)

// OfficialTemplateSpec adalah definisi template resmi bersih berpenanda yang siap di-seed atau diunduh admin.
type OfficialTemplateSpec struct {
	ID          string
	Name        string
	DocType     string
	FileFormat  string // "docx" | "xlsx"
	FileName    string
	Description string
	Bytes       []byte
}

func buildMinimalDocx(bodyXML string) ([]byte, error) {
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	files := map[string]string{
		"[Content_Types].xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`,
		"_rels/.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`,
		"word/_rels/document.xml.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`,
		"word/styles.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:rPr><w:b/><w:sz w:val="28"/></w:rPr></w:style>
</w:styles>`,
		"word/document.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>` + bodyXML + `<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body>
</w:document>`,
	}
	for name, content := range files {
		w, err := zw.Create(name)
		if err != nil {
			_ = zw.Close()
			return nil, err
		}
		if _, err := w.Write([]byte(content)); err != nil {
			_ = zw.Close()
			return nil, err
		}
	}
	if err := zw.Close(); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

func docxPara(text string, bold bool, center bool, szHalfPt int) string {
	var pPr, rPr strings.Builder
	if center {
		pPr.WriteString(`<w:pPr><w:jc w:val="center"/></w:pPr>`)
	}
	if bold || szHalfPt > 0 {
		rPr.WriteString(`<w:rPr>`)
		if bold {
			rPr.WriteString(`<w:b/>`)
		}
		if szHalfPt > 0 {
			rPr.WriteString(fmt.Sprintf(`<w:sz w:val="%d"/>`, szHalfPt))
		}
		rPr.WriteString(`</w:rPr>`)
	}
	return `<w:p>` + pPr.String() + `<w:r>` + rPr.String() + `<w:t xml:space="preserve">` + xmlEscape(text) + `</w:t></w:r></w:p>`
}

func docxTable(headers []string, sampleRow []string) string {
	var b strings.Builder
	b.WriteString(`<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders>`)
	for _, side := range []string{"top", "left", "bottom", "right", "insideH", "insideV"} {
		b.WriteString(fmt.Sprintf(`<w:%s w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>`, side))
	}
	b.WriteString(`</w:tblBorders></w:tblPr>`)
	if len(headers) > 0 {
		b.WriteString(`<w:tr>`)
		for _, h := range headers {
			b.WriteString(`<w:tc><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="EDEAF9"/></w:tcPr>` + docxPara(h, true, true, 20) + `</w:tc>`)
		}
		b.WriteString(`</w:tr>`)
	}
	if len(sampleRow) > 0 {
		b.WriteString(`<w:tr>`)
		for _, c := range sampleRow {
			b.WriteString(`<w:tc>` + docxPara(c, false, false, 20) + `</w:tc>`)
		}
		b.WriteString(`</w:tr>`)
	}
	b.WriteString(`</w:tbl>`)
	return b.String()
}

func docxIdentityBlock() string {
	rows := [][2]string{
		{"Satuan Pendidikan", "{{nama_sekolah}}"},
		{"Mata Pelajaran", "{{mapel}}"},
		{"Kelas / Fase", "{{kelas_romawi}} / {{fase}}"},
		{"Semester / Tahun Ajaran", "{{semester}} / {{tahun_ajaran}}"},
		{"Alokasi Waktu", "{{alokasi_waktu_semester}}"},
		{"Guru Pengampu", "{{guru_nama}} (NIP {{guru_nip}})"},
	}
	var b strings.Builder
	b.WriteString(`<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/></w:tblPr>`)
	for _, pair := range rows {
		b.WriteString(`<w:tr><w:tc>` + docxPara(pair[0], true, false, 20) + `</w:tc><w:tc>` + docxPara(": "+pair[1], false, false, 20) + `</w:tc></w:tr>`)
	}
	b.WriteString(`</w:tbl>`)
	return b.String()
}

func docxSignatureBlock() string {
	return docxPara("", false, false, 16) +
		`<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/></w:tblPr>` +
		`<w:tr><w:tc>` + docxPara("Mengetahui,", false, false, 20) + docxPara("Kepala Sekolah,", false, false, 20) + docxPara("", false, false, 36) + docxPara("{{kepsek_nama}}", true, false, 20) + docxPara("NIP {{kepsek_nip}}", false, false, 18) + `</w:tc>` +
		`<w:tc>` + docxPara("{{kota_sekolah}}, {{tanggal_ttd}}", false, false, 20) + docxPara("Guru Mata Pelajaran,", false, false, 20) + docxPara("", false, false, 36) + docxPara("{{guru_nama}}", true, false, 20) + docxPara("NIP {{guru_nip}}", false, false, 18) + `</w:tc></w:tr></w:tbl>`
}

func colIndexToLetters(idx int) string {
	s := ""
	n := idx
	for n > 0 {
		n--
		s = string(rune('A'+(n%26))) + s
		n /= 26
	}
	return s
}

func buildMinimalXlsx(sheetName string, rows [][]string) ([]byte, error) {
	var sd strings.Builder
	sd.WriteString(`<sheetData>`)
	for rIdx, row := range rows {
		rNum := rIdx + 1
		sd.WriteString(fmt.Sprintf(`<row r="%d">`, rNum))
		for cIdx, val := range row {
			col := colIndexToLetters(cIdx + 1)
			sd.WriteString(formatXlsxCell(col, rNum, "", val))
		}
		sd.WriteString(`</row>`)
	}
	sd.WriteString(`</sheetData>`)

	sheetXML := fmt.Sprintf(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <dimension ref="A1:%s%d"/>
  %s
</worksheet>`, colIndexToLetters(len(rows[len(rows)-1])), len(rows), sd.String())

	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	files := map[string]string{
		"[Content_Types].xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`,
		"_rels/.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`,
		"xl/workbook.xml": fmt.Sprintf(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="%s" sheetId="1" r:id="rId1"/></sheets>
</workbook>`, xmlEscape(sheetName)),
		"xl/_rels/workbook.xml.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`,
		"xl/styles.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>
  <fills count="1"><fill><patternFill patternType="none"/></fill></fills>
  <borders count="1"><border/></borders>
  <cellStyleXfs count="1"><xf/></cellStyleXfs>
  <cellXfs count="1"><xf xfId="0"/></cellXfs>
</styleSheet>`,
		"xl/worksheets/sheet1.xml": sheetXML,
	}
	for name, content := range files {
		w, err := zw.Create(name)
		if err != nil {
			_ = zw.Close()
			return nil, err
		}
		if _, err := w.Write([]byte(content)); err != nil {
			_ = zw.Close()
			return nil, err
		}
	}
	if err := zw.Close(); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

// BuildOfficialSchoolTemplates menyusun 10 berkas template resmi sekolah bersih berpenanda ({{...}}).
// Tidak ada angka, tahun, semester, nama guru/kepsek, atau isi materi contoh yang disalin ke template.
func BuildOfficialSchoolTemplates() ([]OfficialTemplateSpec, error) {
	specs := make([]OfficialTemplateSpec, 0, 10)

	addDocx := func(id, name, docType, fileName, desc, body string) error {
		raw, err := buildMinimalDocx(body)
		if err != nil {
			return err
		}
		specs = append(specs, OfficialTemplateSpec{
			ID:          id,
			Name:        name,
			DocType:     docType,
			FileFormat:  domain.TemplateFormatDocx,
			FileName:    fileName,
			Description: desc,
			Bytes:       raw,
		})
		return nil
	}
	addXlsx := func(id, name, docType, fileName, desc, sheet string, rows [][]string) error {
		raw, err := buildMinimalXlsx(sheet, rows)
		if err != nil {
			return err
		}
		specs = append(specs, OfficialTemplateSpec{
			ID:          id,
			Name:        name,
			DocType:     docType,
			FileFormat:  domain.TemplateFormatXlsx,
			FileName:    fileName,
			Description: desc,
			Bytes:       raw,
		})
		return nil
	}

	// 1. Cover Perangkat Ajar (DOCX teks bersih)
	if err := addDocx(
		"dtpl-resmi-cover",
		"Cover Perangkat Ajar (Resmi)",
		domain.DocTypeCover,
		"01_Template_Cover.docx",
		"Template sampul perangkat ajar berbasis teks bersih berpenanda.",
		docxPara("{{judul_dokumen}}", true, true, 36)+
			docxPara("{{nama_sekolah}}", true, true, 30)+
			docxPara("{{alamat_sekolah}}", false, true, 20)+
			docxPara("", false, true, 32)+
			docxPara("Mata Pelajaran: {{mapel}}", true, true, 28)+
			docxPara("Kelas / Fase: {{kelas_romawi}} / {{fase}}", false, true, 24)+
			docxPara("Semester: {{semester}}", false, true, 24)+
			docxPara("Tahun Ajaran: {{tahun_ajaran}}", false, true, 24)+
			docxPara("", false, true, 32)+
			docxPara("Disusun oleh:", false, true, 22)+
			docxPara("{{guru_nama}}", true, true, 26)+
			docxPara("NIP {{guru_nip}}", false, true, 22),
	); err != nil {
		return nil, err
	}

	// 2. Kalender Pendidikan (XLSX)
	if err := addXlsx(
		"dtpl-resmi-kalender",
		"Kalender Pendidikan (Resmi)",
		domain.DocTypeKalender,
		"02_Template_Kalender_Pendidikan.xlsx",
		"Template rekap kalender pendidikan terverifikasi per semester.",
		"Kalender Pendidikan",
		[][]string{
			{"KALENDER PENDIDIKAN", "{{nama_sekolah}}"},
			{"Tahun Ajaran", "{{tahun_ajaran}}", "Semester", "{{semester}}"},
			{"Total Pekan", "{{total_minggu}}", "Tidak Efektif", "{{total_minggu_tidak_efektif}}", "Efektif", "{{total_minggu_efektif}}"},
			{"No", "Bulan", "Pekan Ke", "Tanggal Mulai", "Tanggal Selesai", "Status", "Keterangan"},
			{"{{baris_kalender.no}}", "{{baris_kalender.bulan}}", "{{baris_kalender.pekan_ke}}", "{{baris_kalender.tanggal_mulai}}", "{{baris_kalender.tanggal_selesai}}", "{{baris_kalender.status}}", "{{baris_kalender.keterangan}}"},
		},
	); err != nil {
		return nil, err
	}

	// 3. Analisis Keterkaitan CP & TP (DOCX)
	if err := addDocx(
		"dtpl-resmi-cp-tp",
		"Analisis Keterkaitan CP dan TP (Resmi)",
		domain.DocTypeBedahCP,
		"03_Template_Keterkaitan_CP_TP.docx",
		"Template pemetaan Capaian Pembelajaran resmi ke Tujuan Pembelajaran.",
		docxPara("ANALISIS KETERKAITAN CP DAN TP", true, true, 28)+
			docxPara("{{nama_sekolah}}", true, true, 24)+
			docxIdentityBlock()+
			docxPara("Sumber CP Resmi: {{cp_sumber_resmi}}", false, false, 18)+
			docxTable(
				[]string{"No", "Elemen", "Capaian Pembelajaran", "Tujuan Pembelajaran", "Materi Pembelajaran", "Kelas / Semester"},
				[]string{"{{baris_cp_tp.no}}", "{{baris_cp_tp.elemen}}", "{{baris_cp_tp.cp_elemen}}", "{{baris_cp_tp.tp}}", "{{baris_cp_tp.materi_pembelajaran}}", "{{baris_cp_tp.kelas_semester}}"},
			)+
			docxSignatureBlock(),
	); err != nil {
		return nil, err
	}

	// 4. Analisis Kompetensi (DOCX)
	if err := addDocx(
		"dtpl-resmi-analisis-kompetensi",
		"Analisis Kompetensi (Resmi)",
		domain.DocTypeAnalisisKompetensi,
		"04_Template_Analisis_Kompetensi.docx",
		"Template pemetaan TP per semester.",
		docxPara("ANALISIS KOMPETENSI", true, true, 28)+
			docxPara("{{nama_sekolah}}", true, true, 24)+
			docxIdentityBlock()+
			docxTable(
				[]string{"No", "Elemen", "Tujuan Pembelajaran", "Ganjil", "Genap", "Keterangan"},
				[]string{"{{baris_kompetensi.no}}", "{{baris_kompetensi.elemen}}", "{{baris_kompetensi.tp}}", "{{baris_kompetensi.semester_ganjil_cek}}", "{{baris_kompetensi.semester_genap_cek}}", "{{baris_kompetensi.keterangan}}"},
			)+
			docxSignatureBlock(),
	); err != nil {
		return nil, err
	}

	// 5. Analisis SKL (DOCX)
	if err := addDocx(
		"dtpl-resmi-analisis-skl",
		"Analisis SKL (Resmi)",
		domain.DocTypeAnalisisSKL,
		"05_Template_Analisis_SKL.docx",
		"Template analisis SKL dengan 8 dimensi Profil Lulusan Permendikdasmen 10/2025.",
		docxPara("ANALISIS STANDAR KOMPETENSI LULUSAN (SKL)", true, true, 28)+
			docxPara("{{nama_sekolah}}", true, true, 24)+
			docxIdentityBlock()+
			docxTable(
				[]string{"No", "Profil Lulusan", "Tujuan Pembelajaran", "IKTP", "Materi Pembelajaran", "Rencana Penilaian"},
				[]string{"{{baris_skl.no}}", "{{baris_skl.profil_lulusan}}", "{{baris_skl.tp}}", "{{baris_skl.iktp}}", "{{baris_skl.materi_pembelajaran}}", "{{baris_skl.rencana_penilaian}}"},
			)+
			docxSignatureBlock(),
	); err != nil {
		return nil, err
	}

	// 6. Rincian Minggu Efektif / Analisis Alokasi Waktu (DOCX)
	if err := addDocx(
		"dtpl-resmi-rpe",
		"Rincian Minggu Efektif (Resmi)",
		domain.DocTypeRPE,
		"06_Template_Rincian_Minggu_Efektif.docx",
		"Template rincian pekan efektif dan distribusi alokasi JP (sumatif di dalam materi).",
		docxPara("RINCIAN MINGGU EFEKTIF DAN ALOKASI WAKTU", true, true, 28)+
			docxPara("{{nama_sekolah}}", true, true, 24)+
			docxIdentityBlock()+
			docxPara("JP per Minggu: {{jp_per_minggu}} JP ({{menit_per_jp}} menit/JP)", true, false, 20)+
			docxPara("A. Rincian Pekan Kalender per Bulan", true, false, 22)+
			docxTable(
				[]string{"No", "Bulan", "Jumlah Minggu", "Tidak Efektif", "Efektif"},
				[]string{"{{bulan_kalender.no}}", "{{bulan_kalender.nama_bulan}}", "{{bulan_kalender.jumlah_minggu}}", "{{bulan_kalender.minggu_tidak_efektif}}", "{{bulan_kalender.minggu_efektif}}"},
			)+
			docxPara("Total Minggu: {{total_minggu}} | Tidak Efektif: {{total_minggu_tidak_efektif}} | Efektif: {{total_minggu_efektif}} | Total JP Efektif: {{total_jp_efektif}} JP", true, false, 20)+
			docxPara("B. Rincian Kegiatan Tidak Efektif", true, false, 22)+
			docxTable(
				[]string{"No", "Kegiatan / Libur", "Jumlah Minggu"},
				[]string{"{{kegiatan_tidak_efektif.no}}", "{{kegiatan_tidak_efektif.nama_kegiatan}}", "{{kegiatan_tidak_efektif.jumlah_minggu}}"},
			)+
			docxPara("C. Distribusi Alokasi JP Materi (Sumatif di Dalam Materi)", true, false, 22)+
			docxTable(
				[]string{"No", "Materi", "JP Pembelajaran", "JP Sumatif", "Total JP Materi"},
				[]string{"{{distribusi_materi.no}}", "{{distribusi_materi.materi}}", "{{distribusi_materi.jp_pembelajaran}}", "{{distribusi_materi.jp_sumatif}}", "{{distribusi_materi.jp_total}}"},
			)+
			docxPara("Cadangan: {{total_jp_cadangan}} JP | Total Teralokasi: {{total_jp_teralokasi}} JP", true, false, 20)+
			docxSignatureBlock(),
	); err != nil {
		return nil, err
	}

	// 7. Program Tahunan (DOCX)
	if err := addDocx(
		"dtpl-resmi-prota",
		"Program Tahunan (Resmi)",
		domain.DocTypeProta,
		"07_Template_Program_Tahunan.docx",
		"Template Program Tahunan (Prota) terintegrasi ATP & minggu efektif.",
		docxPara("PROGRAM TAHUNAN (PROTA)", true, true, 28)+
			docxPara("{{nama_sekolah}}", true, true, 24)+
			docxIdentityBlock()+
			docxTable(
				[]string{"No", "Semester", "Tujuan Pembelajaran", "Materi Pokok", "Alokasi JP", "Keterangan"},
				[]string{"{{baris_prota.no}}", "{{baris_prota.semester}}", "{{baris_prota.tp}}", "{{baris_prota.materi_pokok}}", "{{baris_prota.alokasi_jp}}", "{{baris_prota.keterangan}}"},
			)+
			docxPara("Total Ganjil: {{total_jp_ganjil}} JP | Total Genap: {{total_jp_genap}} JP | Total Tahunan: {{total_jp_tahunan}} JP", true, false, 20)+
			docxSignatureBlock(),
	); err != nil {
		return nil, err
	}

	// 8. Program Semester (XLSX dengan matriks 26 pekan dinamis)
	promesHeader := []string{"No", "Tujuan Pembelajaran", "Materi Pokok", "Jenis", "Alokasi JP"}
	promesDataRow := []string{"{{baris_promes.no}}", "{{baris_promes.tp}}", "{{baris_promes.materi}}", "{{baris_promes.jenis}}", "{{baris_promes.alokasi_jp}}"}
	promesTotalRow := []string{"", "JUMLAH", "", "", "{{total_jp_teralokasi}}"}
	for w := 1; w <= 26; w++ {
		promesHeader = append(promesHeader, fmt.Sprintf("{{h_w%d}}", w))
		promesDataRow = append(promesDataRow, fmt.Sprintf("{{baris_promes.w%d}}", w))
		promesTotalRow = append(promesTotalRow, fmt.Sprintf("{{tot_w%d}}", w))
	}
	if err := addXlsx(
		"dtpl-resmi-promes",
		"Program Semester (Resmi)",
		domain.DocTypePromes,
		"08_Template_Program_Semester.xlsx",
		"Template Program Semester (Promes) berbasis Tujuan Pembelajaran & matriks pekan dinamis.",
		"Program Semester",
		[][]string{
			{"PROGRAM SEMESTER", "{{nama_sekolah}}"},
			{"Mata Pelajaran", "{{mapel}}", "Kelas", "{{kelas_romawi}}", "Semester", "{{semester}}", "Tahun Ajaran", "{{tahun_ajaran}}"},
			{"JP per Minggu", "{{jp_per_minggu}}", "Minggu Efektif", "{{total_minggu_efektif}}", "Total JP Efektif", "{{total_jp_efektif}}"},
			promesHeader,
			promesDataRow,
			promesTotalRow,
			{"Mengetahui, Kepala Sekolah", "{{kepsek_nama}}", "NIP", "{{kepsek_nip}}", "Guru Pengampu", "{{guru_nama}}", "NIP", "{{guru_nip}}"},
		},
	); err != nil {
		return nil, err
	}

	// 9. Alur Tujuan Pembelajaran / ATP (DOCX — terpisah dari SKL, dengan nomor & kolom JP)
	if err := addDocx(
		"dtpl-resmi-atp",
		"Alur Tujuan Pembelajaran (Resmi)",
		domain.DocTypeATP,
		"09_Template_ATP.docx",
		"Template ATP lengkap dengan nomor urut, profil lulusan, dan alokasi JP per materi.",
		docxPara("ALUR TUJUAN PEMBELAJARAN (ATP)", true, true, 28)+
			docxPara("{{nama_sekolah}}", true, true, 24)+
			docxIdentityBlock()+
			docxTable(
				[]string{"No", "Elemen", "Tujuan Pembelajaran", "IKTP", "Materi Pembelajaran", "Profil Lulusan", "Rencana Penilaian", "Alokasi JP", "Semester"},
				[]string{"{{baris_atp.no}}", "{{baris_atp.elemen}}", "{{baris_atp.tp}}", "{{baris_atp.iktp}}", "{{baris_atp.materi_pembelajaran}}", "{{baris_atp.profil_lulusan}}", "{{baris_atp.rencana_penilaian}}", "{{baris_atp.alokasi_jp}}", "{{baris_atp.semester}}"},
			)+
			docxPara("Total Alokasi JP ATP: {{total_jp_atp}} JP", true, false, 20)+
			docxSignatureBlock(),
	); err != nil {
		return nil, err
	}

	// 10. Modul Ajar (DOCX — per materi dari 1 baris ATP)
	if err := addDocx(
		"dtpl-resmi-modul-ajar",
		"Modul Ajar Pembelajaran Mendalam (Resmi)",
		domain.DocTypeModulAjar,
		"10_Template_Modul_Ajar.docx",
		"Template Modul Ajar per materi dari baris ATP lengkap dengan langkah per pertemuan, LKPD, dan rubrik.",
		docxPara("MODUL AJAR PEMBELAJARAN MENDALAM", true, true, 28)+
			docxPara("{{nama_sekolah}}", true, true, 24)+
			docxIdentityBlock()+
			docxPara("Topik / Materi ATP: {{topik}} ({{materi_atp}})", true, false, 22)+
			docxPara("Alokasi JP Modul: {{alokasi_jp_modul}} JP | Jumlah Pertemuan: {{jumlah_pertemuan}} ({{rincian_waktu_pertemuan}})", false, false, 20)+
			docxPara("Tujuan Pembelajaran: {{tp_modul}}", false, false, 20)+
			docxPara("IKTP: {{iktp_modul}}", false, false, 20)+
			docxPara("A. Komponen Utama", true, false, 22)+
			docxPara("Profil Lulusan: {{profil_lulusan}}", false, false, 20)+
			docxPara("Model: {{model_pembelajaran}} | Metode: {{metode_pembelajaran}} | Pendekatan: {{pendekatan_pembelajaran}}", false, false, 20)+
			docxPara("Mitra: {{mitra_pembelajaran}} | Lingkungan: {{lingkungan_pembelajaran}} | Sarana: {{sarana_prasarana}}", false, false, 20)+
			docxPara("Pertanyaan Pemantik: {{pertanyaan_pemantik}}", false, false, 20)+
			docxPara("Materi Esensial: {{materi_esensial}}", false, false, 20)+
			docxPara("B. Langkah Pembelajaran per Pertemuan", true, false, 22)+
			docxTable(
				[]string{"Ke-", "JP", "Menit", "Fokus", "Pendahuluan", "Inti: Memahami", "Inti: Mengaplikasi", "Inti: Merefleksi", "Penutup"},
				[]string{"{{pertemuan.nomor}}", "{{pertemuan.jp}}", "{{pertemuan.menit}}", "{{pertemuan.fokus}}", "{{pertemuan.pendahuluan}}", "{{pertemuan.inti_memahami}}", "{{pertemuan.inti_mengaplikasi}}", "{{pertemuan.inti_merefleksi}}", "{{pertemuan.penutup}}"},
			)+
			docxPara("C. Penilaian dan Refleksi", true, false, 22)+
			docxPara("Asesmen Awal: {{asesmen_awal}}", false, false, 20)+
			docxPara("Asesmen Formatif: {{asesmen_formatif}}", false, false, 20)+
			docxPara("Asesmen Sumatif: {{asesmen_sumatif}}", false, false, 20)+
			docxPara("Refleksi Guru: {{refleksi_guru}}", false, false, 20)+
			docxPara("Refleksi Peserta Didik: {{refleksi_siswa}}", false, false, 20)+
			docxPara("D. Lampiran LKPD per Pertemuan", true, false, 22)+
			docxTable(
				[]string{"Pertemuan", "Judul LKPD", "Petunjuk", "Tugas"},
				[]string{"{{lkpd.pertemuan_ke}}", "{{lkpd.judul_lkpd}}", "{{lkpd.petunjuk}}", "{{lkpd.tugas}}"},
			)+
			docxPara("E. Lampiran Rubrik Penilaian", true, false, 22)+
			docxTable(
				[]string{"Aspek", "Sangat Baik", "Baik", "Cukup", "Perlu Bimbingan"},
				[]string{"{{rubrik.aspek}}", "{{rubrik.sangat_baik}}", "{{rubrik.baik}}", "{{rubrik.cukup}}", "{{rubrik.perlu_bimbingan}}"},
			)+
			docxSignatureBlock(),
	); err != nil {
		return nil, err
	}

	return specs, nil
}
