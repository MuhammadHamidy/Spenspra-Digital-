package executive

import (
	"bytes"
	"fmt"
	"strings"
	"unicode"
)

const (
	execPDFW      = 595.28
	execPDFH      = 841.89
	execMarginX   = 46.0
	execMarginTop = 50.0
	execMarginBot = 50.0
	execContentW  = execPDFW - 2*execMarginX
)

type execPDFBuilder struct {
	pages []*bytes.Buffer
	cur   *bytes.Buffer
	y     float64
	meta  string
}

func newExecPDF(meta string) *execPDFBuilder {
	b := &execPDFBuilder{meta: cleanPDF(meta)}
	b.newPage()
	return b
}

func (b *execPDFBuilder) newPage() {
	buf := &bytes.Buffer{}
	b.pages = append(b.pages, buf)
	b.cur = buf
	b.y = execPDFH - execMarginTop
}

func (b *execPDFBuilder) ensure(h float64) {
	if b.y-h < execMarginBot {
		b.newPage()
	}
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
	return res
}

func (b *execPDFBuilder) text(x, y float64, s string, size float64, bold bool, r, g, bl float64) {
	font := "/F1"
	if bold {
		font = "/F2"
	}
	fmt.Fprintf(b.cur, "q %.3f %.3f %.3f rg BT %s %.2f Tf 1 0 0 1 %.2f %.2f Tm (%s) Tj ET Q\n",
		r, g, bl, font, size, x, y, escPDF(cleanPDF(s)))
}

func (b *execPDFBuilder) center(y float64, s string, size float64, bold bool, r, g, bl float64) {
	w := estWidth(cleanPDF(s), size, bold)
	x := (execPDFW - w) / 2
	if x < execMarginX {
		x = execMarginX
	}
	b.text(x, y, s, size, bold, r, g, bl)
}

func (b *execPDFBuilder) line(x1, y1, x2, y2, lw, r, g, bl float64) {
	fmt.Fprintf(b.cur, "q %.2f w %.3f %.3f %.3f RG %.2f %.2f m %.2f %.2f l S Q\n", lw, r, g, bl, x1, y1, x2, y2)
}

func (b *execPDFBuilder) rectFill(x, y, w, h, r, g, bl float64) {
	fmt.Fprintf(b.cur, "q %.3f %.3f %.3f rg %.2f %.2f %.2f %.2f re f Q\n", r, g, bl, x, y, w, h)
}

func (b *execPDFBuilder) rectStroke(x, y, w, h, lw, r, g, bl float64) {
	fmt.Fprintf(b.cur, "q %.2f w %.3f %.3f %.3f RG %.2f %.2f %.2f %.2f re S Q\n", lw, r, g, bl, x, y, w, h)
}

func (b *execPDFBuilder) section(title string) {
	b.y -= 8
	b.ensure(34)
	b.rectFill(execMarginX, b.y-18, execContentW, 20, 0.929, 0.918, 0.976)
	b.rectFill(execMarginX, b.y-18, 3.5, 20, 0.357, 0.294, 0.659)
	b.text(execMarginX+10, b.y-12.5, title, 9.8, true, 0.118, 0.106, 0.227)
	b.y -= 25
}

func (b *execPDFBuilder) kv(label, val string) {
	labelW := 185.0
	lines := wrapLines(val, execContentW-labelW-14, 9.2, false)
	h := float64(len(lines))*12.5 + 6
	b.ensure(h + 4)
	top := b.y
	b.rectStroke(execMarginX, top-h, execContentW, h, 0.5, 0.890, 0.882, 0.941)
	b.rectFill(execMarginX+0.3, top-h+0.3, labelW-0.3, h-0.6, 0.969, 0.965, 0.992)
	b.line(execMarginX+labelW, top, execMarginX+labelW, top-h, 0.5, 0.890, 0.882, 0.941)
	b.text(execMarginX+7, top-12.5, label, 9.0, true, 0.251, 0.224, 0.380)
	for i, ln := range lines {
		b.text(execMarginX+labelW+7, top-12.5-float64(i)*12.5, ln, 9.2, false, 0.118, 0.106, 0.227)
	}
	b.y -= h
}

