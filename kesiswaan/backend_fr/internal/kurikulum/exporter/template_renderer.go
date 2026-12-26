package exporter

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"encoding/xml"
	"errors"
	"fmt"
	"html"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
)

var (
	wordRunRegex  = regexp.MustCompile(`(?s)<w:r\b[^>]*>.*?</w:r>`)
	wordRPrRegex  = regexp.MustCompile(`(?s)<w:rPr\b[^>]*>.*?</w:rPr>`)
	wordTextRegex = regexp.MustCompile(`(?s)<w:t\b[^>]*>(.*?)</w:t>`)
)

// ResolveTemplateValues menggabungkan isian guru/AI dengan nilai otomatis dari master data dokumen.
func ResolveTemplateValues(doc *domain.TeachingDocument, schema *domain.TemplateSchema, rawValues map[string]interface{}) map[string]interface{} {
	out := make(map[string]interface{}, len(rawValues)+8)
	for k, v := range rawValues {
		out[k] = v
	}

	var content domain.TeachingDocumentContent
	if doc != nil && len(doc.ContentJSON) > 0 {
		_ = json.Unmarshal(doc.ContentJSON, &content)
	}

	resolveMaster := func(source string) string {
		if doc == nil {
			if source == domain.FieldSourceMasterSekolah {
				return "SMP Negeri 1 Prambon"
			}
			return ""
		}
		switch strings.ToLower(strings.TrimSpace(source)) {
		case domain.FieldSourceMasterSekolah:
			return "SMP Negeri 1 Prambon"
		case domain.FieldSourceMasterMapel:
			if strings.TrimSpace(doc.SubjectName) != "" {
				return doc.SubjectName
			}
			return doc.SubjectCode
		case domain.FieldSourceMasterGuru:
			return doc.TeacherName
		case domain.FieldSourceMasterNIPGuru:
			return content.Identitas.GuruNIP
		case domain.FieldSourceMasterKelas:
			if strings.TrimSpace(doc.ClassTargets) != "" {
				return doc.ClassTargets
			}
			if doc.GradeLevel != "" {
				return "Kelas " + doc.GradeLevel
			}
			return ""
		case domain.FieldSourceMasterTingkat:
			if strings.TrimSpace(content.Identitas.Fase) != "" {
				return fmt.Sprintf("Kelas %s (%s)", doc.GradeLevel, content.Identitas.Fase)
			}
			return doc.GradeLevel
		case domain.FieldSourceMasterTahun:
			return doc.AcademicYear
		case domain.FieldSourceMasterSemester:
			return doc.Semester
		case domain.FieldSourceMasterAlokasi:
			return content.Identitas.AlokasiWaktu
		default:
			return ""
		}
	}

	if schema != nil {
		for _, sec := range schema.Sections {
			for _, f := range sec.Fields {
				if !strings.HasPrefix(f.Source, "master:") {
					continue
				}
				existing, ok := out[f.Key]
				if ok && strings.TrimSpace(fmt.Sprintf("%v", existing)) != "" && fmt.Sprintf("%v", existing) != "<nil>" {
					continue
				}
				if val := strings.TrimSpace(resolveMaster(f.Source)); val != "" {
					out[f.Key] = val
				}
			}
		}
	}
	return out
}

