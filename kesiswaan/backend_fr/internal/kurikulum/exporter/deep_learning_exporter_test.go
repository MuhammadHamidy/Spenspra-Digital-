package exporter

import (
	"archive/zip"
	"bytes"
	"io"
	"strings"
	"testing"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
)

func buildTestDeepLearningValues() map[string]interface{} {
	return map[string]interface{}{
		"nama_sekolah":         "SMP Negeri 1 Prambon",
		"mata_pelajaran":       "Bahasa Indonesia",
		"penyusun_tahun":       "Mochamad Miftakul Bashori, S.Pd. / 2026",
		"kelas_fase":           "Kelas IX / Fase D",
		"elemen_topik":         "Menyimak - Membaca & Memirsa / Teks Diskusi",
		"alokasi_waktu":        "4 JP (2 Pertemuan × 2 JP @40 menit)",
		"jumlah_pertemuan":     "2",
		"target_peserta_didik": "Peserta Didik Reguler/Tipikal",
		"tujuan_pembelajaran":  "Menulis ungkapan kepedulian dalam teks diskusi menggunakan kosakata denotatif, konotatif, dan kiasan.",
		"dimensi_profil_lulusan": []string{
			"Bernalar Kritis: Menganalisis argumen pro dan kontra secara objektif.",
			"Gotong Royong: Berkolaborasi dalam kelompok menyusun simpulan diskusi.",
			"Kreatif: Menyajikan hasil analisis secara inovatif.",
		},
		"model_pembelajaran":  "Problem-Based Learning (PBL) & Genre-Based Approach (GBA)",
		"metode_pembelajaran": "Diskusi kelompok, tanya jawab interaktif, Gallery Walk, presentasi.",
		"pendekatan_pembelajaran": []string{
			"Pembelajaran Mendalam (Deep Learning): Mindful, Meaningful, dan Joyful Learning.",
			"Pendekatan Diferensiasi proses & produk.",
		},
		"mitra_pembelajaran":      []string{"Rekan Sejawat Guru", "Pustakawan Sekolah", "Orang Tua/Wali"},
		"lingkungan_pembelajaran": []string{"Ruang Fisik fleksibel", "Ruang Virtual LMS", "Budaya Belajar terbuka", "Pemanfaatan Digital"},
		"sarana_prasarana":        []string{"Laptop, Proyektor/LCD, Kertas Plano, Bahan Bacaan Teks Diskusi"},
		"pertanyaan_pemantik":     []string{"Mengapa orang dapat memiliki pandangan berbeda pada isu yang sama?"},
		"materi_esensial":         []string{"Struktur Teks Diskusi (Isu, Argumen Pro, Argumen Kontra, Simpulan)."},
		"langkah_pertemuan": []map[string]string{
			{
				"pertemuan":         "PERTEMUAN 1 (2 JP × 40 Menit)",
				"fokus":             "Mengidentifikasi Isu & Gagasan Pro-Kontra",
				"pendahuluan":       "1. Mindful Start.\n2. Apersepsi kasus ponsel pintar.",
				"inti_memahami":     "1. Membaca teks diskusi 1 dan menandai isu utama.",
				"inti_mengaplikasi": "1. Berkelompok mengerjakan LKPD 1.",
				"inti_merefleksi":   "1. Merefleksikan kekuatan argumen pro dan kontra.",
				"penutup":           "1. Joyful Review & doa.",
			},
			{
				"pertemuan":         "PERTEMUAN 2 (2 JP × 40 Menit)",
				"fokus":             "Sintesis Produk & Presentasi Gallery Walk",
				"pendahuluan":       "1. Review Pertemuan 1.",
				"inti_memahami":     "1. Memahami kriteria analisis komprehensif.",
				"inti_mengaplikasi": "1. Menyelesaikan LKPD 2 dan membuat infografis.",
				"inti_merefleksi":   "1. Gallery Walk & refleksi pembelajaran.",
				"penutup":           "1. Penguatan & doa.",
			},
		},
		"asesmen_diagnostik":    []string{"Tes Kognitif Awal (3 soal singkat di awal Pertemuan 1)."},
		"asesmen_formatif":      []string{"Rubrik Diagnostik, Rubrik Kinerja, Rubrik Profil Lulusan, Penilaian LKPD 1-2."},
		"asesmen_sumatif":       []string{"Rubrik Pengamatan Hasil Produk (Infografis Analisis)."},
		"refleksi_guru":         []string{"Apakah penerapan Deep Learning meningkatkan kedalaman analisis siswa?"},
		"refleksi_peserta_didik": []string{"Mindful, Meaningful, Joyful: Aktivitas mana yang paling berkesan?"},
		"lampiran_lkpd": []map[string]string{
			{
				"judul_lkpd":           "LKPD 1 (PERTEMUAN 1): MENGIDENTIFIKASI ISU DAN GAGASAN PRO-KONTRA",
				"teks_bahan":           "Teks Diskusi: Penggunaan AI di Sekolah.",
				"petunjuk_kerja":       "1. Bacalah teks diskusi dengan cermat.\n2. Petakan argumen pro dan kontra.",
				"tugas_tabel":          "Gagasan Pro vs Gagasan Kontra",
				"pertanyaan_reflektif": "Argumen pihak mana yang paling logis dan mengapa?",
			},
			{
				"judul_lkpd":           "LKPD 2 (PERTEMUAN 2): SINTESIS ANALISIS TEKS DISKUSI",
				"teks_bahan":           "Teks Diskusi Lanjutan.",
				"petunjuk_kerja":       "1. Susun laporan sintesis akhir.",
				"tugas_tabel":          "Sintesis Gagasan, Pandangan, Arahan, Pesan",
				"pertanyaan_reflektif": "Apa rekomendasi terbaik untuk lingkungan sekolah kita?",
			},
		},
		"soal_diagnostik": []string{"Apa perbedaan argumen pro dan kontra?"},
		"rubrik_diagnostik": []map[string]string{
			{"kategori": "Paham Utuh", "indikator": "Menjawab tepat semua soal.", "tindak_lanjut": "Menjadi tutor sebaya."},
		},
		"rubrik_kinerja": []map[string]string{
			{"indikator": "Keaktifan Diskusi", "sangat_baik": "Aktif & santun", "baik": "Aktif", "cukup": "Cukup", "perlu_bimbingan": "Pasif"},
		},
		"rubrik_profil_lulusan": []map[string]string{
			{"dimensi": "Bernalar Kritis", "elemen": "Menganalisis bukti", "sangat_baik": "Mendalam", "baik": "Benar", "cukup": "Permukaan", "perlu_bimbingan": "Belum mandiri"},
		},
		"rubrik_produk": []map[string]string{
			{"komponen": "Kelengkapan Isi", "bobot": "40%", "skor_4": "Lengkap", "skor_3": "Cukup lengkap", "skor_2": "Kurang", "skor_1": "Minim"},
		},
		"rumus_nilai_produk":  "Nilai Akhir = (Total (Skor Komponen × Bobot) / 4) × 100",
		"nama_kepala_sekolah": "Yekti Eriani, S.Pd., M.Pd.",
		"nip_kepala_sekolah":  "198308142009022008",
		"nip_guru":            "199208142022211013",
	}
}

