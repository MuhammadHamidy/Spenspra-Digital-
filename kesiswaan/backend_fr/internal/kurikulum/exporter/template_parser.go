package exporter

import (
	"archive/zip"
	"bytes"
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"regexp"
	"sort"
	"strings"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
)

const (
	MaxTemplateDocxBytes  = 10 * 1024 * 1024 // 10 MB batas unggahan
	maxXMLEntryBytes      = 20 * 1024 * 1024 // 20 MB per entri XML (anti zip-bomb)
	maxTotalUnzippedBytes = 50 * 1024 * 1024 // 50 MB total dekompresi XML yang dibaca
)

var placeholderRegex = regexp.MustCompile(`\{\{\s*([a-zA-Z0-9_.\-]+)\s*\}\}`)

type ParsedDocxTemplate struct {
	Mode           string
	Placeholders   []string
	OutlineSummary string
	Schema         *domain.TemplateSchema
}

// ValidateDocxZip memverifikasi bahwa payload adalah berkas DOCX valid dan aman dari zip-bomb.
func ValidateDocxZip(raw []byte) error {
	if len(raw) == 0 {
		return errors.New("file template DOCX tidak boleh kosong")
	}
	if len(raw) > MaxTemplateDocxBytes {
		return fmt.Errorf("ukuran file template DOCX maksimal %d MB", MaxTemplateDocxBytes/(1024*1024))
	}
	zr, err := zip.NewReader(bytes.NewReader(raw), int64(len(raw)))
	if err != nil {
		return errors.New("file yang diunggah bukan arsip DOCX/ZIP yang valid")
	}

	var hasDocumentXML, hasContentTypes bool
	var totalDeclared uint64
	for _, f := range zr.File {
		totalDeclared += f.UncompressedSize64
		if f.UncompressedSize64 > maxXMLEntryBytes || totalDeclared > maxTotalUnzippedBytes {
			return errors.New("isi arsip DOCX melebihi batas ukuran aman")
		}
		switch f.Name {
		case "word/document.xml":
			hasDocumentXML = true
		case "[Content_Types].xml":
			hasContentTypes = true
		}
	}
	if !hasDocumentXML || !hasContentTypes {
		return errors.New("arsip tidak memiliki struktur DOCX yang lengkap (word/document.xml tidak ditemukan)")
	}
	return nil
}

type parsedParagraph struct {
	Text      string
	IsHeading bool
	IsBold    bool
	InTable   bool
}

type parsedTable struct {
	HeaderCells []string
	SampleRow   []string
	RowCount    int
	AllCellText []string
}

func readZipEntryLimited(f *zip.File) ([]byte, error) {
	rc, err := f.Open()
	if err != nil {
		return nil, err
	}
	defer rc.Close()
	raw, err := io.ReadAll(io.LimitReader(rc, maxXMLEntryBytes+1))
	if err != nil {
		return nil, err
	}
	if len(raw) > maxXMLEntryBytes {
		return nil, errors.New("entri XML di dalam DOCX terlalu besar")
	}
	return raw, nil
}

