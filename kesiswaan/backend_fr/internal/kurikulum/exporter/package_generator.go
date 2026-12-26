package exporter

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
)

// PackageRenderInput adalah seluruh data konsisten yang diperlukan untuk merender 9 dokumen paket.
type PackageRenderInput struct {
	Draft                domain.DraftRancangan
	Version              int
	MinutesPerJP         int
	SchoolAddress        string
	KotaSekolah          string
	TanggalTTD           string
	EffectiveWeeks       domain.EffectiveWeeksResult
	Allocation           domain.JPAllocationResult
	Promes               domain.PromesDistributionResult
	CPReferences         []domain.CPReference
	VerifiedCalendarRaw  []byte
	VerifiedCalendarName string
}

func exportRootDir() string {
	if custom := strings.TrimSpace(os.Getenv("KURIKULUM_EXPORT_DIR")); custom != "" {
		return custom
	}
	return filepath.Join("storage", "kurikulum")
}

// BuildPackageTemplateValues membangun peta penanda global dan tabel berulang yang konsisten
// untuk ke-9 dokumen dalam satu paket perangkat ajar.
func BuildPackageTemplateValues(in PackageRenderInput) map[string]interface{} {
	d := in.Draft
	minutesPerJP := in.MinutesPerJP
	if minutesPerJP <= 0 {
		minutesPerJP = 40
	}
	kelasRoman := domain.GradeToRoman(domain.ExtractGradeFromClassCode(d.Identitas.Tingkat))
	fase := strings.TrimSpace(d.Identitas.Fase)
	if fase == "" {
		fase = "Fase D"
	}
	sekolah := strings.TrimSpace(d.Identitas.Sekolah)
	if sekolah == "" {
		sekolah = "SMP Negeri 1 Prambon"
	}
	semLabel := strings.TrimSpace(d.Identitas.Semester)
	if semLabel == "" {
		semLabel = "Ganjil"
	}
	isGanjil := strings.EqualFold(semLabel, "ganjil")
	kota := strings.TrimSpace(in.KotaSekolah)
	if kota == "" {
		kota = "Prambon"
	}
	tglTTD := strings.TrimSpace(in.TanggalTTD)
	if tglTTD == "" {
		tglTTD = time.Now().Format("02 January 2006")
	}

	cpRefText := strings.TrimSpace(d.CP.Ref)
	if cpRefText == "" && len(in.CPReferences) > 0 {
		cpRefText = in.CPReferences[0].SourceRef
	}
	cpByElemen := make(map[string]string, len(in.CPReferences))
	for _, cp := range in.CPReferences {
		cpByElemen[strings.ToLower(strings.TrimSpace(cp.Elemen))] = strings.TrimSpace(cp.CPText)
	}

	// 1. Kalender pendidikan
	barisKalender := make([]map[string]interface{}, 0, len(in.EffectiveWeeks.Weeks))
	for i, w := range in.EffectiveWeeks.Weeks {
		status := "Efektif"
		ket := ""
		if !w.IsEffective {
			status = "Tidak Efektif"
			ket = w.PrimaryReason
		}
		barisKalender = append(barisKalender, map[string]interface{}{
			"no":              i + 1,
			"bulan":           w.MonthName,
			"pekan_ke":        w.WeekOfMonth,
			"tanggal_mulai":   w.StartDate,
			"tanggal_selesai": w.EndDate,
			"status":          status,
			"keterangan":      ket,
		})
	}

	// 2. Bulan kalender & kegiatan tidak efektif (RPE)
	bulanKalender := make([]map[string]interface{}, 0, len(in.EffectiveWeeks.Monthly))
	for i, m := range in.EffectiveWeeks.Monthly {
		bulanKalender = append(bulanKalender, map[string]interface{}{
			"no":                   i + 1,
			"nama_bulan":           m.MonthName,
			"jumlah_minggu":        m.TotalWeeks,
			"minggu_tidak_efektif": m.NonEffectiveWeeks,
			"minggu_efektif":       m.EffectiveWeeks,
		})
	}
	kegiatanNonEff := make([]map[string]interface{}, 0, len(in.EffectiveWeeks.NonEffectiveActivities))
	for i, a := range in.EffectiveWeeks.NonEffectiveActivities {
		kegiatanNonEff = append(kegiatanNonEff, map[string]interface{}{
			"no":            i + 1,
			"nama_kegiatan": a.Reason,
			"jumlah_minggu": a.WeeksCount,
		})
	}

	// 3. Distribusi materi (sumatif di dalam materi)
	distMateri := make([]map[string]interface{}, 0, len(in.Allocation.Materials))
	for i, m := range in.Allocation.Materials {
		distMateri = append(distMateri, map[string]interface{}{
			"no":              i + 1,
			"materi":          m.Title,
			"jp_pembelajaran": m.LearningJP,
			"jp_sumatif":      m.SummativeJP,
			"jp_total":        m.TotalJP,
		})
	}

	// 4. Baris SKL (terpisah dari ATP)
	barisSKL := make([]map[string]interface{}, 0, len(d.SKLRows))
	for i, r := range d.SKLRows {
		barisSKL = append(barisSKL, map[string]interface{}{
			"no":                  i + 1,
			"profil_lulusan":      strings.Join(r.ProfilLulusan, ", "),
			"tp":                  r.TP,
			"iktp":                r.IKTP,
			"materi_pembelajaran": r.Materi,
			"rencana_penilaian":   r.Penilaian,
		})
	}

	// 5. Baris CP-TP, Analisis Kompetensi, Prota, & ATP (berbasis baris ATP terpisah)
	barisCPTP := make([]map[string]interface{}, 0, len(d.ATPRows))
	barisKomp := make([]map[string]interface{}, 0, len(d.ATPRows))
	barisProta := make([]map[string]interface{}, 0, len(d.ATPRows))
	barisATP := make([]map[string]interface{}, 0, len(d.ATPRows))
	totalJPGanjil := 0
	totalJPGenap := 0
	totalJPATP := 0

	for i, r := range d.ATPRows {
		rowSem := strings.TrimSpace(r.Semester)
		if rowSem == "" {
			rowSem = semLabel
		}
		rowIsGanjil := strings.EqualFold(rowSem, "ganjil")
		if rowIsGanjil {
			totalJPGanjil += r.TotalJP
		} else {
			totalJPGenap += r.TotalJP
		}
		totalJPATP += r.TotalJP

		cpText := cpByElemen[strings.ToLower(strings.TrimSpace(r.Elemen))]
		if cpText == "" && strings.TrimSpace(d.CP.Text) != "" {
			cpText = d.CP.Text
		}
		barisCPTP = append(barisCPTP, map[string]interface{}{
			"no":                  i + 1,
			"elemen":              r.Elemen,
			"cp_elemen":           cpText,
			"tp":                  r.TP,
			"materi_pembelajaran": r.Materi,
			"kelas_semester":      kelasRoman + " / " + rowSem,
		})
		gCek, genCek := "", ""
		if rowIsGanjil || isGanjil {
			gCek = "v"
		}
		if !rowIsGanjil {
			gCek = ""
			genCek = "v"
		}
		barisKomp = append(barisKomp, map[string]interface{}{
			"no":                   i + 1,
			"elemen":               r.Elemen,
			"tp":                   r.TP,
			"semester_ganjil_cek":  gCek,
			"semester_genap_cek":   genCek,
			"keterangan":           fmt.Sprintf("%d JP", r.TotalJP),
		})
		barisProta = append(barisProta, map[string]interface{}{
			"no":           i + 1,
			"semester":     rowSem,
			"tp":           r.TP,
			"materi_pokok": r.Materi,
			"alokasi_jp":   r.TotalJP,
			"keterangan":   fmt.Sprintf("Termasuk %d JP sumatif", r.SummativeJP),
		})
		barisATP = append(barisATP, map[string]interface{}{
			"no":                  i + 1,
			"elemen":              r.Elemen,
			"tp":                  r.TP,
			"iktp":                r.IKTP,
			"materi_pembelajaran": r.Materi,
			"profil_lulusan":      strings.Join(r.ProfilLulusan, ", "),
			"rencana_penilaian":   r.Penilaian,
			"alokasi_jp":          r.TotalJP,
			"semester":            rowSem,
		})
	}

	// 6. Baris Promes (XLSX matriks pekan)
	barisPromes := make([]map[string]interface{}, 0, len(in.Promes.Rows))
	for _, pr := range in.Promes.Rows {
		row := map[string]interface{}{
			"no":         pr.RowNumber,
			"tp":         pr.TP,
			"materi":     pr.Title,
			"jenis":      pr.Kind,
			"alokasi_jp": pr.AllocatedJP,
		}
		for col := 1; col <= 26; col++ {
			if col <= len(in.EffectiveWeeks.Weeks) {
				wk := in.EffectiveWeeks.Weeks[col-1].WeekIndex
				if v := pr.WeeklyJP[wk]; v > 0 {
					row[fmt.Sprintf("w%d", col)] = v
				} else {
					row[fmt.Sprintf("w%d", col)] = ""
				}
			} else {
				row[fmt.Sprintf("w%d", col)] = ""
			}
		}
		barisPromes = append(barisPromes, row)
	}

	vals := map[string]interface{}{
		"judul_dokumen":              "PERANGKAT AJAR",
		"nama_sekolah":               sekolah,
		"alamat_sekolah":             strings.TrimSpace(in.SchoolAddress),
		"kota_sekolah":               kota,
		"tanggal_ttd":                tglTTD,
		"mapel":                      d.Identitas.Mapel,
		"kelas_romawi":               kelasRoman,
		"fase":                       fase,
		"semester":                   semLabel,
		"tahun_ajaran":               strings.ReplaceAll(d.Identitas.Tahun, "-", "/"),
		"jp_per_minggu":              in.Allocation.JPPerWeek,
		"menit_per_jp":               minutesPerJP,
		"alokasi_waktu_semester":     fmt.Sprintf("%d JP (%d minggu efektif × %d JP/minggu)", in.Allocation.TotalEffectiveJP, in.Allocation.EffectiveWeeks, in.Allocation.JPPerWeek),
		"guru_nama":                  d.Identitas.Guru,
		"guru_nip":                   d.Identitas.NIP,
		"kepsek_nama":                d.Pengesahan.KepsekNama,
		"kepsek_nip":                 d.Pengesahan.KepsekNIP,
		"cp_sumber_resmi":            cpRefText,
		"total_minggu":               in.EffectiveWeeks.TotalWeeks,
		"total_minggu_tidak_efektif": in.EffectiveWeeks.NonEffectiveWeeks,
		"total_minggu_efektif":       in.EffectiveWeeks.EffectiveWeeks,
		"total_jp_efektif":           in.Allocation.TotalEffectiveJP,
		"total_jp_cadangan":          in.Allocation.ReserveJP,
		"total_jp_teralokasi":        in.Allocation.TotalAllocatedJP,
		"total_jp_ganjil":            totalJPGanjil,
		"total_jp_genap":             totalJPGenap,
		"total_jp_tahunan":           totalJPGanjil + totalJPGenap,
		"total_jp_atp":               totalJPATP,
		"baris_kalender":             barisKalender,
		"bulan_kalender":             bulanKalender,
		"kegiatan_tidak_efektif":     kegiatanNonEff,
		"distribusi_materi":          distMateri,
		"baris_cp_tp":                barisCPTP,
		"baris_kompetensi":           barisKomp,
		"baris_skl":                  barisSKL,
		"baris_prota":                barisProta,
		"baris_promes":               barisPromes,
		"baris_atp":                  barisATP,
	}

	for col := 1; col <= 26; col++ {
		if col <= len(in.EffectiveWeeks.Weeks) {
			w := in.EffectiveWeeks.Weeks[col-1]
			shortMonth := w.MonthName
			if len(shortMonth) > 3 {
				shortMonth = shortMonth[:3]
			}
			vals[fmt.Sprintf("h_w%d", col)] = fmt.Sprintf("%s %d", shortMonth, w.WeekOfMonth)
			if tot := in.Promes.WeekTotals[w.WeekIndex]; tot > 0 {
				vals[fmt.Sprintf("tot_w%d", col)] = tot
			} else if !w.IsEffective {
				vals[fmt.Sprintf("tot_w%d", col)] = "-"
			} else {
				vals[fmt.Sprintf("tot_w%d", col)] = 0
			}
		} else {
			vals[fmt.Sprintf("h_w%d", col)] = ""
			vals[fmt.Sprintf("tot_w%d", col)] = ""
		}
	}

	return vals
}

