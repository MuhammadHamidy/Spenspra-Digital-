package usecase

import (
	"archive/zip"
	"bytes"
	"encoding/csv"
	"encoding/xml"
	"errors"
	"io"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/spenspra/kesiswaan-be/internal/presensi/domain"
)

// BuildScheduleTemplateCSV mengembalikan template CSV ber-BOM UTF-8 yang siap dibuka di Microsoft Excel.
func BuildScheduleTemplateCSV() []byte {
	var buf bytes.Buffer
	buf.Write([]byte{0xEF, 0xBB, 0xBF})
	w := csv.NewWriter(&buf)
	_ = w.Write([]string{
		"Hari",
		"JP",
		"Jam Mulai",
		"Jam Selesai",
		"Kelas",
		"Kode Mapel",
		"Nama Mapel",
		"Nama Guru",
		"Ruang",
	})
	_ = w.Write([]string{"Senin", "1", "07:00", "07:40", "VII-A", "BIND", "Bahasa Indonesia", "Isi Nama atau NIP Guru SSO", "R. 7A"})
	_ = w.Write([]string{"Senin", "2", "07:40", "08:20", "VII-A", "BIND", "Bahasa Indonesia", "Isi Nama atau NIP Guru SSO", "R. 7A"})
	_ = w.Write([]string{"Selasa", "1", "07:00", "07:40", "VII-A", "MTK", "Matematika", "Isi Nama atau NIP Guru SSO", "R. 7A"})
	w.Flush()
	return buf.Bytes()
}

// ParseScheduleFile mem-parsing file jadwal format .csv (pemisah koma/titik koma) atau .xlsx.
func ParseScheduleFile(filename string, data []byte) ([]domain.BulkScheduleRow, error) {
	if len(data) == 0 {
		return nil, errors.New("file jadwal kosong")
	}
	ext := strings.ToLower(strings.TrimSpace(filepath.Ext(filename)))
	var table [][]string
	var err error
	switch ext {
	case ".xlsx":
		table, err = parseXLSXRows(data)
	case ".csv", ".txt", "":
		table, err = parseCSVRows(data)
	default:
		return nil, errors.New("format file belum didukung; gunakan file .xlsx atau .csv dari template jadwal")
	}
	if err != nil {
		return nil, err
	}
	if len(table) < 2 {
		return nil, errors.New("file tidak memiliki baris data di bawah header")
	}

	headerIdx := mapHeaderColumns(table[0])
	if headerIdx["day"] < 0 || headerIdx["class_name"] < 0 {
		return nil, errors.New("kolom header wajib (Hari dan Kelas) tidak ditemukan; gunakan template resmi")
	}

	cell := func(row []string, key string) string {
		idx, ok := headerIdx[key]
		if !ok || idx < 0 || idx >= len(row) {
			return ""
		}
		return strings.TrimSpace(row[idx])
	}

	rows := make([]domain.BulkScheduleRow, 0, len(table)-1)
	for i := 1; i < len(table); i++ {
		r := table[i]
		if isRowBlank(r) {
			continue
		}
		dayRaw := cell(r, "day")
		jpRaw := cell(r, "period")
		jp, _ := strconv.Atoi(strings.TrimSpace(jpRaw))
		teacherRaw := cell(r, "teacher")
		teacherID := cell(r, "teacher_sso_id")
		if teacherRaw == "" {
			teacherRaw = teacherID
		}

		rows = append(rows, domain.BulkScheduleRow{
			RowNumber:    i + 1,
			Day:          dayRaw,
			DayOfWeek:    domain.ParseDayOfWeek(dayRaw),
			PeriodNumber: jp,
			StartTime:    cell(r, "start_time"),
			EndTime:      cell(r, "end_time"),
			ClassName:    cell(r, "class_name"),
			SubjectCode:  strings.ToUpper(cell(r, "subject_code")),
			SubjectName:  cell(r, "subject_name"),
			TeacherQuery: teacherRaw,
			TeacherSsoID: teacherID,
			TeacherName:  teacherRaw,
			RoomName:     cell(r, "room_name"),
		})
	}
	if len(rows) == 0 {
		return nil, errors.New("tidak ada baris jadwal aktif yang dapat dibaca")
	}
	return rows, nil
}

func isRowBlank(row []string) bool {
	for _, c := range row {
		if strings.TrimSpace(c) != "" {
			return false
		}
	}
	return true
}

func normalizeHeaderToken(s string) string {
	s = strings.TrimPrefix(s, "\xEF\xBB\xBF")
	s = strings.ToLower(strings.TrimSpace(s))
	s = strings.ReplaceAll(s, " ", "_")
	s = strings.ReplaceAll(s, "-", "_")
	s = strings.ReplaceAll(s, "/", "_")
	return s
}

func mapHeaderColumns(header []string) map[string]int {
	idx := map[string]int{
		"day":            -1,
		"period":         -1,
		"start_time":     -1,
		"end_time":       -1,
		"class_name":     -1,
		"subject_code":   -1,
		"subject_name":   -1,
		"teacher":        -1,
		"teacher_sso_id": -1,
		"room_name":      -1,
	}
	for i, h := range header {
		tok := normalizeHeaderToken(h)
		switch tok {
		case "hari", "day", "day_of_week":
			idx["day"] = i
		case "jp", "jam_ke", "jam_ke_", "period", "period_number":
			idx["period"] = i
		case "jam_mulai", "mulai", "start_time", "waktu_mulai":
			idx["start_time"] = i
		case "jam_selesai", "selesai", "end_time", "waktu_selesai":
			idx["end_time"] = i
		case "kelas", "rombel", "class_name", "class":
			idx["class_name"] = i
		case "kode_mapel", "kode", "subject_code":
			idx["subject_code"] = i
		case "nama_mapel", "mapel", "mata_pelajaran", "subject_name", "subject":
			idx["subject_name"] = i
		case "guru", "nama_guru", "nip_guru", "nama_nip_guru", "guru_pengampu", "teacher_name", "teacher":
			idx["teacher"] = i
		case "teacher_sso_id", "id_guru":
			idx["teacher_sso_id"] = i
		case "ruang", "ruangan", "room", "room_name":
			idx["room_name"] = i
		}
	}
	return idx
}