func extractDocxParagraphsAndTables(xmlBytes []byte) ([]parsedParagraph, []parsedTable) {
	dec := xml.NewDecoder(bytes.NewReader(xmlBytes))
	var paragraphs []parsedParagraph
	var tables []parsedTable

	var inTableDepth int
	var inRow, inCell, inPara, inPPr, inRPr, inText bool
	var currentPara parsedParagraph
	var paraBuf strings.Builder
	var cellBuf strings.Builder
	var currentRow []string
	var currentRows [][]string

	for {
		tok, err := dec.Token()
		if err != nil {
			break
		}
		switch t := tok.(type) {
		case xml.StartElement:
			local := t.Name.Local
			switch local {
			case "tbl":
				inTableDepth++
				if inTableDepth == 1 {
					currentRows = nil
				}
			case "tr":
				if inTableDepth == 1 {
					inRow = true
					currentRow = nil
				}
			case "tc":
				if inTableDepth == 1 && inRow {
					inCell = true
					cellBuf.Reset()
				}
			case "p":
				inPara = true
				currentPara = parsedParagraph{InTable: inTableDepth > 0}
				paraBuf.Reset()
			case "pPr":
				if inPara {
					inPPr = true
				}
			case "pStyle":
				if inPPr {
					for _, a := range t.Attr {
						if a.Name.Local == "val" {
							val := strings.ToLower(a.Value)
							if strings.Contains(val, "heading") || strings.Contains(val, "judul") || strings.Contains(val, "title") {
								currentPara.IsHeading = true
							}
						}
					}
				}
			case "rPr":
				if inPara {
					inRPr = true
				}
			case "b":
				if inRPr {
					bold := true
					for _, a := range t.Attr {
						if a.Name.Local == "val" && (a.Value == "0" || strings.EqualFold(a.Value, "false")) {
							bold = false
						}
					}
					if bold {
						currentPara.IsBold = true
					}
				}
			case "t":
				if inPara {
					inText = true
				}
			case "br", "cr":
				if inPara {
					paraBuf.WriteByte('\n')
					if inCell {
						cellBuf.WriteByte('\n')
					}
				}
			case "tab":
				if inPara {
					paraBuf.WriteByte(' ')
				}
			}
		case xml.CharData:
			if inText {
				s := string(t)
				paraBuf.WriteString(s)
				if inCell {
					cellBuf.WriteString(s)
				}
			}
		case xml.EndElement:
			local := t.Name.Local
			switch local {
			case "t":
				inText = false
			case "rPr":
				inRPr = false
			case "pPr":
				inPPr = false
			case "p":
				if inPara {
					txt := strings.TrimSpace(paraBuf.String())
					if txt != "" {
						currentPara.Text = txt
						paragraphs = append(paragraphs, currentPara)
						if inCell && cellBuf.Len() > 0 {
							cellBuf.WriteByte('\n')
						}
					}
					inPara = false
					inPPr = false
					inRPr = false
					inText = false
				}
			case "tc":
				if inTableDepth == 1 && inCell {
					currentRow = append(currentRow, strings.TrimSpace(cellBuf.String()))
					inCell = false
				}
			case "tr":
				if inTableDepth == 1 && inRow {
					if len(currentRow) > 0 {
						currentRows = append(currentRows, currentRow)
					}
					inRow = false
				}
			case "tbl":
				if inTableDepth == 1 && len(currentRows) > 0 {
					pt := parsedTable{RowCount: len(currentRows)}
					pt.HeaderCells = currentRows[0]
					if len(currentRows) > 1 {
						pt.SampleRow = currentRows[1]
					}
					for _, row := range currentRows {
						pt.AllCellText = append(pt.AllCellText, row...)
					}
					tables = append(tables, pt)
				}
				if inTableDepth > 0 {
					inTableDepth--
				}
			}
		}
	}
	return paragraphs, tables
}

