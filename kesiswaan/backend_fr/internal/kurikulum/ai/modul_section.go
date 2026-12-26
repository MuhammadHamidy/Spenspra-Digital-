package ai

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
)

func buildLocalModulSectionFallback(in domain.GenerateModulSectionInput) domain.GenerateModulSectionOutput {
	d := in.Draft
	topic := strings.TrimSpace(d.Identitas.Topik)
	if topic == "" {
		topic = "materi pembelajaran ini"
	}
	out := domain.GenerateModulSectionOutput{
		Section:     in.Section,
		Explanation: "Kerangka disusun menggunakan panduan lokal (cadangan); silakan sesuaikan isi di panel kanan.",
	}

	switch in.Section {
	case domain.ModulSectionKomponenUtama:
		out.Komponen = &domain.DraftKomponen{
			ProfilLulusan:      []string{"Penalaran kritis", "Kolaborasi", "Komunikasi"},
			Model:              "Problem-Based Learning (PBL)",
			Metode:             "Diskusi kelompok, tanya jawab, dan presentasi",
			Pendekatan:         "Pembelajaran Mendalam (Memahami, Mengaplikasi, Merefleksi)",
			Mitra:              "Guru, teman sebaya, dan orang tua",
			Lingkungan:         "Ruang kelas interaktif dan lingkungan sekolah",
			Sarana:             "Buku siswa, LKPD cetak/digital, papan tulis",
			PertanyaanPemantik: fmt.Sprintf("Mengapa pemahaman tentang %s penting dalam kehidupan sehari-hari?", topic),
			MateriEsensial:     fmt.Sprintf("Konsep inti, contoh penerapan, dan refleksi terkait %s.", topic),
		}
	case domain.ModulSectionLangkahPertemuan:
		list := make([]domain.DraftPertemuan, 0)
		for _, m := range d.Pertemuan {
			if in.MeetingNumber > 0 && m.Nomor != in.MeetingNumber {
				continue
			}
			cp := m
			if strings.TrimSpace(cp.Fokus) == "" {
				cp.Fokus = fmt.Sprintf("Pertemuan %d: %s", cp.Nomor, topic)
			}
			if strings.TrimSpace(cp.Tujuan) == "" {
				cp.Tujuan = fmt.Sprintf("Peserta didik memahami bagian pokok %s pada pertemuan %d.", topic, cp.Nomor)
			}
			if strings.TrimSpace(cp.Materi) == "" {
				cp.Materi = topic
			}
			cp.Pendahuluan = "Salam, doa, presensi, apersepsi singkat, dan penyampaian tujuan pembelajaran."
			cp.IntiMemahami = fmt.Sprintf("Peserta didik mengamati stimulus dan mengidentifikasi konsep utama %s.", topic)
			cp.IntiMengaplikasi = "Peserta didik berdiskusi kelompok menyelesaikan lembar kerja sesuai konteks kelas."
			cp.IntiMerefleksi = "Peserta didik menyampaikan kesimpulan sementara dan umpan balik proses belajar."
			cp.Penutup = "Penguatan konsep, refleksi singkat, informasi pertemuan berikutnya, dan doa."
			cp.Kegiatan = fmt.Sprintf("Pendahuluan: %s | Inti: %s; %s; %s | Penutup: %s",
				cp.Pendahuluan, cp.IntiMemahami, cp.IntiMengaplikasi, cp.IntiMerefleksi, cp.Penutup)
			if strings.TrimSpace(cp.Asesmen) == "" {
				cp.Asesmen = "Observasi diskusi dan pertanyaan singkat."
			}
			list = append(list, cp)
		}
		out.Pertemuan = list
	case domain.ModulSectionPenilaianRefleksi:
		out.Asesmen = &domain.DraftAsesmen{
			Diagnostik:    "Pertanyaan pemantik awal untuk memetakan kesiapan belajar siswa.",
			Formatif:      "Observasi keaktifan diskusi kelompok dan umpan balik tugas latihan.",
			Sumatif:       fmt.Sprintf("Penilaian akhir materi %s sesuai tujuan pembelajaran.", topic),
			RefleksiGuru:  "Bagian mana yang sudah berjalan baik dan bagian mana yang perlu pendampingan tambahan?",
			RefleksiSiswa: "Apa hal terpenting yang kamu pahami hari ini dan apa yang masih membingungkan?",
		}
	case domain.ModulSectionLampiranLKPD:
		items := make([]domain.DraftLKPDItem, 0, len(d.Pertemuan))
		if len(d.Pertemuan) == 0 {
			items = append(items, domain.DraftLKPDItem{
				PertemuanKe:     1,
				Judul:           fmt.Sprintf("LKPD %s", topic),
				Bacaan:          fmt.Sprintf("Pengantar singkat materi %s.", topic),
				Petunjuk:        "Baca pengantar bersama kelompok, lalu kerjakan tugas secara berurutan.",
				LangkahKegiatan: "1. Amati contoh. 2. Diskusikan pertanyaan. 3. Tulis kesimpulan.",
				Tugas:           fmt.Sprintf("Sajikan hasil analisis kelompok terkait %s.", topic),
			})
		} else {
			for _, m := range d.Pertemuan {
				if in.MeetingNumber > 0 && m.Nomor != in.MeetingNumber {
					continue
				}
				items = append(items, domain.DraftLKPDItem{
					PertemuanKe:     m.Nomor,
					Judul:           fmt.Sprintf("LKPD Pertemuan %d — %s", m.Nomor, topic),
					Bacaan:          fmt.Sprintf("Bahan bacaan singkat untuk fokus pertemuan %d (%s).", m.Nomor, nonEmptyStr(m.Fokus, topic)),
					Petunjuk:        "Kerjakan bersama kelompok dengan berdiskusi aktif dan mencatat bukti pendukung.",
					LangkahKegiatan: "1. Pahami stimulus. 2. Diskusikan jawaban. 3. Presentasikan ringkasan.",
					Tugas:           fmt.Sprintf("Lengkapi lembar analisis terkait %s pada pertemuan %d.", topic, m.Nomor),
				})
			}
		}
		out.LKPDList = items
	case domain.ModulSectionLampiranRubrik:
		out.RubrikList = []domain.DraftRubrikItem{
			{
				Aspek:          "Pemahaman Konsep",
				SangatBaik:     "Menjelaskan konsep secara lengkap, tepat, dan memberi contoh relevan.",
				Baik:           "Menjelaskan konsep utama dengan tepat.",
				Cukup:          "Menjelaskan sebagian konsep dengan bimbingan ringan.",
				PerluBimbingan: "Belum dapat menjelaskan konsep utama tanpa pendampingan.",
			},
			{
				Aspek:          "Kolaborasi dan Komunikasi",
				SangatBaik:     "Aktif bekerja sama, menghargai pendapat, dan menyampaikan ide dengan jelas.",
				Baik:           "Bekerja sama dengan baik dan menyampaikan ide cukup jelas.",
				Cukup:          "Berpartisipasi terbatas dalam diskusi kelompok.",
				PerluBimbingan: "Perlu dorongan untuk terlibat dalam kerja kelompok.",
			},
		}
	}
	return out
}

