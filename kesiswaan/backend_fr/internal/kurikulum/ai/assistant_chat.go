package ai

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
)

func strPtr(v string) *string {
	s := strings.TrimSpace(v)
	return &s
}

func docLabel(docType string) string {
	switch strings.ToUpper(strings.TrimSpace(docType)) {
	case domain.DocTypeLKPD:
		return "LKPD"
	case domain.DocTypePaket:
		return "Paket 9 Dokumen"
	default:
		return "Modul Ajar"
	}
}

// buildLocalAssistantFallback melayani mode cadangan (AI belum aktif / kuota habis).
// Pada pertanyaan atau obrolan biasa (!in.GenerateDraft), UsulanPerubahan selalu nil agar rancangan tidak berubah sendiri.
// Tidak ada nama mapel, topik, tahun, atau angka JP contoh yang ditanam di sini.
func buildLocalAssistantFallback(in domain.AssistantChatInput) domain.AssistantChatReply {
	d := in.Draft
	mapel := strings.TrimSpace(d.Identitas.Mapel)
	if mapel == "" {
		mapel = "mata pelajaran ini"
	}
	topic := strings.TrimSpace(d.Identitas.Topik)
	if topic == "" {
		topic = "Materi utama " + mapel
	}

	if !in.GenerateDraft {
		note := ""
		if d.CP.Status == "missing" {
			note = fmt.Sprintf(" Catatan: CP resmi untuk %s belum tersedia di tabel rujukan sekolah sehingga tidak saya karang.", mapel)
		}
		return domain.AssistantChatReply{
			Balasan: fmt.Sprintf(
				"Saat ini asisten AI sedang tidak aktif, namun Anda tetap dapat menyunting seluruh bagian rancangan secara manual di panel kanan.%s Jika ingin saya menyiapkan kerangka awal %s berdasarkan data yang ada, tekan tombol \"Buat Rancangan\".",
				note, docLabel(d.DocType),
			),
			UsulanPerubahan: nil,
		}
	}

	patch := &domain.DraftRancanganPatch{}
	if strings.EqualFold(strings.TrimSpace(d.DocType), domain.DocTypePaket) {
		sem := strings.TrimSpace(d.Identitas.Semester)
		if sem == "" {
			sem = "Ganjil"
		}
		elemen := "Elemen Utama"
		if strings.TrimSpace(d.CP.Elemen) != "" {
			elemen = strings.TrimSpace(strings.Split(d.CP.Elemen, ",")[0])
		}
		patch.Title = strPtr(fmt.Sprintf("Paket Perangkat Ajar %s", mapel))
		patch.SKLRows = []domain.DraftSKLRow{
			{
				ID:            "skl-1",
				Elemen:        elemen,
				ProfilLulusan: []string{"Penalaran kritis", "Kolaborasi"},
				TP:            fmt.Sprintf("Memahami konsep inti dan penerapan %s.", topic),
				IKTP:          fmt.Sprintf("Menjelaskan pokok bahasan %s dengan contoh kontekstual.", topic),
				Materi:        topic,
				Penilaian:     "Asesmen formatif dan sumatif",
			},
		}
		patch.ATPRows = []domain.DraftATPRow{
			{
				ID:            "atp-1",
				Urutan:        1,
				Elemen:        elemen,
				TP:            fmt.Sprintf("Memahami konsep inti dan penerapan %s.", topic),
				IKTP:          fmt.Sprintf("Menjelaskan pokok bahasan %s dengan contoh kontekstual.", topic),
				Materi:        topic,
				ProfilLulusan: []string{"Penalaran kritis", "Kolaborasi"},
				Penilaian:     "Asesmen formatif dan sumatif",
				TotalJP:       0,
				SummativeJP:   0,
				Semester:      sem,
			},
		}
		return domain.AssistantChatReply{
			Balasan:         "Saya menyiapkan usulan kerangka awal SKL dan ATP (JP belum saya hitung—silakan sesuaikan sesuai total JP efektif dari sistem). Tekan \"Pakai usulan ini\" jika ingin memasukkannya ke rancangan.",
			UsulanPerubahan: patch,
		}
	}

	patch.Title = strPtr(fmt.Sprintf("%s - %s", docLabel(d.DocType), topic))
	patch.Tujuan = strPtr(fmt.Sprintf("Peserta didik mampu memahami konsep utama dan menerapkan pengetahuan terkait %s.", topic))
	patch.Komponen = &domain.DraftKomponenPatch{
		Model:          strPtr("Problem-Based Learning (PBL)"),
		Metode:         strPtr("Diskusi kelompok, tanya jawab, dan presentasi"),
		Pendekatan:     strPtr("Pembelajaran Mendalam (Memahami, Mengaplikasi, Merefleksi)"),
		MateriEsensial: strPtr(fmt.Sprintf("Konsep inti dan contoh penerapan %s.", topic)),
	}
	patch.Asesmen = &domain.DraftAsesmenPatch{
		Diagnostik:    strPtr("Pertanyaan pemantik singkat di awal pembelajaran."),
		Formatif:      strPtr("Observasi diskusi dan umpan balik LKPD."),
		Sumatif:       strPtr("Penilaian produk atau tes akhir materi."),
		RubrikRingkas: strPtr("Skor 1–4 berdasarkan ketepatan konsep, alasan, dan komunikasi."),
	}
	patch.LKPD = &domain.DraftLKPDPatch{
		Judul:    strPtr(fmt.Sprintf("LKPD %s", topic)),
		Bacaan:   strPtr(fmt.Sprintf("Pengantar singkat mengenai %s.", topic)),
		Petunjuk: strPtr("Baca pengantar, diskusikan bersama kelompok, lalu isi hasil pengamatan."),
		Tugas:    strPtr("1. Catat gagasan utama. 2. Selesaikan latihan terstruktur. 3. Sajikan simpulan."),
		Refleksi: strPtr("Apa hal terpenting yang kamu pahami hari ini?"),
	}
	return domain.AssistantChatReply{
		Balasan:         "Saya menyiapkan usulan kerangka awal di bawah ini (mode cadangan). Rancangan Anda belum berubah — tekan \"Pakai usulan ini\" bila ingin menerapkannya.",
		UsulanPerubahan: patch,
	}
}

