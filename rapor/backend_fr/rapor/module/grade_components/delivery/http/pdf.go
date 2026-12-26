package http

import (
	"bytes"
	"fmt"
	"math"
	"strings"
	"time"
	"unicode"

	"github.com/rapor/rapor-be/rapor/module/grade_components/domain"
)

const (
	gpdfW       = 841.89 // A4 Landscape
	gpdfH       = 595.28
	gpdfMarginX = 32.0
	gpdfMarginT = 36.0
	gpdfMarginB = 38.0
	gpdfContW   = gpdfW - 2*gpdfMarginX
)

type gpdfBuilder struct {
	pages []*bytes.Buffer
	cur   *bytes.Buffer
	y     float64
	meta  string
}

func newGPDF(meta string) *gpdfBuilder {
	b := &gpdfBuilder{meta: cleanGPDF(meta)}
	b.newPage()
	return b
}

func (b *gpdfBuilder) newPage() {
	buf := &bytes.Buffer{}
	b.pages = append(b.pages, buf)
	b.cur = buf
	b.y = gpdfH - gpdfMarginT
}

func cleanGPDF(s string) string {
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

func escGPDF(s string) string {
	s = strings.ReplaceAll(s, `\`, `\\`)
	s = strings.ReplaceAll(s, `(`, `\(`)
	s = strings.ReplaceAll(s, `)`, `\)`)
	return s
}

func estGW(s string, size float64, bold bool) float64 {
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

func wrapGLines(text string, maxW, size float64, bold bool) []string {
	c := cleanGPDF(text)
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
			if estGW(line+" "+w, size, bold) <= maxW {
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

func (b *gpdfBuilder) text(x, y float64, s string, size float64, bold bool, r, g, bl float64) {
	font := "/F1"
	if bold {
		font = "/F2"
	}
	fmt.Fprintf(b.cur, "q %.3f %.3f %.3f rg BT %s %.2f Tf 1 0 0 1 %.2f %.2f Tm (%s) Tj ET Q\n",
		r, g, bl, font, size, x, y, escGPDF(cleanGPDF(s)))
}

func (b *gpdfBuilder) center(y float64, s string, size float64, bold bool, r, g, bl float64) {
	w := estGW(cleanGPDF(s), size, bold)
	x := (gpdfW - w) / 2
	if x < gpdfMarginX {
		x = gpdfMarginX
	}
	b.text(x, y, s, size, bold, r, g, bl)
}

func (b *gpdfBuilder) line(x1, y1, x2, y2, lw, r, g, bl float64) {
	fmt.Fprintf(b.cur, "q %.2f w %.3f %.3f %.3f RG %.2f %.2f m %.2f %.2f l S Q\n", lw, r, g, bl, x1, y1, x2, y2)
}

func (b *gpdfBuilder) rectFill(x, y, w, h, r, g, bl float64) {
	fmt.Fprintf(b.cur, "q %.3f %.3f %.3f rg %.2f %.2f %.2f %.2f re f Q\n", r, g, bl, x, y, w, h)
}

func (b *gpdfBuilder) rectStroke(x, y, w, h, lw, r, g, bl float64) {
	fmt.Fprintf(b.cur, "q %.2f w %.3f %.3f %.3f RG %.2f %.2f %.2f %.2f re S Q\n", lw, r, g, bl, x, y, w, h)
}

func (b *gpdfBuilder) bytes() []byte {
	total := len(b.pages)
	for i, p := range b.pages {
		fmt.Fprintf(p, "q 0.5 w 0.85 0.84 0.91 RG %.2f 28 m %.2f 28 l S Q\n", gpdfMarginX, gpdfW-gpdfMarginX)
		fmt.Fprintf(p, "q 0.37 0.36 0.47 rg BT /F1 7.4 Tf 1 0 0 1 %.2f 17 Tm (%s) Tj ET Q\n", gpdfMarginX, escGPDF(b.meta))
		lbl := fmt.Sprintf("Halaman %d / %d", i+1, total)
		fmt.Fprintf(p, "q 0.37 0.36 0.47 rg BT /F1 7.4 Tf 1 0 0 1 %.2f 17 Tm (%s) Tj ET Q\n",
			gpdfW-gpdfMarginX-estGW(lbl, 7.4, false), escGPDF(lbl))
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
		writeObj(pObj, fmt.Sprintf("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %.2f %.2f] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents %d 0 R >>", gpdfW, gpdfH, cObj))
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

// BuildGradeJournalPDF menghasilkan PDF A4 Landscape Jurnal Penilaian & Daftar Nilai Komponen Siswa.
func BuildGradeJournalPDF(grid *domain.GridResponse, schoolName, printedBy string, printedAt time.Time) ([]byte, error) {
	if grid == nil {
		return nil, fmt.Errorf("data nilai komponen tidak tersedia")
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
	kkm := grid.KKM
	if kkm <= 0 {
		kkm = domain.DefaultKKM
	}

	b := newGPDF(fmt.Sprintf("%s - Jurnal Penilaian & Daftar Nilai Siswa - Dicetak %s", school, printedAt.Format("02/01/2006 15:04")))

	b.center(b.y-14, strings.ToUpper(school), 13.5, true, 0.118, 0.106, 0.227)
	b.center(b.y-30, "JURNAL PENILAIAN & DAFTAR NILAI KOMPONEN SISWA", 11.2, true, 0.357, 0.294, 0.659)
	b.line(gpdfMarginX, b.y-38, gpdfW-gpdfMarginX, b.y-38, 1.5, 0.357, 0.294, 0.659)
	b.line(gpdfMarginX, b.y-41, gpdfW-gpdfMarginX, b.y-41, 0.5, 0.357, 0.294, 0.659)
	b.y -= 52

	subj := strings.TrimSpace(grid.Scope.SubjectName)
	if subj == "" {
		subj = strings.TrimSpace(grid.Scope.SubjectCode)
	}
	if subj == "" {
		subj = "-"
	}
	cls := strings.TrimSpace(grid.Scope.ClassName)
	if cls == "" {
		cls = "-"
	}
	b.text(gpdfMarginX, b.y-10, fmt.Sprintf("Tahun Ajaran: %s   |   Semester: %s   |   Kelas: %s   |   Mata Pelajaran: %s", grid.Scope.AcademicYear, grid.Scope.Semester, cls, subj), 8.2, false, 0.251, 0.224, 0.380)
	b.text(gpdfMarginX, b.y-22, fmt.Sprintf("KKM: %.0f   |   Total Bobot: %.0f%%   |   Dicetak oleh: %s (%s)", kkm, grid.TotalWeight, printedBy, printedAt.Format("02/01/2006")), 8.2, false, 0.251, 0.224, 0.380)
	b.y -= 30

	graded, passed, sum := 0, 0, 0.0
	for _, r := range grid.Rows {
		if r.FinalScore != nil {
			graded++
			sum += *r.FinalScore
			if r.IsPassed || *r.FinalScore >= kkm {
				passed++
			}
		}
	}
	avgStr := "-"
	if graded > 0 {
		avgStr = fmt.Sprintf("%.2f", sum/float64(graded))
	}
	b.rectFill(gpdfMarginX, b.y-19, gpdfContW, 19, 0.929, 0.918, 0.976)
	b.rectStroke(gpdfMarginX, b.y-19, gpdfContW, 19, 0.45, 0.80, 0.78, 0.90)
	b.text(gpdfMarginX+10, b.y-12.5, fmt.Sprintf("Ringkasan:   Jumlah Siswa: %d   |   Sudah Dinilai: %d   |   Tuntas KKM: %d   |   Remedial: %d   |   Rata-rata Kelas: %s", len(grid.Rows), graded, passed, graded-passed, avgStr), 8.2, true, 0.118, 0.106, 0.227)
	b.y -= 26

	type colDef struct {
		title string
		w     float64
		align string
	}
	cfgs := grid.Configs
	fixedW := 26.0 + 166.0 + 82.0 + 58.0 + 48.0 + 66.0
	compW := 60.0
	if len(cfgs) > 0 {
		compW = (gpdfContW - fixedW) / float64(len(cfgs))
		if compW < 42 {
			compW = 42
		}
	}
	cols := []colDef{
		{"No", 26, "center"},
		{"Nama Siswa", 166, ""},
		{"NISN", 82, "center"},
	}
	for _, cfg := range cfgs {
		lbl := strings.TrimSpace(cfg.ComponentCode)
		if lbl == "" {
			lbl = strings.TrimSpace(cfg.ComponentLabel)
		}
		cols = append(cols, colDef{fmt.Sprintf("%s (%.0f%%)", lbl, cfg.WeightPct), compW, "center"})
	}
	cols = append(cols,
		colDef{"Nilai Akhir", 58, "center"},
		colDef{"Predikat", 48, "center"},
		colDef{"Status", 66, "center"},
	)
	sumW := 0.0
	for _, c := range cols {
		sumW += c.w
	}
	if sumW > 0 && math.Abs(sumW-gpdfContW) > 0.5 {
		cols[1].w += gpdfContW - sumW
		if cols[1].w < 96 {
			cols[1].w = 96
		}
	}

	drawHeader := func() {
		hh := 22.0
		b.rectFill(gpdfMarginX, b.y-hh, gpdfContW, hh, 0.357, 0.294, 0.659)
		x := gpdfMarginX
		for _, c := range cols {
			b.text(x+3.5, b.y-14, c.title, 7.3, true, 1, 1, 1)
			x += c.w
		}
		b.y -= hh
	}

	drawHeader()
	if len(grid.Rows) == 0 {
		rh := 28.0
		b.rectStroke(gpdfMarginX, b.y-rh, gpdfContW, rh, 0.45, 0.85, 0.84, 0.91)
		b.center(b.y-17, "Belum ada data siswa/nilai komponen untuk kelas dan mata pelajaran ini.", 8.2, false, 0.37, 0.36, 0.47)
		b.y -= rh
	} else {
		rowPad := 4.5
		lineH := 10.0
		fontSz := 7.3
		for ri, r := range grid.Rows {
			vals := []string{fmt.Sprintf("%d", ri+1), r.StudentName, r.NISN}
			for _, cfg := range cfgs {
				code := strings.ToUpper(strings.TrimSpace(cfg.ComponentCode))
				if sc, ok := r.ComponentScores[code]; ok && sc != nil {
					vals = append(vals, fmt.Sprintf("%.1f", *sc))
				} else {
					vals = append(vals, "-")
				}
			}
			finalStr := "-"
			statusStr := "Belum Ada"
			if r.FinalScore != nil {
				finalStr = fmt.Sprintf("%.2f", *r.FinalScore)
				if r.IsPassed || *r.FinalScore >= kkm {
					statusStr = "Tuntas"
				} else {
					statusStr = "Remedial"
				}
			}
			predStr := r.Predicate
			if strings.TrimSpace(predStr) == "" {
				predStr = "-"
			}
			vals = append(vals, finalStr, predStr, statusStr)

			wrapped := make([][]string, len(cols))
			maxLines := 1
			for ci, c := range cols {
				ls := wrapGLines(vals[ci], c.w-7, fontSz, false)
				wrapped[ci] = ls
				if len(ls) > maxLines {
					maxLines = len(ls)
				}
			}
			rh := float64(maxLines)*lineH + rowPad*2
			if b.y-rh < gpdfMarginB {
				b.newPage()
				drawHeader()
			}
			if ri%2 == 1 {
				b.rectFill(gpdfMarginX, b.y-rh, gpdfContW, rh, 0.969, 0.965, 0.992)
			}
			x := gpdfMarginX
			for ci, c := range cols {
				b.rectStroke(x, b.y-rh, c.w, rh, 0.35, 0.85, 0.84, 0.91)
				for li, ln := range wrapped[ci] {
					rc, gc, bc, bold := 0.118, 0.106, 0.227, false
					if ci == len(cols)-1 {
						if ln == "Tuntas" {
							rc, gc, bc, bold = 0.082, 0.502, 0.239, true
						} else if ln == "Remedial" {
							rc, gc, bc, bold = 0.769, 0.086, 0.110, true
						}
					} else if ci == len(cols)-3 && r.FinalScore != nil {
						bold = true
					}
					tx := x + 3.5
					if c.align == "center" {
						tw := estGW(cleanGPDF(ln), fontSz, bold)
						tx = x + (c.w-tw)/2
						if tx < x+2 {
							tx = x + 2
						}
					}
					b.text(tx, b.y-rowPad-fontSz-float64(li)*lineH, ln, fontSz, bold, rc, gc, bc)
				}
				x += c.w
			}
			b.y -= rh
		}
	}

	// Blok tanda tangan
	sigH := 82.0
	if b.y-sigH-18 < gpdfMarginB {
		b.newPage()
	}
	b.y -= 20
	leftX := gpdfMarginX + 40
	rightX := gpdfW - gpdfMarginX - 210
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