// ParseDocxTemplate mengekstrak placeholder, heading, tabel, dan skema awal dari file DOCX sekolah.
func ParseDocxTemplate(raw []byte, docType string) (*ParsedDocxTemplate, error) {
	if err := ValidateDocxZip(raw); err != nil {
		return nil, err
	}
	zr, err := zip.NewReader(bytes.NewReader(raw), int64(len(raw)))
	if err != nil {
		return nil, err
	}

	var xmlNames []string
	fileMap := make(map[string]*zip.File, len(zr.File))
	for _, f := range zr.File {
		fileMap[f.Name] = f
		if f.Name == "word/document.xml" ||
			(strings.HasPrefix(f.Name, "word/header") && strings.HasSuffix(f.Name, ".xml")) ||
			(strings.HasPrefix(f.Name, "word/footer") && strings.HasSuffix(f.Name, ".xml")) {
			xmlNames = append(xmlNames, f.Name)
		}
	}
	sort.Strings(xmlNames)

	var allParagraphs []parsedParagraph
	var allTables []parsedTable
	var totalRead int
	for _, name := range xmlNames {
		data, err := readZipEntryLimited(fileMap[name])
		if err != nil {
			return nil, err
		}
		totalRead += len(data)
		if totalRead > maxTotalUnzippedBytes {
			return nil, errors.New("total konten XML DOCX melebihi batas aman")
		}
		ps, ts := extractDocxParagraphsAndTables(data)
		allParagraphs = append(allParagraphs, ps...)
		allTables = append(allTables, ts...)
	}

	seenPH := make(map[string]bool)
	var placeholders []string
	collectPH := func(txt string) {
		matches := placeholderRegex.FindAllStringSubmatch(txt, -1)
		for _, m := range matches {
			if len(m) < 2 {
				continue
			}
			key := strings.TrimSpace(m[1])
			if key != "" && !seenPH[key] {
				seenPH[key] = true
				placeholders = append(placeholders, key)
			}
		}
	}
	for _, p := range allParagraphs {
		collectPH(p.Text)
	}
	for _, tbl := range allTables {
		for _, c := range tbl.AllCellText {
			collectPH(c)
		}
	}

	outline := buildOutlineSummary(docType, allParagraphs, allTables, placeholders)

	var schema *domain.TemplateSchema
	mode := domain.TemplateModeStructuredExample
	if len(placeholders) > 0 {
		mode = domain.TemplateModePlaceholder
		schema = buildSchemaFromPlaceholders(placeholders, allTables)
	} else {
		schema = buildSchemaFromStructuredDoc(docType, allParagraphs, allTables)
	}

	if err := domain.ValidateAndNormalizeTemplateSchema(schema); err != nil {
		return nil, err
	}

	return &ParsedDocxTemplate{
		Mode:           mode,
		Placeholders:   placeholders,
		OutlineSummary: outline,
		Schema:         schema,
	}, nil
}

func inferMasterSourceAndType(key string) (source string, fieldType string, label string) {
	k := strings.ToLower(strings.TrimSpace(key))
	label = humanizeKey(k)
	switch {
	case k == "nama_sekolah" || k == "sekolah" || k == "satuan_pendidikan":
		return domain.FieldSourceMasterSekolah, domain.FieldTypeText, "Satuan Pendidikan"
	case k == "mapel" || k == "mata_pelajaran" || k == "nama_mapel" || k == "subject_name":
		return domain.FieldSourceMasterMapel, domain.FieldTypeText, "Mata Pelajaran"
	case k == "guru" || k == "nama_guru" || k == "guru_pengampu" || k == "penyusun":
		return domain.FieldSourceMasterGuru, domain.FieldTypeText, "Guru Pengampu"
	case k == "kelas" || k == "kelas_target" || k == "rombel":
		return domain.FieldSourceMasterKelas, domain.FieldTypeText, "Kelas / Rombel"
	case k == "tingkat" || k == "fase" || k == "jenjang":
		return domain.FieldSourceMasterTingkat, domain.FieldTypeText, "Tingkat / Fase"
	case k == "tahun_ajaran" || k == "academic_year":
		return domain.FieldSourceMasterTahun, domain.FieldTypeText, "Tahun Ajaran"
	case k == "semester":
		return domain.FieldSourceMasterSemester, domain.FieldTypeText, "Semester"
	case k == "alokasi_waktu" || k == "alokasi_jp" || k == "jp":
		return domain.FieldSourceMasterAlokasi, domain.FieldTypeText, "Alokasi Waktu (JP)"
	case strings.Contains(k, "daftar") || strings.Contains(k, "list") || strings.Contains(k, "poin") ||
		strings.Contains(k, "tujuan") || strings.Contains(k, "langkah") || strings.Contains(k, "alur"):
		return domain.FieldSourceAI, domain.FieldTypeList, label
	case strings.Contains(k, "judul") || strings.Contains(k, "topik") || strings.Contains(k, "materi") ||
		strings.Contains(k, "tanggal") || strings.Contains(k, "nip"):
		return domain.FieldSourceAI, domain.FieldTypeText, label
	default:
		return domain.FieldSourceAI, domain.FieldTypeParagraph, label
	}
}

func humanizeKey(k string) string {
	clean := strings.NewReplacer("_", " ", ".", " ", "-", " ").Replace(strings.TrimSpace(k))
	parts := strings.Fields(clean)
	for i, p := range parts {
		if len(p) > 0 {
			parts[i] = strings.ToUpper(p[:1]) + strings.ToLower(p[1:])
		}
	}
	if len(parts) == 0 {
		return "Kolom"
	}
	return strings.Join(parts, " ")
}

