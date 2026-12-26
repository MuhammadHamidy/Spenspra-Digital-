package sikap

import (
	"bytes"
	"fmt"
	"strings"
	"time"
	"unicode"
)

const (
	pdfPageW   = 841.89 // A4 Landscape width
	pdfPageH   = 595.28 // A4 Landscape height
	pdfMarginX = 32.0
	pdfMarginT = 36.0
	pdfMarginB = 38.0
	pdfContW   = pdfPageW - 2*pdfMarginX
)

type ExportPDFRequest struct {
	SchoolName   string
	AcademicYear string
	Semester     string
	Filter       AttitudeFilter
	Summary      AttitudeSummary
	Entries      []StudentAttitudeJournal
	PrintedBy    string
	PrintedAt    time.Time
}

type pdfBuilder struct {
	pages []*bytes.Buffer
	cur   *bytes.Buffer
	y     float64
	meta  string
}

func newPDFBuilder(meta string) *pdfBuilder {
	b := &pdfBuilder{meta: cleanPDF(meta)}
	b.newPage()
	return b
}

func (b *pdfBuilder) newPage() {
	buf := &bytes.Buffer{}
	b.pages = append(b.pages, buf)
	b.cur = buf
	b.y = pdfPageH - pdfMarginT
}

func cleanPDF(s string) string {
	var out strings.Builder
	for _, r := range s {
		switch r {
		case '\r':
		case '\t':
			out.WriteString("  ")
		case '–', '—', '−':
			out.WriteByte('-')
		case '‘', '’':
			out.WriteByte('\'')
		case '“', '”':
			out.WriteByte('"')
		case '•', '·':
			out.WriteByte('-')
		case '…':
			out.WriteString("...")
		case '\u00a0':
			out.WriteByte(' ')
		default:
			if r == '\n' || (r >= 32 && r <= 126) {
				out.WriteRune(r)
			} else if r >= 160 && unicode.IsPrint(r) {
				out.WriteByte(' ')
			}
		}
	}
	return out.String()
}

