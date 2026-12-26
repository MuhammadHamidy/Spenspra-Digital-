package domain

import "strings"

// IsDeepLearningDocType mengembalikan true untuk jenis perangkat ajar Modul Ajar dan RPP Pembelajaran Mendalam.
func IsDeepLearningDocType(docType string) bool {
	switch strings.ToUpper(strings.TrimSpace(docType)) {
	case DocTypeModulAjar, DocTypeRPP:
		return true
	default:
		return false
	}
}

// HasDeepLearningValues mendeteksi apakah map nilai template memuat struktur Modul Ajar Pembelajaran Mendalam.
func HasDeepLearningValues(vals map[string]interface{}) bool {
	if len(vals) == 0 {
		return false
	}
	for _, k := range []string{
		"langkah_pertemuan",
		"dimensi_profil_lulusan",
		"lampiran_lkpd",
		"rubrik_diagnostik",
		"pendekatan_pembelajaran",
	} {
		if _, ok := vals[k]; ok {
			return true
		}
	}
	return false
}

// GradeToRoman mengonversi tingkat kelas angka (7, 8, 9) menjadi angka Romawi SMP (VII, VIII, IX).
func GradeToRoman(grade string) string {
	g := strings.TrimSpace(strings.ToUpper(grade))
	switch g {
	case "7", "VII":
		return "VII"
	case "8", "VIII":
		return "VIII"
	case "9", "IX":
		return "IX"
	default:
		if g == "" {
			return "VII"
		}
		return g
	}
}

