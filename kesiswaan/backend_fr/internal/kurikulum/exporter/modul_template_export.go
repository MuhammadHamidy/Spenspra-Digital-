package exporter

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
)

// BuildModulAjarTemplateValues memetakan seluruh 5 bagian Modul Ajar (Identitas, Komponen Utama,
// Langkah per Pertemuan, Penilaian & Refleksi, LKPD per Pertemuan, Rubrik) ke penanda MODUL_AJAR.docx resmi.
func BuildModulAjarTemplateValues(d domain.DraftRancangan, minutesPerJP int) map[string]interface{} {
	if minutesPerJP <= 0 {
		minutesPerJP = 40
	}
	kelasRoman := domain.GradeToRoman(domain.ExtractGradeFromClassCode(d.Identitas.Tingkat))
	fase := strings.TrimSpace(d.Identitas.Fase)
	if fase == "" {
		fase = "Fase D"
	}

	totalJP := 0
	pertemuanRows := make([]map[string]interface{}, 0, len(d.Pertemuan))
	waktuParts := make([]string, 0, len(d.Pertemuan))
	for i, m := range d.Pertemuan {
		no := m.Nomor
		if no <= 0 {
			no = i + 1
		}
		jp := domain.ParseMeetingJP(m)
		if jp <= 0 {
			jp = 2
		}
		menit := m.Menit
		if menit <= 0 {
			menit = jp * minutesPerJP
		}
		totalJP += jp
		waktuParts = append(waktuParts, fmt.Sprintf("P%d: %d JP (%d mnt)", no, jp, menit))
		pertemuanRows = append(pertemuanRows, map[string]interface{}{
			"nomor":             no,
			"jp":                jp,
			"menit":             menit,
			"fokus":             m.Fokus,
			"pendahuluan":       nonEmptyText(m.Pendahuluan, m.Kegiatan),
			"inti_memahami":     m.IntiMemahami,
			"inti_mengaplikasi": m.IntiMengaplikasi,
			"inti_merefleksi":   m.IntiMerefleksi,
			"penutup":           m.Penutup,
		})
	}
	if d.ATPLink != nil && d.ATPLink.ModuleJP > 0 {
		totalJP = d.ATPLink.ModuleJP
	}

	lkpdRows := make([]map[string]interface{}, 0, len(d.LKPDList))
	if len(d.LKPDList) > 0 {
		for _, item := range d.LKPDList {
			lkpdRows = append(lkpdRows, map[string]interface{}{
				"pertemuan_ke": item.PertemuanKe,
				"judul_lkpd":   item.Judul,
				"petunjuk":     item.Petunjuk,
				"tugas":        item.Tugas,
			})
		}
	} else if strings.TrimSpace(d.LKPD.Judul) != "" || strings.TrimSpace(d.LKPD.Tugas) != "" {
		lkpdRows = append(lkpdRows, map[string]interface{}{
			"pertemuan_ke": 1,
			"judul_lkpd":   d.LKPD.Judul,
			"petunjuk":     d.LKPD.Petunjuk,
			"tugas":        d.LKPD.Tugas,
		})
	}

	rubrikRows := make([]map[string]interface{}, 0, len(d.RubrikList))
	for _, r := range d.RubrikList {
		rubrikRows = append(rubrikRows, map[string]interface{}{
			"aspek":           r.Aspek,
			"sangat_baik":     r.SangatBaik,
			"baik":            r.Baik,
			"cukup":           r.Cukup,
			"perlu_bimbingan": r.PerluBimbingan,
		})
	}

	materiATP := strings.TrimSpace(d.Identitas.Topik)
	iktpModul := ""
	if d.ATPLink != nil {
		if strings.TrimSpace(d.ATPLink.ATPMateri) != "" {
			materiATP = d.ATPLink.ATPMateri
		}
		iktpModul = strings.TrimSpace(d.ATPLink.ATPIKTP)
	}

	return map[string]interface{}{
		"nama_sekolah":            nonEmptyText(d.Identitas.Sekolah, "SMP Negeri 1 Prambon"),
		"mapel":                   d.Identitas.Mapel,
		"kelas_romawi":            kelasRoman,
		"fase":                    fase,
		"semester":                nonEmptyText(d.Identitas.Semester, "Ganjil"),
		"tahun_ajaran":            strings.ReplaceAll(d.Identitas.Tahun, "-", "/"),
		"alokasi_waktu_semester":  fmt.Sprintf("%d JP (%d pertemuan)", totalJP, len(d.Pertemuan)),
		"guru_nama":               d.Identitas.Guru,
		"guru_nip":                d.Identitas.NIP,
		"kepsek_nama":             d.Pengesahan.KepsekNama,
		"kepsek_nip":              d.Pengesahan.KepsekNIP,
		"kota_sekolah":            "Prambon",
		"tanggal_ttd":             time.Now().Format("02 January 2006"),
		"topik":                   d.Identitas.Topik,
		"materi_atp":              materiATP,
		"alokasi_jp_modul":        totalJP,
		"jumlah_pertemuan":        len(d.Pertemuan),
		"rincian_waktu_pertemuan": strings.Join(waktuParts, "; "),
		"tp_modul":                d.Tujuan,
		"iktp_modul":              iktpModul,
		"profil_lulusan":          strings.Join(d.Komponen.ProfilLulusan, ", "),
		"model_pembelajaran":      d.Komponen.Model,
		"metode_pembelajaran":     d.Komponen.Metode,
		"pendekatan_pembelajaran": d.Komponen.Pendekatan,
		"mitra_pembelajaran":      d.Komponen.Mitra,
		"lingkungan_pembelajaran": d.Komponen.Lingkungan,
		"sarana_prasarana":        d.Komponen.Sarana,
		"pertanyaan_pemantik":     d.Komponen.PertanyaanPemantik,
		"materi_esensial":         d.Komponen.MateriEsensial,
		"pertemuan":               pertemuanRows,
		"asesmen_awal":            d.Asesmen.Diagnostik,
		"asesmen_formatif":        d.Asesmen.Formatif,
		"asesmen_sumatif":         d.Asesmen.Sumatif,
		"refleksi_guru":           d.Asesmen.RefleksiGuru,
		"refleksi_siswa":          d.Asesmen.RefleksiSiswa,
		"lkpd":                    lkpdRows,
		"rubrik":                  rubrikRows,
	}
}