// BuildSampleValues menyusun data contoh realistis untuk pratinjau template oleh Admin/Wakakur.
func BuildSampleValues(schema *domain.TemplateSchema, docType string) map[string]interface{} {
	values := make(map[string]interface{})
	if schema == nil {
		return values
	}
	now := time.Now()
	defYear := fmt.Sprintf("%d/%d", now.Year()-1, now.Year())
	defSem := "GENAP"
	if now.Month() >= time.July {
		defYear = fmt.Sprintf("%d/%d", now.Year(), now.Year()+1)
		defSem = "GANJIL"
	}
	sampleMaster := map[string]string{
		domain.FieldSourceMasterSekolah:  "SMP Negeri 1 Prambon",
		domain.FieldSourceMasterMapel:    "Informatika",
		domain.FieldSourceMasterGuru:     "Guru Mata Pelajaran (Contoh)",
		domain.FieldSourceMasterNIPGuru:  "198501012010011001",
		domain.FieldSourceMasterKelas:    "VII-A, VII-B",
		domain.FieldSourceMasterTingkat:  "Kelas VII / Fase D",
		domain.FieldSourceMasterTahun:    defYear,
		domain.FieldSourceMasterSemester: defSem,
		domain.FieldSourceMasterAlokasi:  "2 x 40 Menit (2 JP)",
	}

	for _, sec := range schema.Sections {
		for _, f := range sec.Fields {
			if f.SampleValue != nil {
				values[f.Key] = f.SampleValue
				continue
			}
			if mv, ok := sampleMaster[f.Source]; ok {
				values[f.Key] = mv
				continue
			}
			switch f.Type {
			case domain.FieldTypeList:
				values[f.Key] = []string{
					fmt.Sprintf("Poin contoh 1 untuk %s", f.Label),
					fmt.Sprintf("Poin contoh 2 untuk %s", f.Label),
				}
			case domain.FieldTypeTable:
				row := make(map[string]string, len(f.Columns))
				for _, col := range f.Columns {
					row[col.Key] = fmt.Sprintf("Contoh %s", col.Label)
				}
				values[f.Key] = []map[string]string{row}
			case domain.FieldTypeText:
				values[f.Key] = fmt.Sprintf("Contoh %s (%s)", f.Label, docType)
			default:
				values[f.Key] = fmt.Sprintf("Contoh uraian untuk %s pada perangkat pembelajaran %s SMP Negeri 1 Prambon.", f.Label, docType)
			}
		}
	}
	return values
}

// RenderTemplateDocx menghasilkan file DOCX akhir mengikuti template sekolah yang dipilih.
func RenderTemplateDocx(
	tpl *domain.DocumentTemplate,
	doc *domain.TeachingDocument,
	schema *domain.TemplateSchema,
	rawValues map[string]interface{},
) ([]byte, error) {
	if tpl == nil {
		return nil, errors.New("template dokumen tidak ditemukan")
	}
	if len(tpl.SourceDocxBytes) == 0 {
		return nil, errors.New("berkas sumber DOCX template tidak tersedia")
	}
	values := ResolveTemplateValues(doc, schema, rawValues)

	mode := tpl.TemplateMode
	if schema != nil && strings.TrimSpace(schema.Mode) != "" {
		mode = schema.Mode
	}
	if domain.NormalizeTemplateMode(mode) == domain.TemplateModePlaceholder {
		return renderPlaceholderDocx(tpl.SourceDocxBytes, schema, values)
	}
	return renderStructuredExampleDocx(tpl, doc, schema, values)
}