func buildSchemaFromPlaceholders(placeholders []string, tables []parsedTable) *domain.TemplateSchema {
	var idFields []domain.TemplateField
	var contentFields []domain.TemplateField

	tableGroups := make(map[string][]domain.TemplateTableColumn)
	var tableOrder []string
	var scalarKeys []string

	for _, ph := range placeholders {
		if idx := strings.IndexByte(ph, '.'); idx > 0 {
			tblKey := domain.SanitizeSnakeKey(ph[:idx])
			colKey := domain.SanitizeSnakeKey(ph[idx+1:])
			if tblKey == "" {
				tblKey = "tabel"
			}
			if colKey == "" {
				colKey = "kolom"
			}
			if _, exists := tableGroups[tblKey]; !exists {
				tableOrder = append(tableOrder, tblKey)
			}
			tableGroups[tblKey] = append(tableGroups[tblKey], domain.TemplateTableColumn{
				Key:   colKey,
				Label: humanizeKey(colKey),
			})
			continue
		}
		scalarKeys = append(scalarKeys, ph)
	}

	for _, ph := range scalarKeys {
		src, ftype, lbl := inferMasterSourceAndType(ph)
		field := domain.TemplateField{
			Key:         domain.SanitizeSnakeKey(ph),
			Label:       lbl,
			Type:        ftype,
			Required:    true,
			Source:      src,
			Placeholder: "{{" + ph + "}}",
		}
		if strings.HasPrefix(src, "master:") {
			idFields = append(idFields, field)
		} else {
			contentFields = append(contentFields, field)
		}
	}

	for _, tblKey := range tableOrder {
		cols := tableGroups[tblKey]
		contentFields = append(contentFields, domain.TemplateField{
			Key:      tblKey,
			Label:    humanizeKey(tblKey),
			Type:     domain.FieldTypeTable,
			Required: true,
			Source:   domain.FieldSourceAI,
			Columns:  cols,
			AIHint:   fmt.Sprintf("Susun baris tabel %s sesuai kolom yang ditentukan (%d kolom).", humanizeKey(tblKey), len(cols)),
		})
	}

	// Tambahkan placeholder tabel yang terdeteksi dari header tabel contoh bila ada
	_ = tables

	var sections []domain.TemplateSection
	if len(idFields) > 0 {
		sections = append(sections, domain.TemplateSection{
			Key:         "identitas",
			Title:       "Identitas Dokumen & Master Sekolah",
			Description: "Terisi otomatis dari master data guru, mapel, rombel, dan periode akademik.",
			Fields:      idFields,
		})
	}
	if len(contentFields) > 0 {
		sections = append(sections, domain.TemplateSection{
			Key:         "isi_perangkat",
			Title:       "Isi Utama Perangkat Pembelajaran",
			Description: "Kolom konten yang didiskusikan bersama AI dan ditinjau guru sebelum ekspor.",
			Fields:      contentFields,
		})
	}
	if len(sections) == 0 {
		sections = append(sections, domain.TemplateSection{
			Key:   "isi_perangkat",
			Title: "Isi Perangkat Pembelajaran",
			Fields: []domain.TemplateField{
				{Key: "uraian", Label: "Uraian Perangkat", Type: domain.FieldTypeParagraph, Source: domain.FieldSourceAI, Required: true},
			},
		})
	}

	return &domain.TemplateSchema{
		Version:              1,
		Mode:                 domain.TemplateModePlaceholder,
		DetectedPlaceholders: placeholders,
		Sections:             sections,
	}
}

