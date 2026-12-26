package exporter

import (
	"archive/zip"
	"bytes"
	"encoding/xml"
	"strings"
	"testing"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
)

func dumpAllXMLEntries(t *testing.T, raw []byte) string {
	t.Helper()
	zr, err := zip.NewReader(bytes.NewReader(raw), int64(len(raw)))
	if err != nil {
		t.Fatalf("open zip: %v", err)
	}
	var b strings.Builder
	for _, f := range zr.File {
		if !strings.HasSuffix(f.Name, ".xml") {
			continue
		}
		data, err := readZipEntryLimited(f)
		if err != nil {
			t.Fatalf("read %s: %v", f.Name, err)
		}
		if err := xml.Unmarshal(data, new(interface{})); err != nil {
			t.Fatalf("invalid XML in %s: %v", f.Name, err)
		}
		b.Write(data)
		b.WriteByte('\n')
	}
	return b.String()
}

func TestOfficialTemplates_AllTenValidAndClean(t *testing.T) {
	specs, err := BuildOfficialSchoolTemplates()
	if err != nil {
		t.Fatalf("BuildOfficialSchoolTemplates error: %v", err)
	}
	if len(specs) != 10 {
		t.Fatalf("expected 10 official templates, got %d", len(specs))
	}

	forbiddenSamples := []string{
		"Mochamad", "Miftakul", "Yekti", "Teks Diskusi",
		"2025-2026", "2026/2027", "100 JP", "Kompetensi Dasar",
	}

	for _, sp := range specs {
		if sp.FileFormat == domain.TemplateFormatXlsx {
			if err := ValidateXlsxZip(sp.Bytes); err != nil {
				t.Fatalf("template %s (%s) invalid xlsx: %v", sp.ID, sp.FileName, err)
			}
			parsed, err := ParseXlsxTemplate(sp.Bytes, sp.DocType)
			if err != nil || len(parsed.Placeholders) == 0 {
				t.Fatalf("ParseXlsxTemplate %s failed: len=%d err=%v", sp.ID, len(parsed.Placeholders), err)
			}
		} else {
			if err := ValidateDocxZip(sp.Bytes); err != nil {
				t.Fatalf("template %s (%s) invalid docx: %v", sp.ID, sp.FileName, err)
			}
			parsed, err := ParseDocxTemplate(sp.Bytes, sp.DocType)
			if err != nil || len(parsed.Placeholders) == 0 {
				t.Fatalf("ParseDocxTemplate %s failed: len=%d err=%v", sp.ID, len(parsed.Placeholders), err)
			}
		}

		allXML := dumpAllXMLEntries(t, sp.Bytes)
		for _, bad := range forbiddenSamples {
			if strings.Contains(allXML, bad) {
				t.Fatalf("template %s contains forbidden example text %q", sp.ID, bad)
			}
		}
	}
}

