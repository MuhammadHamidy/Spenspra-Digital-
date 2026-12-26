package exporter

import (
	"archive/zip"
	"bytes"
	"encoding/xml"
	"errors"
	"fmt"
	"html"
	"io"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
)

const MaxTemplateXlsxBytes = 10 * 1024 * 1024 // 10 MB

var (
	xlsxRowRegex       = regexp.MustCompile(`(?s)<row\b([^>]*)>(.*?)</row>`)
	xlsxCellRegex      = regexp.MustCompile(`(?s)<c\b([^>]*?)(?:/>|>(.*?)</c>)`)
	xlsxAttrRefRegex   = regexp.MustCompile(`\br="([^"]*)"`)
	xlsxAttrStyleRegex = regexp.MustCompile(`\bs="([^"]*)"`)
	xlsxAttrTypeRegex  = regexp.MustCompile(`\bt="([^"]*)"`)
	xlsxValRegex       = regexp.MustCompile(`(?s)<v>(.*?)</v>`)
	xlsxInlineTRegex   = regexp.MustCompile(`(?s)<t\b[^>]*>(.*?)</t>`)
	xlsxDimRegex       = regexp.MustCompile(`<dimension\b[^>]*ref="[^"]*"[^>]*/?>`)
	xlsxMergeRegex     = regexp.MustCompile(`<mergeCell\b[^>]*ref="([^"]+)"[^>]*/?>`)
	cellCoordRegex     = regexp.MustCompile(`^([A-Z]+)(\d+)$`)
)

// ValidateXlsxZip memvalidasi struktur dasar & batas aman arsip XLSX.
func ValidateXlsxZip(raw []byte) error {
	if len(raw) == 0 {
		return errors.New("file template XLSX tidak boleh kosong")
	}
	if len(raw) > MaxTemplateXlsxBytes {
		return fmt.Errorf("ukuran file template XLSX maksimal %d MB", MaxTemplateXlsxBytes/(1024*1024))
	}
	zr, err := zip.NewReader(bytes.NewReader(raw), int64(len(raw)))
	if err != nil {
		return errors.New("file yang diunggah bukan arsip XLSX/ZIP yang valid")
	}
	var hasContentTypes, hasWorkbook, hasSheet bool
	var totalDeclared uint64
	for _, f := range zr.File {
		totalDeclared += f.UncompressedSize64
		if f.UncompressedSize64 > maxXMLEntryBytes || totalDeclared > maxTotalUnzippedBytes {
			return errors.New("isi arsip XLSX melebihi batas ukuran aman")
		}
		switch {
		case f.Name == "[Content_Types].xml":
			hasContentTypes = true
		case f.Name == "xl/workbook.xml":
			hasWorkbook = true
		case strings.HasPrefix(f.Name, "xl/worksheets/sheet") && strings.HasSuffix(f.Name, ".xml"):
			hasSheet = true
		}
	}
	if !hasContentTypes || !hasWorkbook || !hasSheet {
		return errors.New("arsip tidak memiliki struktur XLSX yang lengkap (workbook/worksheet tidak ditemukan)")
	}
	return nil
}

func readSharedStrings(zr *zip.Reader) ([]string, error) {
	for _, f := range zr.File {
		if f.Name != "xl/sharedStrings.xml" {
			continue
		}
		raw, err := readZipEntryLimited(f)
		if err != nil {
			return nil, err
		}
		type siText struct {
			T string `xml:"t"`
			R []struct {
				T string `xml:"t"`
			} `xml:"r"`
		}
		type sstDoc struct {
			SI []siText `xml:"si"`
		}
		var doc sstDoc
		if err := xml.Unmarshal(raw, &doc); err != nil {
			return nil, err
		}
		out := make([]string, 0, len(doc.SI))
		for _, si := range doc.SI {
			if len(si.R) > 0 {
				var b strings.Builder
				for _, run := range si.R {
					b.WriteString(run.T)
				}
				out = append(out, b.String())
			} else {
				out = append(out, si.T)
			}
		}
		return out, nil
	}
	return nil, nil
}