func defaultIdentitySection() domain.TemplateSection {
	return domain.TemplateSection{
		Key:         "identitas",
		Title:       "Identitas Perangkat & Data Master Sekolah",
		Description: "Terisi otomatis dari master data guru, mata pelajaran, kelas, dan kalender sekolah.",
		Fields: []domain.TemplateField{
			{Key: "nama_sekolah", Label: "Satuan Pendidikan", Type: domain.FieldTypeText, Required: true, Source: domain.FieldSourceMasterSekolah},
			{Key: "mata_pelajaran", Label: "Mata Pelajaran", Type: domain.FieldTypeText, Required: true, Source: domain.FieldSourceMasterMapel},
			{Key: "guru_pengampu", Label: "Guru Pengampu", Type: domain.FieldTypeText, Required: true, Source: domain.FieldSourceMasterGuru},
			{Key: "tingkat_fase", Label: "Tingkat / Fase", Type: domain.FieldTypeText, Required: true, Source: domain.FieldSourceMasterTingkat},
			{Key: "kelas_target", Label: "Kelas / Rombel", Type: domain.FieldTypeText, Required: true, Source: domain.FieldSourceMasterKelas},
			{Key: "tahun_ajaran", Label: "Tahun Ajaran", Type: domain.FieldTypeText, Required: true, Source: domain.FieldSourceMasterTahun},
			{Key: "semester", Label: "Semester", Type: domain.FieldTypeText, Required: true, Source: domain.FieldSourceMasterSemester},
			{Key: "alokasi_waktu", Label: "Alokasi Waktu (JP)", Type: domain.FieldTypeText, Required: false, Source: domain.FieldSourceMasterAlokasi},
		},
	}
}

var sectionPrefixRegex = regexp.MustCompile(`^([A-Z]\.|[IVX]+\.|[0-9]+\.)\s+`)

func looksLikeHeadingParagraph(p parsedParagraph) bool {
	txt := strings.TrimSpace(p.Text)
	if txt == "" || len([]rune(txt)) > 110 {
		return false
	}
	if p.IsHeading {
		return true
	}
	if sectionPrefixRegex.MatchString(txt) && (p.IsBold || txt == strings.ToUpper(txt)) {
		return true
	}
	if p.IsBold && len(strings.Fields(txt)) <= 10 && !strings.HasSuffix(txt, ".") {
		return true
	}
	return false
}