// GenerateModulSection menyusun HANYA satu bagian Modul Ajar agar hasil tidak terpotong
// dan guru dapat merevisi satu bagian tanpa mengubah bagian lain atau angka JP/menit.
func (p *GeminiProvider) GenerateModulSection(
	ctx context.Context,
	in domain.GenerateModulSectionInput,
) (domain.GenerateModulSectionOutput, domain.TokenUsage, bool, string, error) {
	if strings.TrimSpace(p.apiKey) == "" {
		return buildLocalModulSectionFallback(in), domain.TokenUsage{}, false, "Asisten AI belum aktif; kerangka lokal digunakan.", nil
	}

	var schemaHint string
	switch in.Section {
	case domain.ModulSectionKomponenUtama:
		schemaHint = `{"komponen":{"profil_lulusan":["..."],"model":"...","metode":"...","pendekatan":"...","mitra":"...","lingkungan":"...","sarana":"...","pertanyaan_pemantik":"...","materi_esensial":"..."},"explanation":"..."}`
	case domain.ModulSectionLangkahPertemuan:
		target := "semua pertemuan"
		if in.MeetingNumber > 0 {
			target = fmt.Sprintf("HANYA pertemuan nomor %d", in.MeetingNumber)
		}
		schemaHint = fmt.Sprintf(`Susun %s dengan format: {"pertemuan":[{"nomor":1,"fokus":"...","tujuan":"...","materi":"...","pendahuluan":"...","inti_memahami":"...","inti_mengaplikasi":"...","inti_merefleksi":"...","penutup":"...","asesmen":"..."}],"explanation":"..."}. Jangan ubah JP atau menit.`, target)
	case domain.ModulSectionPenilaianRefleksi:
		schemaHint = `{"asesmen":{"diagnostik":"...","formatif":"...","sumatif":"...","refleksi_guru":"...","refleksi_siswa":"..."},"explanation":"..."}`
	case domain.ModulSectionLampiranLKPD:
		schemaHint = `{"lkpd_list":[{"pertemuan_ke":1,"judul":"...","bacaan":"...","petunjuk":"...","langkah_kegiatan":"...","tugas":"..."}],"explanation":"..."}`
	case domain.ModulSectionLampiranRubrik:
		schemaHint = `{"rubrik_list":[{"aspek":"...","sangat_baik":"...","baik":"...","cukup":"...","perlu_bimbingan":"..."}],"explanation":"..."}`
	default:
		return buildLocalModulSectionFallback(in), domain.TokenUsage{}, false, "Bagian tidak dikenali.", nil
	}

	sysPrompt := `Anda menyusun satu bagian Modul Ajar SMP Negeri 1 Prambon dalam bahasa Indonesia sederhana tanpa istilah teknis.
- Jangan mengarang CP; gunakan tujuan dan materi yang sudah diberikan.
- Jangan mengubah JP atau durasi menit pertemuan.
- Untuk profil_lulusan pilih yang relevan dari 8 dimensi Permendikdasmen 10/2025: Keimanan dan ketakwaan terhadap Tuhan YME, Kewargaan, Penalaran kritis, Kreativitas, Kolaborasi, Kemandirian, Kesehatan, Komunikasi.
- Keluarkan JSON valid sesuai format yang diminta.`

	ctxJSON, _ := json.Marshal(in.Draft)
	userMsg := fmt.Sprintf("Bagian diminta: %s\nMeetingNumber: %d\nInstruksi tambahan guru: %s\nFormat JSON wajib: %s\nData Modul Ajar:\n%s",
		in.Section, in.MeetingNumber, strings.TrimSpace(in.Instruction), schemaHint, string(ctxJSON))

	contents := []map[string]interface{}{
		{"role": "user", "parts": []map[string]string{{"text": userMsg}}},
	}

	text, usage, ok, notice := p.callGeminiJSON(ctx, domain.AIActionIsiTemplate, sysPrompt, contents, 0.4, 4096)
	if !ok {
		return buildLocalModulSectionFallback(in), usage, false, notice, nil
	}

	cleanText := stripMarkdownJSONFence(text)
	var out domain.GenerateModulSectionOutput
	if err := json.Unmarshal([]byte(cleanText), &out); err != nil {
		return buildLocalModulSectionFallback(in), usage, false, "Format balasan AI tidak sesuai; menggunakan kerangka lokal.", nil
	}
	out.Section = in.Section
	return out, usage, true, "", nil
}