// ParseXlsxTemplate memindai penanda {{...}} di dalam seluruh sheet & sharedStrings XLSX.
func ParseXlsxTemplate(raw []byte, docType string) (*ParsedDocxTemplate, error) {
	if err := ValidateXlsxZip(raw); err != nil {
		return nil, err
	}
	zr, err := zip.NewReader(bytes.NewReader(raw), int64(len(raw)))
	if err != nil {
		return nil, err
	}

	seen := make(map[string]bool)
	placeholders := make([]string, 0)
	addFromText := func(txt string) {
		for _, m := range placeholderRegex.FindAllStringSubmatch(txt, -1) {
			if len(m) < 2 {
				continue
			}
			ph := strings.TrimSpace(m[1])
			if ph != "" && !seen[ph] {
				seen[ph] = true
				placeholders = append(placeholders, ph)
			}
		}
	}

	if ss, err := readSharedStrings(zr); err == nil {
		for _, s := range ss {
			addFromText(s)
		}
	}
	for _, f := range zr.File {
		if strings.HasPrefix(f.Name, "xl/worksheets/sheet") && strings.HasSuffix(f.Name, ".xml") {
			b, err := readZipEntryLimited(f)
			if err != nil {
				return nil, err
			}
			addFromText(html.UnescapeString(string(b)))
		}
	}
	sort.Strings(placeholders)

	schema := buildXlsxSchemaFromPlaceholders(placeholders, docType)
	return &ParsedDocxTemplate{
		Mode:           domain.TemplateModePlaceholder,
		Placeholders:   placeholders,
		OutlineSummary: fmt.Sprintf("Template XLSX %s dengan %d penanda", docType, len(placeholders)),
		Schema:         schema,
	}, nil
}

func buildXlsxSchemaFromPlaceholders(placeholders []string, docType string) *domain.TemplateSchema {
	scalars := make([]domain.TemplateField, 0)
	tableOrder := make([]string, 0)
	tableCols := make(map[string][]domain.TemplateTableColumn)
	tableColSeen := make(map[string]map[string]bool)

	for _, ph := range placeholders {
		if dot := strings.IndexByte(ph, '.'); dot > 0 {
			tKey := domain.SanitizeSnakeKey(ph[:dot])
			cKey := domain.SanitizeSnakeKey(ph[dot+1:])
			if tKey == "" || cKey == "" {
				continue
			}
			if _, ok := tableCols[tKey]; !ok {
				tableOrder = append(tableOrder, tKey)
				tableColSeen[tKey] = make(map[string]bool)
			}
			if !tableColSeen[tKey][cKey] {
				tableColSeen[tKey][cKey] = true
				tableCols[tKey] = append(tableCols[tKey], domain.TemplateTableColumn{
					Key:   cKey,
					Label: humanizeKey(cKey),
				})
			}
			continue
		}
		key := domain.SanitizeSnakeKey(ph)
		if key == "" {
			continue
		}
		scalars = append(scalars, domain.TemplateField{
			Key:      key,
			Label:    humanizeKey(key),
			Type:     domain.FieldTypeText,
			Required: false,
			Source:   inferDefaultFieldSource(key),
			Order:    len(scalars) + 1,
		})
	}

	sections := make([]domain.TemplateSection, 0, 2)
	if len(scalars) > 0 {
		sections = append(sections, domain.TemplateSection{
			Key:    "identitas_umum",
			Title:  "Identitas & Ringkasan " + docType,
			Order:  1,
			Fields: scalars,
		})
	}
	if len(tableOrder) > 0 {
		fields := make([]domain.TemplateField, 0, len(tableOrder))
		for i, tKey := range tableOrder {
			fields = append(fields, domain.TemplateField{
				Key:     tKey,
				Label:   humanizeKey(tKey),
				Type:    domain.FieldTypeTable,
				Source:  domain.FieldSourceAI,
				Columns: tableCols[tKey],
				Order:   i + 1,
			})
		}
		sections = append(sections, domain.TemplateSection{
			Key:    "tabel_dinamis",
			Title:  "Tabel Baris Berulang",
			Order:  2,
			Fields: fields,
		})
	}
	schema := &domain.TemplateSchema{
		Version:              1,
		Mode:                 domain.TemplateModePlaceholder,
		DetectedPlaceholders: placeholders,
		Sections:             sections,
	}
	if len(schema.Sections) == 0 {
		schema.Sections = []domain.TemplateSection{
			{
				Key:   "umum",
				Title: "Informasi Umum",
				Order: 1,
				Fields: []domain.TemplateField{
					{Key: "mapel", Label: "Mata Pelajaran", Type: domain.FieldTypeText, Source: domain.FieldSourceMasterMapel, Order: 1},
				},
			},
		}
	}
	return schema
}