func buildSchemaFromStructuredDoc(docType string, paragraphs []parsedParagraph, tables []parsedTable) *domain.TemplateSchema {
	sections := []domain.TemplateSection{defaultIdentitySection()}

	var contentFields []domain.TemplateField
	seenHeadings := make(map[string]bool)

	for _, p := range paragraphs {
		if p.InTable || !looksLikeHeadingParagraph(p) {
			continue
		}
		clean := strings.TrimSpace(p.Text)
		norm := strings.ToLower(clean)
		if seenHeadings[norm] {
			continue
		}
		seenHeadings[norm] = true
		if len(contentFields) < 12 {
			contentFields = append(contentFields, domain.TemplateField{
				Key:         domain.SanitizeSnakeKey(clean),
				Label:       clean,
				Type:        domain.FieldTypeParagraph,
				Required:    true,
				Source:      domain.FieldSourceAI,
				AIHint:      fmt.Sprintf("Susun bagian '%s' untuk dokumen %s sesuai gaya dokumen contoh sekolah.", clean, docType),
				SampleValue: fmt.Sprintf("Ringkasan dan uraian terstruktur untuk bagian %s.", clean),
			})
		}
	}

	seenTableSig := make(map[string]bool)
	tableCount := 0
	for _, tbl := range tables {
		if len(tbl.HeaderCells) == 0 {
			continue
		}
		var cols []domain.TemplateTableColumn
		var sigParts []string
		for ci, h := range tbl.HeaderCells {
			lbl := strings.TrimSpace(h)
			if lbl == "" {
				lbl = fmt.Sprintf("Kolom %d", ci+1)
			}
			// Bila header baris pertama terlihat seperti data spesifik (mis. "TP 7.1"), normalisasi label kolom agar generik
			if ci == 0 && strings.HasPrefix(strings.ToUpper(lbl), "TP ") {
				lbl = "Kode TP"
			}
			if ci == 1 && len([]rune(lbl)) > 40 {
				lbl = "Tujuan Pembelajaran / Uraian"
			}
			cKey := domain.SanitizeSnakeKey(lbl)
			if cKey == "" {
				cKey = fmt.Sprintf("kolom_%d", ci+1)
			}
			cols = append(cols, domain.TemplateTableColumn{
				Key:   cKey,
				Label: lbl,
			})
			sigParts = append(sigParts, strings.ToLower(lbl))
		}
		sig := strings.Join(sigParts, "|")
		if seenTableSig[sig] {
			continue
		}
		seenTableSig[sig] = true
		tableCount++
		if tableCount > 10 {
			break
		}

		sampleRow := make(map[string]string, len(cols))
		for ci, col := range cols {
			if ci < len(tbl.SampleRow) && strings.TrimSpace(tbl.SampleRow[ci]) != "" {
				sampleRow[col.Key] = strings.TrimSpace(tbl.SampleRow[ci])
			} else {
				sampleRow[col.Key] = fmt.Sprintf("Contoh isian %s", col.Label)
			}
		}

		title := fmt.Sprintf("Tabel %d (%s)", tableCount, cols[0].Label)
		if len(cols) >= 2 {
			title = fmt.Sprintf("Tabel %s - %s", cols[0].Label, cols[1].Label)
		}
		contentFields = append(contentFields, domain.TemplateField{
			Key:         fmt.Sprintf("tabel_%s_%d", domain.SanitizeSnakeKey(cols[0].Key), tableCount),
			Label:       title,
			Type:        domain.FieldTypeTable,
			Required:    true,
			Source:      domain.FieldSourceAI,
			Columns:     cols,
			SampleValue: []map[string]string{sampleRow},
			AIHint:      fmt.Sprintf("Isi tabel %s secara sistematis sesuai dokumen contoh sekolah.", title),
		})
	}

	if len(contentFields) == 0 {
		contentFields = append(contentFields,
			domain.TemplateField{
				Key:      "uraian_materi",
				Label:    "Uraian Materi & Capaian",
				Type:     domain.FieldTypeParagraph,
				Required: true,
				Source:   domain.FieldSourceAI,
			},
			domain.TemplateField{
				Key:      "tujuan_pembelajaran",
				Label:    "Tujuan Pembelajaran",
				Type:     domain.FieldTypeList,
				Required: true,
				Source:   domain.FieldSourceAI,
			},
		)
	}

	sections = append(sections, domain.TemplateSection{
		Key:         "struktur_dokumen",
		Title:       "Struktur Bagian & Tabel Dokumen",
		Description: "Terdeteksi otomatis dari dokumen contoh sekolah (mode contoh terstruktur).",
		Fields:      contentFields,
	})

	return &domain.TemplateSchema{
		Version:  1,
		Mode:     domain.TemplateModeStructuredExample,
		Sections: sections,
	}
}

func buildOutlineSummary(docType string, paragraphs []parsedParagraph, tables []parsedTable, placeholders []string) string {
	var b strings.Builder
	b.WriteString(fmt.Sprintf("Jenis: %s | Paragraf: %d | Tabel: %d\n", docType, len(paragraphs), len(tables)))
	if len(placeholders) > 0 {
		b.WriteString("Placeholder terdeteksi: ")
		b.WriteString(strings.Join(placeholders, ", "))
		b.WriteByte('\n')
	}
	b.WriteString("Heading & Garis Besar:\n")
	added := 0
	for _, p := range paragraphs {
		if p.InTable {
			continue
		}
		if p.IsHeading || p.IsBold || added < 12 {
			line := strings.TrimSpace(p.Text)
			if len([]rune(line)) > 140 {
				line = string([]rune(line)[:140]) + "..."
			}
			b.WriteString("- ")
			b.WriteString(line)
			b.WriteByte('\n')
			added++
		}
		if b.Len() > 3600 {
			break
		}
	}
	if len(tables) > 0 {
		b.WriteString("Contoh Header Tabel:\n")
		seen := make(map[string]bool)
		for _, tbl := range tables {
			if len(tbl.HeaderCells) == 0 {
				continue
			}
			sig := strings.Join(tbl.HeaderCells, " | ")
			if seen[sig] {
				continue
			}
			seen[sig] = true
			if len([]rune(sig)) > 180 {
				sig = string([]rune(sig)[:180]) + "..."
			}
			b.WriteString(fmt.Sprintf("- [%d baris] %s\n", tbl.RowCount, sig))
			if b.Len() > 5800 {
				break
			}
		}
	}
	res := b.String()
	if len(res) > 6000 {
		return res[:6000]
	}
	return res
}