func makeSamplePackageValues(mapel, kelas, guru string, jpPerWeek int, materials []string) map[string]interface{} {
	barisCPTP := make([]map[string]interface{}, 0, len(materials))
	barisKomp := make([]map[string]interface{}, 0, len(materials))
	barisSKL := make([]map[string]interface{}, 0, len(materials))
	barisProta := make([]map[string]interface{}, 0, len(materials))
	barisPromes := make([]map[string]interface{}, 0, len(materials))
	barisATP := make([]map[string]interface{}, 0, len(materials))
	distMateri := make([]map[string]interface{}, 0, len(materials))

	totalJP := 0
	for i, m := range materials {
		rowNo := i + 1
		jp := jpPerWeek * 4
		totalJP += jp
		barisCPTP = append(barisCPTP, map[string]interface{}{
			"no": rowNo, "elemen": "Elemen A", "cp_elemen": "CP resmi", "tp": "TP " + m, "materi_pembelajaran": m, "kelas_semester": kelas + " / Ganjil",
		})
		barisKomp = append(barisKomp, map[string]interface{}{
			"no": rowNo, "elemen": "Elemen A", "tp": "TP " + m, "semester_ganjil_cek": "v", "semester_genap_cek": "", "keterangan": "",
		})
		barisSKL = append(barisSKL, map[string]interface{}{
			"no": rowNo, "profil_lulusan": "Penalaran kritis", "tp": "TP " + m, "iktp": "IKTP " + m, "materi_pembelajaran": m, "rencana_penilaian": "Tes tulis",
		})
		barisProta = append(barisProta, map[string]interface{}{
			"no": rowNo, "semester": "Ganjil", "tp": "TP " + m, "materi_pokok": m, "alokasi_jp": jp, "keterangan": "",
		})
		pRow := map[string]interface{}{
			"no": rowNo, "tp": "TP " + m, "materi": m, "jenis": "pembelajaran", "alokasi_jp": jp,
		}
		for w := 1; w <= 26; w++ {
			if w == rowNo {
				pRow["w"+string(rune('0'+w))] = jpPerWeek
			}
		}
		pRow["w1"] = jpPerWeek
		barisPromes = append(barisPromes, pRow)
		barisATP = append(barisATP, map[string]interface{}{
			"no": rowNo, "elemen": "Elemen A", "tp": "TP " + m, "iktp": "IKTP " + m,
			"materi_pembelajaran": m, "profil_lulusan": "Kolaborasi", "rencana_penilaian": "Proyek", "alokasi_jp": jp, "semester": "Ganjil",
		})
		distMateri = append(distMateri, map[string]interface{}{
			"no": rowNo, "materi": m, "jp_pembelajaran": jp - 2, "jp_sumatif": 2, "jp_total": jp,
		})
	}

	vals := map[string]interface{}{
		"judul_dokumen":             "PERANGKAT AJAR",
		"nama_sekolah":              "SMP Negeri 1 Prambon",
		"alamat_sekolah":            "Sidoarjo",
		"kota_sekolah":              "Prambon",
		"tanggal_ttd":               "13 Juli 2026",
		"mapel":                     mapel,
		"kelas_romawi":              kelas,
		"fase":                      "Fase D",
		"semester":                  "Ganjil",
		"tahun_ajaran":              "2026/2027",
		"jp_per_minggu":             jpPerWeek,
		"menit_per_jp":              40,
		"alokasi_waktu_semester":    "Terhitung otomatis",
		"guru_nama":                 guru,
		"guru_nip":                  "198001012010011001",
		"kepsek_nama":               "Kepala Sekolah",
		"kepsek_nip":                "197501012000011001",
		"cp_sumber_resmi":           "Kepka BSKAP 046/H/KR/2025",
		"total_minggu":              len(materials) * 4,
		"total_minggu_tidak_efektif": 0,
		"total_minggu_efektif":      len(materials) * 4,
		"total_jp_efektif":          totalJP,
		"total_jp_cadangan":         0,
		"total_jp_teralokasi":       totalJP,
		"total_jp_ganjil":           totalJP,
		"total_jp_genap":            totalJP,
		"total_jp_tahunan":          totalJP * 2,
		"total_jp_atp":              totalJP,
		"baris_kalender": []map[string]interface{}{
			{"no": 1, "bulan": "Juli", "pekan_ke": 1, "tanggal_mulai": "2026-07-13", "tanggal_selesai": "2026-07-17", "status": "Efektif", "keterangan": ""},
		},
		"baris_cp_tp":             barisCPTP,
		"baris_kompetensi":        barisKomp,
		"baris_skl":               barisSKL,
		"bulan_kalender":          []map[string]interface{}{{"no": 1, "nama_bulan": "Juli", "jumlah_minggu": 4, "minggu_tidak_efektif": 0, "minggu_efektif": 4}},
		"kegiatan_tidak_efektif":  []map[string]interface{}{},
		"distribusi_materi":       distMateri,
		"baris_prota":             barisProta,
		"baris_promes":            barisPromes,
		"baris_atp":               barisATP,
		"topik":                   materials[0],
		"materi_atp":              materials[0],
		"alokasi_jp_modul":        4,
		"jumlah_pertemuan":        2,
		"rincian_waktu_pertemuan": "2 x 80 menit",
		"tp_modul":                "TP " + materials[0],
		"iktp_modul":              "IKTP " + materials[0],
		"profil_lulusan":          "Penalaran kritis",
		"model_pembelajaran":      "PBL",
		"metode_pembelajaran":     "Diskusi",
		"pendekatan_pembelajaran": "Pembelajaran Mendalam",
		"mitra_pembelajaran":      "Teman sebaya",
		"lingkungan_pembelajaran": "Kelas",
		"sarana_prasarana":        "Proyektor",
		"pertanyaan_pemantik":     "Apa manfaatnya?",
		"materi_esensial":         materials[0],
		"pertemuan": []map[string]interface{}{
			{"nomor": 1, "jp": 2, "menit": 80, "fokus": "Pengenalan", "pendahuluan": "Salam", "inti_memahami": "Baca", "inti_mengaplikasi": "Diskusi", "inti_merefleksi": "Refleksi", "penutup": "Simpulkan"},
			{"nomor": 2, "jp": 2, "menit": 80, "fokus": "Praktik", "pendahuluan": "Apersepsi", "inti_memahami": "Amati", "inti_mengaplikasi": "Buat karya", "inti_merefleksi": "Umpan balik", "penutup": "Doa"},
		},
		"asesmen_awal":     "Tanya jawab",
		"asesmen_formatif": "Observasi",
		"asesmen_sumatif":  "Tes tertulis",
		"refleksi_guru":    "Berjalan baik",
		"refleksi_siswa":   "Menyenangkan",
		"lkpd":             []map[string]interface{}{{"pertemuan_ke": 1, "judul_lkpd": "LKPD 1", "petunjuk": "Baca", "tugas": "Kerjakan"}},
		"rubrik":           []map[string]interface{}{{"aspek": "Pemahaman", "sangat_baik": "4", "baik": "3", "cukup": "2", "perlu_bimbingan": "1"}},
	}
	return vals
}