// RenderTemplateXlsx mengisi penanda skalar & kloning baris tabel berulang pada workbook XLSX.
func RenderTemplateXlsx(sourceBytes []byte, values map[string]interface{}) ([]byte, error) {
	if err := ValidateXlsxZip(sourceBytes); err != nil {
		return nil, err
	}
	zr, err := zip.NewReader(bytes.NewReader(sourceBytes), int64(len(sourceBytes)))
	if err != nil {
		return nil, err
	}
	sharedStrings, _ := readSharedStrings(zr)

	var outBuf bytes.Buffer
	zw := zip.NewWriter(&outBuf)

	for _, f := range zr.File {
		// Hapus calcChain agar Excel tidak memunculkan peringatan rantai rumus lama
		if f.Name == "xl/calcChain.xml" {
			continue
		}
		raw, err := readZipEntryLimited(f)
		if err != nil {
			_ = zw.Close()
			return nil, err
		}
		if strings.HasPrefix(f.Name, "xl/worksheets/sheet") && strings.HasSuffix(f.Name, ".xml") {
			rendered, rErr := renderWorksheetXML(string(raw), sharedStrings, values)
			if rErr != nil {
				_ = zw.Close()
				return nil, fmt.Errorf("gagal mengisi worksheet %s: %w", f.Name, rErr)
			}
			if err := validateXMLWellFormed(rendered); err != nil {
				_ = zw.Close()
				return nil, fmt.Errorf("hasil XML %s tidak valid: %w", f.Name, err)
			}
			raw = []byte(rendered)
		}

		w, err := zw.Create(f.Name)
		if err != nil {
			_ = zw.Close()
			return nil, err
		}
		if _, err := io.Copy(w, bytes.NewReader(raw)); err != nil {
			_ = zw.Close()
			return nil, err
		}
	}

	if err := zw.Close(); err != nil {
		return nil, err
	}
	return outBuf.Bytes(), nil
}

type parsedXlsxCell struct {
	ColRef string
	Style  string
	Type   string
	RawVal string // teks asli (sudah di-resolve dari sharedStrings bila t="s")
	IsNum  bool
	Orig   string
}

func parseRowCells(rowInner string, sharedStrings []string) []parsedXlsxCell {
	matches := xlsxCellRegex.FindAllStringSubmatch(rowInner, -1)
	cells := make([]parsedXlsxCell, 0, len(matches))
	for _, m := range matches {
		attrs := m[1]
		body := ""
		if len(m) > 2 {
			body = m[2]
		}
		ref := ""
		if rm := xlsxAttrRefRegex.FindStringSubmatch(attrs); len(rm) > 1 {
			ref = rm[1]
		}
		colLetters := ref
		if cm := cellCoordRegex.FindStringSubmatch(ref); len(cm) > 1 {
			colLetters = cm[1]
		}
		style := ""
		if sm := xlsxAttrStyleRegex.FindStringSubmatch(attrs); len(sm) > 1 {
			style = sm[1]
		}
		ctype := ""
		if tm := xlsxAttrTypeRegex.FindStringSubmatch(attrs); len(tm) > 1 {
			ctype = tm[1]
		}
		val := ""
		isNum := false
		switch ctype {
		case "s":
			if vm := xlsxValRegex.FindStringSubmatch(body); len(vm) > 1 {
				if idx, err := strconv.Atoi(strings.TrimSpace(vm[1])); err == nil && idx >= 0 && idx < len(sharedStrings) {
					val = sharedStrings[idx]
				}
			}
		case "inlineStr":
			var b strings.Builder
			for _, tm := range xlsxInlineTRegex.FindAllStringSubmatch(body, -1) {
				if len(tm) > 1 {
					b.WriteString(html.UnescapeString(tm[1]))
				}
			}
			val = b.String()
		default:
			if vm := xlsxValRegex.FindStringSubmatch(body); len(vm) > 1 {
				val = html.UnescapeString(vm[1])
				if ctype == "" {
					isNum = true
				}
			}
		}
		cells = append(cells, parsedXlsxCell{
			ColRef: colLetters,
			Style:  style,
			Type:   ctype,
			RawVal: val,
			IsNum:  isNum,
			Orig:   m[0],
		})
	}
	return cells
}

