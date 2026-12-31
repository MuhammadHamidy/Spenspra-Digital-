package http

import (
	"bytes"
	"fmt"
	"math"
	"strings"
	"time"
	"unicode"

	"github.com/spenspra/kesiswaan-be/internal/jurnalnilai"
	"github.com/spenspra/kesiswaan-be/internal/presensi/domain"
	"github.com/spenspra/kesiswaan-be/internal/sikap"
	"github.com/spenspra/kesiswaan-be/internal/ssoclient"
)

const (
	jpdfW       = 841.89 // A4 Landscape
	jpdfH       = 595.28
	jpdfMarginX = 32.0
	jpdfMarginT = 36.0
	jpdfMarginB = 38.0
	jpdfContW   = jpdfW - 2*jpdfMarginX
)

type LessonJournalPDFRow struct {
	Journal    domain.LessonJournal
	Hadir      int
	Sakit      int
	Izin       int
	Alpha      int
	Lainnya    int
	TotalSiswa int
}

type LessonJournalPDFRequest struct {
	SchoolName   string
	AcademicYear string
	Semester     string
	ClassName    string
	SubjectName  string
	DateFrom     string
	DateTo       string
	PrintedBy    string
	PrintedAt    time.Time
	Rows         []LessonJournalPDFRow
}

type CombinedJournalPDFRequest struct {
	SchoolName           string
	AcademicYear         string
	Semester             string
	ClassName            string
	SubjectCode          string
	SubjectName          string
	DateFrom             string
	DateTo               string
	PrintedBy            string
	PrintedAt            time.Time
	LessonRows           []LessonJournalPDFRow
	AttitudeEntries      []sikap.StudentAttitudeJournal
	AttitudeSummary      sikap.AttitudeSummary
	DailyGrades          *jurnalnilai.DailyGradeGridResponse
	GradeGrid            *ssoclient.RaporGradeGridData
	GradeUnavailableNote string
}

type jpdfBuilder struct {
	pages []*bytes.Buffer
	cur   *bytes.Buffer
	y     float64
	meta  string
}

func newJPDF(meta string) *jpdfBuilder {
	b := &jpdfBuilder{meta: cleanJPDF(meta)}
	b.newPage()
	return b
}

func (b *jpdfBuilder) newPage() {
	buf := &bytes.Buffer{}
	b.pages = append(b.pages, buf)
	b.cur = buf
	b.y = jpdfH - jpdfMarginT
}

