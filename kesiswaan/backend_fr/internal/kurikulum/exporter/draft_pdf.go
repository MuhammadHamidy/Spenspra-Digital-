package exporter

import (
	"bytes"
	"fmt"
	"strings"
	"unicode"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
)

const (
	pdfPageWidth   = 595.28
	pdfPageHeight  = 841.89
	pdfMarginX     = 48.0
	pdfMarginTop   = 52.0
	pdfMarginBot   = 52.0
	pdfContentW    = pdfPageWidth - 2*pdfMarginX
	pdfMaxLinesGap = 2.0
)

type pdfBuilder struct {
	pages   []*bytes.Buffer
	cur     *bytes.Buffer
	y       float64
	docMeta string
}

func newPDFBuilder(docMeta string) *pdfBuilder {
	b := &pdfBuilder{docMeta: sanitizePDFText(docMeta)}
	b.newPage()
	return b
}

func (b *pdfBuilder) newPage() {
	buf := &bytes.Buffer{}
	b.pages = append(b.pages, buf)
	b.cur = buf
	b.y = pdfPageHeight - pdfMarginTop
}

func (b *pdfBuilder) ensureSpace(needed float64) {
	if b.y-needed < pdfMarginBot {
		b.newPage()
	}
}

func sanitizePDFText(s string) string {
	var r strings.Builder
	for _, ch := range s {
		switch ch {
		case '\r':
			continue
		case '\t':
			r.WriteString("  ")
		case '–', '—', '−':
			r.WriteByte('-')
		case '‘', '’':
			r.WriteByte('\'')
		case '“', '”':
			r.WriteByte('"')
		case '•', '·':
			r.WriteByte('-')
		case '×':
			r.WriteByte('x')
		case '✓', '✔':
			r.WriteString("[v]")
		case '…':
			r.WriteString("...")
		case '\u00a0':
			r.WriteByte(' ')
		default:
			if ch == '\n' {
				r.WriteByte('\n')
			} else if ch >= 32 && ch <= 126 {
				r.WriteRune(ch)
			} else if ch >= 160 && ch <= 255 {
				// WinAnsi safe printable Latin-1 subset mapped via simple ASCII fallback
				if unicode.IsLetter(ch) || unicode.IsDigit(ch) || unicode.IsPunct(ch) || unicode.IsSymbol(ch) {
					r.WriteByte('?')
				} else {
					r.WriteByte(' ')
				}
			}
		}
	}
	return r.String()
}