func renderPlaceholderDocx(sourceBytes []byte, schema *domain.TemplateSchema, values map[string]interface{}) ([]byte, error) {
	zr, err := zip.NewReader(bytes.NewReader(sourceBytes), int64(len(sourceBytes)))
	if err != nil {
		return nil, err
	}

	var outBuf bytes.Buffer
	zw := zip.NewWriter(&outBuf)

	for _, f := range zr.File {
		raw, err := readZipEntryLimited(f)
		if err != nil {
			_ = zw.Close()
			return nil, err
		}

		isMainOrHF := f.Name == "word/document.xml" ||
			(strings.HasPrefix(f.Name, "word/header") && strings.HasSuffix(f.Name, ".xml")) ||
			(strings.HasPrefix(f.Name, "word/footer") && strings.HasSuffix(f.Name, ".xml"))

		if isMainOrHF {
			rendered, err := replacePlaceholdersInWordXML(string(raw), schema, values)
			if err != nil {
				_ = zw.Close()
				return nil, fmt.Errorf("gagal mengisi placeholder pada %s: %w", f.Name, err)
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
		if _, err := w.Write(raw); err != nil {
			_ = zw.Close()
			return nil, err
		}
	}

	if err := zw.Close(); err != nil {
		return nil, err
	}
	return outBuf.Bytes(), nil
}

type xmlSpan struct {
	start int
	end   int
}

func isWordTagStart(s string, pos int, tag string) (isSelfClosing bool, matched bool) {
	if !strings.HasPrefix(s[pos:], "<"+tag) {
		return false, false
	}
	after := pos + 1 + len(tag)
	if after >= len(s) {
		return false, false
	}
	ch := s[after]
	if ch != '>' && ch != ' ' && ch != '\t' && ch != '\n' && ch != '\r' && ch != '/' {
		return false, false
	}
	gt := strings.IndexByte(s[pos:], '>')
	if gt < 0 {
		return false, false
	}
	return s[pos+gt-1] == '/', true
}

// findOuterXMLBlocks menemukan blok XML top-level (tidak saling tumpang tindih) untuk tag tertentu (mis. w:tr atau w:p).
func findOuterXMLBlocks(s, tag string) []xmlSpan {
	var spans []xmlSpan
	openTagPrefix := "<" + tag
	closeTag := "</" + tag + ">"
	n := len(s)
	i := 0
	for i < n {
		idx := strings.Index(s[i:], openTagPrefix)
		if idx < 0 {
			break
		}
		start := i + idx
		selfClosing, ok := isWordTagStart(s, start, tag)
		if !ok {
			i = start + len(openTagPrefix)
			continue
		}
		gt := strings.IndexByte(s[start:], '>')
		if gt < 0 {
			break
		}
		if selfClosing {
			spans = append(spans, xmlSpan{start: start, end: start + gt + 1})
			i = start + gt + 1
			continue
		}

		depth := 1
		cur := start + gt + 1
		foundEnd := -1
		for cur < n {
			nextOpen := strings.Index(s[cur:], openTagPrefix)
			nextClose := strings.Index(s[cur:], closeTag)
			if nextClose < 0 {
				break
			}
			if nextOpen >= 0 && nextOpen < nextClose {
				openPos := cur + nextOpen
				sc, ok2 := isWordTagStart(s, openPos, tag)
				gt2 := strings.IndexByte(s[openPos:], '>')
				if ok2 && gt2 >= 0 {
					if !sc {
						depth++
					}
					cur = openPos + gt2 + 1
					continue
				}
				cur = openPos + len(openTagPrefix)
				continue
			}

			closePos := cur + nextClose
			depth--
			cur = closePos + len(closeTag)
			if depth == 0 {
				foundEnd = cur
				break
			}
		}

		if foundEnd > start {
			spans = append(spans, xmlSpan{start: start, end: foundEnd})
			i = foundEnd
		} else {
			i = start + gt + 1
		}
	}
	return spans
}

func extractTableFields(schema *domain.TemplateSchema) map[string]domain.TemplateField {
	res := make(map[string]domain.TemplateField)
	if schema == nil {
		return res
	}
	for _, sec := range schema.Sections {
		for _, f := range sec.Fields {
			if f.Type == domain.FieldTypeTable {
				res[f.Key] = f
			}
		}
	}
	return res
}

func normalizeTableRows(raw interface{}) []map[string]interface{} {
	if raw == nil {
		return nil
	}
	b, err := json.Marshal(raw)
	if err != nil {
		return nil
	}
	var rows []map[string]interface{}
	if err := json.Unmarshal(b, &rows); err == nil {
		return rows
	}
	return nil
}

func replacePlaceholdersInWordXML(xmlStr string, schema *domain.TemplateSchema, values map[string]interface{}) (string, error) {
	tableFields := extractTableFields(schema)

	// Langkah 1: Kloning baris tabel <w:tr> bila ada placeholder baris tabel (mis. {{rubrik.aspek}})
	trSpans := findOuterXMLBlocks(xmlStr, "w:tr")
	var step1 strings.Builder
	last := 0
	for _, sp := range trSpans {
		step1.WriteString(xmlStr[last:sp.start])
		rowXML := xmlStr[sp.start:sp.end]

		// Gabungkan teks seluruh paragraf di dalam row untuk mendeteksi {{tbl.col}} bahkan jika run terpecah Word
		rowText := collectRowParagraphText(rowXML)
		matches := placeholderRegex.FindAllStringSubmatch(rowText, -1)
		matchedTableKey := ""
		for _, m := range matches {
			if len(m) < 2 {
				continue
			}
			ph := strings.TrimSpace(m[1])
			if dot := strings.IndexByte(ph, '.'); dot > 0 {
				tKey := domain.SanitizeSnakeKey(ph[:dot])
				if _, isTable := tableFields[tKey]; isTable {
					matchedTableKey = tKey
					break
				}
				if rows := normalizeTableRows(values[tKey]); len(rows) > 0 {
					matchedTableKey = tKey
					break
				}
			}
		}

		if matchedTableKey != "" {
			rows := normalizeTableRows(values[matchedTableKey])
			if len(rows) == 0 {
				step1.WriteString(substituteParagraphsInXML(rowXML, values, nil))
			} else {
				for _, rMap := range rows {
					rowScoped := make(map[string]interface{}, len(rMap))
					for rk, rv := range rMap {
						rowScoped[matchedTableKey+"."+rk] = rv
						rowScoped[domain.SanitizeSnakeKey(rk)] = rv
					}
					step1.WriteString(substituteParagraphsInXML(rowXML, values, rowScoped))
				}
			}
		} else {
			step1.WriteString(rowXML)
		}
		last = sp.end
	}
	step1.WriteString(xmlStr[last:])

	// Langkah 2: Ganti seluruh placeholder pada tingkat paragraf <w:p> (menggabungkan run yang terpecah)
	out := substituteParagraphsInXML(step1.String(), values, nil)
	return out, nil
}

func collectRowParagraphText(rowXML string) string {
	var b strings.Builder
	for _, sp := range findOuterXMLBlocks(rowXML, "w:p") {
		pXML := rowXML[sp.start:sp.end]
		b.WriteString(extractJoinedRunText(pXML))
		b.WriteByte('\n')
	}
	return b.String()
}

func extractJoinedRunText(pXML string) string {
	runs := wordRunRegex.FindAllString(pXML, -1)
	var b strings.Builder
	for _, r := range runs {
		for _, tm := range wordTextRegex.FindAllStringSubmatch(r, -1) {
			if len(tm) > 1 {
				b.WriteString(html.UnescapeString(tm[1]))
			}
		}
	}
	return b.String()
}

func substituteParagraphsInXML(xmlFragment string, globalValues, rowValues map[string]interface{}) string {
	pSpans := findOuterXMLBlocks(xmlFragment, "w:p")
	if len(pSpans) == 0 {
		return xmlFragment
	}
	var b strings.Builder
	last := 0
	for _, sp := range pSpans {
		b.WriteString(xmlFragment[last:sp.start])
		b.WriteString(replacePlaceholdersInParagraph(xmlFragment[sp.start:sp.end], globalValues, rowValues))
		last = sp.end
	}
	b.WriteString(xmlFragment[last:])
	return b.String()
}

func replacePlaceholdersInParagraph(pXML string, globalValues, rowValues map[string]interface{}) string {
	joined := extractJoinedRunText(pXML)
	if !strings.Contains(joined, "{{") {
		return pXML
	}
	if !placeholderRegex.MatchString(joined) {
		return pXML
	}

	replaced := placeholderRegex.ReplaceAllStringFunc(joined, func(match string) string {
		sub := placeholderRegex.FindStringSubmatch(match)
		if len(sub) < 2 {
			return match
		}
		rawKey := strings.TrimSpace(sub[1])
		normKey := domain.SanitizeSnakeKey(rawKey)
		if rowValues != nil {
			if v, ok := rowValues[rawKey]; ok {
				return formatValueForWord(v)
			}
			if dot := strings.IndexByte(rawKey, '.'); dot > 0 {
				tKey := domain.SanitizeSnakeKey(rawKey[:dot])
				cKey := domain.SanitizeSnakeKey(rawKey[dot+1:])
				if v, ok := rowValues[tKey+"."+cKey]; ok {
					return formatValueForWord(v)
				}
				if v, ok := rowValues[cKey]; ok {
					return formatValueForWord(v)
				}
			}
		}
		if v, ok := globalValues[rawKey]; ok {
			return formatValueForWord(v)
		}
		if v, ok := globalValues[normKey]; ok {
			return formatValueForWord(v)
		}
		return ""
	})

	runLocs := wordRunRegex.FindAllStringIndex(pXML, -1)
	if len(runLocs) == 0 {
		return pXML
	}

	firstRunXML := pXML[runLocs[0][0]:runLocs[0][1]]
	firstRPr := wordRPrRegex.FindString(firstRunXML)
	newRun := buildSingleWordRun(replaced, firstRPr)

	var out strings.Builder
	out.WriteString(pXML[:runLocs[0][0]])
	out.WriteString(newRun)
	out.WriteString(pXML[runLocs[len(runLocs)-1][1]:])
	return out.String()
}

func buildSingleWordRun(text, rPr string) string {
	lines := strings.Split(strings.ReplaceAll(text, "\r\n", "\n"), "\n")
	var inner strings.Builder
	for i, line := range lines {
		if i > 0 {
			inner.WriteString("<w:br/>")
		}
		inner.WriteString(`<w:t xml:space="preserve">`)
		inner.WriteString(xmlEscape(line))
		inner.WriteString(`</w:t>`)
	}
	return `<w:r>` + rPr + inner.String() + `</w:r>`
}

func formatValueForWord(v interface{}) string {
	if v == nil {
		return ""
	}
	switch val := v.(type) {
	case string:
		return strings.TrimSpace(val)
	case []string:
		var lines []string
		for idx, it := range val {
			it = strings.TrimSpace(it)
			if it != "" {
				lines = append(lines, fmt.Sprintf("%d. %s", idx+1, it))
			}
		}
		return strings.Join(lines, "\n")
	case []interface{}:
		var lines []string
		for idx, rawIt := range val {
			s := strings.TrimSpace(fmt.Sprintf("%v", rawIt))
			if s != "" && s != "<nil>" {
				lines = append(lines, fmt.Sprintf("%d. %s", idx+1, s))
			}
		}
		return strings.Join(lines, "\n")
	default:
		return strings.TrimSpace(fmt.Sprintf("%v", val))
	}
}

func renderStructuredExampleDocx(
	tpl *domain.DocumentTemplate,
	doc *domain.TeachingDocument,
	schema *domain.TemplateSchema,
	values map[string]interface{},
) ([]byte, error) {
	zr, err := zip.NewReader(bytes.NewReader(tpl.SourceDocxBytes), int64(len(tpl.SourceDocxBytes)))
	if err != nil {
		return nil, err
	}

	var docOpenTag = `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">`
	var sectPrXML = `<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>`

	for _, f := range zr.File {
		if f.Name == "word/document.xml" {
			origRaw, err := readZipEntryLimited(f)
			if err == nil {
				orig := string(origRaw)
				if start := strings.Index(orig, "<w:document"); start >= 0 {
					if gt := strings.IndexByte(orig[start:], '>'); gt >= 0 {
						docOpenTag = orig[start : start+gt+1]
					}
				}
				if spans := findOuterXMLBlocks(orig, "w:sectPr"); len(spans) > 0 {
					last := spans[len(spans)-1]
					sectPrXML = orig[last.start:last.end]
				}
			}
			break
		}
	}

	var body strings.Builder
	title := tpl.Name
	docType := tpl.DocType
	if doc != nil {
		if strings.TrimSpace(doc.Title) != "" {
			title = doc.Title
		}
		if strings.TrimSpace(doc.DocType) != "" {
			docType = doc.DocType
		}
	}

	schoolName := strings.TrimSpace(formatValueForWord(values["nama_sekolah"]))
	if schoolName == "" {
		schoolName = "Satuan Pendidikan"
	}
	dinasHeader := strings.TrimSpace(formatValueForWord(values["dinas_pendidikan"]))
	if dinasHeader != "" {
		body.WriteString(wordParagraph(strings.ToUpper(dinasHeader), true, true, 22))
	}
	body.WriteString(wordParagraph(strings.ToUpper(schoolName), true, true, 28))
	if addr := strings.TrimSpace(formatValueForWord(values["alamat_sekolah"])); addr != "" {
		body.WriteString(wordParagraph(addr, false, true, 18))
	}
	body.WriteString(wordParagraph(strings.ToUpper(fmt.Sprintf("%s (%s)", title, docType)), true, true, 24))
	body.WriteString(wordParagraph(" ", false, false, 16))

	if schema != nil {
		for _, sec := range schema.Sections {
			body.WriteString(wordParagraph(strings.ToUpper(sec.Title), true, false, 24))
			for _, f := range sec.Fields {
				val, hasVal := values[f.Key]
				if f.Type == domain.FieldTypeTable {
					rows := normalizeTableRows(val)
					body.WriteString(wordParagraph(f.Label, true, false, 22))
					body.WriteString(buildWordTableXML(f.Columns, rows))
					body.WriteString(wordParagraph(" ", false, false, 14))
					continue
				}
				if f.Type == domain.FieldTypeList {
					body.WriteString(wordParagraph(f.Label+":", true, false, 22))
					items := normalizeStringSlice(val)
					if len(items) == 0 {
						body.WriteString(wordParagraph("- (Belum diisi)", false, false, 22))
					} else {
						for idx, it := range items {
							body.WriteString(wordParagraph(fmt.Sprintf("%d. %s", idx+1, it), false, false, 22))
						}
					}
					continue
				}
				textVal := ""
				if hasVal {
					textVal = formatValueForWord(val)
				}
				if textVal == "" {
					textVal = "-"
				}
				if f.Type == domain.FieldTypeText {
					body.WriteString(wordParagraph(fmt.Sprintf("%s: %s", f.Label, textVal), false, false, 22))
				} else {
					body.WriteString(wordParagraph(f.Label, true, false, 22))
					for _, line := range strings.Split(strings.ReplaceAll(textVal, "\r\n", "\n"), "\n") {
						body.WriteString(wordParagraph(line, false, false, 22))
					}
				}
			}
			body.WriteString(wordParagraph(" ", false, false, 16))
		}
	}

	teacher := ""
	if doc != nil {
		teacher = doc.TeacherName
	}
	if strings.TrimSpace(teacher) != "" {
		body.WriteString(wordParagraph(fmt.Sprintf("Prambon, %s — Guru Mata Pelajaran: %s",
			time.Now().Format("02 January 2006"), teacher), false, false, 22))
	}

	newDocXML := fmt.Sprintf(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
%s
  <w:body>
    %s
    %s
  </w:body>
</w:document>`, docOpenTag, body.String(), sectPrXML)

	if err := validateXMLWellFormed(newDocXML); err != nil {
		return nil, fmt.Errorf("hasil XML word/document.xml tidak valid: %w", err)
	}

	var outBuf bytes.Buffer
	zw := zip.NewWriter(&outBuf)
	for _, f := range zr.File {
		raw, err := readZipEntryLimited(f)
		if err != nil {
			_ = zw.Close()
			return nil, err
		}
		if f.Name == "word/document.xml" {
			raw = []byte(newDocXML)
		}
		w, err := zw.Create(f.Name)
		if err != nil {
			_ = zw.Close()
			return nil, err
		}
		if _, err := w.Write(raw); err != nil {
			_ = zw.Close()
			return nil, err
		}
	}
	if err := zw.Close(); err != nil {
		return nil, err
	}
	return outBuf.Bytes(), nil
}

func buildWordTableXML(cols []domain.TemplateTableColumn, rows []map[string]interface{}) string {
	if len(cols) == 0 {
		return ""
	}
	var b strings.Builder
	b.WriteString(`<w:tbl><w:tblPr><w:tblW w:w="9000" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/><w:left w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/><w:bottom w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/><w:right w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/></w:tblBorders></w:tblPr>`)

	// Header row
	b.WriteString(`<w:tr><w:trPr><w:tblHeader/></w:trPr>`)
	for _, col := range cols {
		b.WriteString(`<w:tc><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="EDE9FE"/></w:tcPr>`)
		b.WriteString(wordParagraph(col.Label, true, false, 20))
		b.WriteString(`</w:tc>`)
	}
	b.WriteString(`</w:tr>`)

	if len(rows) == 0 {
		b.WriteString(`<w:tr>`)
		for range cols {
			b.WriteString(`<w:tc>`)
			b.WriteString(wordParagraph("-", false, false, 20))
			b.WriteString(`</w:tc>`)
		}
		b.WriteString(`</w:tr>`)
	} else {
		for _, r := range rows {
			b.WriteString(`<w:tr>`)
			for _, col := range cols {
				val := formatValueForWord(r[col.Key])
				if val == "" {
					val = "-"
				}
				b.WriteString(`<w:tc>`)
				b.WriteString(wordParagraph(val, false, false, 20))
				b.WriteString(`</w:tc>`)
			}
			b.WriteString(`</w:tr>`)
		}
	}
	b.WriteString(`</w:tbl>`)
	return b.String()
}

func normalizeStringSlice(v interface{}) []string {
	if v == nil {
		return nil
	}
	switch t := v.(type) {
	case []string:
		return t
	case []interface{}:
		out := make([]string, 0, len(t))
		for _, item := range t {
			s := strings.TrimSpace(fmt.Sprintf("%v", item))
			if s != "" && s != "<nil>" {
				out = append(out, s)
			}
		}
		return out
	case string:
		var out []string
		for _, line := range strings.Split(t, "\n") {
			if tr := strings.TrimSpace(line); tr != "" {
				out = append(out, tr)
			}
		}
		return out
	default:
		return []string{fmt.Sprintf("%v", v)}
	}
}

func validateXMLWellFormed(xmlContent string) error {
	dec := xml.NewDecoder(strings.NewReader(xmlContent))
	for {
		_, err := dec.Token()
		if err == io.EOF {
			return nil
		}
		if err != nil {
			return err
		}
	}
}

// RenderTemplateHTML menghasilkan pratinjau/ekspor HTML cetak mengikuti skema template sekolah.
func RenderTemplateHTML(
	tpl *domain.DocumentTemplate,
	doc *domain.TeachingDocument,
	schema *domain.TemplateSchema,
	rawValues map[string]interface{},
) string {
	esc := html.EscapeString
	values := ResolveTemplateValues(doc, schema, rawValues)

	title := "Perangkat Pembelajaran"
	docType := "MODUL_AJAR"
	teacher := ""
	if tpl != nil {
		title = tpl.Name
		docType = tpl.DocType
	}
	if doc != nil {
		if strings.TrimSpace(doc.Title) != "" {
			title = doc.Title
		}
		if strings.TrimSpace(doc.DocType) != "" {
			docType = doc.DocType
		}
		teacher = doc.TeacherName
	}

	var sectionsHTML strings.Builder
	if schema != nil {
		for _, sec := range schema.Sections {
			sectionsHTML.WriteString("<h3>")
			sectionsHTML.WriteString(esc(sec.Title))
			sectionsHTML.WriteString("</h3>")
			if strings.TrimSpace(sec.Description) != "" {
				sectionsHTML.WriteString(`<p class="desc">`)
				sectionsHTML.WriteString(esc(sec.Description))
				sectionsHTML.WriteString(`</p>`)
			}
			for _, f := range sec.Fields {
				val := values[f.Key]
				if f.Type == domain.FieldTypeTable {
					rows := normalizeTableRows(val)
					sectionsHTML.WriteString("<h4>")
					sectionsHTML.WriteString(esc(f.Label))
					sectionsHTML.WriteString("</h4><table><thead><tr>")
					for _, col := range f.Columns {
						sectionsHTML.WriteString("<th>")
						sectionsHTML.WriteString(esc(col.Label))
						sectionsHTML.WriteString("</th>")
					}
					sectionsHTML.WriteString("</tr></thead><tbody>")
					if len(rows) == 0 {
						sectionsHTML.WriteString("<tr>")
						for range f.Columns {
							sectionsHTML.WriteString("<td>-</td>")
						}
						sectionsHTML.WriteString("</tr>")
					} else {
						for _, r := range rows {
							sectionsHTML.WriteString("<tr>")
							for _, col := range f.Columns {
								cell := formatValueForWord(r[col.Key])
								if cell == "" {
									cell = "-"
								}
								sectionsHTML.WriteString("<td>")
								sectionsHTML.WriteString(strings.ReplaceAll(esc(cell), "\n", "<br/>"))
								sectionsHTML.WriteString("</td>")
							}
							sectionsHTML.WriteString("</tr>")
						}
					}
					sectionsHTML.WriteString("</tbody></table>")
					continue
				}
				if f.Type == domain.FieldTypeList {
					sectionsHTML.WriteString("<h4>")
					sectionsHTML.WriteString(esc(f.Label))
					sectionsHTML.WriteString("</h4><ol>")
					items := normalizeStringSlice(val)
					if len(items) == 0 {
						sectionsHTML.WriteString("<li>-</li>")
					} else {
						for _, it := range items {
							sectionsHTML.WriteString("<li>")
							sectionsHTML.WriteString(esc(it))
							sectionsHTML.WriteString("</li>")
						}
					}
					sectionsHTML.WriteString("</ol>")
					continue
				}
				txt := formatValueForWord(val)
				if txt == "" {
					txt = "-"
				}
				sectionsHTML.WriteString(fmt.Sprintf("<p><strong>%s:</strong> %s</p>",
					esc(f.Label), strings.ReplaceAll(esc(txt), "\n", "<br/>")))
			}
		}
	}

	footer := ""
	if strings.TrimSpace(teacher) != "" {
		footer = fmt.Sprintf(`<p class="sign">Prambon, %s — Guru Pengampu: %s</p>`,
			time.Now().Format("02 January 2006"), esc(teacher))
	}

	schoolName := strings.TrimSpace(formatValueForWord(values["nama_sekolah"]))
	if schoolName == "" {
		schoolName = "Satuan Pendidikan"
	}
	dinasLine := strings.TrimSpace(formatValueForWord(values["dinas_pendidikan"]))
	kopDinasHTML := ""
	if dinasLine != "" {
		kopDinasHTML = "<p>" + esc(strings.ToUpper(dinasLine)) + "</p>"
	}
	kopAddrHTML := ""
	if addr := strings.TrimSpace(formatValueForWord(values["alamat_sekolah"])); addr != "" {
		kopAddrHTML = "<p>" + esc(addr) + "</p>"
	}

	return fmt.Sprintf(`<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8"/>
<title>%s — %s</title>
<style>
  body { font-family: Arial, sans-serif; color: #172033; margin: 32px; line-height: 1.5; }
  .kop { text-align: center; border-bottom: 3px double #172033; padding-bottom: 12px; margin-bottom: 20px; }
  .kop h1 { margin: 4px 0; font-size: 20px; }
  .kop p { margin: 2px 0; font-size: 12px; }
  h2 { color: #4B3B78; margin-top: 0; }
  h3 { color: #30264F; margin-top: 20px; border-bottom: 1px solid #E5E7EB; padding-bottom: 4px; }
  h4 { margin: 12px 0 6px; color: #1F2937; }
  p.desc { font-size: 12px; color: #6B7280; margin-top: -4px; }
  table { width: 100%%; border-collapse: collapse; margin-top: 8px; font-size: 13px; }
  th, td { border: 1px solid #E5E7EB; padding: 6px 10px; text-align: left; vertical-align: top; }
  th { background: #EDE9FE; color: #1F2937; }
  .sign { margin-top: 28px; font-style: italic; }
  @media print { button.no-print { display: none; } }
</style>
</head>
<body>
  <button class="no-print" onclick="window.print()" style="padding:8px 14px;background:#4B3B78;color:#fff;border:0;border-radius:6px;cursor:pointer;margin-bottom:16px;">Cetak / Simpan PDF</button>
  <div class="kop">
    %s
    <h1>%s</h1>
    %s
    <p>PERANGKAT PEMBELAJARAN (%s)</p>
  </div>
  <h2>%s</h2>
  %s
  %s
</body>
</html>`, esc(title), esc(schoolName), kopDinasHTML, esc(strings.ToUpper(schoolName)), kopAddrHTML, esc(docType), esc(title), sectionsHTML.String(), footer)
}

func SaveTemplateDocxToDisk(
	tpl *domain.DocumentTemplate,
	doc *domain.TeachingDocument,
	schema *domain.TemplateSchema,
	rawValues map[string]interface{},
) (string, []byte, error) {
	raw, err := RenderTemplateDocx(tpl, doc, schema, rawValues)
	if err != nil {
		return "", nil, err
	}
	dir := resolveExportDir()
	_ = os.MkdirAll(dir, 0755)
	safeSubj := "DOK"
	grade := "7"
	docID := "preview"
	docType := "PERANGKAT"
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