func TestBuildDeepLearningDocxAndHTML(t *testing.T) {
	doc := &domain.TeachingDocument{
		ID:           "tdoc-test-1",
		DocType:      domain.DocTypeModulAjar,
		SubjectCode:  "BIND",
		SubjectName:  "Bahasa Indonesia",
		GradeLevel:   "9",
		ClassTargets: "9A, 9B",
		TeacherName:  "Mochamad Miftakul Bashori, S.Pd.",
		AcademicYear: "2026/2027",
		Semester:     "GANJIL",
	}
	vals := buildTestDeepLearningValues()

	rawDocx, err := BuildDeepLearningDocx(doc, vals)
	if err != nil {
		t.Fatalf("BuildDeepLearningDocx failed: %v", err)
	}
	if len(rawDocx) < 3000 {
		t.Fatalf("expected non-trivial DOCX size, got %d bytes", len(rawDocx))
	}

	zr, err := zip.NewReader(bytes.NewReader(rawDocx), int64(len(rawDocx)))
	if err != nil {
		t.Fatalf("invalid DOCX zip: %v", err)
	}

	var docXML string
	var logoSize int
	var hasDocRels bool
	for _, f := range zr.File {
		rc, oErr := f.Open()
		if oErr != nil {
			t.Fatalf("open %s failed: %v", f.Name, oErr)
		}
		b, _ := io.ReadAll(rc)
		_ = rc.Close()
		switch f.Name {
		case "word/document.xml":
			docXML = string(b)
		case "word/media/logo_prambon.png":
			logoSize = len(b)
		case "word/_rels/document.xml.rels":
			hasDocRels = strings.Contains(string(b), "media/logo_prambon.png")
		}
	}

	if logoSize < 1000 {
		t.Fatalf("expected embedded school logo in DOCX, got %d bytes", logoSize)
	}
	if !hasDocRels {
		t.Fatalf("expected word/_rels/document.xml.rels referencing logo_prambon.png")
	}
	if err := validateXMLWellFormed(docXML); err != nil {
		t.Fatalf("document.xml not well-formed XML: %v", err)
	}

	for _, mustContain := range []string{
		"PEMERINTAH KABUPATEN SIDOARJO",
		"SMP NEGERI 1 PRAMBON",
		"MODUL AJAR PEMBELAJARAN MENDALAM (DEEP LEARNING)",
		"BAHASA INDONESIA KELAS IX",
		"I. IDENTITAS MODUL",
		"II. KOMPONEN UTAMA MODUL AJAR",
		"III. LANGKAH-LANGKAH PEMBELAJARAN",
		"Memahami (Understanding)",
		"Mengaplikasi (Applying)",
		"Merefleksi (Reflecting)",
		"IV. PENILAIAN / ASESMEN",
		"V. REFLEKSI PEMBELAJARAN",
		"LAMPIRAN 1: LEMBAR KERJA PESERTA DIDIK (LKPD)",
		"LAMPIRAN 2: RUBRIK PERTANYAAN DIAGNOSTIK KOGNITIF",
		"LAMPIRAN 3: RUBRIK PENGAMATAN KINERJA",
		"LAMPIRAN 4: RUBRIK DIMENSI PROFIL LULUSAN",
		"LAMPIRAN 5: RUBRIK PENGAMATAN HASIL PRODUK",
		"Mengetahui,",
		"Yekti Eriani, S.Pd., M.Pd.",
	} {
		if !strings.Contains(docXML, mustContain) {
			t.Errorf("expected DOCX XML to contain %q", mustContain)
		}
	}

	htmlOut := BuildDeepLearningHTML(doc, vals)
	for _, mustHTML := range []string{
		"data:image/png;base64,",
		"SMP NEGERI 1 PRAMBON",
		"MODUL AJAR PEMBELAJARAN MENDALAM (DEEP LEARNING)",
		"LAMPIRAN 1: LEMBAR KERJA PESERTA DIDIK (LKPD)",
		"LAMPIRAN 5: RUBRIK PENGAMATAN HASIL PRODUK",
		"Yekti Eriani, S.Pd., M.Pd.",
	} {
		if !strings.Contains(htmlOut, mustHTML) {
			t.Errorf("expected HTML output to contain %q", mustHTML)
		}
	}
}