func parseCSVRows(data []byte) ([][]string, error) {
	trimmed := bytes.TrimPrefix(data, []byte{0xEF, 0xBB, 0xBF})
	firstLineEnd := bytes.IndexByte(trimmed, '\n')
	headerSample := trimmed
	if firstLineEnd > 0 {
		headerSample = trimmed[:firstLineEnd]
	}

	r := csv.NewReader(bytes.NewReader(trimmed))
	r.FieldsPerRecord = -1
	r.LazyQuotes = true
	if bytes.Count(headerSample, []byte(";")) > bytes.Count(headerSample, []byte(",")) {
		r.Comma = ';'
	}
	records, err := r.ReadAll()
	if err != nil {
		return nil, errors.New("gagal membaca isi CSV jadwal: " + err.Error())
	}
	return records, nil
}

type xlsxWorkbookCell struct {
	Ref  string `xml:"r,attr"`
	Type string `xml:"t,attr"`
	Val  string `xml:"v"`
	Is   struct {
		T string `xml:"t"`
		R []struct {
			T string `xml:"t"`
		} `xml:"r"`
	} `xml:"is"`
}

type xlsxWorksheetXML struct {
	Rows []struct {
		Cells []xlsxWorkbookCell `xml:"c"`
	} `xml:"sheetData>row"`
}

type xlsxSharedStringsXML struct {
	Items []struct {
		T string `xml:"t"`
		R []struct {
			T string `xml:"t"`
		} `xml:"r"`
	} `xml:"si"`
}

func colLettersToIndex(ref string) int {
	col := 0
	for i := 0; i < len(ref); i++ {
		ch := ref[i]
		if ch >= 'A' && ch <= 'Z' {
			col = col*26 + int(ch-'A'+1)
		} else if ch >= 'a' && ch <= 'z' {
			col = col*26 + int(ch-'a'+1)
		} else {
			break
		}
	}
	if col <= 0 {
		return -1
	}
	return col - 1
}

func parseXLSXRows(data []byte) ([][]string, error) {
	zr, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		return nil, errors.New("file .xlsx tidak valid atau rusak")
	}

	var sharedStrings []string
	var sheetBytes []byte

	for _, f := range zr.File {
		name := strings.TrimPrefix(f.Name, "/")
		if name == "xl/sharedStrings.xml" {
			rc, err := f.Open()
			if err == nil {
				raw, _ := io.ReadAll(io.LimitReader(rc, 8<<20))
				_ = rc.Close()
				var sst xlsxSharedStringsXML
				if xml.Unmarshal(raw, &sst) == nil {
					sharedStrings = make([]string, len(sst.Items))
					for i, item := range sst.Items {
						if item.T != "" {
							sharedStrings[i] = item.T
						} else if len(item.R) > 0 {
							var b strings.Builder
							for _, part := range item.R {
								b.WriteString(part.T)
							}
							sharedStrings[i] = b.String()
						}
					}
				}
			}
		} else if name == "xl/worksheets/sheet1.xml" {
			rc, err := f.Open()
			if err == nil {
				sheetBytes, _ = io.ReadAll(io.LimitReader(rc, 8<<20))
				_ = rc.Close()
			}
		}
	}

	if len(sheetBytes) == 0 {
		return nil, errors.New("sheet1.xml tidak ditemukan di dalam file .xlsx")
	}

	var ws xlsxWorksheetXML
	if err := xml.Unmarshal(sheetBytes, &ws); err != nil {
		return nil, errors.New("gagal mem-parsing worksheet Excel: " + err.Error())
	}

	maxCols := 0
	for _, r := range ws.Rows {
		for _, c := range r.Cells {
			if ci := colLettersToIndex(c.Ref); ci+1 > maxCols {
				maxCols = ci + 1
			}
		}
	}
	if maxCols == 0 {
		maxCols = len(ws.Rows)
	}

	out := make([][]string, 0, len(ws.Rows))
	for _, r := range ws.Rows {
		rowSlice := make([]string, maxCols)
		for pos, c := range r.Cells {
			ci := colLettersToIndex(c.Ref)
			if ci < 0 {
				ci = pos
			}
			if ci >= len(rowSlice) {
				continue
			}
			val := strings.TrimSpace(c.Val)
			switch c.Type {
			case "s":
				if idx, err := strconv.Atoi(val); err == nil && idx >= 0 && idx < len(sharedStrings) {
					val = sharedStrings[idx]
				}
			case "inlineStr":
				if c.Is.T != "" {
					val = c.Is.T
				} else if len(c.Is.R) > 0 {
					var b strings.Builder
					for _, part := range c.Is.R {
						b.WriteString(part.T)
					}
					val = b.String()
				}
			}
			rowSlice[ci] = strings.TrimSpace(val)
		}
		out = append(out, rowSlice)
	}
	return out, nil
}