func TestOfficialTemplates_RenderTwoDifferentSubjects(t *testing.T) {
	specs, err := BuildOfficialSchoolTemplates()
	if err != nil {
		t.Fatalf("BuildOfficialSchoolTemplates error: %v", err)
	}
	cases := []struct {
		mapel     string
		kelas     string
		guru      string
		jpPerWeek int
		materials []string
	}{
		{"Bahasa Indonesia", "IX", "Guru Bahasa", 5, []string{"Teks Laporan", "Teks Pidato"}},
		{"Informatika", "VII", "Guru Informatika", 2, []string{"Berpikir Komputasional", "Literasi Digital", "Analisis Data"}},
	}

	for _, tc := range cases {
		vals := makeSamplePackageValues(tc.mapel, tc.kelas, tc.guru, tc.jpPerWeek, tc.materials)
		for _, sp := range specs {
			tpl := &domain.DocumentTemplate{
				ID:              sp.ID,
				Name:            sp.Name,
				DocType:         sp.DocType,
				TemplateMode:    domain.TemplateModePlaceholder,
				FileFormat:      sp.FileFormat,
				SourceFileName:  sp.FileName,
				SourceDocxBytes: sp.Bytes,
			}
			ext, _, outBytes, err := RenderTemplateBytes(tpl, nil, nil, vals)
			if err != nil {
				t.Fatalf("render %s for %s failed: %v", sp.ID, tc.mapel, err)
			}
			if ext != "."+sp.FileFormat {
				t.Fatalf("unexpected ext %s for %s", ext, sp.ID)
			}
			allXML := dumpAllXMLEntries(t, outBytes)
			if strings.Contains(allXML, "{{") || strings.Contains(allXML, "}}") {
				t.Fatalf("template %s (%s) left unreplaced placeholders!", sp.ID, tc.mapel)
			}
			if sp.DocType == domain.DocTypeATP {
				for _, m := range tc.materials {
					if !strings.Contains(allXML, m) {
						t.Fatalf("ATP for %s missing material %q", tc.mapel, m)
					}
				}
			}
			if sp.DocType == domain.DocTypePromes {
				for _, m := range tc.materials {
					if !strings.Contains(allXML, m) {
						t.Fatalf("PROMES.xlsx for %s missing material %q", tc.mapel, m)
					}
				}
				// Pastikan referensi baris terakhir tergeser sesuai jumlah materi (7 baris awal + len(materials)-1)
				if len(tc.materials) == 3 && !strings.Contains(allXML, `r="9"`) {
					t.Fatalf("PROMES.xlsx for 3 materials expected shifted row r=\"9\"")
				}
			}
		}
	}
}
