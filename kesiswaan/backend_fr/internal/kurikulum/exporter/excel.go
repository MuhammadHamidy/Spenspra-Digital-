package exporter

import (
	"bytes"
	"encoding/json"
	"fmt"
	"sort"
	"strings"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
)

func xlsCell(val, styleID string) string {
	s := xmlEscape(val)
	if styleID != "" {
		return fmt.Sprintf(`<Cell ss:StyleID="%s"><Data ss:Type="String">%s</Data></Cell>`, styleID, s)
	}
	return fmt.Sprintf(`<Cell><Data ss:Type="String">%s</Data></Cell>`, s)
}

func xlsRow(cells ...string) string {
	return "<Row>" + strings.Join(cells, "") + "</Row>\n"
}

// BuildExcelBytes menghasilkan workbook SpreadsheetML (.xls) terstruktur untuk template berbasis spreadsheet (KKTP, Promes, dsb.).
func BuildExcelBytes(
	doc *domain.TeachingDocument,
	content *domain.TeachingDocumentContent,
	templateValues map[string]interface{},
) ([]byte, error) {
	if doc == nil {
		return nil, fmt.Errorf("dokumen tidak boleh nil")
	}
	if content == nil {
		content = &domain.TeachingDocumentContent{}
	}

	var rows strings.Builder
	rows.WriteString(xlsRow(xlsCell("PEMERINTAH KABUPATEN SIDOARJO — DINAS PENDIDIKAN DAN KEBUDAYAAN", "title")))
	rows.WriteString(xlsRow(xlsCell("SMP NEGERI 1 PRAMBON", "title")))
	rows.WriteString(xlsRow(xlsCell(strings.ToUpper(doc.Title), "subtitle")))
	rows.WriteString(xlsRow(xlsCell("", "")))

	teacherDisplay := strings.TrimSpace(doc.TeacherName)
	if teacherDisplay == "" {
		teacherDisplay = "Guru Mata Pelajaran"
	}
	nipDisplay := strings.TrimSpace(content.Identitas.GuruNIP)
	if nipDisplay == "" && templateValues != nil {
		if rawNip, ok := templateValues["nip_guru"]; ok {
			nipDisplay = strings.TrimSpace(fmt.Sprintf("%v", rawNip))
			if nipDisplay == "<nil>" {
				nipDisplay = ""
			}
		}
	}

	rows.WriteString(xlsRow(xlsCell("Mata Pelajaran", "label"), xlsCell(fmt.Sprintf("%s (%s)", doc.SubjectName, doc.SubjectCode), "")))
	rows.WriteString(xlsRow(xlsCell("Kelas / Tingkat", "label"), xlsCell(fmt.Sprintf("Kelas %s (%s)", doc.GradeLevel, doc.ClassTargets), "")))
	rows.WriteString(xlsRow(xlsCell("Tahun Ajaran / Semester", "label"), xlsCell(fmt.Sprintf("%s · Semester %s", doc.AcademicYear, doc.Semester), "")))
	rows.WriteString(xlsRow(xlsCell("Guru Pengampu", "label"), xlsCell(teacherDisplay, "")))
	if nipDisplay != "" {
		rows.WriteString(xlsRow(xlsCell("NIP Guru", "label"), xlsCell(nipDisplay, "")))
	}
	if strings.TrimSpace(content.Identitas.AlokasiWaktu) != "" {
		rows.WriteString(xlsRow(xlsCell("Alokasi Waktu", "label"), xlsCell(content.Identitas.AlokasiWaktu, "")))
	}
	rows.WriteString(xlsRow(xlsCell("", "")))

	// Tabel khusus untuk bobot penilaian / komponen KKTP jika ada
	if len(content.BobotPenilaian) > 0 {
		rows.WriteString(xlsRow(
			xlsCell("No", "header"),
			xlsCell("Kode Komponen", "header"),
			xlsCell("Komponen Penilaian", "header"),
			xlsCell("Bobot (%)", "header"),
			xlsCell("Sumber Nilai", "header"),
		))
		for idx, w := range content.BobotPenilaian {
			rows.WriteString(xlsRow(
				xlsCell(fmt.Sprintf("%d", idx+1), "cell"),
				xlsCell(w.ComponentCode, "cell"),
				xlsCell(w.ComponentLabel, "cell"),
				xlsCell(fmt.Sprintf("%.0f%%", w.WeightPct), "cell"),
				xlsCell(w.SourceType, "cell"),
			))
		}
		rows.WriteString(xlsRow(xlsCell("", "")))
	}

	// Render nilai template terstruktur (tabel maupun daftar/paragraf) jika tersedia
	if len(templateValues) > 0 {
		keys := make([]string, 0, len(templateValues))
		for k := range templateValues {
			keys = append(keys, k)
		}
		sort.Strings(keys)

		var scalarRows []string
		for _, k := range keys {
			val := templateValues[k]
			if val == nil {
				continue
			}
			switch typed := val.(type) {
			case []interface{}:
				if len(typed) == 0 {
					continue
				}
				if firstMap, ok := typed[0].(map[string]interface{}); ok {
					colKeys := make([]string, 0, len(firstMap))
					for ck := range firstMap {
						colKeys = append(colKeys, ck)
					}
					sort.Strings(colKeys)
					rows.WriteString(xlsRow(xlsCell(strings.ToUpper(strings.ReplaceAll(k, "_", " ")), "subtitle")))
					hdr := make([]string, 0, len(colKeys))
					for _, ck := range colKeys {
						hdr = append(hdr, xlsCell(strings.ToUpper(strings.ReplaceAll(ck, "_", " ")), "header"))
					}
					rows.WriteString(xlsRow(hdr...))
					for _, item := range typed {
						rowMap, ok := item.(map[string]interface{})
						if !ok {
							continue
						}
						cells := make([]string, 0, len(colKeys))
						for _, ck := range colKeys {
							vStr := strings.TrimSpace(fmt.Sprintf("%v", rowMap[ck]))
							if vStr == "<nil>" {
								vStr = ""
							}
							cells = append(cells, xlsCell(vStr, "cell"))
						}
						rows.WriteString(xlsRow(cells...))
					}
					rows.WriteString(xlsRow(xlsCell("", "")))
					continue
				}
				var joined []string
				for _, item := range typed {
					s := strings.TrimSpace(fmt.Sprintf("%v", item))
					if s != "" && s != "<nil>" {
						joined = append(joined, "• "+s)
					}
				}
				if len(joined) > 0 {
					scalarRows = append(scalarRows, xlsRow(xlsCell(k, "label"), xlsCell(strings.Join(joined, "; "), "cell")))
				}
			default:
				s := strings.TrimSpace(fmt.Sprintf("%v", typed))
				if s != "" && s != "<nil>" {
					scalarRows = append(scalarRows, xlsRow(xlsCell(k, "label"), xlsCell(s, "cell")))
				}
			}
		}
		if len(scalarRows) > 0 {
			rows.WriteString(xlsRow(xlsCell("Bagian / Kolom", "header"), xlsCell("Isian Perangkat", "header")))
			for _, sr := range scalarRows {
				rows.WriteString(sr)
			}
			rows.WriteString(xlsRow(xlsCell("", "")))
		}
	}

	// Ringkasan CP/TP/ATP/Promes/RPE/Prota dari content_json
	appendSection := func(title string, items []string, single string) {
		if len(items) == 0 && strings.TrimSpace(single) == "" {
			return
		}
		rows.WriteString(xlsRow(xlsCell(title, "header"), xlsCell("Uraian", "header")))
		if strings.TrimSpace(single) != "" {
			rows.WriteString(xlsRow(xlsCell("1", "cell"), xlsCell(single, "cell")))
		}
		for i, it := range items {
			rows.WriteString(xlsRow(xlsCell(fmt.Sprintf("%d", i+1), "cell"), xlsCell(it, "cell")))
		}
		rows.WriteString(xlsRow(xlsCell("", "")))
	}

	appendSection("Capaian Pembelajaran (CP)", nil, content.CapaianPembelajaran)
	appendSection("Tujuan Pembelajaran (TP)", content.TujuanPembelajaran, "")
	appendSection("Alur Tujuan Pembelajaran (ATP)", content.AlurTujuan, "")
	appendSection("Ringkasan Program Semester (Promes)", nil, content.PromesRingkasan)
	appendSection("Ringkasan Program Tahunan (Prota)", nil, content.ProtaRingkasan)
	appendSection("Ringkasan Analisis Alokasi Waktu (RPE)", nil, content.RpeRingkasan)

	// Blok Tanda Tangan
	rows.WriteString(xlsRow(xlsCell("", "")))
	rows.WriteString(xlsRow(xlsCell("Mengetahui,", ""), xlsCell("", ""), xlsCell("Prambon, Sidoarjo", "")))
	rows.WriteString(xlsRow(xlsCell("Kepala SMP Negeri 1 Prambon", "label"), xlsCell("", ""), xlsCell("Guru Mata Pelajaran", "label")))
	rows.WriteString(xlsRow(xlsCell("", "")))
	rows.WriteString(xlsRow(xlsCell("", "")))
	rows.WriteString(xlsRow(xlsCell("________________________", ""), xlsCell("", ""), xlsCell(teacherDisplay, "label")))
	if nipDisplay != "" {
		rows.WriteString(xlsRow(xlsCell("NIP. -", ""), xlsCell("", ""), xlsCell("NIP. "+nipDisplay, "")))
	}

	var rawJsonPreview bytes.Buffer
	_ = json.Compact(&rawJsonPreview, []byte(`{}`))

	workbook := fmt.Sprintf(`<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Default" ss:Name="Normal">
   <Alignment ss:Vertical="Top" ss:WrapText="1"/>
   <Font ss:FontName="Calibri" ss:Size="11"/>
  </Style>
  <Style ss:ID="title">
   <Font ss:FontName="Calibri" ss:Size="13" ss:Bold="1"/>
  </Style>
  <Style ss:ID="subtitle">
   <Font ss:FontName="Calibri" ss:Size="11" ss:Bold="1" ss:Color="#473C83"/>
  </Style>
  <Style ss:ID="label">
   <Font ss:FontName="Calibri" ss:Size="11" ss:Bold="1"/>
  </Style>
  <Style ss:ID="header">
   <Font ss:FontName="Calibri" ss:Size="11" ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#5B4BA8" ss:Pattern="Solid"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/>
   </Borders>
  </Style>
  <Style ss:ID="cell">
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/>
   </Borders>
  </Style>
 </Styles>
 <Worksheet ss:Name="Perangkat_Ajar">
  <Table>
   <Column ss:Width="180"/>
   <Column ss:Width="260"/>
   <Column ss:Width="220"/>
   <Column ss:Width="140"/>
   <Column ss:Width="160"/>
   %s
  </Table>
 </Worksheet>
</Workbook>`, rows.String())

	return []byte(workbook), nil
}