func escapePDFString(s string) string {
	s = strings.ReplaceAll(s, `\`, `\\`)
	s = strings.ReplaceAll(s, `(`, `\(`)
	s = strings.ReplaceAll(s, `)`, `\)`)
	return s
}

func approxCharWidth(ch rune, fontSize float64, bold bool) float64 {
	var factor float64
	switch ch {
	case 'i', 'l', 'I', '!', '.', ',', ':', ';', '\'', '|', ' ':
		factor = 0.28
	case 'f', 'j', 'r', 't', '-', '(', ')', '[', ']':
		factor = 0.34
	case 'm', 'w', 'M', 'W':
		factor = 0.80
	default:
		if unicode.IsUpper(ch) {
			factor = 0.65
		} else {
			factor = 0.51
		}
	}
	if bold {
		factor *= 1.06
	}
	return factor * fontSize
}

func approxTextWidth(s string, fontSize float64, bold bool) float64 {
	w := 0.0
	for _, r := range s {
		w += approxCharWidth(r, fontSize, bold)
	}
	return w
}

func wrapPDFText(text string, maxWidth, fontSize float64, bold bool) []string {
	cleaned := sanitizePDFText(text)
	if strings.TrimSpace(cleaned) == "" {
		return []string{"-"}
	}
	paragraphs := strings.Split(cleaned, "\n")
	var out []string
	for _, para := range paragraphs {
		words := strings.Fields(para)
		if len(words) == 0 {
			out = append(out, "")
			continue
		}
		line := words[0]
		for _, w := range words[1:] {
			candidate := line + " " + w
			if approxTextWidth(candidate, fontSize, bold) <= maxWidth {
				line = candidate
			} else {
				out = append(out, line)
				// Pecah kata yang sangat panjang agar tidak menembus margin kanan
				if approxTextWidth(w, fontSize, bold) > maxWidth {
					chunk := ""
					for _, r := range w {
						if approxTextWidth(chunk+string(r), fontSize, bold) > maxWidth && chunk != "" {
							out = append(out, chunk)
							chunk = string(r)
						} else {
							chunk += string(r)
						}
					}
					line = chunk
				} else {
					line = w
				}
			}
		}
		if line != "" {
			out = append(out, line)
		}
	}
	return out
}

func (b *pdfBuilder) drawTextAt(x, y float64, text string, size float64, bold bool, r, g, bl float64) {
	font := "/F1"
	if bold {
		font = "/F2"
	}
	fmt.Fprintf(b.cur, "q %.3f %.3f %.3f rg BT %s %.2f Tf 1 0 0 1 %.2f %.2f Tm (%s) Tj ET Q\n",
		r, g, bl, font, size, x, y, escapePDFString(sanitizePDFText(text)))
}

func (b *pdfBuilder) drawCenteredText(y float64, text string, size float64, bold bool, r, g, bl float64) {
	w := approxTextWidth(sanitizePDFText(text), size, bold)
	x := (pdfPageWidth - w) / 2
	if x < pdfMarginX {
		x = pdfMarginX
	}
	b.drawTextAt(x, y, text, size, bold, r, g, bl)
}

func (b *pdfBuilder) drawLine(x1, y1, x2, y2, width, r, g, bl float64) {
	fmt.Fprintf(b.cur, "q %.2f w %.3f %.3f %.3f RG %.2f %.2f m %.2f %.2f l S Q\n", width, r, g, bl, x1, y1, x2, y2)
}

func (b *pdfBuilder) drawRectFill(x, y, w, h, r, g, bl float64) {
	fmt.Fprintf(b.cur, "q %.3f %.3f %.3f rg %.2f %.2f %.2f %.2f re f Q\n", r, g, bl, x, y, w, h)
}

func (b *pdfBuilder) drawRectStroke(x, y, w, h, lw, r, g, bl float64) {
	fmt.Fprintf(b.cur, "q %.2f w %.3f %.3f %.3f RG %.2f %.2f %.2f %.2f re S Q\n", lw, r, g, bl, x, y, w, h)
}

func (b *pdfBuilder) sectionHeading(title string) {
	b.y -= 8
	b.ensureSpace(34)
	b.drawRectFill(pdfMarginX, b.y-18, pdfContentW, 20, 0.929, 0.918, 0.976) // #EDEAF9
	b.drawRectFill(pdfMarginX, b.y-18, 3.5, 20, 0.357, 0.294, 0.659)         // #5B4BA8
	b.drawTextAt(pdfMarginX+10, b.y-12.5, title, 10, true, 0.118, 0.106, 0.227)
	b.y -= 26
}

func (b *pdfBuilder) writeParagraph(text string, size float64, bold bool, indent float64) {
	lineH := size + 3.8
	lines := wrapPDFText(text, pdfContentW-indent, size, bold)
	for _, ln := range lines {
		b.ensureSpace(lineH + pdfMaxLinesGap)
		if ln != "" {
			b.drawTextAt(pdfMarginX+indent, b.y-size, ln, size, bold, 0.118, 0.106, 0.227)
		}
		b.y -= lineH
	}
	b.y -= 3
}

func (b *pdfBuilder) writeKVRow(label, value string) {
	labelW := 148.0
	valW := pdfContentW - labelW - 14
	valLines := wrapPDFText(value, valW, 9.2, false)
	lineH := 12.6
	rowH := float64(len(valLines))*lineH + 6
	b.ensureSpace(rowH + 4)

	topY := b.y
	b.drawRectStroke(pdfMarginX, topY-rowH, pdfContentW, rowH, 0.5, 0.890, 0.882, 0.941)
	b.drawRectFill(pdfMarginX+0.3, topY-rowH+0.3, labelW-0.3, rowH-0.6, 0.969, 0.965, 0.992)
	b.drawLine(pdfMarginX+labelW, topY, pdfMarginX+labelW, topY-rowH, 0.5, 0.890, 0.882, 0.941)

	b.drawTextAt(pdfMarginX+7, topY-12.5, label, 9.0, true, 0.251, 0.224, 0.380)
	for i, ln := range valLines {
		b.drawTextAt(pdfMarginX+labelW+7, topY-12.5-float64(i)*lineH, ln, 9.2, false, 0.118, 0.106, 0.227)
	}
	b.y -= rowH
}

func (b *pdfBuilder) finalize() []byte {
	totalPages := len(b.pages)
	for idx, p := range b.pages {
		// Footer halaman
		fmt.Fprintf(p, "q 0.5 w 0.890 0.882 0.941 RG %.2f %.2f m %.2f %.2f l S Q\n",
			pdfMarginX, 34.0, pdfPageWidth-pdfMarginX, 34.0)
		fmt.Fprintf(p, "q 0.373 0.357 0.471 rg BT /F1 7.8 Tf 1 0 0 1 %.2f %.2f Tm (%s) Tj ET Q\n",
			pdfMarginX, 22.0, escapePDFString(b.docMeta))
		pgLabel := fmt.Sprintf("Halaman %d / %d", idx+1, totalPages)
		pgW := approxTextWidth(pgLabel, 7.8, false)
		fmt.Fprintf(p, "q 0.373 0.357 0.471 rg BT /F1 7.8 Tf 1 0 0 1 %.2f %.2f Tm (%s) Tj ET Q\n",
			pdfPageWidth-pdfMarginX-pgW, 22.0, escapePDFString(pgLabel))
	}

	// Objek PDF:
	// 1: Catalog
	// 2: Pages
	// 3: Font Helvetica (/F1)
	// 4: Font Helvetica-Bold (/F2)
	// Kemudian tiap halaman: Page obj + Content stream obj
	var buf bytes.Buffer
	buf.WriteString("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n")

	offsets := make([]int, 1) // 1-indexed
	writeObj := func(objNum int, body string) {
		for len(offsets) <= objNum {
			offsets = append(offsets, 0)
		}
		offsets[objNum] = buf.Len()
		fmt.Fprintf(&buf, "%d 0 obj\n%s\nendobj\n", objNum, body)
	}

	kids := make([]string, 0, totalPages)
	for i := 0; i < totalPages; i++ {
		pageObj := 5 + i*2
		kids = append(kids, fmt.Sprintf("%d 0 R", pageObj))
	}

	writeObj(1, "<< /Type /Catalog /Pages 2 0 R >>")
	writeObj(2, fmt.Sprintf("<< /Type /Pages /Kids [ %s ] /Count %d >>", strings.Join(kids, " "), totalPages))
	writeObj(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>")
	writeObj(4, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>")

	for i, p := range b.pages {
		pageObj := 5 + i*2
		contentObj := pageObj + 1
		stream := p.Bytes()
		writeObj(pageObj, fmt.Sprintf(
			"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %.2f %.2f] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents %d 0 R >>",
			pdfPageWidth, pdfPageHeight, contentObj,
		))
		writeObj(contentObj, fmt.Sprintf("<< /Length %d >>\nstream\n%s\nendstream", len(stream), string(stream)))
	}

	xrefPos := buf.Len()
	fmt.Fprintf(&buf, "xref\n0 %d\n", len(offsets))
	buf.WriteString("0000000000 65535 f \n")
	for i := 1; i < len(offsets); i++ {
		fmt.Fprintf(&buf, "%010d 00000 n \n", offsets[i])
	}
	fmt.Fprintf(&buf, "trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n", len(offsets), xrefPos)
	return buf.Bytes()
}

func isLKPDType(docType string) bool {
	return strings.EqualFold(strings.TrimSpace(docType), domain.DocTypeLKPD)
}

func valueOrDash(s string) string {
	t := strings.TrimSpace(s)
	if t == "" {
		return "-"
	}
	return t
}

// BuildDraftPDFBytes menghasilkan berkas PDF 1.4 A4 resmi sekolah tanpa dependensi eksternal.
func BuildDraftPDFBytes(draft domain.DraftRancangan) ([]byte, error) {
	isLKPD := isLKPDType(draft.DocType)
	ver := draft.Version
	if ver <= 0 {
		ver = 1
	}
	docLabel := "MODUL AJAR PEMBELAJARAN MENDALAM"
	if isLKPD {
		docLabel = "LEMBAR KERJA PESERTA DIDIK (LKPD)"
	}

	meta := fmt.Sprintf("SMP Negeri 1 Prambon - %s v%d", valueOrDash(draft.Title), ver)
	b := newPDFBuilder(meta)

	// Kop resmi SMPN 1 Prambon
	b.drawCenteredText(b.y-10, "PEMERINTAH KABUPATEN SIDOARJO", 10, false, 0.118, 0.106, 0.227)
	b.drawCenteredText(b.y-25, "SMP NEGERI 1 PRAMBON", 14.5, true, 0.118, 0.106, 0.227)
	b.drawCenteredText(b.y-39, "Jalan Raya Prambon No. 1, Sidoarjo, Jawa Timur", 8.5, false, 0.373, 0.357, 0.471)
	b.y -= 47
	b.drawLine(pdfMarginX, b.y, pdfPageWidth-pdfMarginX, b.y, 1.8, 0.118, 0.106, 0.227)
	b.drawLine(pdfMarginX, b.y-3, pdfPageWidth-pdfMarginX, b.y-3, 0.6, 0.118, 0.106, 0.227)
	b.y -= 18

	b.drawCenteredText(b.y-4, docLabel, 11.5, true, 0.357, 0.294, 0.659)
	b.y -= 18
	titleLines := wrapPDFText(valueOrDash(draft.Title), pdfContentW-20, 10.5, true)
	for _, ln := range titleLines {
		b.drawCenteredText(b.y-4, ln, 10.5, true, 0.118, 0.106, 0.227)
		b.y -= 14
	}
	b.drawCenteredText(b.y-2, fmt.Sprintf("Versi Dokumen: v%d", ver), 8.2, false, 0.373, 0.357, 0.471)
	b.y -= 10

	// I. Identitas
	b.sectionHeading("I. IDENTITAS MODUL")
	b.writeKVRow("Satuan Pendidikan", valueOrDash(draft.Identitas.Sekolah))
	guruText := valueOrDash(draft.Identitas.Guru)
	if strings.TrimSpace(draft.Identitas.NIP) != "" {
		guruText += " (NIP. " + strings.TrimSpace(draft.Identitas.NIP) + ")"
	}
	b.writeKVRow("Guru Pengampu", guruText)
	b.writeKVRow("Mata Pelajaran", valueOrDash(draft.Identitas.Mapel))
	b.writeKVRow("Kelas / Fase", fmt.Sprintf("Kelas %s / %s", valueOrDash(draft.Identitas.Tingkat), valueOrDash(draft.Identitas.Fase)))
	b.writeKVRow("Tahun Ajaran / Semester", fmt.Sprintf("%s / %s", valueOrDash(draft.Identitas.Tahun), valueOrDash(draft.Identitas.Semester)))
	b.writeKVRow("Alokasi Waktu", valueOrDash(draft.Identitas.JP))
	b.writeKVRow("Topik / Elemen", valueOrDash(draft.Identitas.Topik))
	b.writeKVRow("Target Peserta Didik", valueOrDash(draft.Identitas.TargetSiswa))

	// II. CP & Tujuan
	b.sectionHeading("II. CAPAIAN PEMBELAJARAN & TUJUAN PEMBELAJARAN")
	if strings.EqualFold(draft.CP.Status, "found") && strings.TrimSpace(draft.CP.Text) != "" {
		b.writeParagraph("Rujukan CP Resmi: "+valueOrDash(draft.CP.Ref), 9.0, true, 0)
		b.writeParagraph(draft.CP.Text, 9.2, false, 6)
	} else {
		b.writeParagraph("Catatan CP: CP resmi untuk mata pelajaran ini belum tersedia pada tabel rujukan sekolah (tidak dikarang oleh AI).", 9.0, false, 0)
	}
	b.y -= 3
	b.writeParagraph("Tujuan Pembelajaran:", 9.3, true, 0)
	b.writeParagraph(valueOrDash(draft.Tujuan), 9.2, false, 6)

	if !isLKPD {
		// III. Komponen Utama
		b.sectionHeading("III. KOMPONEN UTAMA PEMBELAJARAN MENDALAM")
		b.writeKVRow("Model Pembelajaran", valueOrDash(draft.Komponen.Model))
		b.writeKVRow("Metode Pembelajaran", valueOrDash(draft.Komponen.Metode))
		b.writeKVRow("Pendekatan & Diferensiasi", valueOrDash(draft.Komponen.Pendekatan))
		b.writeKVRow("Materi Esensial", valueOrDash(draft.Komponen.MateriEsensial))

		// IV. Langkah Pembelajaran per Pertemuan
		b.sectionHeading("IV. LANGKAH PEMBELAJARAN PER PERTEMUAN")
		if len(draft.Pertemuan) == 0 {
			b.writeParagraph("Belum ada rincian pertemuan.", 9.2, false, 0)
		} else {
			for i, m := range draft.Pertemuan {
				no := m.Nomor
				if no <= 0 {
					no = i + 1
				}
				b.ensureSpace(44)
				b.writeParagraph(fmt.Sprintf("Pertemuan %d (%s) - %s", no, valueOrDash(m.JP), valueOrDash(m.Fokus)), 9.5, true, 0)
				if strings.TrimSpace(m.Tujuan) != "" {
					b.writeParagraph("Tujuan: "+m.Tujuan, 9.0, false, 10)
				}
				if strings.TrimSpace(m.Materi) != "" {
					b.writeParagraph("Materi: "+m.Materi, 9.0, false, 10)
				}
				b.writeParagraph("Kegiatan: "+valueOrDash(m.Kegiatan), 9.0, false, 10)
				if strings.TrimSpace(m.Asesmen) != "" {
					b.writeParagraph("Asesmen: "+m.Asesmen, 9.0, false, 10)
				}
				b.y -= 3
			}
		}

		// V. Asesmen & Rubrik
		b.sectionHeading("V. ASESMEN & RUBRIK PENILAIAN")
		b.writeKVRow("Asesmen Diagnostik", valueOrDash(draft.Asesmen.Diagnostik))
		b.writeKVRow("Asesmen Formatif", valueOrDash(draft.Asesmen.Formatif))
		b.writeKVRow("Asesmen Sumatif", valueOrDash(draft.Asesmen.Sumatif))
		if strings.TrimSpace(draft.Asesmen.RubrikRingkas) != "" {
			b.writeKVRow("Ringkasan Rubrik", draft.Asesmen.RubrikRingkas)
		}
	}

	// Lampiran LKPD (atau Isi Utama untuk docType LKPD)
	lkpdHeading := "LAMPIRAN: LEMBAR KERJA PESERTA DIDIK (LKPD)"
	if isLKPD {
		lkpdHeading = "III. LEMBAR KERJA PESERTA DIDIK (LKPD)"
	}
	b.sectionHeading(lkpdHeading)
	b.writeKVRow("Judul LKPD", valueOrDash(draft.LKPD.Judul))
	if strings.TrimSpace(draft.LKPD.Bacaan) != "" {
		b.writeKVRow("Bahan Bacaan / Stimulus", draft.LKPD.Bacaan)
	}
	b.writeKVRow("Petunjuk Kerja", valueOrDash(draft.LKPD.Petunjuk))
	b.writeKVRow("Tugas / Aktivitas", valueOrDash(draft.LKPD.Tugas))
	if strings.TrimSpace(draft.LKPD.Refleksi) != "" {
		b.writeKVRow("Pertanyaan Reflektif", draft.LKPD.Refleksi)
	}

	// Blok Pengesahan & Tanda Tangan
	b.ensureSpace(125)
	b.y -= 14
	sigY := b.y
	leftCenter := pdfMarginX + pdfContentW*0.25
	rightCenter := pdfMarginX + pdfContentW*0.75

	drawCenteredCol := func(centerX, y float64, txt string, size float64, bold bool, r, g, bl float64) {
		w := approxTextWidth(sanitizePDFText(txt), size, bold)
		b.drawTextAt(centerX-w/2, y, txt, size, bold, r, g, bl)
	}

	drawCenteredCol(leftCenter, sigY-10, "Mengetahui,", 9.2, false, 0.118, 0.106, 0.227)
	drawCenteredCol(leftCenter, sigY-23, "Kepala SMP Negeri 1 Prambon", 9.2, false, 0.118, 0.106, 0.227)

	drawCenteredCol(rightCenter, sigY-10, fmt.Sprintf("Prambon, %s %s", valueOrDash(draft.Identitas.Semester), valueOrDash(draft.Identitas.Tahun)), 9.2, false, 0.118, 0.106, 0.227)
	drawCenteredCol(rightCenter, sigY-23, "Guru Mata Pelajaran", 9.2, false, 0.118, 0.106, 0.227)

	sigCode := strings.TrimSpace(draft.Pengesahan.SignatureCode)
	if isLKPD {
		drawCenteredCol(leftCenter, sigY-48, "(Dokumen LKPD)", 8.0, false, 0.373, 0.357, 0.471)
	} else if sigCode != "" {
		boxW := 180.0
		b.drawRectFill(leftCenter-boxW/2, sigY-62, boxW, 24, 0.894, 0.957, 0.925) // #E4F4EC
		b.drawRectStroke(leftCenter-boxW/2, sigY-62, boxW, 24, 0.6, 0.071, 0.443, 0.290)
		drawCenteredCol(leftCenter, sigY-47, "TTD Elektronik Sah", 7.8, true, 0.071, 0.443, 0.290)
		drawCenteredCol(leftCenter, sigY-57, sigCode, 7.6, false, 0.071, 0.443, 0.290)
	} else {
		drawCenteredCol(leftCenter, sigY-48, "(Menunggu TTD Kepala Sekolah)", 8.2, false, 0.561, 0.325, 0.000)
	}

	kepsekNama := valueOrDash(draft.Pengesahan.KepsekNama)
	if kepsekNama == "-" {
		kepsekNama = "Yekti Eriani, S.Pd., M.Pd."
	}
	kepsekNIP := valueOrDash(draft.Pengesahan.KepsekNIP)
	if kepsekNIP == "-" {
		kepsekNIP = "198308142009022008"
	}

	drawCenteredCol(leftCenter, sigY-82, kepsekNama, 9.2, true, 0.118, 0.106, 0.227)
	drawCenteredCol(leftCenter, sigY-95, "NIP. "+kepsekNIP, 8.6, false, 0.373, 0.357, 0.471)

	drawCenteredCol(rightCenter, sigY-82, valueOrDash(draft.Identitas.Guru), 9.2, true, 0.118, 0.106, 0.227)
	drawCenteredCol(rightCenter, sigY-95, "NIP. "+valueOrDash(draft.Identitas.NIP), 8.6, false, 0.373, 0.357, 0.471)

	b.y = sigY - 108

	return b.finalize(), nil
}