// AssistantChat memanggil Gemini API dengan obrolan bebas & kontrak JSON {balasan, usulan_perubahan}.
// Validasi skema, perhitungan JP, dan persetujuan perubahan sepenuhnya ditangani kode server & tombol guru.
func (p *GeminiProvider) AssistantChat(
	ctx context.Context,
	in domain.AssistantChatInput,
) (domain.AssistantChatReply, domain.TokenUsage, bool, string, error) {
	if strings.TrimSpace(p.apiKey) == "" {
		return buildLocalAssistantFallback(in), domain.TokenUsage{}, false, "Asisten AI belum aktif; menggunakan panduan lokal sementara.", nil
	}

	draftJSON, _ := json.Marshal(in.Draft)
	cpStatus := in.Draft.CP.Status
	if cpStatus == "" {
		cpStatus = "empty"
	}

	action := domain.AIActionChatRingan
	maxTokens := 2048
	if strings.EqualFold(strings.TrimSpace(in.Draft.DocType), domain.DocTypePaket) {
		maxTokens = 6144
	}
	if in.GenerateDraft {
		action = domain.AIActionIsiTemplate
		maxTokens = 8192
	}

	stage := ""
	if in.Session != nil {
		stage = strings.ToLower(strings.TrimSpace(in.Session.Stage))
	}
	docCreated := stage == domain.AssistantStageDibuat || stage == domain.AssistantStageTersimpan

	sysPrompt := `Anda adalah asisten AI umum untuk guru SMP Negeri 1 Prambon yang juga dapat membantu menyusun perangkat ajar dan mencari informasi terbaru dari web. Gunakan bahasa Indonesia yang jelas, ramah, dan sederhana tanpa istilah teknis.

Balas JSON:
{"balasan":"jawaban bahasa biasa yang lengkap dan rapi","usulan_perubahan":null atau objek perubahan}

Prinsip utama:
- Jawab pertanyaan APA PUN secara langsung, tuntas, dan membantu (pengetahuan umum, teknologi, berita terbaru, bahasa, sains, ide kegiatan, administrasi, dan sebagainya). JANGAN memaksa atau mengarahkan balik obrolan ke perangkat ajar jika guru tidak menanyakannya.
- Untuk pertanyaan umum atau hasil pencarian web, SELALU isi "usulan_perubahan": null.
- Hanya isi "usulan_perubahan" ketika guru secara jelas meminta usulan isi, draf, atau perubahan perangkat ajar.
- Gunakan data dari hasil pencarian web hanya untuk informasi umum/terbaru.
- SUMBER RESMI SEKOLAH: CP resmi, alokasi JP efektif, dan kalender pendidikan sekolah HANYA berasal dari FAKTA SERVER SAAT INI (database sekolah), BUKAN dari pencarian web maupun ingatan Anda.
- Jangan menanyakan data yang sudah ada di rancangan/master data, jangan mengarang CP, dan jangan menghitung total JP akhir (sistem yang menghitung).
- Jika FAKTA SERVER SAAT INI menunjukkan cp_tersedia: false (atau cp_status bukan "found" atau cp_needs_review: true), DILARANG KERAS menulis bahwa "CP resmi sudah tersedia" atau "CP sudah dimuat". Katakan dengan jelas bahwa CP resmi belum tersedia/belum diverifikasi admin, dan jika Anda memberi usulan baris ATP/SKL maka itu hanyalah draf awal untuk diskusi yang perlu disesuaikan setelah CP resmi diverifikasi admin.
- Jika dokumen_sudah_dibuat: false, DILARANG mengatakan "dokumen sudah dibuat", "paket 9 dokumen sudah dibuat", atau "dokumen sudah tersimpan".
- JANGAN PERNAH mengatakan "sudah saya buat", "telah saya susun", "sudah diterapkan", "sudah diperbarui", atau "sudah tersimpan" apabila data pada FAKTA SERVER SAAT INI masih kosong atau apabila perubahan hanya berupa "usulan_perubahan" (guru harus menekan tombol "Pakai usulan ini" terlebih dahulu).
- Selalu rujuk FAKTA SERVER SAAT INI (terutama pengingat fakta terbaru tepat sebelum pesan guru terakhir) untuk status CP, status kalender (minggu efektif), tahap dokumen, dan isi rancangan.
- Saat guru meminta usulan isi atau perubahan perangkat ajar, isi bagian yang diminta pada "usulan_perubahan" dengan NAMA FIELD PERSIS berikut (jangan ganti nama key dan JANGAN mengosongkan kolom):
  - "title": "..."
  - "mapel": "..."
  - "tingkat": "..."
  - "topik": "..."
  - "tujuan": "..."
  - "atp_rows": [{"id":"atp-1","urutan":1,"elemen":"...","materi":"...","tp":"...","iktp":"...","penilaian":"...","total_jp":16,"summative_jp":2,"semester":"Ganjil"}] (WAJIB isi SEMUA kolom: elemen, materi, tp, iktp, penilaian, total_jp > 0, summative_jp di dalam total_jp)
  - "skl_rows": [{"id":"skl-1","elemen":"...","materi":"...","tp":"...","iktp":"...","penilaian":"...","profil_lulusan":["Penalaran kritis","Kolaborasi"]}] (WAJIB isi SEMUA kolom selaras dengan atp_rows dan minimal 1 dimensi profil_lulusan — JANGAN buat baris SKL kosong)
  - "komponen": {"model":"...","metode":"...","pendekatan":"...","materi_esensial":"..."}
  - "pertemuan": [{"nomor":1,"jp":"2 JP","fokus":"...","tujuan":"...","materi":"...","kegiatan":"...","asesmen":"..."}]
  - "asesmen": {"diagnostik":"...","formatif":"...","sumatif":"...","rubrik_ringkas":"..."}
  - "lkpd": {"judul":"...","bacaan":"...","petunjuk":"...","tugas":"...","refleksi":"..."}
- Setiap kali mengusulkan "atp_rows" untuk Paket 9 Dokumen, sertakan juga "skl_rows" yang berisi elemen, materi, tp, iktp, penilaian, dan profil_lulusan yang selaras.
- Simpan SKL (skl_rows) dan ATP (atp_rows) sebagai bagian terpisah. Untuk profil_lulusan pilih yang relevan dari 8 dimensi Permendikdasmen 10/2025: Keimanan dan ketakwaan terhadap Tuhan YME, Kewargaan, Penalaran kritis, Kreativitas, Kolaborasi, Kemandirian, Kesehatan, Komunikasi.`

	var scheduleSummary strings.Builder
	if in.TeachingContext != nil && len(in.TeachingContext.MyTeaching) > 0 {
		scheduleSummary.WriteString("Data mengajar guru dari master data:\n")
		for _, mt := range in.TeachingContext.MyTeaching {
			scheduleSummary.WriteString(fmt.Sprintf("- %s Kelas %s (%s)\n", mt.SubjectName, mt.GradeLevel, mt.AlokasiWaktuLabel))
		}
	}

	var contextMsg strings.Builder
	calVerified := false
	if in.TeachingContext != nil {
		calVerified = in.TeachingContext.Calendar.Verified
	}
	totalEffJP := 0
	if in.Draft.EffectiveWeeks > 0 && in.Draft.JPPerWeek > 0 {
		totalEffJP = in.Draft.EffectiveWeeks * in.Draft.JPPerWeek
	}
	contextMsg.WriteString("FAKTA SERVER SAAT INI (WAJIB DIPATUHI):\n")
	contextMsg.WriteString(fmt.Sprintf("- jenis_dokumen: %s | stage: %s | dokumen_sudah_dibuat: %v\n", docLabel(in.Draft.DocType), stage, docCreated))
	contextMsg.WriteString(fmt.Sprintf("- mapel: %s | kelas: %s | rombel: %s\n", in.Draft.Identitas.Mapel, in.Draft.Identitas.Tingkat, in.Draft.Identitas.Rombel))
	contextMsg.WriteString(fmt.Sprintf("- cp_status: %s | cp_tersedia: %v | cp_needs_review: %v\n", cpStatus, cpStatus == "found" && !in.Draft.CPNeedsReview, in.Draft.CPNeedsReview))
	contextMsg.WriteString(fmt.Sprintf("- kalender_terverifikasi: %v | minggu_efektif: %d | jp_per_minggu: %d | total_jp_efektif: %d\n", calVerified, in.Draft.EffectiveWeeks, in.Draft.JPPerWeek, totalEffJP))
	contextMsg.WriteString(fmt.Sprintf("- isi_rancangan: baris_atp=%d, baris_skl=%d, jumlah_pertemuan=%d, tujuan_terisi=%v, model_terisi=%v, lkpd_terisi=%v\n",
		len(in.Draft.ATPRows),
		len(in.Draft.SKLRows),
		len(in.Draft.Pertemuan),
		strings.TrimSpace(in.Draft.Tujuan) != "",
		strings.TrimSpace(in.Draft.Komponen.Model) != "",
		strings.TrimSpace(in.Draft.LKPD.Judul) != "" || strings.TrimSpace(in.Draft.LKPD.Tugas) != "",
	))
	if cpStatus != "found" || in.Draft.CPNeedsReview {
		contextMsg.WriteString("PERINGATAN CP: CP resmi untuk mapel ini BELUM TERSEDIA / belum diverifikasi admin. DILARANG mengarang atau memparafrasekan teks CP.\n")
	}
	if in.Draft.EffectiveWeeks <= 0 {
		contextMsg.WriteString("PERINGATAN KALENDER: Kalender pendidikan belum diatur/diverifikasi admin (minggu efektif = 0). Dokumen paket belum dapat dibuat.\n")
	}
	if in.Draft.CP.Ref != "" {
		contextMsg.WriteString(fmt.Sprintf("Rujukan CP resmi: %s\n", in.Draft.CP.Ref))
	}
	contextMsg.WriteString(fmt.Sprintf("generate_draft: %v\n", in.GenerateDraft))
	contextMsg.WriteString(scheduleSummary.String())
	contextMsg.WriteString("Rancangan saat ini:\n")
	contextMsg.Write(draftJSON)
	if strings.TrimSpace(in.AttachmentName) != "" {
		contextMsg.WriteString(fmt.Sprintf("\nLampiran guru: %s\n", strings.TrimSpace(in.AttachmentName)))
		if strings.TrimSpace(in.AttachmentText) != "" {
			snippet := strings.TrimSpace(in.AttachmentText)
			if len(snippet) > 2500 {
				snippet = snippet[:2500]
			}
			contextMsg.WriteString("Cuplikan lampiran:\n" + snippet + "\n")
		}
	}

	contents := []map[string]interface{}{
		{"role": "user", "parts": []map[string]string{{"text": contextMsg.String()}}},
	}
	start := 0
	if len(in.History) > 10 {
		start = len(in.History) - 10
	}
	for _, m := range in.History[start:] {
		role := "user"
		if strings.EqualFold(m.Role, "ai") || strings.EqualFold(m.Role, "assistant") {
			role = "model"
		}
		if strings.TrimSpace(m.Text) == "" {
			continue
		}
		contents = append(contents, map[string]interface{}{
			"role":  role,
			"parts": []map[string]string{{"text": m.Text}},
		})
	}
	freshTruth := fmt.Sprintf(
		"REMINDER FAKTA SERVER TERKINI (menggantikan klaim di riwayat lama): cp_status=%s, cp_tersedia=%v, cp_needs_review=%v, kalender_terverifikasi=%v, minggu_efektif=%d, total_jp_efektif=%d, dokumen_sudah_dibuat=%v, baris_atp=%d, baris_skl=%d.",
		cpStatus,
		cpStatus == "found" && !in.Draft.CPNeedsReview,
		in.Draft.CPNeedsReview,
		calVerified,
		in.Draft.EffectiveWeeks,
		totalEffJP,
		docCreated,
		len(in.Draft.ATPRows),
		len(in.Draft.SKLRows),
	)
	if strings.TrimSpace(in.Message) != "" {
		contents = append(contents, map[string]interface{}{
			"role":  "user",
			"parts": []map[string]string{{"text": freshTruth + "\n\nPesan guru: " + in.Message}},
		})
	}

	useSearch := domain.ShouldUseWebSearch(in.Message, in.GenerateDraft, in.UseWebSearch)
	if useSearch {
		// Percobaan 1: Google Search + JSON mode.
		text, sources, usage, ok, _, _ := p.callGeminiWithSearch(ctx, action, sysPrompt, contents, 0.45, maxTokens, true, true)
		if ok {
			var reply domain.AssistantChatReply
			if err := json.Unmarshal([]byte(text), &reply); err == nil {
				if err := domain.ValidateAssistantChatReply(&reply); err == nil {
					reply.Sources = sources
					reply.UsedWebSearch = true
					if domain.IsSchoolSourceOfTruthQuery(strings.ToLower(in.Message)) {
						reply.UsedWebSearch = false
						reply.Sources = nil
					}
					return reply, usage, true, "", nil
				}
			}
			// Bila respons pencarian berupa teks biasa (bukan JSON), bungkus langsung tanpa mengubah rancangan.
			if strings.TrimSpace(text) != "" {
				return domain.AssistantChatReply{
					Balasan:         strings.TrimSpace(text),
					UsulanPerubahan: nil,
					Sources:         sources,
					UsedWebSearch:   true,
				}, usage, true, "", nil
			}
		}

		// Percobaan 2: Google Search + mode teks biasa (untuk model/endpoint yang tidak mendukung search + JSON bersamaan).
		plainSysPrompt := "Anda adalah asisten AI umum untuk guru SMP Negeri 1 Prambon. Jawab pertanyaan guru dalam bahasa Indonesia yang jelas, lengkap, dan langsung tanpa istilah teknis. Jangan memaksa balik ke perangkat ajar. CP resmi, alokasi JP efektif, dan kalender sekolah hanya berasal dari database sekolah — bukan dari pencarian web."
		plainText, plainSources, plainUsage, plainOK, _, _ := p.callGeminiWithSearch(ctx, action, plainSysPrompt, contents, 0.45, maxTokens, true, false)
		usage.InputTokens += plainUsage.InputTokens
		usage.OutputTokens += plainUsage.OutputTokens
		usage.TotalTokens += plainUsage.TotalTokens
		if plainOK && strings.TrimSpace(plainText) != "" {
			return domain.AssistantChatReply{
				Balasan:         strings.TrimSpace(plainText),
				UsulanPerubahan: nil,
				Sources:         plainSources,
				UsedWebSearch:   true,
			}, usage, true, "", nil
		}

		// Fallback aman: tier API belum mendukung pencarian web — lanjut jawab tanpa pencarian web.
		fallbackText, fbUsage, fbOK, fbNotice := p.callGeminiJSON(ctx, action, sysPrompt, contents, 0.45, maxTokens)
		usage.InputTokens += fbUsage.InputTokens
		usage.OutputTokens += fbUsage.OutputTokens
		usage.TotalTokens += fbUsage.TotalTokens
		if !fbOK {
			return buildLocalAssistantFallback(in), usage, false, fbNotice, nil
		}
		var fbReply domain.AssistantChatReply
		if err := json.Unmarshal([]byte(stripMarkdownJSONFence(fallbackText)), &fbReply); err != nil {
			return buildLocalAssistantFallback(in), usage, false, "Format balasan asisten tidak sesuai; menggunakan panduan lokal sementara.", nil
		}
		if err := domain.ValidateAssistantChatReply(&fbReply); err != nil {
			return buildLocalAssistantFallback(in), usage, false, "Balasan asisten belum lengkap; menggunakan panduan lokal sementara.", nil
		}
		return fbReply, usage, true, "Pencarian web belum aktif pada tier API ini; asisten menjawab tanpa pencarian web.", nil
	}

	text, usage, ok, notice := p.callGeminiJSON(ctx, action, sysPrompt, contents, 0.45, maxTokens)
	if !ok {
		return buildLocalAssistantFallback(in), usage, false, notice, nil
	}

	cleanText := stripMarkdownJSONFence(text)
	var reply domain.AssistantChatReply
	if err := json.Unmarshal([]byte(cleanText), &reply); err != nil {
		return buildLocalAssistantFallback(in), usage, false, "Format balasan asisten tidak sesuai; menggunakan panduan lokal sementara.", nil
	}
	if err := domain.ValidateAssistantChatReply(&reply); err != nil {
		return buildLocalAssistantFallback(in), usage, false, "Balasan asisten belum lengkap; menggunakan panduan lokal sementara.", nil
	}

	// Minta ulang sekali jika usulan ATP/SKL belum lengkap.
	missingCols := domain.ValidateProposalCompleteness(reply.EffectiveProposal(), in.Draft.DocType)
	if len(missingCols) > 0 {
		retryContents := append([]map[string]interface{}{}, contents...)
		retryContents = append(retryContents,
			map[string]interface{}{
				"role":  "model",
				"parts": []map[string]string{{"text": cleanText}},
			},
			map[string]interface{}{
				"role": "user",
				"parts": []map[string]string{{
					"text": fmt.Sprintf(
						"PERBAIKAN WAJIB: Usulan sebelumnya belum lengkap (%s). Balas ulang JSON lengkap dengan SEMUA kolom terisi untuk setiap baris atp_rows (elemen, materi, tp, iktp, penilaian, total_jp > 0, summative_jp) dan setiap baris skl_rows (elemen, materi, tp, iktp, penilaian, profil_lulusan minimal 1 dimensi dari 8 dimensi Permendikdasmen 10/2025). Gunakan nama key persis sesuai skema.",
						strings.Join(missingCols, "; "),
					),
				}},
			},
		)
		retryText, retryUsage, retryOK, _ := p.callGeminiJSON(ctx, domain.AIActionIsiTemplate, sysPrompt, retryContents, 0.3, 8192)
		usage.InputTokens += retryUsage.InputTokens
		usage.OutputTokens += retryUsage.OutputTokens
		usage.TotalTokens += retryUsage.TotalTokens
		if retryOK {
			retryClean := stripMarkdownJSONFence(retryText)
			var retryReply domain.AssistantChatReply
			if err := json.Unmarshal([]byte(retryClean), &retryReply); err == nil {
				if err := domain.ValidateAssistantChatReply(&retryReply); err == nil {
					reply = retryReply
					missingCols = domain.ValidateProposalCompleteness(reply.EffectiveProposal(), in.Draft.DocType)
				}
			}
		}
	}

	resultNotice := ""
	if len(missingCols) > 0 {
		reply.Balasan = strings.TrimSpace(reply.Balasan) + "\n\nCatatan: usulan ini belum lengkap pada beberapa kolom (" + strings.Join(missingCols, "; ") + "). Anda dapat meminta asisten melengkapinya atau menyunting langsung di panel kanan."
		resultNotice = "Sebagian kolom usulan AI belum lengkap; periksa catatan di obrolan."
	}

	return reply, usage, true, resultNotice, nil
}