func nonEmptyText(val, fallback string) string {
	if strings.TrimSpace(val) != "" {
		return strings.TrimSpace(val)
	}
	return fallback
}

// SaveModulAjarDocxWithTemplate menyimpan Modul Ajar memakai template resmi MODUL_AJAR.docx
// (khusus mapel/umum/resmi) beserta PDF berversi ke folder standar sekolah.
func SaveModulAjarDocxWithTemplate(
	d domain.DraftRancangan,
	tpl *domain.DocumentTemplate,
	minutesPerJP int,
) (SavedDraftFiles, error) {
	if tpl == nil {
		officialSpecs, err := BuildOfficialSchoolTemplates()
		if err != nil {
			return SavedDraftFiles{}, err
		}
		for _, sp := range officialSpecs {
			if sp.DocType == domain.DocTypeModulAjar {
				tpl = &domain.DocumentTemplate{
					ID:              sp.ID,
					Name:            sp.Name,
					DocType:         sp.DocType,
					TemplateMode:    domain.TemplateModePlaceholder,
					FileFormat:      sp.FileFormat,
					SourceFileName:  sp.FileName,
					SourceDocxBytes: sp.Bytes,
					Version:         1,
				}
				break
			}
		}
	}
	if tpl == nil {
		return SaveDraftFilesToFolder(d)
	}

	vals := BuildModulAjarTemplateValues(d, minutesPerJP)
	_, _, docxBytes, err := RenderTemplateBytes(tpl, nil, nil, vals)
	if err != nil {
		return SaveDraftFilesToFolder(d)
	}
	pdfBytes, pdfErr := BuildDraftPDFBytes(d)
	if pdfErr != nil {
		return SavedDraftFiles{}, pdfErr
	}

	relDirs, baseName := domain.DocumentFolderParts(d)
	folderDir := filepath.Join(append([]string{exportRootDir()}, relDirs...)...)
	if mkErr := os.MkdirAll(folderDir, 0o755); mkErr != nil {
		return SavedDraftFiles{}, mkErr
	}
	docxPath := filepath.Join(folderDir, baseName+".docx")
	pdfPath := filepath.Join(folderDir, baseName+".pdf")
	if err := os.WriteFile(docxPath, docxBytes, 0o644); err != nil {
		return SavedDraftFiles{}, err
	}
	if err := os.WriteFile(pdfPath, pdfBytes, 0o644); err != nil {
		return SavedDraftFiles{}, err
	}
	return SavedDraftFiles{
		FolderPath: domain.BuildDocumentFolderPath(d),
		BaseName:   baseName,
		DocxPath:   docxPath,
		PdfPath:    pdfPath,
		DocxSize:   int64(len(docxBytes)),
		PdfSize:    int64(len(pdfBytes)),
	}, nil
}
