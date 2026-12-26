package jurnalnilai

import (
	"bytes"
	"fmt"
	"math"
	"strings"
	"time"
	"unicode"
)

const (
	pdfW       = 841.89 // A4 Landscape
	pdfH       = 595.28
	pdfMarginX = 32.0
	pdfMarginT = 36.0
	pdfMarginB = 38.0
	pdfContW   = pdfW - 2*pdfMarginX
)

type pdfBuilder struct {
	pages []*bytes.Buffer
	cur   *bytes.Buffer
	y     float64
	meta  string
}

func newPDF(meta string) *pdfBuilder {
	b := &pdfBuilder{meta: cleanPDF(meta)}
	b.newPage()
	return b
}

func (b *pdfBuilder) newPage() {
	buf := &bytes.Buffer{}
	b.pages = append(b.pages, buf)
	b.cur = buf
	b.y = pdfH - pdfMarginT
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

func estW(s string, size float64, bold bool) float64 {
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
			if estW(line+" "+w, size, bold) <= maxW {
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
	w := estW(cleanPDF(s), size, bold)
	x := (pdfW - w) / 2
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
		fmt.Fprintf(p, "q 0.5 w 0.85 0.84 0.91 RG %.2f 28 m %.2f 28 l S Q\n", pdfMarginX, pdfW-pdfMarginX)
		fmt.Fprintf(p, "q 0.37 0.36 0.47 rg BT /F1 7.4 Tf 1 0 0 1 %.2f 17 Tm (%s) Tj ET Q\n", pdfMarginX, escPDF(b.meta))
		lbl := fmt.Sprintf("Halaman %d / %d", i+1, total)
		fmt.Fprintf(p, "q 0.37 0.36 0.47 rg BT /F1 7.4 Tf 1 0 0 1 %.2f 17 Tm (%s) Tj ET Q\n",
			pdfW-pdfMarginX-estW(lbl, 7.4, false), escPDF(lbl))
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
		writeObj(pObj, fmt.Sprintf("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %.2f %.2f] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents %d 0 R >>", pdfW, pdfH, cObj))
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

// BuildDailyGradeJournalPDF menghasilkan dokumen PDF A4 Landscape Jurnal Nilai Harian & Praktik (Komponen Custom Guru).
func BuildDailyGradeJournalPDF(grid *DailyGradeGridResponse, schoolName, printedBy string, printedAt time.Time) ([]byte, error) {
	if grid == nil {
		grid = &DailyGradeGridResponse{}
	}
	school := strings.TrimSpace(schoolName)
	if school == "" {
		school = "SMP Negeri 1 Prambon"
	}
	if printedAt.IsZero() {
		printedAt = time.Now()
	}
	if strings.TrimSpace(printedBy) == "" {
		printedBy = "Guru Mata Pelajaran"
	}
	defYear, defSem := defaultAcademicPeriod(printedAt)
	year := strings.TrimSpace(grid.Scope.AcademicYear)
	if year == "" {
		year = defYear
	}
	sem := strings.ToUpper(strings.TrimSpace(grid.Scope.Semester))
	if sem == "" {
		sem = defSem
	}
	kelas := strings.TrimSpace(grid.Scope.ClassName)
	if kelas == "" {
		kelas = "Semua Kelas"
	}
	mapel := strings.TrimSpace(grid.Scope.SubjectName)
	if mapel == "" {
		mapel = strings.TrimSpace(grid.Scope.SubjectCode)
	}
	if mapel == "" {
		mapel = "Semua Mata Pelajaran"
	}

	b := newPDF(fmt.Sprintf("%s - Jurnal Nilai Harian & Praktik - Dicetak %s", school, printedAt.Format("02/01/2006 15:04")))
	b.center(b.y-14, strings.ToUpper(school), 13.5, true, 0.118, 0.106, 0.227)
	b.center(b.y-30, "JURNAL NILAI HARIAN & PRAKTIK SISWA (KOMPONEN CUSTOM)", 11.0, true, 0.357, 0.294, 0.659)
	b.line(pdfMarginX, b.y-38, pdfW-pdfMarginX, b.y-38, 1.5, 0.357, 0.294, 0.659)
	b.line(pdfMarginX, b.y-41, pdfW-pdfMarginX, b.y-41, 0.5, 0.357, 0.294, 0.659)
	b.y -= 52

	b.text(pdfMarginX, b.y-10, fmt.Sprintf("Tahun Ajaran: %s   |   Semester: %s   |   Kelas: %s   |   Mata Pelajaran: %s", year, sem, kelas, mapel), 8.2, false, 0.251, 0.224, 0.380)
	b.text(pdfMarginX, b.y-22, fmt.Sprintf("Jumlah Komponen Penilaian: %d   |   Jumlah Siswa Tercatat: %d   |   Dicetak oleh: %s (%s)", len(grid.Columns), len(grid.Rows), printedBy, printedAt.Format("02/01/2006")), 8.2, false, 0.251, 0.224, 0.380)
	b.y -= 32

	type colDef struct {
		title string
		w     float64
		align string
	}
	fixedW := 26.0 + 168.0 + 80.0 + 62.0
	compW := 68.0
	if len(grid.Columns) > 0 {
		compW = (pdfContW - fixedW) / float64(len(grid.Columns))
		if compW < 42 {
			compW = 42
		}
	}
	cols := []colDef{
		{"No", 26, "center"},
		{"Nama Siswa", 168, ""},
		{"NISN", 80, "center"},
	}
	for _, c := range grid.Columns {
		lbl := strings.TrimSpace(c.Title)
		if strings.TrimSpace(c.AssessmentDate) != "" {
			lbl += "\n" + c.AssessmentDate
		}
		cols = append(cols, colDef{lbl, compW, "center"})
	}
	cols = append(cols, colDef{"Rata-rata", 62, "center"})

	sumW := 0.0
	for _, c := range cols {
		sumW += c.w
	}
	if sumW > 0 && math.Abs(sumW-pdfContW) > 0.5 {
		cols[1].w += pdfContW - sumW
		if cols[1].w < 96 {
			cols[1].w = 96
		}
	}

	drawHeader := func() {
		hh := 26.0
		b.rectFill(pdfMarginX, b.y-hh, pdfContW, hh, 0.357, 0.294, 0.659)
		x := pdfMarginX
		for _, c := range cols {
			ls := strings.Split(c.title, "\n")
			for li, ln := range ls {
				b.text(x+3.5, b.y-10-float64(li)*9.0, ln, 7.0, li == 0, 1, 1, 1)
			}
			x += c.w
		}
		b.y -= hh
	}

	drawHeader()
	if len(grid.Columns) == 0 || len(grid.Rows) == 0 {
		rh := 28.0
		b.rectStroke(pdfMarginX, b.y-rh, pdfContW, rh, 0.45, 0.85, 0.84, 0.91)
		msg := "Belum ada data nilai harian/praktik untuk kelas dan mata pelajaran ini."
		if len(grid.Columns) == 0 {
			msg = "Belum ada kolom penilaian custom (seperti Tugas 1, Praktik, Kuis) yang dibuat guru."
		}
		b.center(b.y-17, msg, 8.2, false, 0.37, 0.36, 0.47)
		b.y -= rh
	} else {
		rowPad := 4.5
		lineH := 10.0
		fontSz := 7.3
		for ri, r := range grid.Rows {
			vals := []string{fmt.Sprintf("%d", ri+1), r.StudentName, r.StudentNISN}
			for _, c := range grid.Columns {
				if sc, ok := r.Scores[c.ID]; ok && sc != nil {
					vals = append(vals, fmt.Sprintf("%.1f", *sc))
				} else {
					vals = append(vals, "-")
				}
			}
			avgStr := "-"
			if r.Average != nil {
				avgStr = fmt.Sprintf("%.2f", *r.Average)
			}
			vals = append(vals, avgStr)

			wrapped := make([][]string, len(cols))
			maxLines := 1
			for ci, c := range cols {
				ls := wrapLines(vals[ci], c.w-7, fontSz, false)
				wrapped[ci] = ls
				if len(ls) > maxLines {
					maxLines = len(ls)
				}
			}
			rh := float64(maxLines)*lineH + rowPad*2
			if b.y-rh < pdfMarginB {
				b.newPage()
				drawHeader()
			}
			if ri%2 == 1 {
				b.rectFill(pdfMarginX, b.y-rh, pdfContW, rh, 0.969, 0.965, 0.992)
			}
			x := pdfMarginX
			for ci, c := range cols {
				b.rectStroke(x, b.y-rh, c.w, rh, 0.35, 0.85, 0.84, 0.91)
				for li, ln := range wrapped[ci] {
					bold := ci == len(cols)-1 && r.Average != nil
					tx := x + 3.5
					if c.align == "center" {
						tw := estW(cleanPDF(ln), fontSz, bold)
						tx = x + (c.w-tw)/2
						if tx < x+2 {
							tx = x + 2
						}
					}
					b.text(tx, b.y-rowPad-fontSz-float64(li)*lineH, ln, fontSz, bold, 0.118, 0.106, 0.227)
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
	b.y -= 20
	leftX := pdfMarginX + 40
	rightX := pdfW - pdfMarginX - 210
	b.text(leftX, b.y-10, "Mengetahui,", 8.5, false, 0.118, 0.106, 0.227)
	b.text(leftX, b.y-22, "Kepala "+school, 8.5, true, 0.118, 0.106, 0.227)
	b.line(leftX, b.y-64, leftX+175, b.y-64, 0.6, 0.251, 0.224, 0.380)
	b.text(leftX, b.y-75, "NIP. ........................................", 7.8, false, 0.37, 0.36, 0.47)

	b.text(rightX, b.y-10, "Prambon, "+printedAt.Format("02/01/2006"), 8.5, false, 0.118, 0.106, 0.227)
	b.text(rightX, b.y-22, "Guru Mata Pelajaran,", 8.5, true, 0.118, 0.106, 0.227)
	b.text(rightX, b.y-60, printedBy, 8.5, true, 0.118, 0.106, 0.227)
	b.line(rightX, b.y-64, rightX+175, b.y-64, 0.6, 0.251, 0.224, 0.380)
	b.text(rightX, b.y-75, "NIP. ........................................", 7.8, false, 0.37, 0.36, 0.47)

	return b.bytes(), nil
}