func formatXlsxCell(colLetters string, rowNum int, style string, val string) string {
	ref := fmt.Sprintf("%s%d", colLetters, rowNum)
	styleAttr := ""
	if style != "" {
		styleAttr = fmt.Sprintf(` s="%s"`, xmlEscape(style))
	}
	trimmed := strings.TrimSpace(val)
	if trimmed != "" {
		if _, err := strconv.ParseFloat(trimmed, 64); err == nil && !strings.HasPrefix(trimmed, "0") || trimmed == "0" {
			// Angka murni (bukan NIP yang diawali 0 atau panjang > 15 digit)
			if len(trimmed) <= 14 {
				return fmt.Sprintf(`<c r="%s"%s><v>%s</v></c>`, ref, styleAttr, xmlEscape(trimmed))
			}
		}
	}
	if val == "" {
		return fmt.Sprintf(`<c r="%s"%s/>`, ref, styleAttr)
	}
	preserve := ""
	if strings.HasPrefix(val, " ") || strings.HasSuffix(val, " ") || strings.Contains(val, "\n") {
		preserve = ` xml:space="preserve"`
	}
	return fmt.Sprintf(`<c r="%s"%s t="inlineStr"><is><t%s>%s</t></is></c>`, ref, styleAttr, preserve, xmlEscape(val))
}

func inferDefaultFieldSource(key string) string {
	switch strings.ToLower(strings.TrimSpace(key)) {
	case "nama_sekolah", "sekolah":
		return domain.FieldSourceMasterSekolah
	case "mapel", "mata_pelajaran":
		return domain.FieldSourceMasterMapel
	case "guru_nama", "guru", "guru_pengampu":
		return domain.FieldSourceMasterGuru
	case "guru_nip", "nip_guru":
		return domain.FieldSourceMasterNIPGuru
	case "kelas", "kelas_romawi", "rombel_daftar":
		return domain.FieldSourceMasterKelas
	case "tingkat", "fase":
		return domain.FieldSourceMasterTingkat
	case "tahun_ajaran":
		return domain.FieldSourceMasterTahun
	case "semester":
		return domain.FieldSourceMasterSemester
	case "jp_per_minggu", "alokasi_waktu_semester":
		return domain.FieldSourceMasterAlokasi
	case "kepsek_nama", "kepala_sekolah":
		return domain.FieldSourceMasterKepsek
	case "kepsek_nip", "nip_kepala_sekolah":
		return domain.FieldSourceMasterNIPKepsek
	default:
		return domain.FieldSourceAI
	}
}

func formatScalarForDoc(v interface{}) string {
	return formatValueForWord(v)
}

func lookupValueAsString(key string, globalValues, rowValues map[string]interface{}) (string, bool) {
	rawKey := strings.TrimSpace(key)
	snake := domain.SanitizeSnakeKey(rawKey)
	if rowValues != nil {
		if v, ok := rowValues[rawKey]; ok {
			return formatScalarForDoc(v), true
		}
		if dot := strings.IndexByte(rawKey, '.'); dot > 0 {
			col := domain.SanitizeSnakeKey(rawKey[dot+1:])
			if v, ok := rowValues[col]; ok {
				return formatScalarForDoc(v), true
			}
		}
		if v, ok := rowValues[snake]; ok {
			return formatScalarForDoc(v), true
		}
	}
	if globalValues != nil {
		if v, ok := globalValues[rawKey]; ok {
			return formatScalarForDoc(v), true
		}
		if v, ok := globalValues[snake]; ok {
			return formatScalarForDoc(v), true
		}
	}
	return "", false
}

func replaceXlsxPlaceholdersInText(txt string, globalValues, rowValues map[string]interface{}) string {
	if !strings.Contains(txt, "{{") {
		return txt
	}
	return placeholderRegex.ReplaceAllStringFunc(txt, func(match string) string {
		sub := placeholderRegex.FindStringSubmatch(match)
		if len(sub) < 2 {
			return ""
		}
		val, ok := lookupValueAsString(sub[1], globalValues, rowValues)
		if !ok {
			return ""
		}
		return val
	})
}