func escPDF(s string) string {
	s = strings.ReplaceAll(s, `\`, `\\`)
	s = strings.ReplaceAll(s, `(`, `\(`)
	s = strings.ReplaceAll(s, `)`, `\)`)
	return s
}

func estWidth(s string, size float64, bold bool) float64 {
	w := 0.0
	for _, r := range s {
		switch r {
		case 'i', 'l', 'I', '.', ',', ':', ';', ' ':
			w += 0.28
		case 'm', 'w', 'M', 'W':
			w += 0.80
		default:
			if unicode.IsUpper(r) {
				w += 0.65
			} else {
				w += 0.51
			}
		}
	}
	if bold {
		w *= 1.06
	}
	return w * size
}

func wrapLines(text string, maxW, size float64, bold bool) []string {
	c := cleanPDF(text)
	if strings.TrimSpace(c) == "" {
		return []string{"-"}
	}
	var res []string
	for _, para := range strings.Split(c, "\n") {
		words := strings.Fields(para)
		if len(words) == 0 {
			res = append(res, "")
			continue
		}
		line := words[0]
		for _, w := range words[1:] {
			if estWidth(line+" "+w, size, bold) <= maxW {
				line += " " + w
			} else {
				res = append(res, line)
				line = w
			}
		}
		res = append(res, line)
	}
	if len(res) == 0 {
		return []string{"-"}
	}
	return res
}

func (b *pdfBuilder) text(x, y float64, s string, size float64, bold bool, r, g, bl float64) {
	font := "/F1"
	if bold {
		font = "/F2"
	}
	fmt.Fprintf(b.cur, "q %.3f %.3f %.3f rg BT %s %.2f Tf 1 0 0 1 %.2f %.2f Tm (%s) Tj ET Q\n",
		r, g, bl, font, size, x, y, escPDF(cleanPDF(s)))
}

func (b *pdfBuilder) center(y float64, s string, size float64, bold bool, r, g, bl float64) {
	w := estWidth(cleanPDF(s), size, bold)
	x := (pdfPageW - w) / 2
	if x < pdfMarginX {
		x = pdfMarginX
	}
	b.text(x, y, s, size, bold, r, g, bl)
}

func (b *pdfBuilder) line(x1, y1, x2, y2, lw, r, g, bl float64) {
	fmt.Fprintf(b.cur, "q %.2f w %.3f %.3f %.3f RG %.2f %.2f m %.2f %.2f l S Q\n", lw, r, g, bl, x1, y1, x2, y2)
}

func (b *pdfBuilder) rectFill(x, y, w, h, r, g, bl float64) {
	fmt.Fprintf(b.cur, "q %.3f %.3f %.3f rg %.2f %.2f %.2f %.2f re f Q\n", r, g, bl, x, y, w, h)
}

func (b *pdfBuilder) rectStroke(x, y, w, h, lw, r, g, bl float64) {
	fmt.Fprintf(b.cur, "q %.2f w %.3f %.3f %.3f RG %.2f %.2f %.2f %.2f re S Q\n", lw, r, g, bl, x, y, w, h)
}

func (b *pdfBuilder) bytes() []byte {
	total := len(b.pages)
	for i, p := range b.pages {
		fmt.Fprintf(p, "q 0.5 w 0.85 0.84 0.91 RG %.2f 28 m %.2f 28 l S Q\n", pdfMarginX, pdfPageW-pdfMarginX)
		fmt.Fprintf(p, "q 0.37 0.36 0.47 rg BT /F1 7.4 Tf 1 0 0 1 %.2f 17 Tm (%s) Tj ET Q\n", pdfMarginX, escPDF(b.meta))
		lbl := fmt.Sprintf("Halaman %d / %d", i+1, total)
		fmt.Fprintf(p, "q 0.37 0.36 0.47 rg BT /F1 7.4 Tf 1 0 0 1 %.2f 17 Tm (%s) Tj ET Q\n",
			pdfPageW-pdfMarginX-estWidth(lbl, 7.4, false), escPDF(lbl))
	}

	var buf bytes.Buffer
	buf.WriteString("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n")
	offsets := make([]int, 1)
	writeObj := func(n int, body string) {
		for len(offsets) <= n {
			offsets = append(offsets, 0)
		}
		offsets[n] = buf.Len()
		fmt.Fprintf(&buf, "%d 0 obj\n%s\nendobj\n", n, body)
	}
	kids := make([]string, 0, total)
	for i := 0; i < total; i++ {
		kids = append(kids, fmt.Sprintf("%d 0 R", 5+i*2))
	}
	writeObj(1, "<< /Type /Catalog /Pages 2 0 R >>")
	writeObj(2, fmt.Sprintf("<< /Type /Pages /Kids [ %s ] /Count %d >>", strings.Join(kids, " "), total))
	writeObj(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>")
	writeObj(4, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>")
	for i, p := range b.pages {
		pObj := 5 + i*2
		cObj := pObj + 1
		st := p.Bytes()
		writeObj(pObj, fmt.Sprintf("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %.2f %.2f] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents %d 0 R >>", pdfPageW, pdfPageH, cObj))
		writeObj(cObj, fmt.Sprintf("<< /Length %d >>\nstream\n%s\nendstream", len(st), string(st)))
	}
	xref := buf.Len()
	fmt.Fprintf(&buf, "xref\n0 %d\n0000000000 65535 f \n", len(offsets))
	for i := 1; i < len(offsets); i++ {
		fmt.Fprintf(&buf, "%010d 00000 n \n", offsets[i])
	}
	fmt.Fprintf(&buf, "trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n", len(offsets), xref)
	return buf.Bytes()
}

func formatPredicateLabel(code string) string {
	switch strings.ToUpper(strings.TrimSpace(code)) {
	case PredicateSangatBaik:
		return "Sangat Baik"
	case PredicatePerluBimbingan:
		return "Tidak Baik"
	case PredicateBaik:
		return "Baik"
	default:
		if code == "" {
			return "-"
		}
		return code
	}
}

func formatAspectLabel(code string) string {
	if strings.EqualFold(strings.TrimSpace(code), AspectSpiritual) {
		return "Spiritual"
	}
	return "Sosial"
}

// BuildAttitudeJournalPDF menghasilkan dokumen PDF A4 Landscape Jurnal Catatan Penilaian Sikap Siswa.
func BuildAttitudeJournalPDF(req ExportPDFRequest) ([]byte, error) {
	school := strings.TrimSpace(req.SchoolName)
	if school == "" {
		school = "SMP Negeri 1 Prambon"
	}
	printedAt := req.PrintedAt
	if printedAt.IsZero() {
		printedAt = time.Now()
	}
	defYear, defSem := defaultAcademicPeriod(printedAt)
	year := strings.TrimSpace(req.AcademicYear)
	if year == "" {
		year = strings.TrimSpace(req.Filter.AcademicYear)
	}
	if year == "" {
		year = defYear
	}
	sem := strings.ToUpper(strings.TrimSpace(req.Semester))
	if sem == "" {
		sem = strings.ToUpper(strings.TrimSpace(req.Filter.Semester))
	}
	if sem == "" {
		sem = defSem
	}
	printedBy := strings.TrimSpace(req.PrintedBy)
	if printedBy == "" {
		printedBy = "Guru / Administrator"
	}

	b := newPDFBuilder(fmt.Sprintf("%s - Jurnal Catatan Penilaian Sikap Siswa - Dicetak %s", school, printedAt.Format("02/01/2006 15:04")))

	// Kop Dokumen
	b.center(b.y-14, strings.ToUpper(school), 13.5, true, 0.118, 0.106, 0.227)
	b.center(b.y-30, "JURNAL CATATAN PENILAIAN SIKAP SISWA", 11.5, true, 0.357, 0.294, 0.659)
	b.line(pdfMarginX, b.y-38, pdfPageW-pdfMarginX, b.y-38, 1.5, 0.357, 0.294, 0.659)
	b.line(pdfMarginX, b.y-41, pdfPageW-pdfMarginX, b.y-41, 0.5, 0.357, 0.294, 0.659)
	b.y -= 54

	// Filter info
	kelasLbl := "Semua Kelas"
	if v := strings.TrimSpace(req.Filter.ClassName); v != "" {
		kelasLbl = "Kelas " + v
	}
	periodeLbl := "Semua Tanggal"
	if req.Filter.DateFrom != "" && req.Filter.DateTo != "" {
		periodeLbl = req.Filter.DateFrom + " s/d " + req.Filter.DateTo
	} else if req.Filter.DateFrom != "" {
		periodeLbl = "Sejak " + req.Filter.DateFrom
	} else if req.Filter.DateTo != "" {
		periodeLbl = "Hingga " + req.Filter.DateTo
	}
	metaLeft := fmt.Sprintf("Tahun Ajaran: %s   |   Semester: %s   |   Kelas: %s", year, sem, kelasLbl)
	metaRight := fmt.Sprintf("Rentang Tanggal: %s   |   Dicetak oleh: %s (%s)", periodeLbl, printedBy, printedAt.Format("02/01/2006"))
	b.text(pdfMarginX, b.y-10, metaLeft, 8.2, false, 0.251, 0.224, 0.380)
	b.text(pdfMarginX, b.y-22, metaRight, 8.2, false, 0.251, 0.224, 0.380)
	b.y -= 32

	// Ringkasan Bar
	b.rectFill(pdfMarginX, b.y-20, pdfContW, 20, 0.929, 0.918, 0.976)
	b.rectStroke(pdfMarginX, b.y-20, pdfContW, 20, 0.5, 0.80, 0.78, 0.90)
	summaryText := fmt.Sprintf("Ringkasan:   Total Catatan: %d     |     Perilaku Sangat Baik: %d     |     Perilaku Tidak Baik: %d     |     Spiritual: %d     |     Sosial: %d",
		req.Summary.Total, req.Summary.SangatBaik, req.Summary.PerluBimbingan, req.Summary.Spiritual, req.Summary.Sosial)
	b.text(pdfMarginX+10, b.y-13, summaryText, 8.4, true, 0.118, 0.106, 0.227)
	b.y -= 28

	// Definisi kolom (total = 777.89pt)
	type colDef struct {
		title string
		w     float64
	}
	cols := []colDef{
		{"No", 26},
		{"Tanggal & Waktu", 78},
		{"Nama Siswa / NISN", 112},
		{"Kelas", 44},
		{"Mapel", 78},
		{"Kategori & Butir", 104},
		{"Catatan Perilaku", 162},
		{"Tindak Lanjut", 100},
		{"Guru", pdfContW - (26 + 78 + 112 + 44 + 78 + 104 + 162 + 100)},
	}

	drawTableHeader := func() {
		hh := 22.0
		b.rectFill(pdfMarginX, b.y-hh, pdfContW, hh, 0.357, 0.294, 0.659)
		x := pdfMarginX
		for _, c := range cols {
			b.text(x+4, b.y-14, c.title, 7.6, true, 1, 1, 1)
			x += c.w
		}
		b.y -= hh
	}

	drawTableHeader()

	if len(req.Entries) == 0 {
		rh := 28.0
		b.rectStroke(pdfMarginX, b.y-rh, pdfContW, rh, 0.5, 0.85, 0.84, 0.91)
		b.center(b.y-17, "Belum ada catatan jurnal penilaian sikap sesuai filter yang dipilih.", 8.5, false, 0.37, 0.36, 0.47)
		b.y -= rh
	} else {
		rowPad := 5.0
		lineH := 10.2
		fontSz := 7.4
		for i, e := range req.Entries {
			dt := e.JournalDate
			if strings.TrimSpace(e.LessonTime) != "" {
				dt += "\n" + strings.TrimSpace(e.LessonTime)
			}
			stu := e.StudentName
			if strings.TrimSpace(e.StudentNISN) != "" {
				stu += "\nNISN: " + strings.TrimSpace(e.StudentNISN)
			}
			subj := strings.TrimSpace(e.SubjectName)
			if subj == "" {
				subj = "Umum / Pembiasaan"
			}
			cat := fmt.Sprintf("%s\n%s (%s)", formatPredicateLabel(e.Predicate), strings.TrimSpace(e.AttitudeTrait), formatAspectLabel(e.Aspect))
			follow := strings.TrimSpace(e.FollowUp)
			if follow == "" {
				follow = "-"
			}
			vals := []string{
				fmt.Sprintf("%d", i+1),
				dt,
				stu,
				strings.TrimSpace(e.ClassName),
				subj,
				cat,
				strings.TrimSpace(e.BehaviorNote),
				follow,
				strings.TrimSpace(e.RecordedByName),
			}

			wrapped := make([][]string, len(cols))
			maxLines := 1
			for ci, c := range cols {
				ls := wrapLines(vals[ci], c.w-8, fontSz, false)
				wrapped[ci] = ls
				if len(ls) > maxLines {
					maxLines = len(ls)
				}
			}
			rh := float64(maxLines)*lineH + rowPad*2
			if b.y-rh < pdfMarginB {
				b.newPage()
				drawTableHeader()
			}
			if i%2 == 1 {
				b.rectFill(pdfMarginX, b.y-rh, pdfContW, rh, 0.969, 0.965, 0.992)
			}
			x := pdfMarginX
			for ci, c := range cols {
				b.rectStroke(x, b.y-rh, c.w, rh, 0.35, 0.85, 0.84, 0.91)
				for li, ln := range wrapped[ci] {
					rCol, gCol, bCol := 0.118, 0.106, 0.227
					if ci == 5 {
						if strings.EqualFold(e.Predicate, PredicateSangatBaik) {
							rCol, gCol, bCol = 0.082, 0.502, 0.239
						} else if strings.EqualFold(e.Predicate, PredicatePerluBimbingan) {
							rCol, gCol, bCol = 0.769, 0.086, 0.110
						}
					}
					b.text(x+4, b.y-rowPad-fontSz-float64(li)*lineH, ln, fontSz, ci == 5 && li == 0, rCol, gCol, bCol)
				}
				x += c.w
			}
			b.y -= rh
		}
	}

	// Blok tanda tangan
	sigH := 82.0
	if b.y-sigH-18 < pdfMarginB {
		b.newPage()
	}
	b.y -= 22
	leftX := pdfMarginX + 40
	rightX := pdfPageW - pdfMarginX - 210
	b.text(leftX, b.y-10, "Mengetahui,", 8.5, false, 0.118, 0.106, 0.227)
	b.text(leftX, b.y-22, "Kepala "+school, 8.5, true, 0.118, 0.106, 0.227)
	b.line(leftX, b.y-64, leftX+170, b.y-64, 0.6, 0.251, 0.224, 0.380)
	b.text(leftX, b.y-75, "NIP. ........................................", 7.8, false, 0.37, 0.36, 0.47)

	b.text(rightX, b.y-10, "Prambon, "+printedAt.Format("02/01/2006"), 8.5, false, 0.118, 0.106, 0.227)
	b.text(rightX, b.y-22, "Guru Pencatat,", 8.5, true, 0.118, 0.106, 0.227)
	b.text(rightX, b.y-60, printedBy, 8.5, true, 0.118, 0.106, 0.227)
	b.line(rightX, b.y-64, rightX+170, b.y-64, 0.6, 0.251, 0.224, 0.380)
	b.text(rightX, b.y-75, "NIP. ........................................", 7.8, false, 0.37, 0.36, 0.47)

	return b.bytes(), nil
}