// GeneratePackageToFolder menghasilkan ke-9 berkas paket ke folder berversi:
// <root>/Perangkat Ajar/<Tahun>/<Semester>/<Mapel>/Kelas <Romawi>/v<Version>/
func GeneratePackageToFolder(
	in PackageRenderInput,
	resolvedTemplates map[string]*domain.DocumentTemplate,
) (string, []domain.PackageFileEntry, error) {
	if !in.Allocation.CanGenerateDocuments {
		return "", nil, errors.New("paket belum dapat dibuat karena alokasi JP belum cocok atau belum lengkap")
	}
	ver := in.Version
	if ver <= 0 {
		ver = 1
	}

	parts, folderDisplay := domain.PackageFolderParts(
		in.Draft.Identitas.Tahun,
		in.Draft.Identitas.Semester,
		in.Draft.Identitas.Mapel,
		in.Draft.Identitas.Tingkat,
		ver,
	)
	targetDir := filepath.Join(append([]string{exportRootDir()}, parts...)...)
	if err := os.MkdirAll(targetDir, 0o755); err != nil {
		return "", nil, fmt.Errorf("gagal membuat folder paket perangkat ajar: %w", err)
	}

	officialSpecs, err := BuildOfficialSchoolTemplates()
	if err != nil {
		return "", nil, err
	}
	officialByType := make(map[string]OfficialTemplateSpec, len(officialSpecs))
	for _, sp := range officialSpecs {
		officialByType[strings.ToUpper(sp.DocType)] = sp
	}

	values := BuildPackageTemplateValues(in)
	specs := domain.CanonicalPackageDocSpecs()
	entries := make([]domain.PackageFileEntry, 0, len(specs))

	for _, spec := range specs {
		var (
			rawBytes []byte
			ext      string
			ct       string
			tplID    string
			tplVer   int
		)

		if spec.DocType == domain.DocTypeKalender && len(in.VerifiedCalendarRaw) > 0 {
			rawBytes = in.VerifiedCalendarRaw
			calExt := strings.ToLower(filepath.Ext(strings.TrimSpace(in.VerifiedCalendarName)))
			if calExt == "" {
				calExt = ".xlsx"
			}
			ext = calExt
			ct = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
			if calExt == ".pdf" {
				ct = "application/pdf"
			}
		} else {
			tpl := resolvedTemplates[strings.ToUpper(spec.DocType)]
			if tpl == nil {
				off, ok := officialByType[strings.ToUpper(spec.DocType)]
				if !ok {
					return "", nil, fmt.Errorf("template untuk dokumen %s tidak ditemukan", spec.Label)
				}
				tpl = &domain.DocumentTemplate{
					ID:              off.ID,
					Name:            off.Name,
					DocType:         off.DocType,
					TemplateMode:    domain.TemplateModePlaceholder,
					FileFormat:      off.FileFormat,
					SourceFileName:  off.FileName,
					SourceDocxBytes: off.Bytes,
					Version:         1,
				}
			}
			var schema *domain.TemplateSchema
			if len(tpl.SchemaJSON) > 0 {
				var parsed domain.TemplateSchema
				if json.Unmarshal(tpl.SchemaJSON, &parsed) == nil {
					schema = &parsed
				}
			}
			tplID = tpl.ID
			tplVer = tpl.Version
			ext, ct, rawBytes, err = RenderTemplateBytes(tpl, nil, schema, values)
			if err != nil {
				return "", nil, fmt.Errorf("gagal merender %s: %w", spec.Label, err)
			}
		}

		fileName := fmt.Sprintf("%s_v%d%s", spec.BaseName, ver, ext)
		fullPath := filepath.Join(targetDir, fileName)
		if err := os.WriteFile(fullPath, rawBytes, 0o644); err != nil {
			return "", nil, fmt.Errorf("gagal menyimpan %s: %w", fileName, err)
		}

		entries = append(entries, domain.PackageFileEntry{
			DocType:         spec.DocType,
			Label:           spec.Label,
			FileName:        fileName,
			FileFormat:      strings.TrimPrefix(ext, "."),
			ContentType:     ct,
			FilePath:        fullPath,
			SizeBytes:       int64(len(rawBytes)),
			TemplateID:      tplID,
			TemplateVersion: tplVer,
		})
	}

	return folderDisplay, entries, nil
}

// BuildPackageZipBytes mengemas seluruh berkas dalam paket 9 dokumen ke 1 arsip ZIP valid.
func BuildPackageZipBytes(files []domain.PackageFileEntry) ([]byte, error) {
	if len(files) == 0 {
		return nil, errors.New("tidak ada berkas di dalam paket dokumen")
	}
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	for _, f := range files {
		raw, err := os.ReadFile(f.FilePath)
		if err != nil {
			_ = zw.Close()
			return nil, fmt.Errorf("gagal membaca berkas %s: %w", f.FileName, err)
		}
		w, err := zw.Create(f.FileName)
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
	return buf.Bytes(), nil
}