func renderWorksheetXML(xmlStr string, sharedStrings []string, values map[string]interface{}) (string, error) {
	sdStart := strings.Index(xmlStr, "<sheetData")
	if sdStart < 0 {
		return xmlStr, nil
	}
	sdOpenEnd := strings.IndexByte(xmlStr[sdStart:], '>')
	if sdOpenEnd < 0 {
		return xmlStr, nil
	}
	sdOpenEnd += sdStart
	if xmlStr[sdOpenEnd-1] == '/' {
		return xmlStr, nil
	}
	sdClose := strings.Index(xmlStr[sdOpenEnd+1:], "</sheetData>")
	if sdClose < 0 {
		return xmlStr, nil
	}
	sdClose += sdOpenEnd + 1

	inner := xmlStr[sdOpenEnd+1 : sdClose]
	rowMatches := xlsxRowRegex.FindAllStringSubmatch(inner, -1)

	type shiftEntry struct {
		origRow int
		newStart int
		delta   int
	}
	shifts := make([]shiftEntry, 0)

	var newRows strings.Builder
	curRow := 0

	for _, rm := range rowMatches {
		attrs := rm[1]
		rowInner := rm[2]
		origRow := curRow + 1
		if am := xlsxAttrRefRegex.FindStringSubmatch(attrs); len(am) > 1 {
			if n, err := strconv.Atoi(am[1]); err == nil && n > 0 {
				origRow = n
			}
		}
		cells := parseRowCells(rowInner, sharedStrings)

		// Deteksi apakah baris ini adalah template baris berulang {{tableKey.colKey}}
		matchedTableKey := ""
		for _, c := range cells {
			for _, m := range placeholderRegex.FindAllStringSubmatch(c.RawVal, -1) {
				if len(m) < 2 {
					continue
				}
				ph := strings.TrimSpace(m[1])
				if dot := strings.IndexByte(ph, '.'); dot > 0 {
					tKey := domain.SanitizeSnakeKey(ph[:dot])
					if _, exists := values[tKey]; exists {
						matchedTableKey = tKey
						break
					}
					if _, existsRaw := values[ph[:dot]]; existsRaw {
						matchedTableKey = ph[:dot]
						break
					}
				}
			}
			if matchedTableKey != "" {
				break
			}
		}

		// Strip r="..." dari atribut agar bisa diganti nomor baris baru
		cleanAttrs := strings.TrimSpace(xlsxAttrRefRegex.ReplaceAllString(attrs, ""))
		attrPrefix := ""
		if cleanAttrs != "" {
			attrPrefix = " " + cleanAttrs
		}

		if matchedTableKey != "" {
			rowsData := normalizeTableRows(values[matchedTableKey])
			if len(rowsData) == 0 {
				curRow++
				newRows.WriteString(fmt.Sprintf(`<row r="%d"%s>`, curRow, attrPrefix))
				for _, c := range cells {
					if c.ColRef == "" {
						continue
					}
					newRows.WriteString(formatXlsxCell(c.ColRef, curRow, c.Style, ""))
				}
				newRows.WriteString(`</row>`)
				continue
			}

			startNew := curRow + 1
			for _, rMap := range rowsData {
				curRow++
				rowScoped := make(map[string]interface{}, len(rMap)*2)
				for rk, rv := range rMap {
					rowScoped[matchedTableKey+"."+rk] = rv
					rowScoped[domain.SanitizeSnakeKey(rk)] = rv
				}
				newRows.WriteString(fmt.Sprintf(`<row r="%d"%s>`, curRow, attrPrefix))
				for _, c := range cells {
					if c.ColRef == "" {
						continue
					}
					val := replaceXlsxPlaceholdersInText(c.RawVal, values, rowScoped)
					newRows.WriteString(formatXlsxCell(c.ColRef, curRow, c.Style, val))
				}
				newRows.WriteString(`</row>`)
			}
			if len(rowsData) > 1 {
				shifts = append(shifts, shiftEntry{origRow: origRow, newStart: startNew, delta: len(rowsData) - 1})
			}
			continue
		}

		// Baris biasa (skalar atau header/footer)
		curRow++
		newRows.WriteString(fmt.Sprintf(`<row r="%d"%s>`, curRow, attrPrefix))
		for _, c := range cells {
			if c.ColRef == "" {
				continue
			}
			// Bila sel berisi formula atau tidak ada placeholder, pertahankan atau ganti ref saja
			if strings.Contains(c.Orig, "<f") {
				updated := xlsxAttrRefRegex.ReplaceAllString(c.Orig, fmt.Sprintf(`r="%s%d"`, c.ColRef, curRow))
				newRows.WriteString(updated)
				continue
			}
			if strings.Contains(c.RawVal, "{{") {
				val := replaceXlsxPlaceholdersInText(c.RawVal, values, nil)
				newRows.WriteString(formatXlsxCell(c.ColRef, curRow, c.Style, val))
				continue
			}
			if c.IsNum {
				newRows.WriteString(formatXlsxCell(c.ColRef, curRow, c.Style, c.RawVal))
			} else if c.Type == "s" || c.Type == "inlineStr" {
				newRows.WriteString(formatXlsxCell(c.ColRef, curRow, c.Style, c.RawVal))
			} else {
				updated := xlsxAttrRefRegex.ReplaceAllString(c.Orig, fmt.Sprintf(`r="%s%d"`, c.ColRef, curRow))
				newRows.WriteString(updated)
			}
		}
		newRows.WriteString(`</row>`)
	}

	prefix := xmlStr[:sdOpenEnd+1]
	suffix := xmlStr[sdClose:]

	// Geser referensi <mergeCell> jika berada di bawah baris yang dikloning
	if len(shifts) > 0 {
		totalDelta := 0
		for _, sh := range shifts {
			totalDelta += sh.delta
		}
		suffix = xlsxMergeRegex.ReplaceAllStringFunc(suffix, func(m string) string {
			sub := xlsxMergeRegex.FindStringSubmatch(m)
			if len(sub) < 2 {
				return m
			}
			parts := strings.Split(sub[1], ":")
			if len(parts) != 2 {
				return m
			}
			p1 := cellCoordRegex.FindStringSubmatch(parts[0])
			p2 := cellCoordRegex.FindStringSubmatch(parts[1])
			if len(p1) < 3 || len(p2) < 3 {
				return m
			}
			r1, e1 := strconv.Atoi(p1[2])
			r2, e2 := strconv.Atoi(p2[2])
			if e1 != nil || e2 != nil {
				return m
			}
			d1, d2 := 0, 0
			for _, sh := range shifts {
				if r1 > sh.origRow {
					d1 += sh.delta
				}
				if r2 > sh.origRow {
					d2 += sh.delta
				}
			}
			newRef := fmt.Sprintf("%s%d:%s%d", p1[1], r1+d1, p2[1], r2+d2)
			return fmt.Sprintf(`<mergeCell ref="%s"/>`, newRef)
		})
		_ = totalDelta
	}

	// Perbarui <dimension> agar mencerminkan jumlah baris akhir
	if curRow > 0 {
		prefix = xlsxDimRegex.ReplaceAllString(prefix, fmt.Sprintf(`<dimension ref="A1:AF%d"/>`, curRow))
	}

	return prefix + newRows.String() + suffix, nil
}

// RenderTemplateBytes memilih renderer XLSX atau DOCX berdasarkan FileFormat template.
func RenderTemplateBytes(
	tpl *domain.DocumentTemplate,
	doc *domain.TeachingDocument,
	schema *domain.TemplateSchema,
	rawValues map[string]interface{},
) (ext string, contentType string, payload []byte, err error) {
	if tpl == nil {
		return "", "", nil, errors.New("template dokumen tidak ditemukan")
	}
	values := ResolveTemplateValues(doc, schema, rawValues)
	format := strings.ToLower(strings.TrimSpace(tpl.FileFormat))
	if format == "" {
		if strings.EqualFold(filepath.Ext(tpl.SourceFileName), ".xlsx") {
			format = domain.TemplateFormatXlsx
		} else {
			format = domain.TemplateFormatDocx
		}
	}
	if format == domain.TemplateFormatXlsx {
		raw, rErr := RenderTemplateXlsx(tpl.SourceDocxBytes, values)
		if rErr != nil {
			return "", "", nil, rErr
		}
		return ".xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", raw, nil
	}
	raw, rErr := RenderTemplateDocx(tpl, doc, schema, rawValues)
	if rErr != nil {
		return "", "", nil, rErr
	}
	return ".docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", raw, nil
}