func (b *execPDFBuilder) para(s string, size float64, bold bool) {
	lh := size + 3.6
	for _, ln := range wrapLines(s, execContentW, size, bold) {
		b.ensure(lh + 2)
		if ln != "" {
			b.text(execMarginX, b.y-size, ln, size, bold, 0.118, 0.106, 0.227)
		}
		b.y -= lh
	}
	b.y -= 2
}

func (b *execPDFBuilder) bytes() []byte {
	total := len(b.pages)
	for i, p := range b.pages {
		fmt.Fprintf(p, "q 0.5 w 0.890 0.882 0.941 RG %.2f 34 m %.2f 34 l S Q\n", execMarginX, execPDFW-execMarginX)
		fmt.Fprintf(p, "q 0.373 0.357 0.471 rg BT /F1 7.8 Tf 1 0 0 1 %.2f 22 Tm (%s) Tj ET Q\n", execMarginX, escPDF(b.meta))
		lbl := fmt.Sprintf("Halaman %d / %d", i+1, total)
		fmt.Fprintf(p, "q 0.373 0.357 0.471 rg BT /F1 7.8 Tf 1 0 0 1 %.2f 22 Tm (%s) Tj ET Q\n",
			execPDFW-execMarginX-estWidth(lbl, 7.8, false), escPDF(lbl))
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
		writeObj(pObj, fmt.Sprintf("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %.2f %.2f] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents %d 0 R >>", execPDFW, execPDFH, cObj))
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

// BuildExecutiveReportPDF menghasilkan PDF laporan ringkasan sekolah sesuai periode terpilih.
func BuildExecutiveReportPDF(req ReportPDFRequest) ([]byte, error) {
	s := req.Summary
	if s == nil {
		return nil, fmt.Errorf("data ringkasan sekolah tidak tersedia")
	}
	school := strings.TrimSpace(req.SchoolName)
	if school == "" {
		school = "SMP Negeri 1 Prambon"
	}
	b := newExecPDF(fmt.Sprintf("%s - Ringkasan Sekolah (%s)", school, s.PeriodLabel))

	// Kop
	b.center(b.y-10, "PEMERINTAH KABUPATEN SIDOARJO", 9.5, false, 0.118, 0.106, 0.227)
	b.center(b.y-25, strings.ToUpper(school), 14, true, 0.118, 0.106, 0.227)
	b.center(b.y-40, fmt.Sprintf("LAPORAN RINGKASAN SEKOLAH - %s", strings.ToUpper(s.PeriodLabel)), 10.5, true, 0.357, 0.294, 0.659)
	b.center(b.y-53, fmt.Sprintf("Periode: %s s.d. %s | Semester %s %s", s.StartDate, s.EndDate, s.Semester, s.AcademicYear), 8.5, false, 0.373, 0.357, 0.471)
	b.y -= 61
	b.line(execMarginX, b.y, execPDFW-execMarginX, b.y, 1.5, 0.118, 0.106, 0.227)
	b.line(execMarginX, b.y-3, execPDFW-execMarginX, b.y-3, 0.5, 0.118, 0.106, 0.227)
	b.y -= 14

	// 1. Ringkasan Utama
	b.section("I. RINGKASAN UTAMA")
	attText := "Belum ada data"
	if s.StudentAttendance.HasData {
		attText = fmt.Sprintf("%.1f%% (tanggal terakhir %s)", s.StudentAttendance.LatestPercent, s.StudentAttendance.LatestDate)
	}
	b.kv("Kehadiran Siswa", attText)
	b.kv("Guru Sudah Presensi (Tutup Kelas & Jurnal)", fmt.Sprintf("%d / %d guru (%d belum selesai, %d jurnal belum ditutup/kosong)",
		s.TeacherPresence.CompletedTeachers, s.TeacherPresence.ScheduledTeachers, s.TeacherPresence.PendingTeachers, s.TeacherPresence.UnfinishedJournalsCount))
	b.kv("Perangkat Ajar Lengkap", fmt.Sprintf("%d / %d guru (%d menunggu TTD Kepsek)",
		s.Curriculum.CompleteTeachers, s.Curriculum.TotalTeachers, s.Curriculum.PendingPrincipalApprovals))
	b.kv("Kunjungan e-Perpus Periode Ini", fmt.Sprintf("%d kunjungan (%d pinjaman terlambat)", req.PerpusVisits, req.PerpusOverdue))
	b.kv("Karya Tulis Lolos Kurasi", fmt.Sprintf("%d karya", req.LiteraryCount))

	// 2. Kehadiran 5 Hari Sekolah
	b.section("II. KEHADIRAN SISWA (5 HARI SEKOLAH TERAKHIR)")
	if len(s.StudentAttendance.Daily5Days) == 0 {
		b.para("Belum ada data kehadiran siswa pada periode ini.", 9.0, false)
	} else {
		for _, d := range s.StudentAttendance.Daily5Days {
			b.kv(fmt.Sprintf("%s (%s)", d.DayLabel, d.Date), fmt.Sprintf("%.1f%% (%d / %d siswa hadir)", d.Percent, d.PresentCount, d.TotalCount))
		}
	}

	// 3. Kelengkapan Perangkat Ajar per Mapel
	b.section("III. KELENGKAPAN PERANGKAT AJAR PER MAPEL")
	if len(s.Curriculum.BySubject) == 0 {
		b.para("Belum ada data kelengkapan perangkat ajar per mata pelajaran.", 9.0, false)
	} else {
		for _, sub := range s.Curriculum.BySubject {
			b.kv(sub.SubjectName, fmt.Sprintf("%.0f%% (%d / %d guru)", sub.Percent, sub.CompletedCount, sub.TotalCount))
		}
	}

	// 4. Kunjungan Perpus per Bulan
	b.section("IV. KUNJUNGAN PERPUSTAKAAN PER BULAN")
	if len(req.PerpusTrend) == 0 {
		b.para("Belum ada data kunjungan perpustakaan per bulan.", 9.0, false)
	} else {
		for _, row := range req.PerpusTrend {
			b.kv(row.Month, fmt.Sprintf("%d kunjungan | %d peminjaman", row.Visits, row.Loans))
		}
	}

	// 5. Rata-rata CBT per Tingkat
	b.section("V. RATA-RATA NILAI UJIAN CBT PER TINGKAT")
	if len(req.CBTScores) == 0 {
		b.para("Belum ada data nilai ujian CBT pada periode ini.", 9.0, false)
	} else {
		for _, row := range req.CBTScores {
			b.kv(row.Label, fmt.Sprintf("%.1f / 100 (%d pengerjaan)", row.AverageScore, row.AttemptCount))
		}
	}

	// 6. Kesiswaan & Privasi BK
	b.section("VI. KESISWAAN & PRESTASI")
	b.kv("Prestasi Periode Ini", fmt.Sprintf("%d prestasi", s.Kesiswaan.AchievementsCount))
	b.kv("Kasus Pelanggaran Periode Ini", fmt.Sprintf("%d kasus", s.Kesiswaan.ViolationsCount))
	b.kv(fmt.Sprintf("Siswa Poin %d ke Atas", s.Kesiswaan.HighPointThreshold), fmt.Sprintf("%d siswa", s.Kesiswaan.HighPointStudentsCount))
	b.para("Catatan: "+s.Kesiswaan.BKPrivacyNote, 8.6, false)
	if len(s.Kesiswaan.RecentAchievements) > 0 {
		b.y -= 4
		b.para("Prestasi Terbaru:", 9.2, true)
		for _, a := range s.Kesiswaan.RecentAchievements {
			b.para(fmt.Sprintf("- %s (%s) - %s [%s]", a.StudentName, a.ClassName, a.Title, a.Level), 8.9, false)
		}
	}

	b.y -= 10
	b.ensure(42)
	b.para(fmt.Sprintf("Dicetak pada: %s", s.GeneratedAt.Format("02-01-2006 15:04")), 8.2, false)
	if strings.TrimSpace(req.PrincipalName) != "" {
		b.para(fmt.Sprintf("Kepala Sekolah: %s", req.PrincipalName), 8.8, true)
	}
	return b.bytes(), nil
}