// BuildDeepLearningModulAjarSchema menyusun skema resmi Pembelajaran Mendalam SMPN 1 Prambon (12 komponen + 5 lampiran).
func BuildDeepLearningModulAjarSchema(docType string) *TemplateSchema {
	dt := strings.ToUpper(strings.TrimSpace(docType))
	if dt == "" {
		dt = DocTypeModulAjar
	}
	s := &TemplateSchema{
		Version: 2,
		Mode:    TemplateModeStructuredExample,
		Sections: []TemplateSection{
			{
				Key:         "identitas_modul",
				Title:       "I. Identitas Modul",
				Description: "Identitas perangkat " + dt + " Pembelajaran Mendalam sesuai data master dan target pertemuan.",
				Fields: []TemplateField{
					{Key: "nama_sekolah", Label: "Satuan Pendidikan", Type: FieldTypeText, Required: true, Source: FieldSourceMasterSekolah},
					{Key: "mata_pelajaran", Label: "Mata Pelajaran", Type: FieldTypeText, Required: true, Source: FieldSourceMasterMapel},
					{Key: "penyusun_tahun", Label: "Penyusun / Tahun", Type: FieldTypeText, Required: true, Source: FieldSourceMasterGuru},
					{Key: "kelas_fase", Label: "Kelas / Fase Capaian", Type: FieldTypeText, Required: true, Source: FieldSourceMasterTingkat},
					{Key: "elemen_topik", Label: "Elemen / Topik", Type: FieldTypeText, Required: true, Source: FieldSourceAI, AIHint: "Sebutkan elemen capaian (mis. Menyimak - Membaca & Memirsa) dan topik/materi pokok."},
					{Key: "alokasi_waktu", Label: "Alokasi Waktu", Type: FieldTypeText, Required: true, Source: FieldSourceMasterAlokasi},
					{Key: "jumlah_pertemuan", Label: "Jumlah Pertemuan", Type: FieldTypeText, Required: true, Source: FieldSourceManual, SampleValue: "2"},
					{Key: "target_peserta_didik", Label: "Target Peserta Didik", Type: FieldTypeText, Required: true, Source: FieldSourceAI, SampleValue: "Peserta Didik Reguler/Tipikal"},
					{Key: "tujuan_pembelajaran", Label: "Tujuan Pembelajaran", Type: FieldTypeParagraph, Required: true, Source: FieldSourceAI, AIHint: "Rumuskan tujuan pembelajaran operasional dan terukur sesuai fase D."},
				},
			},
			{
				Key:         "komponen_utama",
				Title:       "II. Komponen Utama Modul Ajar (1–9)",
				Description: "9 komponen utama penyusun Pembelajaran Mendalam: profil lulusan, model, metode, pendekatan, mitra, lingkungan, sarpras, pemantik, dan materi esensial.",
				Fields: []TemplateField{
					{Key: "dimensi_profil_lulusan", Label: "1. Dimensi Profil Lulusan", Type: FieldTypeList, Required: true, Source: FieldSourceAI, AIHint: "Pilih 3-4 dimensi relevan beserta uraian operasionalnya (mis. Bernalar Kritis: ..., Gotong Royong: ..., Kreatif: ...)."},
					{Key: "model_pembelajaran", Label: "2. Model Pembelajaran", Type: FieldTypeText, Required: true, Source: FieldSourceAI, AIHint: "Mis. Problem-Based Learning (PBL) dan/atau Genre-Based Approach (GBA)."},
					{Key: "metode_pembelajaran", Label: "3. Metode Pembelajaran", Type: FieldTypeText, Required: true, Source: FieldSourceAI, AIHint: "Mis. Diskusi kelompok, studi kasus, tanya jawab interaktif, Gallery Walk, presentasi."},
					{Key: "pendekatan_pembelajaran", Label: "4. Pendekatan Pembelajaran", Type: FieldTypeList, Required: true, Source: FieldSourceAI, AIHint: "Uraikan Pembelajaran Mendalam melalui 3 pilar (Mindful Learning, Meaningful Learning, Joyful Learning) serta Pendekatan Diferensiasi (Proses & Produk)."},
					{Key: "mitra_pembelajaran", Label: "5. Mitra Pembelajaran", Type: FieldTypeList, Required: true, Source: FieldSourceAI, AIHint: "Mis. Rekan Sejawat Guru, Pustakawan Sekolah, Orang Tua/Wali Murid."},
					{Key: "lingkungan_pembelajaran", Label: "6. Lingkungan Pembelajaran & Pemanfaatan Digital", Type: FieldTypeList, Required: true, Source: FieldSourceAI, AIHint: "Wajib mencakup: Ruang Fisik, Ruang Virtual, Budaya Belajar, dan Pemanfaatan Digital."},
					{Key: "sarana_prasarana", Label: "7. Sarana dan Prasarana Pembelajaran", Type: FieldTypeList, Required: true, Source: FieldSourceAI},
					{Key: "pertanyaan_pemantik", Label: "8. Pertanyaan Pemantik", Type: FieldTypeList, Required: true, Source: FieldSourceAI, AIHint: "2-3 pertanyaan pemantik kritis sesuai topik."},
					{Key: "materi_esensial", Label: "9. Materi Esensial Pembelajaran", Type: FieldTypeList, Required: true, Source: FieldSourceAI, AIHint: "Uraikan konsep inti, struktur/komponen penting, dan ciri kebahasaan atau teknis materi."},
				},
			},
			{
				Key:         "langkah_pembelajaran",
				Title:       "III. Langkah-Langkah Pembelajaran (Per Pertemuan)",
				Description: "Rancangan pertemuan sesuai jumlah pertemuan, masing-masing memuat Pendahuluan, Inti (Memahami, Mengaplikasi, Merefleksi), dan Penutup.",
				Fields: []TemplateField{
					{
						Key:      "langkah_pertemuan",
						Label:    "Rangkaian Langkah Pembelajaran per Pertemuan",
						Type:     FieldTypeTable,
						Required: true,
						Source:   FieldSourceAI,
						AIHint:   "Buat tepat sejumlah pertemuan (mis. 2 atau 4 baris). Tiap pertemuan wajib memuat Pendahuluan, Memahami, Mengaplikasi, Merefleksi, dan Penutup.",
						Columns: []TemplateTableColumn{
							{Key: "pertemuan", Label: "Pertemuan & Alokasi"},
							{Key: "fokus", Label: "Fokus Pembelajaran"},
							{Key: "pendahuluan", Label: "A. Pendahuluan"},
							{Key: "inti_memahami", Label: "B. Inti — Memahami (Understanding)"},
							{Key: "inti_mengaplikasi", Label: "B. Inti — Mengaplikasi (Applying)"},
							{Key: "inti_merefleksi", Label: "B. Inti — Merefleksi (Reflecting)"},
							{Key: "penutup", Label: "C. Penutup"},
						},
					},
				},
			},
			{
				Key:         "asesmen_refleksi",
				Title:       "IV & V. Penilaian/Asesmen & Refleksi Pembelajaran",
				Description: "Komponen 11–12: Asesmen (Diagnostik, Formatif, Sumatif) serta Refleksi Guru dan Peserta Didik.",
				Fields: []TemplateField{
					{Key: "asesmen_diagnostik", Label: "11a. Asesmen Diagnostik", Type: FieldTypeList, Required: true, Source: FieldSourceAI},
					{Key: "asesmen_formatif", Label: "11b. Asesmen Formatif", Type: FieldTypeList, Required: true, Source: FieldSourceAI},
					{Key: "asesmen_sumatif", Label: "11c. Asesmen Sumatif", Type: FieldTypeList, Required: true, Source: FieldSourceAI},
					{Key: "refleksi_guru", Label: "12a. Refleksi Guru", Type: FieldTypeList, Required: true, Source: FieldSourceAI, AIHint: "3 pertanyaan reflektif bagi guru mengenai efektivitas Deep Learning, alokasi waktu, dan scaffolding."},
					{Key: "refleksi_peserta_didik", Label: "12b. Refleksi Peserta Didik", Type: FieldTypeList, Required: true, Source: FieldSourceAI, AIHint: "3 pertanyaan reflektif peserta didik berdasar pilar Mindful, Meaningful, dan Joyful."},
				},
			},
			{
				Key:         "lampiran_lkpd",
				Title:       "Lampiran 1: Lembar Kerja Peserta Didik (LKPD)",
				Description: "Satu LKPD terstruktur untuk setiap pertemuan pembelajaran.",
				Fields: []TemplateField{
					{
						Key:      "lampiran_lkpd",
						Label:    "Daftar LKPD per Pertemuan",
						Type:     FieldTypeTable,
						Required: true,
						Source:   FieldSourceAI,
						AIHint:   "Jumlah LKPD harus sama persis dengan jumlah pertemuan pada Langkah Pembelajaran.",
						Columns: []TemplateTableColumn{
							{Key: "judul_lkpd", Label: "Judul & Pertemuan LKPD"},
							{Key: "teks_bahan", Label: "Teks Bacaan / Stimulus"},
							{Key: "petunjuk_kerja", Label: "Petunjuk Kerja"},
							{Key: "tugas_tabel", Label: "Format Tugas / Tabel Kerja"},
							{Key: "pertanyaan_reflektif", Label: "Pertanyaan Reflektif / Analisis Kritis"},
						},
					},
				},
			},
			{
				Key:         "lampiran_rubrik",
				Title:       "Lampiran 2–5: Rubrik Penilaian & Pengesahan",
				Description: "Rubrik diagnostik kognitif, pengamatan kinerja, dimensi profil lulusan, hasil produk, serta identitas pengesahan.",
				Fields: []TemplateField{
					{Key: "soal_diagnostik", Label: "Lampiran 2a. Soal Diagnostik Kognitif Awal", Type: FieldTypeList, Required: true, Source: FieldSourceAI, AIHint: "Buat 3 soal diagnostik kognitif awal."},
					{
						Key:      "rubrik_diagnostik",
						Label:    "Lampiran 2b. Rubrik Pertanyaan Diagnostik Kognitif",
						Type:     FieldTypeTable,
						Required: true,
						Source:   FieldSourceAI,
						Columns: []TemplateTableColumn{
							{Key: "kategori", Label: "Kategori Pemahaman"},
							{Key: "indikator", Label: "Indikator Jawaban Peserta Didik"},
							{Key: "tindak_lanjut", Label: "Tindak Lanjut Pembelajaran"},
						},
					},
					{
						Key:      "rubrik_kinerja",
						Label:    "Lampiran 3. Rubrik Pengamatan Kinerja",
						Type:     FieldTypeTable,
						Required: true,
						Source:   FieldSourceAI,
						Columns: []TemplateTableColumn{
							{Key: "indikator", Label: "Indikator Kinerja"},
							{Key: "sangat_baik", Label: "Sangat Baik (4)"},
							{Key: "baik", Label: "Baik (3)"},
							{Key: "cukup", Label: "Cukup (2)"},
							{Key: "perlu_bimbingan", Label: "Perlu Bimbingan (1)"},
						},
					},
					{
						Key:      "rubrik_profil_lulusan",
						Label:    "Lampiran 4. Rubrik Dimensi Profil Lulusan",
						Type:     FieldTypeTable,
						Required: true,
						Source:   FieldSourceAI,
						Columns: []TemplateTableColumn{
							{Key: "dimensi", Label: "Dimensi"},
							{Key: "elemen", Label: "Elemen / Indikator"},
							{Key: "sangat_baik", Label: "Sangat Baik (SB)"},
							{Key: "baik", Label: "Baik (B)"},
							{Key: "cukup", Label: "Cukup (C)"},
							{Key: "perlu_bimbingan", Label: "Perlu Bimbingan (PB)"},
						},
					},
					{
						Key:      "rubrik_produk",
						Label:    "Lampiran 5. Rubrik Pengamatan Hasil Produk",
						Type:     FieldTypeTable,
						Required: true,
						Source:   FieldSourceAI,
						Columns: []TemplateTableColumn{
							{Key: "komponen", Label: "Komponen Penilaian"},
							{Key: "bobot", Label: "Bobot"},
							{Key: "skor_4", Label: "Skor 4 (Sangat Baik)"},
							{Key: "skor_3", Label: "Skor 3 (Baik)"},
							{Key: "skor_2", Label: "Skor 2 (Cukup)"},
							{Key: "skor_1", Label: "Skor 1 (Kurang)"},
						},
					},
					{Key: "rumus_nilai_produk", Label: "Rumus Perhitungan Nilai Akhir Produk", Type: FieldTypeText, Required: false, Source: FieldSourceAI, SampleValue: "Nilai Akhir = (Total (Skor Komponen × Bobot) / 4) × 100"},
					{Key: "nama_kepala_sekolah", Label: "Nama Kepala Sekolah (Pengesahan)", Type: FieldTypeText, Required: false, Source: FieldSourceManual},
					{Key: "nip_kepala_sekolah", Label: "NIP Kepala Sekolah", Type: FieldTypeText, Required: false, Source: FieldSourceManual},
					{Key: "nip_guru", Label: "NIP Guru Pengampu", Type: FieldTypeText, Required: false, Source: FieldSourceManual},
				},
			},
		},
	}
	_ = ValidateAndNormalizeTemplateSchema(s)
	return s
}