func cleanJPDF(s string) string {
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

func escJPDF(s string) string {
	s = strings.ReplaceAll(s, `\`, `\\`)
	s = strings.ReplaceAll(s, `(`, `\(`)
	s = strings.ReplaceAll(s, `)`, `\)`)
	return s
}

func estJW(s string, size float64, bold bool) float64 {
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

func wrapJLines(text string, maxW, size float64, bold bool) []string {
	c := cleanJPDF(text)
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
			if estJW(line+" "+w, size, bold) <= maxW {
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

func (b *jpdfBuilder) text(x, y float64, s string, size float64, bold bool, r, g, bl float64) {
	font := "/F1"
	if bold {
		font = "/F2"
	}
	fmt.Fprintf(b.cur, "q %.3f %.3f %.3f rg BT %s %.2f Tf 1 0 0 1 %.2f %.2f Tm (%s) Tj ET Q\n",
		r, g, bl, font, size, x, y, escJPDF(cleanJPDF(s)))
}

func (b *jpdfBuilder) center(y float64, s string, size float64, bold bool, r, g, bl float64) {
	w := estJW(cleanJPDF(s), size, bold)
	x := (jpdfW - w) / 2
	if x < jpdfMarginX {
		x = jpdfMarginX
	}
	b.text(x, y, s, size, bold, r, g, bl)
}

func (b *jpdfBuilder) line(x1, y1, x2, y2, lw, r, g, bl float64) {
	fmt.Fprintf(b.cur, "q %.2f w %.3f %.3f %.3f RG %.2f %.2f m %.2f %.2f l S Q\n", lw, r, g, bl, x1, y1, x2, y2)
}

func (b *jpdfBuilder) rectFill(x, y, w, h, r, g, bl float64) {
	fmt.Fprintf(b.cur, "q %.3f %.3f %.3f rg %.2f %.2f %.2f %.2f re f Q\n", r, g, bl, x, y, w, h)
}

func (b *jpdfBuilder) rectStroke(x, y, w, h, lw, r, g, bl float64) {
	fmt.Fprintf(b.cur, "q %.2f w %.3f %.3f %.3f RG %.2f %.2f %.2f %.2f re S Q\n", lw, r, g, bl, x, y, w, h)
}

func (b *jpdfBuilder) sectionBanner(title string) {
	if b.y-50 < jpdfMarginB {
		b.newPage()
	}
	b.y -= 6
	b.rectFill(jpdfMarginX, b.y-18, jpdfContW, 18, 0.929, 0.918, 0.976)
	b.rectFill(jpdfMarginX, b.y-18, 3.5, 18, 0.357, 0.294, 0.659)
	b.text(jpdfMarginX+10, b.y-12.5, title, 8.8, true, 0.118, 0.106, 0.227)
	b.y -= 23
}

func (b *jpdfBuilder) drawSignature(school, printedBy string, printedAt time.Time, rightLabel string) {
	sigH := 82.0
	if b.y-sigH-18 < jpdfMarginB {
		b.newPage()
	}
	b.y -= 20
	leftX := jpdfMarginX + 40
	rightX := jpdfW - jpdfMarginX - 210
	b.text(leftX, b.y-10, "Mengetahui,", 8.5, false, 0.118, 0.106, 0.227)
	b.text(leftX, b.y-22, "Kepala "+school, 8.5, true, 0.118, 0.106, 0.227)
	b.line(leftX, b.y-64, leftX+175, b.y-64, 0.6, 0.251, 0.224, 0.380)
	b.text(leftX, b.y-75, "NIP. ........................................", 7.8, false, 0.37, 0.36, 0.47)

	b.text(rightX, b.y-10, "Prambon, "+printedAt.Format("02/01/2006"), 8.5, false, 0.118, 0.106, 0.227)
	b.text(rightX, b.y-22, rightLabel, 8.5, true, 0.118, 0.106, 0.227)
	b.text(rightX, b.y-60, printedBy, 8.5, true, 0.118, 0.106, 0.227)
	b.line(rightX, b.y-64, rightX+175, b.y-64, 0.6, 0.251, 0.224, 0.380)
	b.text(rightX, b.y-75, "NIP. ........................................", 7.8, false, 0.37, 0.36, 0.47)
}

func (b *jpdfBuilder) bytes() []byte {
	total := len(b.pages)
	for i, p := range b.pages {
		fmt.Fprintf(p, "q 0.5 w 0.85 0.84 0.91 RG %.2f 28 m %.2f 28 l S Q\n", jpdfMarginX, jpdfW-jpdfMarginX)
		fmt.Fprintf(p, "q 0.37 0.36 0.47 rg BT /F1 7.4 Tf 1 0 0 1 %.2f 17 Tm (%s) Tj ET Q\n", jpdfMarginX, escJPDF(b.meta))
		lbl := fmt.Sprintf("Halaman %d / %d", i+1, total)
		fmt.Fprintf(p, "q 0.37 0.36 0.47 rg BT /F1 7.4 Tf 1 0 0 1 %.2f 17 Tm (%s) Tj ET Q\n",
			jpdfW-jpdfMarginX-estJW(lbl, 7.4, false), escJPDF(lbl))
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
		writeObj(pObj, fmt.Sprintf("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %.2f %.2f] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents %d 0 R >>", jpdfW, jpdfH, cObj))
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

type jpdfCol struct {
	title string
	w     float64
	align string
}

func (b *jpdfBuilder) drawTable(cols []jpdfCol, rows [][]string, emptyMsg string, colorFn func(ri, ci, li int) (float64, float64, float64, bool)) {
	drawHeader := func() {
		hh := 21.0
		b.rectFill(jpdfMarginX, b.y-hh, jpdfContW, hh, 0.357, 0.294, 0.659)
		x := jpdfMarginX
		for _, c := range cols {
			b.text(x+4, b.y-13.5, c.title, 7.2, true, 1, 1, 1)
			x += c.w
		}
		b.y -= hh
	}

	if b.y-46 < jpdfMarginB {
		b.newPage()
	}
	drawHeader()

	if len(rows) == 0 {
		rh := 26.0
		b.rectStroke(jpdfMarginX, b.y-rh, jpdfContW, rh, 0.45, 0.85, 0.84, 0.91)
		b.center(b.y-16, emptyMsg, 8.0, false, 0.37, 0.36, 0.47)
		b.y -= rh
		return
	}

	rowPad := 4.5
	lineH := 9.8
	fontSz := 7.1
	for ri, vals := range rows {
		wrapped := make([][]string, len(cols))
		maxLines := 1
		for ci, c := range cols {
			v := ""
			if ci < len(vals) {
				v = vals[ci]
			}
			ls := wrapJLines(v, c.w-7, fontSz, false)
			wrapped[ci] = ls
			if len(ls) > maxLines {
				maxLines = len(ls)
			}
		}
		rh := float64(maxLines)*lineH + rowPad*2
		if b.y-rh < jpdfMarginB {
			b.newPage()
			drawHeader()
		}
		if ri%2 == 1 {
			b.rectFill(jpdfMarginX, b.y-rh, jpdfContW, rh, 0.969, 0.965, 0.992)
		}
		x := jpdfMarginX
		for ci, c := range cols {
			b.rectStroke(x, b.y-rh, c.w, rh, 0.35, 0.85, 0.84, 0.91)
			for li, ln := range wrapped[ci] {
				rc, gc, bc, bold := 0.118, 0.106, 0.227, false
				if colorFn != nil {
					rc, gc, bc, bold = colorFn(ri, ci, li)
				}
				tx := x + 3.5
				if c.align == "center" {
					tw := estJW(cleanJPDF(ln), fontSz, bold)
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

func formatDateRangeLabel(from, to string) string {
	from = strings.TrimSpace(from)
	to = strings.TrimSpace(to)
	if from != "" && to != "" {
		return from + " s/d " + to
	}
	if from != "" {
		return "Sejak " + from
	}
	if to != "" {
		return "Hingga " + to
	}
	return "Semua Tanggal"
}

func defaultPeriodStrings(year, sem string, now time.Time) (string, string) {
	if strings.TrimSpace(year) == "" {
		y := now.Year()
		if now.Month() >= time.July {
			year = fmt.Sprintf("%d/%d", y, y+1)
		} else {
			year = fmt.Sprintf("%d/%d", y-1, y)
		}
	}
	if strings.TrimSpace(sem) == "" {
		if now.Month() >= time.July {
			sem = "GANJIL"
		} else {
			sem = "GENAP"
		}
	}
	return year, strings.ToUpper(sem)
}

func drawLessonSection(b *jpdfBuilder, rows []LessonJournalPDFRow) {
	cols := []jpdfCol{
		{"No", 24, "center"},
		{"Tanggal & JP", 74, ""},
		{"Kelas", 44, ""},
		{"Mata Pelajaran", 88, ""},
		{"Catatan Pembelajaran", 142, ""},
		{"Topik / Materi", 136, ""},
		{"Presensi (H/S/I/A/L)", 88, "center"},
		{"Status", 54, "center"},
		{"Guru", jpdfContW - (24 + 74 + 44 + 88 + 142 + 136 + 88 + 54), ""},
	}
	dataRows := make([][]string, 0, len(rows))
	for i, r := range rows {
		j := r.Journal
		dt := j.SessionDate
		if j.PeriodNumber > 0 {
			dt += "\n" + domain.FormatPeriodLabel(j.PeriodNumber, j.EndPeriodNumber)
		}
		pres := fmt.Sprintf("H:%d S:%d I:%d A:%d", r.Hadir, r.Sakit, r.Izin, r.Alpha)
		if r.Lainnya > 0 {
			pres += fmt.Sprintf("\nLain:%d", r.Lainnya)
		}
		statusLbl := "Aktif"
		if strings.EqualFold(j.Status, "CLOSED") {
			statusLbl = "Selesai"
		}
		if photoCount := domain.CountTeachingPhotos(j.TeachingPhotoData); photoCount > 1 {
			statusLbl += fmt.Sprintf("\n[%d Foto KBM]", photoCount)
		} else if photoCount == 1 {
			statusLbl += "\n[Foto KBM]"
		}
		teacher := j.RecordedByTeacherName
		if strings.TrimSpace(teacher) == "" {
			teacher = j.ScheduledTeacherName
		}
		subj := j.SubjectName
		if strings.TrimSpace(subj) == "" {
			subj = j.SubjectCode
		}
		dataRows = append(dataRows, []string{
			fmt.Sprintf("%d", i+1),
			dt,
			j.ClassName,
			subj,
			j.TopicSummary,
			j.CpTpRef,
			pres,
			statusLbl,
			teacher,
		})
	}
	b.drawTable(cols, dataRows, "Belum ada catatan jurnal pembelajaran sesuai filter yang dipilih.", nil)
}

func BuildLessonJournalPDF(req LessonJournalPDFRequest) ([]byte, error) {
	school := strings.TrimSpace(req.SchoolName)
	if school == "" {
		school = "SMP Negeri 1 Prambon"
	}
	printedAt := req.PrintedAt
	if printedAt.IsZero() {
		printedAt = time.Now()
	}
	year, sem := defaultPeriodStrings(req.AcademicYear, req.Semester, printedAt)
	printedBy := strings.TrimSpace(req.PrintedBy)
	if printedBy == "" {
		printedBy = "Guru / Administrator"
	}

	b := newJPDF(fmt.Sprintf("%s - Jurnal Pembelajaran & Presensi - Dicetak %s", school, printedAt.Format("02/01/2006 15:04")))
	b.center(b.y-14, strings.ToUpper(school), 13.5, true, 0.118, 0.106, 0.227)
	b.center(b.y-30, "JURNAL PEMBELAJARAN & PRESENSI MENGAJAR", 11.2, true, 0.357, 0.294, 0.659)
	b.line(jpdfMarginX, b.y-38, jpdfW-jpdfMarginX, b.y-38, 1.5, 0.357, 0.294, 0.659)
	b.line(jpdfMarginX, b.y-41, jpdfW-jpdfMarginX, b.y-41, 0.5, 0.357, 0.294, 0.659)
	b.y -= 52

	kelasLbl := "Semua Kelas"
	if v := strings.TrimSpace(req.ClassName); v != "" {
		kelasLbl = "Kelas " + v
	}
	mapelLbl := "Semua Mata Pelajaran"
	if v := strings.TrimSpace(req.SubjectName); v != "" {
		mapelLbl = v
	}
	b.text(jpdfMarginX, b.y-10, fmt.Sprintf("Tahun Ajaran: %s   |   Semester: %s   |   Kelas: %s   |   Mapel: %s", year, sem, kelasLbl, mapelLbl), 8.2, false, 0.251, 0.224, 0.380)
	b.text(jpdfMarginX, b.y-22, fmt.Sprintf("Rentang Tanggal: %s   |   Dicetak oleh: %s (%s)", formatDateRangeLabel(req.DateFrom, req.DateTo), printedBy, printedAt.Format("02/01/2006")), 8.2, false, 0.251, 0.224, 0.380)
	b.y -= 30

	totH, totS, totI, totA, closedCnt := 0, 0, 0, 0, 0
	for _, r := range req.Rows {
		totH += r.Hadir
		totS += r.Sakit
		totI += r.Izin
		totA += r.Alpha
		if strings.EqualFold(r.Journal.Status, "CLOSED") {
			closedCnt++
		}
	}
	b.rectFill(jpdfMarginX, b.y-19, jpdfContW, 19, 0.929, 0.918, 0.976)
	b.rectStroke(jpdfMarginX, b.y-19, jpdfContW, 19, 0.45, 0.80, 0.78, 0.90)
	b.text(jpdfMarginX+10, b.y-12.5, fmt.Sprintf("Ringkasan:   Total Pertemuan: %d (Selesai: %d)   |   Total Hadir: %d   |   Sakit: %d   |   Izin: %d   |   Alpha: %d", len(req.Rows), closedCnt, totH, totS, totI, totA), 8.2, true, 0.118, 0.106, 0.227)
	b.y -= 26

	drawLessonSection(b, req.Rows)
	b.drawSignature(school, printedBy, printedAt, "Guru Mata Pelajaran,")
	return b.bytes(), nil
}

func BuildCombinedTeacherJournalPDF(req CombinedJournalPDFRequest) ([]byte, error) {
	school := strings.TrimSpace(req.SchoolName)
	if school == "" {
		school = "SMP Negeri 1 Prambon"
	}
	printedAt := req.PrintedAt
	if printedAt.IsZero() {
		printedAt = time.Now()
	}
	year, sem := defaultPeriodStrings(req.AcademicYear, req.Semester, printedAt)
	printedBy := strings.TrimSpace(req.PrintedBy)
	if printedBy == "" {
		printedBy = "Guru / Administrator"
	}

	b := newJPDF(fmt.Sprintf("%s - Buku Jurnal Guru Terpadu (Pembelajaran, Sikap & Nilai) - Dicetak %s", school, printedAt.Format("02/01/2006 15:04")))
	b.center(b.y-14, strings.ToUpper(school), 13.5, true, 0.118, 0.106, 0.227)
	b.center(b.y-30, "BUKU JURNAL GURU TERPADU (PEMBELAJARAN, SIKAP & NILAI)", 11.0, true, 0.357, 0.294, 0.659)
	b.line(jpdfMarginX, b.y-38, jpdfW-jpdfMarginX, b.y-38, 1.5, 0.357, 0.294, 0.659)
	b.line(jpdfMarginX, b.y-41, jpdfW-jpdfMarginX, b.y-41, 0.5, 0.357, 0.294, 0.659)
	b.y -= 52

	kelasLbl := "Semua Kelas"
	if v := strings.TrimSpace(req.ClassName); v != "" {
		kelasLbl = "Kelas " + v
	}
	mapelLbl := "Semua Mata Pelajaran"
	if v := strings.TrimSpace(req.SubjectName); v != "" {
		mapelLbl = v
	} else if v := strings.TrimSpace(req.SubjectCode); v != "" {
		mapelLbl = v
	}
	b.text(jpdfMarginX, b.y-10, fmt.Sprintf("Tahun Ajaran: %s   |   Semester: %s   |   Kelas: %s   |   Mapel: %s", year, sem, kelasLbl, mapelLbl), 8.2, false, 0.251, 0.224, 0.380)
	b.text(jpdfMarginX, b.y-22, fmt.Sprintf("Rentang Tanggal: %s   |   Dicetak oleh: %s (%s)", formatDateRangeLabel(req.DateFrom, req.DateTo), printedBy, printedAt.Format("02/01/2006")), 8.2, false, 0.251, 0.224, 0.380)
	b.y -= 28

	// BAGIAN I: JURNAL PEMBELAJARAN & PRESENSI
	b.sectionBanner(fmt.Sprintf("BAGIAN I - JURNAL PEMBELAJARAN & PRESENSI SISWA (%d Pertemuan)", len(req.LessonRows)))
	drawLessonSection(b, req.LessonRows)

	// BAGIAN II: JURNAL CATATAN SIKAP
	b.y -= 8
	b.sectionBanner(fmt.Sprintf("BAGIAN II - JURNAL CATATAN PENILAIAN SIKAP SISWA (Total: %d | Sangat Baik: %d | Tidak Baik: %d)",
		req.AttitudeSummary.Total, req.AttitudeSummary.SangatBaik, req.AttitudeSummary.PerluBimbingan))

	sikapCols := []jpdfCol{
		{"No", 24, "center"},
		{"Tanggal & Waktu", 76, ""},
		{"Nama Siswa / NISN", 110, ""},
		{"Kelas", 44, ""},
		{"Mapel", 78, ""},
		{"Kategori & Butir", 104, ""},
		{"Catatan Perilaku", 162, ""},
		{"Tindak Lanjut", 100, ""},
		{"Guru", jpdfContW - (24 + 76 + 110 + 44 + 78 + 104 + 162 + 100), ""},
	}
	sikapRows := make([][]string, 0, len(req.AttitudeEntries))
	for i, e := range req.AttitudeEntries {
		dt := e.JournalDate
		if strings.TrimSpace(e.LessonTime) != "" {
			dt += "\n" + strings.TrimSpace(e.LessonTime)
		}
		stu := e.StudentName
		if strings.TrimSpace(e.StudentNISN) != "" {
			stu += "\nNISN: " + strings.TrimSpace(e.StudentNISN)
		}
		predLbl := "Baik"
		if strings.EqualFold(e.Predicate, sikap.PredicateSangatBaik) {
			predLbl = "Sangat Baik"
		} else if strings.EqualFold(e.Predicate, sikap.PredicatePerluBimbingan) {
			predLbl = "Tidak Baik"
		}
		aspectLbl := "Sosial"
		if strings.EqualFold(e.Aspect, sikap.AspectSpiritual) {
			aspectLbl = "Spiritual"
		}
		subj := strings.TrimSpace(e.SubjectName)
		if subj == "" {
			subj = "Umum / Pembiasaan"
		}
		follow := strings.TrimSpace(e.FollowUp)
		if follow == "" {
			follow = "-"
		}
		sikapRows = append(sikapRows, []string{
			fmt.Sprintf("%d", i+1),
			dt,
			stu,
			e.ClassName,
			subj,
			fmt.Sprintf("%s\n%s (%s)", predLbl, e.AttitudeTrait, aspectLbl),
			e.BehaviorNote,
			follow,
			e.RecordedByName,
		})
	}
	b.drawTable(sikapCols, sikapRows, "Belum ada catatan sikap siswa sesuai filter yang dipilih.", func(ri, ci, li int) (float64, float64, float64, bool) {
		if ci == 5 && li == 0 && ri < len(req.AttitudeEntries) {
			p := req.AttitudeEntries[ri].Predicate
			if strings.EqualFold(p, sikap.PredicateSangatBaik) {
				return 0.082, 0.502, 0.239, true
			}
			if strings.EqualFold(p, sikap.PredicatePerluBimbingan) {
				return 0.769, 0.086, 0.110, true
			}
		}
		return 0.118, 0.106, 0.227, false
	})

	// BAGIAN III: JURNAL NILAI HARIAN & PRAKTIK (CUSTOM GURU)
	b.y -= 8
	b.sectionBanner("BAGIAN III - JURNAL NILAI HARIAN & PRAKTIK SISWA (KOMPONEN CUSTOM GURU)")
	if req.DailyGrades != nil && len(req.DailyGrades.Columns) > 0 {
		dg := req.DailyGrades
		fixedW := 24.0 + 162.0 + 78.0 + 58.0
		compW := 64.0
		avail := jpdfContW - fixedW
		compW = avail / float64(len(dg.Columns))
		if compW < 42 {
			compW = 42
		}
		dCols := []jpdfCol{
			{"No", 24, "center"},
			{"Nama Siswa", 162, ""},
			{"NISN", 78, "center"},
		}
		for _, col := range dg.Columns {
			lbl := strings.TrimSpace(col.Title)
			if strings.TrimSpace(col.AssessmentDate) != "" {
				lbl += " (" + col.AssessmentDate + ")"
			}
			dCols = append(dCols, jpdfCol{lbl, compW, "center"})
		}
		dCols = append(dCols, jpdfCol{"Rata-rata", 58, "center"})
		sumW := 0.0
		for _, c := range dCols {
			sumW += c.w
		}
		if sumW > 0 && math.Abs(sumW-jpdfContW) > 0.5 {
			dCols[1].w += jpdfContW - sumW
			if dCols[1].w < 90 {
				dCols[1].w = 90
			}
		}
		dRows := make([][]string, 0, len(dg.Rows))
		for i, r := range dg.Rows {
			vals := []string{fmt.Sprintf("%d", i+1), r.StudentName, r.StudentNISN}
			for _, col := range dg.Columns {
				if sc, ok := r.Scores[col.ID]; ok && sc != nil {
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
			dRows = append(dRows, vals)
		}
		b.drawTable(dCols, dRows, "Belum ada nilai siswa yang diinput pada kolom custom ini.", nil)
	} else if req.GradeGrid != nil {
		kkm := req.GradeGrid.KKM
		if kkm <= 0 {
			kkm = 75
		}
		cfgs := req.GradeGrid.Configs
		fixedW := 24.0 + 160.0 + 78.0 + 54.0 + 46.0 + 62.0
		compW := 60.0
		if len(cfgs) > 0 {
			avail := jpdfContW - fixedW
			compW = avail / float64(len(cfgs))
			if compW < 42 {
				compW = 42
			}
		}
		gCols := []jpdfCol{
			{"No", 24, "center"},
			{"Nama Siswa", 160, ""},
			{"NISN", 78, "center"},
		}
		for _, cfg := range cfgs {
			lbl := strings.TrimSpace(cfg.ComponentCode)
			if lbl == "" {
				lbl = strings.TrimSpace(cfg.ComponentLabel)
			}
			gCols = append(gCols, jpdfCol{fmt.Sprintf("%s (%.0f%%)", lbl, cfg.WeightPct), compW, "center"})
		}
		gCols = append(gCols,
			jpdfCol{"Nilai Akhir", 54, "center"},
			jpdfCol{"Predikat", 46, "center"},
			jpdfCol{"Keterangan", 62, "center"},
		)
		// Normalize width to exact jpdfContW
		sumW := 0.0
		for _, c := range gCols {
			sumW += c.w
		}
		if sumW > 0 && math.Abs(sumW-jpdfContW) > 0.5 {
			gCols[1].w += jpdfContW - sumW
			if gCols[1].w < 90 {
				gCols[1].w = 90
			}
		}

		gRows := make([][]string, 0, len(req.GradeGrid.Rows))
		for i, r := range req.GradeGrid.Rows {
			vals := []string{
				fmt.Sprintf("%d", i+1),
				r.StudentName,
				r.NISN,
			}
			for _, cfg := range cfgs {
				code := strings.ToUpper(strings.TrimSpace(cfg.ComponentCode))
				if sc, ok := r.ComponentScores[code]; ok && sc != nil {
					vals = append(vals, fmt.Sprintf("%.1f", *sc))
				} else {
					vals = append(vals, "-")
				}
			}
			finalStr := "-"
			ketStr := "Belum Ada"
			if r.FinalScore != nil {
				finalStr = fmt.Sprintf("%.2f", *r.FinalScore)
				if r.IsPassed || *r.FinalScore >= kkm {
					ketStr = "Tuntas"
				} else {
					ketStr = "Remedial"
				}
			}
			predStr := r.Predicate
			if strings.TrimSpace(predStr) == "" {
				predStr = "-"
			}
			vals = append(vals, finalStr, predStr, ketStr)
			gRows = append(gRows, vals)
		}
		b.drawTable(gCols, gRows, "Belum ada data siswa/nilai komponen untuk kelas dan mata pelajaran ini.", nil)
	} else {
		note := strings.TrimSpace(req.GradeUnavailableNote)
		if note == "" {
			note = "Belum ada kolom nilai harian custom (misal: Tugas 1, Praktik, Kuis). Tambahkan di tab Jurnal Nilai (Custom)."
		}
		b.rectFill(jpdfMarginX, b.y-24, jpdfContW, 24, 0.996, 0.969, 0.902)
		b.rectStroke(jpdfMarginX, b.y-24, jpdfContW, 24, 0.45, 0.90, 0.78, 0.45)
		b.text(jpdfMarginX+10, b.y-15, note, 7.9, false, 0.561, 0.325, 0.0)
		b.y -= 28
	}

	b.drawSignature(school, printedBy, printedAt, "Guru Mata Pelajaran,")
	return b.bytes(), nil
}
