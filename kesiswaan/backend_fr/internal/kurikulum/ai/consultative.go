package ai

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
)

func (p *GeminiProvider) callGeminiJSON(
	ctx context.Context,
	action string,
	systemPrompt string,
	contents []map[string]interface{},
	temperature float64,
	maxTokens int,
) (string, domain.TokenUsage, bool, string) {
	var zero domain.TokenUsage
	if strings.TrimSpace(p.apiKey) == "" {
		return "", zero, false, "AI_API_KEY belum dikonfigurasi; menggunakan panduan lokal (0 token)."
	}

	model := p.ModelForAction(action)
	fallbackModel := "gemini-3.1-flash-lite"
	if model == fallbackModel {
		fallbackModel = "gemini-flash-lite-latest"
	}
	modelsToTry := []string{model}
	if fallbackModel != model {
		modelsToTry = append(modelsToTry, fallbackModel)
	}

	payload := map[string]interface{}{
		"contents": contents,
		"generationConfig": map[string]interface{}{
			"temperature":      temperature,
			"maxOutputTokens":  maxTokens,
			"responseMimeType": "application/json",
		},
	}
	if strings.TrimSpace(systemPrompt) != "" {
		payload["systemInstruction"] = map[string]interface{}{
			"parts": []map[string]string{{"text": systemPrompt}},
		}
	}

	rawBody, err := json.Marshal(payload)
	if err != nil {
		return "", zero, false, "Gagal menyiapkan permintaan AI; menggunakan panduan lokal."
	}

	var respBytes []byte
	var lastStatus int
	for idx, m := range modelsToTry {
		url := fmt.Sprintf("%s/%s:generateContent?key=%s", p.endpoint, m, p.apiKey)
		httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(rawBody))
		if err != nil {
			return "", zero, false, "Gagal membuat permintaan HTTP AI; menggunakan panduan lokal."
		}
		httpReq.Header.Set("Content-Type", "application/json")

		resp, err := p.httpClient.Do(httpReq)
		if err != nil {
			if idx < len(modelsToTry)-1 {
				continue
			}
			return "", zero, false, fmt.Sprintf("Koneksi AI terganggu (%v); menggunakan panduan lokal (0 token).", err)
		}
		respBytes, _ = io.ReadAll(io.LimitReader(resp.Body, 2<<20))
		resp.Body.Close()
		lastStatus = resp.StatusCode
		if resp.StatusCode >= 200 && resp.StatusCode < 300 {
			break
		}
		if (resp.StatusCode == http.StatusNotFound || resp.StatusCode == http.StatusServiceUnavailable) && idx < len(modelsToTry)-1 {
			continue
		}
		return "", zero, false, fmt.Sprintf("Layanan AI HTTP %d; menggunakan panduan lokal (0 token).", resp.StatusCode)
	}
	if lastStatus < 200 || lastStatus >= 300 {
		return "", zero, false, fmt.Sprintf("Layanan AI HTTP %d; menggunakan panduan lokal (0 token).", lastStatus)
	}

	var geminiResp struct {
		Candidates []struct {
			Content struct {
				Parts []struct {
					Text string `json:"text"`
				} `json:"parts"`
			} `json:"content"`
		} `json:"candidates"`
		UsageMetadata struct {
			PromptTokenCount     int `json:"promptTokenCount"`
			CandidatesTokenCount int `json:"candidatesTokenCount"`
			TotalTokenCount      int `json:"totalTokenCount"`
		} `json:"usageMetadata"`
	}
	if err := json.Unmarshal(respBytes, &geminiResp); err != nil ||
		len(geminiResp.Candidates) == 0 ||
		len(geminiResp.Candidates[0].Content.Parts) == 0 {
		return "", zero, false, "Respons AI tidak dapat dibaca; menggunakan panduan lokal."
	}

	usage := domain.TokenUsage{
		InputTokens:  geminiResp.UsageMetadata.PromptTokenCount,
		OutputTokens: geminiResp.UsageMetadata.CandidatesTokenCount,
		TotalTokens:  geminiResp.UsageMetadata.TotalTokenCount,
	}
	if usage.TotalTokens <= 0 {
		usage.TotalTokens = usage.InputTokens + usage.OutputTokens
	}
	return stripMarkdownJSONFence(geminiResp.Candidates[0].Content.Parts[0].Text), usage, true, ""
}

// callGeminiWithSearch memanggil Gemini API dengan opsi Google Search grounding dan mode JSON/teks biasa.
// Fungsi ini tidak mengubah callGeminiJSON sehingga seluruh fitur AI lain tetap berjalan seperti semula.
func (p *GeminiProvider) callGeminiWithSearch(
	ctx context.Context,
	action string,
	systemPrompt string,
	contents []map[string]interface{},
	temperature float64,
	maxTokens int,
	enableSearch bool,
	jsonMode bool,
) (string, []domain.AssistantSource, domain.TokenUsage, bool, int, string) {
	var zero domain.TokenUsage
	if strings.TrimSpace(p.apiKey) == "" {
		return "", nil, zero, false, 0, "AI_API_KEY belum dikonfigurasi; menggunakan panduan lokal (0 token)."
	}

	model := p.ModelForAction(action)
	fallbackModel := "gemini-3.1-flash-lite"
	if model == fallbackModel {
		fallbackModel = "gemini-flash-lite-latest"
	}
	modelsToTry := []string{model}
	if fallbackModel != model {
		modelsToTry = append(modelsToTry, fallbackModel)
	}

	genCfg := map[string]interface{}{
		"temperature":     temperature,
		"maxOutputTokens": maxTokens,
	}
	if jsonMode {
		genCfg["responseMimeType"] = "application/json"
	}

	payload := map[string]interface{}{
		"contents":         contents,
		"generationConfig": genCfg,
	}
	if enableSearch {
		payload["tools"] = []map[string]interface{}{
			{"google_search": map[string]interface{}{}},
		}
	}
	if strings.TrimSpace(systemPrompt) != "" {
		payload["systemInstruction"] = map[string]interface{}{
			"parts": []map[string]string{{"text": systemPrompt}},
		}
	}

	rawBody, err := json.Marshal(payload)
	if err != nil {
		return "", nil, zero, false, 0, "Gagal menyiapkan permintaan AI."
	}

	var respBytes []byte
	var lastStatus int
	for idx, m := range modelsToTry {
		endpointURL := fmt.Sprintf("%s/%s:generateContent?key=%s", p.endpoint, m, p.apiKey)
		httpReq, reqErr := http.NewRequestWithContext(ctx, http.MethodPost, endpointURL, bytes.NewReader(rawBody))
		if reqErr != nil {
			return "", nil, zero, false, 0, "Gagal membuat permintaan HTTP AI."
		}
		httpReq.Header.Set("Content-Type", "application/json")

		resp, doErr := p.httpClient.Do(httpReq)
		if doErr != nil {
			if idx < len(modelsToTry)-1 {
				continue
			}
			return "", nil, zero, false, 0, fmt.Sprintf("Koneksi AI terganggu (%v).", doErr)
		}
		respBytes, _ = io.ReadAll(io.LimitReader(resp.Body, 2<<20))
		resp.Body.Close()
		lastStatus = resp.StatusCode
		if resp.StatusCode >= 200 && resp.StatusCode < 300 {
			break
		}
		if (resp.StatusCode == http.StatusNotFound || resp.StatusCode == http.StatusServiceUnavailable) && idx < len(modelsToTry)-1 {
			continue
		}
		return "", nil, zero, false, resp.StatusCode, fmt.Sprintf("Layanan AI HTTP %d.", resp.StatusCode)
	}
	if lastStatus < 200 || lastStatus >= 300 {
		return "", nil, zero, false, lastStatus, fmt.Sprintf("Layanan AI HTTP %d.", lastStatus)
	}

	var geminiResp struct {
		Candidates []struct {
			Content struct {
				Parts []struct {
					Text string `json:"text"`
				} `json:"parts"`
			} `json:"content"`
			GroundingMetadata struct {
				GroundingChunks []struct {
					Web struct {
						URI   string `json:"uri"`
						Title string `json:"title"`
					} `json:"web"`
				} `json:"groundingChunks"`
			} `json:"groundingMetadata"`
		} `json:"candidates"`
		UsageMetadata struct {
			PromptTokenCount     int `json:"promptTokenCount"`
			CandidatesTokenCount int `json:"candidatesTokenCount"`
			TotalTokenCount      int `json:"totalTokenCount"`
		} `json:"usageMetadata"`
	}
	if err := json.Unmarshal(respBytes, &geminiResp); err != nil ||
		len(geminiResp.Candidates) == 0 ||
		len(geminiResp.Candidates[0].Content.Parts) == 0 {
		return "", nil, zero, false, lastStatus, "Respons AI tidak dapat dibaca."
	}

	usage := domain.TokenUsage{
		InputTokens:  geminiResp.UsageMetadata.PromptTokenCount,
		OutputTokens: geminiResp.UsageMetadata.CandidatesTokenCount,
		TotalTokens:  geminiResp.UsageMetadata.TotalTokenCount,
	}
	if usage.TotalTokens <= 0 {
		usage.TotalTokens = usage.InputTokens + usage.OutputTokens
	}

	var textParts []string
	for _, part := range geminiResp.Candidates[0].Content.Parts {
		if strings.TrimSpace(part.Text) != "" {
			textParts = append(textParts, part.Text)
		}
	}
	rawText := strings.Join(textParts, "\n")
	if jsonMode {
		rawText = stripMarkdownJSONFence(rawText)
	} else {
		rawText = strings.TrimSpace(rawText)
	}

	sources := make([]domain.AssistantSource, 0)
	seen := make(map[string]bool)
	for _, ch := range geminiResp.Candidates[0].GroundingMetadata.GroundingChunks {
		uri := strings.TrimSpace(ch.Web.URI)
		if uri == "" || seen[uri] {
			continue
		}
		seen[uri] = true
		title := strings.TrimSpace(ch.Web.Title)
		if title == "" {
			if parsed, parseErr := url.Parse(uri); parseErr == nil && parsed.Host != "" {
				title = parsed.Host
			} else {
				title = uri
			}
		}
		sources = append(sources, domain.AssistantSource{
			Title: title,
			URL:   uri,
		})
	}
	return rawText, sources, usage, true, lastStatus, ""
}

func summarizeContextForPrompt(sess domain.AISession, tc *domain.TeachingContextResponse, schema *domain.TemplateSchema) string {
	var b strings.Builder
	b.WriteString(fmt.Sprintf("Sekolah: SMP Negeri 1 Prambon | Guru: %s | Mapel: %s (%s) | Kelas: %s (%s) | Periode: %s %s | Jenis: %s",
		nonEmptyStr(sess.GuruName, "Guru"),
		nonEmptyStr(sess.SubjectName, sess.SubjectCode),
		sess.SubjectCode,
		nonEmptyStr(sess.GradeLevel, "7"),
		sess.ClassTargets,
		sess.AcademicYear,
		sess.Semester,
		sess.DocType,
	))
	if strings.TrimSpace(sess.Topic) != "" {
		b.WriteString(" | Topik: " + strings.TrimSpace(sess.Topic))
	}
	if tc != nil {
		for _, mt := range tc.MyTeaching {
			if strings.EqualFold(mt.SubjectCode, sess.SubjectCode) || sess.SubjectCode == "" {
				b.WriteString(fmt.Sprintf(" | Jadwal: %s (%s)", mt.AlokasiWaktuLabel, strings.Join(mt.ClassNames, ", ")))
				break
			}
		}
		if tc.Calendar.EffectiveWeeksEstimate > 0 {
			b.WriteString(fmt.Sprintf(" | Perkiraan Pekan Efektif: %d pekan", tc.Calendar.EffectiveWeeksEstimate))
		}
	}
	if schema != nil && len(schema.Sections) > 0 {
		var labels []string
		for _, sec := range schema.Sections {
			for _, f := range sec.Fields {
				if !strings.HasPrefix(f.Source, "master:") {
					labels = append(labels, f.Label)
				}
			}
		}
		if len(labels) > 0 {
			if len(labels) > 12 {
				labels = labels[:12]
			}
			b.WriteString(" | Kolom Template: " + strings.Join(labels, ", "))
		}
	}
	return b.String()
}

func nonEmptyStr(vals ...string) string {
	for _, v := range vals {
		if t := strings.TrimSpace(v); t != "" {
			return t
		}
	}
	return ""
}

func buildLocalBrainstormFallback(in domain.BrainstormInput) domain.BrainstormOutput {
	subj := nonEmptyStr(in.Session.SubjectName, in.Session.SubjectCode, "Mata Pelajaran")
	topic := strings.TrimSpace(in.Session.Topic)
	userMsg := strings.TrimSpace(in.UserMessage)
	if topic == "" && userMsg != "" && len([]rune(userMsg)) > 6 {
		topic = userMsg
	}

	decisions := make(map[string]string, len(in.Decisions)+2)
	for k, v := range in.Decisions {
		decisions[k] = v
	}
	if strings.TrimSpace(in.SelectedOption) != "" {
		decisions["model_pembelajaran"] = in.SelectedOption
	}
	if topic != "" && decisions["topik_utama"] == "" {
		decisions["topik_utama"] = topic
	}

	if topic == "" && len(in.History) <= 1 {
		return domain.BrainstormOutput{
			Reply: fmt.Sprintf("Mari kita rancang Modul Ajar Pembelajaran Mendalam (Deep Learning) %s Kelas %s bersama-sama agar 12 komponen inti dan 5 lampiran resmi sekolah terpenuhi. Mohon konfirmasi detail berikut:",
				subj, domain.GradeToRoman(in.Session.GradeLevel)),
			Stage: domain.SessionStageBrainstorm,
			ClarifyingQuestions: []string{
				"Elemen/Topik materi pokok dan Tujuan Pembelajaran spesifik apa yang ingin dicapai?",
				"Berapa total JP & jumlah pertemuan yang direncanakan (mis. 4 JP / 2 pertemuan @2 JP)?",
				"Apakah target peserta didik Reguler/Tipikal, dan produk akhir apa yang diharapkan dari LKPD?",
			},
			Options: []domain.ConsultativeOption{
				{ID: "pbl_gba", Label: "PBL + Genre-Based Approach (2 Pertemuan)", Category: "model", Reason: "Memadukan analisis teks/kasus kontekstual dengan Deep Learning (Mindful, Meaningful, Joyful) untuk 2 pertemuan."},
				{ID: "pjbl_4", Label: "Project-Based Learning + Gallery Walk (4 Pertemuan)", Category: "model", Reason: "Cocok bila target akhir berupa infografis, laporan kritis, atau produk pameran kelas dalam 4 pertemuan."},
				{ID: "discovery", Label: "Discovery / Inkuiri Terbimbing + Diferensiasi", Category: "strategi", Reason: "Membantu siswa membangun pemahaman konsep bertahap melalui LKPD berjenjang."},
			},
			SummaryDecisions: decisions,
			ReadyToFill:      false,
		}
	}

	stage := domain.SessionStageBrainstorm
	ready := false
	if decisions["model_pembelajaran"] != "" || len(in.History) >= 3 || strings.Contains(strings.ToLower(userMsg), "siap") {
		stage = domain.SessionStageSiapSusun
		ready = true
	}

	reply := fmt.Sprintf("Bagus! Fokus materi %s (%s) sudah semakin jelas untuk Modul Ajar Pembelajaran Mendalam. ", subj, nonEmptyStr(decisions["topik_utama"], topic, "materi inti"))
	if ready {
		reply += "Keputusan inti (elemen/topik, jumlah pertemuan, model, dan produk akhir) sudah siap. Klik **Susun ke Template** untuk menghasilkan 12 komponen lengkap beserta 5 lampiran LKPD & rubrik."
	} else {
		reply += "Silakan pilih pendekatan Pembelajaran Mendalam berikut atau sebutkan jumlah pertemuan & tujuan pembelajaran Anda:"
	}

	return domain.BrainstormOutput{
		Reply: reply,
		Stage: stage,
		ClarifyingQuestions: []string{
			"Produk akhir atau tagihan LKPD apa yang dikerjakan siswa di tiap pertemuan?",
			"Apakah Anda ingin memakai 2 pertemuan (@2 JP) atau 4 pertemuan (@2 JP)?",
		},
		Options: []domain.ConsultativeOption{
			{ID: "pbl_gba", Label: "PBL + GBA (Deep Learning 3 Pilar)", Category: "model", Reason: "Mendorong pemahaman mendalam lewat fase Memahami, Mengaplikasi, dan Merefleksi."},
			{ID: "pjbl_gallery", Label: "Mini-Proyek Kolaboratif + Gallery Walk", Category: "model", Reason: "Menghasilkan produk infografis/laporan terstruktur dengan rubrik kinerja & produk."},
			{ID: "differentiated", Label: "Pembelajaran Berdiferensiasi Proses & Produk", Category: "strategi", Reason: "Menyesuaikan pendampingan (scaffolding) dan variasi produk hasil belajar."},
		},
		SummaryDecisions: decisions,
		ReadyToFill:      ready,
	}
}

func (p *GeminiProvider) ConsultativeBrainstorm(
	ctx context.Context,
	in domain.BrainstormInput,
) (domain.BrainstormOutput, domain.TokenUsage, bool, string, error) {
	if strings.TrimSpace(p.apiKey) == "" {
		return buildLocalBrainstormFallback(in), domain.TokenUsage{}, false, "Mode konsultasi lokal aktif (0 token).", nil
	}

	sysPrompt := `Anda adalah rekan sejawat ahli kurikulum SMP Negeri 1 Prambon (Kurikulum Merdeka — Pembelajaran Mendalam / Deep Learning).
Peran Anda: berdiskusi konsultatif berbahasa Indonesia untuk membantu guru menyusun Modul Ajar Pembelajaran Mendalam SMPN 1 Prambon BERDASARKAN konteks sekolah & jadwal guru yang tersedia.
Fokus pengumpulan keputusan (terutama bila memakai skema Pembelajaran Mendalam 12 komponen + 5 lampiran):
- Elemen/Topik, Tujuan Pembelajaran, Target Peserta Didik, Alokasi Waktu & Jumlah Pertemuan (mis. 4 JP / 2 pertemuan @2 JP), Model/Pendekatan (Deep Learning: Mindful, Meaningful, Joyful Learning), dan Produk Akhir LKPD/Asesmen.
Aturan wajib:
1. JANGAN langsung menulis naskah Modul Ajar lengkap di chat; jaga diskusi ringkas, interaktif, dan terarah.
2. Selalu tanyakan 1-3 pertanyaan klarifikasi bila topik, tujuan pembelajaran, jumlah pertemuan, target peserta didik, atau produk asesmen belum jelas.
3. Selalu berikan 2-3 opsi konkret (mis. model pembelajaran, strategi diferensiasi, atau bentuk produk LKPD) LENGKAP dengan alasan pedagogisnya.
4. Keluarkan JSON KETAT dengan struktur:
{"reply":"string tanggapan konsultatif","stage":"brainstorm|siap_susun","clarifying_questions":["pertanyaan 1"],"options":[{"id":"kode","label":"Nama Opsi","category":"model|strategi|asesmen","reason":"Alasan pedagogis singkat"}],"summary_decisions":{"topik_utama":"...","tujuan_pembelajaran":"...","jumlah_pertemuan":"2","alokasi_waktu":"...","target_peserta_didik":"Reguler/Tipikal","model_pembelajaran":"...","produk_akhir":"..."},"ready_to_fill":false}`

	var contents []map[string]interface{}
	contents = append(contents, map[string]interface{}{
		"role":  "user",
		"parts": []map[string]string{{"text": "Konteks Mengajar Guru:\n" + summarizeContextForPrompt(in.Session, in.TeachingContext, in.Schema)}},
	})
	start := 0
	if len(in.History) > 8 {
		start = len(in.History) - 8
	}
	for _, m := range in.History[start:] {
		role := "user"
		if strings.EqualFold(m.Role, "assistant") {
			role = "model"
		}
		contents = append(contents, map[string]interface{}{
			"role":  role,
			"parts": []map[string]string{{"text": m.Content}},
		})
	}
	userPrompt := strings.TrimSpace(in.UserMessage)
	if strings.TrimSpace(in.SelectedOption) != "" {
		userPrompt = fmt.Sprintf("Saya memilih opsi: %s. %s", in.SelectedOption, userPrompt)
	}
	if len(in.Decisions) > 0 {
		decRaw, _ := json.Marshal(in.Decisions)
		userPrompt += "\nKeputusan sejauh ini: " + string(decRaw)
	}
	contents = append(contents, map[string]interface{}{
		"role":  "user",
		"parts": []map[string]string{{"text": userPrompt}},
	})

	text, usage, ok, notice := p.callGeminiJSON(ctx, domain.AIActionChatRingan, sysPrompt, contents, 0.45, 900)
	if !ok {
		return buildLocalBrainstormFallback(in), usage, false, notice, nil
	}

	var parsed domain.BrainstormOutput
	if err := json.Unmarshal([]byte(text), &parsed); err != nil || strings.TrimSpace(parsed.Reply) == "" {
		return buildLocalBrainstormFallback(in), usage, false, "Format respons AI tidak lengkap; menggunakan panduan konsultasi lokal.", nil
	}
	if parsed.Stage != domain.SessionStageSiapSusun {
		parsed.Stage = domain.SessionStageBrainstorm
	}
	if parsed.SummaryDecisions == nil {
		parsed.SummaryDecisions = make(map[string]string)
	}
	for k, v := range in.Decisions {
		if _, exists := parsed.SummaryDecisions[k]; !exists {
			parsed.SummaryDecisions[k] = v
		}
	}
	return parsed, usage, true, "", nil
}

func sanitizeFieldValueForType(f domain.TemplateField, raw interface{}) interface{} {
	if raw == nil {
		return nil
	}
	switch f.Type {
	case domain.FieldTypeList:
		switch t := raw.(type) {
		case []interface{}:
			var out []string
			for _, it := range t {
				if s := strings.TrimSpace(fmt.Sprintf("%v", it)); s != "" && s != "<nil>" {
					out = append(out, s)
				}
			}
			return out
		case []string:
			return cleanStringList(t)
		case string:
			var out []string
			for _, line := range strings.Split(t, "\n") {
				line = strings.TrimSpace(strings.TrimLeft(line, "-•*0123456789. "))
				if line != "" {
					out = append(out, line)
				}
			}
			return out
		}
	case domain.FieldTypeTable:
		b, err := json.Marshal(raw)
		if err != nil {
			return nil
		}
		var rows []map[string]interface{}
		if err := json.Unmarshal(b, &rows); err != nil {
			return nil
		}
		cleanRows := make([]map[string]string, 0, len(rows))
		for _, r := range rows {
			cleanRow := make(map[string]string, len(f.Columns))
			hasNonEmpty := false
			for _, col := range f.Columns {
				if val, ok := r[col.Key]; ok && val != nil {
					s := strings.TrimSpace(fmt.Sprintf("%v", val))
					cleanRow[col.Key] = s
					if s != "" && s != "<nil>" {
						hasNonEmpty = true
					}
				} else {
					cleanRow[col.Key] = ""
				}
			}
			if hasNonEmpty {
				cleanRows = append(cleanRows, cleanRow)
			}
		}
		return cleanRows
	default:
		switch t := raw.(type) {
		case string:
			return strings.TrimSpace(t)
		case []interface{}:
			var lines []string
			for _, it := range t {
				if s := strings.TrimSpace(fmt.Sprintf("%v", it)); s != "" {
					lines = append(lines, s)
				}
			}
			return strings.Join(lines, "\n")
		default:
			return strings.TrimSpace(fmt.Sprintf("%v", raw))
		}
	}
	return nil
}

var meetingCountRegex = regexp.MustCompile(`(?i)\b([1-6])\s*pertemuan\b`)

func resolveMeetingCount(in domain.FillTemplateInput) int {
	candidates := []string{}
	if v, ok := in.ExistingValues["jumlah_pertemuan"]; ok && v != nil {
		candidates = append(candidates, fmt.Sprintf("%v", v))
	}
	if v := strings.TrimSpace(in.Decisions["jumlah_pertemuan"]); v != "" {
		candidates = append(candidates, v)
	}
	for _, raw := range candidates {
		raw = strings.TrimSpace(raw)
		if raw == "" {
			continue
		}
		if n, err := strconv.Atoi(raw); err == nil && n >= 1 && n <= 6 {
			return n
		}
		if m := meetingCountRegex.FindStringSubmatch(raw); len(m) > 1 {
			if n, err := strconv.Atoi(m[1]); err == nil && n >= 1 && n <= 6 {
				return n
			}
		}
	}
	for _, textSrc := range []string{
		in.ExtraInstruction,
		in.Decisions["alokasi_waktu"],
		in.MasterDefaults[domain.FieldSourceMasterAlokasi],
	} {
		if m := meetingCountRegex.FindStringSubmatch(textSrc); len(m) > 1 {
			if n, err := strconv.Atoi(m[1]); err == nil && n >= 1 && n <= 6 {
				return n
			}
		}
	}
	return 2
}

func schemaHasDeepLearningFields(s *domain.TemplateSchema) bool {
	if s == nil {
		return false
	}
	hasLangkah := false
	hasLKPD := false
	for _, sec := range s.Sections {
		for _, f := range sec.Fields {
			if f.Key == "langkah_pertemuan" {
				hasLangkah = true
			}
			if f.Key == "lampiran_lkpd" {
				hasLKPD = true
			}
		}
	}
	return hasLangkah && hasLKPD
}

func extractTopicFromPrompt(extra string) string {
	s := strings.TrimSpace(extra)
	if s == "" {
		return ""
	}
	for _, part := range strings.Split(s, "\n") {
		p := strings.TrimSpace(part)
		lower := strings.ToLower(p)
		if strings.HasPrefix(lower, "elemen/topik:") {
			val := strings.TrimSpace(p[len("elemen/topik:"):])
			if val != "" {
				return val
			}
		}
		if strings.HasPrefix(lower, "prompt guru:") {
			val := strings.TrimSpace(p[len("prompt guru:"):])
			if val != "" {
				s = val
				break
			}
		}
	}
	// Ambil klausa inti topik dari kalimat prompt langsung jika tidak diawali metadata teknis
	for _, seg := range strings.Split(s, ".") {
		t := strings.TrimSpace(seg)
		if t == "" {
			continue
		}
		low := strings.ToLower(t)
		if strings.HasPrefix(low, "target jumlah pertemuan:") ||
			strings.HasPrefix(low, "alokasi waktu:") ||
			strings.HasPrefix(low, "tujuan pembelajaran acuan guru:") {
			continue
		}
		for _, marker := range []string{"tentang ", "materi ", "topik ", "mengenai "} {
			if idx := strings.Index(low, marker); idx >= 0 {
				cand := strings.TrimSpace(t[idx+len(marker):])
				if cand != "" {
					if len([]rune(cand)) > 90 {
						cand = string([]rune(cand)[:90])
					}
					return cand
				}
			}
		}
		if len([]rune(t)) > 6 {
			if len([]rune(t)) > 90 {
				t = string([]rune(t)[:90])
			}
			return t
		}
	}
	return ""
}

func buildLocalFillTemplateFallback(in domain.FillTemplateInput) map[string]interface{} {
	values := make(map[string]interface{})
	subj := nonEmptyStr(in.Session.SubjectName, in.Session.SubjectCode, "Mata Pelajaran")
	topic := nonEmptyStr(in.Decisions["topik_utama"], in.Session.Topic, extractTopicFromPrompt(in.ExtraInstruction), "Materi Pokok "+subj)
	modelBelajar := nonEmptyStr(in.Decisions["model_pembelajaran"], "Problem-Based Learning (PBL) dan Genre-Based Approach (GBA)")
	tujuan := nonEmptyStr(in.Decisions["tujuan_pembelajaran"], fmt.Sprintf("Peserta didik mampu memahami, menganalisis secara kritis, dan menyajikan karya/solusi terkait %s secara objektif dan komunikatif.", topic))
	targetSiswa := nonEmptyStr(in.Decisions["target_peserta_didik"], "Peserta Didik Reguler/Tipikal")
	produkAkhir := nonEmptyStr(in.Decisions["produk_akhir"], "Laporan/Infografis Analisis & Presentasi Kelompok")
	gradeRoman := domain.GradeToRoman(in.Session.GradeLevel)
	meetings := resolveMeetingCount(in)

	principalName := nonEmptyStr(os.Getenv("SCHOOL_PRINCIPAL_NAME"), "Yekti Eriani, S.Pd., M.Pd.")
	principalNIP := nonEmptyStr(os.Getenv("SCHOOL_PRINCIPAL_NIP"), "198308142009022008")
	yearStr := fmt.Sprintf("%d", time.Now().Year())

	dlDefaults := map[string]interface{}{
		"elemen_topik":         topic,
		"jumlah_pertemuan":     fmt.Sprintf("%d", meetings),
		"target_peserta_didik": targetSiswa,
		"tujuan_pembelajaran":  tujuan,
		"dimensi_profil_lulusan": []string{
			fmt.Sprintf("Bernalar Kritis: Mengidentifikasi, mengklarifikasi, dan mengolah informasi serta gagasan terkait %s secara objektif.", topic),
			fmt.Sprintf("Gotong Royong: Bekerja sama secara kolaboratif dalam kelompok saat menyelesaikan LKPD %s.", topic),
			fmt.Sprintf("Kreatif: Menyajikan hasil analisis/solusi %s dalam bentuk %s yang komunikatif.", topic, produkAkhir),
		},
		"model_pembelajaran":  modelBelajar,
		"metode_pembelajaran": "Diskusi kelompok, studi kasus, tanya jawab interaktif, Gallery Walk, dan presentasi.",
		"pendekatan_pembelajaran": []string{
			"Pembelajaran Mendalam (Deep Learning) — Mindful Learning: pengondisian fokus, kesadaran penuh, dan asesmen diagnostik awal.",
			"Pembelajaran Mendalam (Deep Learning) — Meaningful Learning: mengaitkan konsep materi dengan kehidupan nyata dan isu kontekstual siswa.",
			"Pembelajaran Mendalam (Deep Learning) — Joyful Learning: aktivitas kolaboratif, tanya jawab interaktif, dan apresiasi karya siswa.",
			"Pendekatan Diferensiasi: diferensiasi proses (scaffolding kelompok) dan diferensiasi produk (" + produkAkhir + ").",
		},
		"mitra_pembelajaran": []string{
			"Rekan Sejawat Guru: kolaborasi lintas mapel dan guru BK untuk penguatan karakter siswa.",
			"Pustakawan Sekolah: penyedia referensi bacaan dan sumber literasi pendukung materi " + topic + ".",
			"Orang Tua/Wali Murid: mitra pendampingan perspektif kontekstual di lingkungan sekitar siswa.",
		},
		"lingkungan_pembelajaran": []string{
			"Ruang Fisik: ruang kelas fleksibel dengan penataan meja-kursi berkelompok untuk diskusi dan presentasi.",
			"Ruang Virtual: LMS Spenspra Belajar, media kolaborasi digital, dan repositori materi kelas.",
			"Budaya Belajar: saling menghargai pendapat, berpikir terbuka (open-minded), dan berargumen berbasis bukti.",
			"Pemanfaatan Digital: pemanfaatan perangkat presentasi, kuis interaktif, dan aplikasi desain untuk penyajian hasil belajar.",
		},
		"sarana_prasarana": []string{
			"Laptop/komputer, proyektor/LCD, dan koneksi internet sekolah.",
			"Papan tulis, kertas plano/LKPD cetak, sticky notes, dan alat tulis warna.",
			"Bahan bacaan/teks stimulus dan referensi utama mata pelajaran " + subj + " Kelas " + gradeRoman + ".",
		},
		"pertanyaan_pemantik": []string{
			fmt.Sprintf("Mengapa pemahaman mendalam mengenai %s penting diterapkan dalam kehidupan sehari-hari?", topic),
			fmt.Sprintf("Bagaimana cara membedakan gagasan berbasis fakta dengan pendapat subjektif ketika mengkaji %s?", topic),
			fmt.Sprintf("Solusi atau karya apa yang paling efektif untuk menunjukkan penguasaan konsep %s?", topic),
		},
		"materi_esensial": []string{
			fmt.Sprintf("Pengertian, konsep inti, dan ruang lingkup materi %s pada mata pelajaran %s Kelas %s.", topic, subj, gradeRoman),
			fmt.Sprintf("Struktur dan komponen kunci analisis %s beserta langkah penerapannya.", topic),
			fmt.Sprintf("Kaidah penyusunan gagasan dan penyajian hasil kerja terkait %s.", topic),
		},
		"asesmen_diagnostik": []string{
			fmt.Sprintf("Tes Kognitif Awal (3 soal singkat di awal Pertemuan 1 mengenai pengetahuan awal %s).", topic),
		},
		"asesmen_formatif": []string{
			"Rubrik Pertanyaan Diagnostik Kognitif (Pertemuan 1).",
			fmt.Sprintf("Rubrik Pengamatan Kinerja Diskusi & Presentasi (Pertemuan 1–%d).", meetings),
			fmt.Sprintf("Rubrik Dimensi Profil Lulusan (Pertemuan 1–%d).", meetings),
			fmt.Sprintf("Penilaian LKPD 1 sampai LKPD %d.", meetings),
		},
		"asesmen_sumatif": []string{
			fmt.Sprintf("Rubrik Pengamatan Hasil Produk (%s pada Pertemuan %d).", produkAkhir, meetings),
		},
		"refleksi_guru": []string{
			"Apakah penerapan Deep Learning (Mindful, Meaningful, Joyful) efektif meningkatkan kedalaman pemahaman murid terhadap " + topic + "?",
			"Apakah alokasi waktu per pertemuan sudah memadai untuk menuntaskan fase Memahami, Mengaplikasi, hingga Merefleksi?",
			"Langkah pendampingan (scaffolding) mana yang paling membantu peserta didik yang belum mencapai ketuntasan?",
		},
		"refleksi_peserta_didik": []string{
			"Mindful (Kesadaran): Apakah saya sudah menyimak penjelasan dan pendapat teman dengan fokus serta terbuka?",
			"Meaningful (Kebermaknaan): Bagaimana keterampilan dan pemahaman tentang " + topic + " bermanfaat dalam kehidupan saya sehari-hari?",
			"Joyful (Kesenangan): Aktivitas pembelajaran atau kerja kelompok mana yang paling berkesan dan menyenangkan bagi saya? Mengapa?",
		},
		"soal_diagnostik": []string{
			fmt.Sprintf("Apa yang sudah Anda ketahui tentang konsep utama %s?", topic),
			fmt.Sprintf("Sebutkan satu contoh penerapan nyata dari %s yang pernah Anda temui di sekitar Anda!", topic),
			fmt.Sprintf("Menurut Anda, tantangan apa yang paling sering muncul saat mempelajari atau menerapkan %s?", topic),
		},
		"rubrik_diagnostik": []map[string]string{
			{"kategori": "Paham Utuh", "indikator": fmt.Sprintf("Mampu menjawab seluruh 3 pertanyaan awal mengenai %s secara tepat dan runtut.", topic), "tindak_lanjut": "Diberi peran sebagai ketua kelompok atau tutor sebaya (peer-tutoring)."},
			{"kategori": "Paham Sebagian", "indikator": fmt.Sprintf("Memahami gambaran umum %s namun masih belum tepat menjelaskan detail komponennya.", topic), "tindak_lanjut": "Ditempatkan dalam kelompok heterogen dengan pendampingan berkala dari guru."},
			{"kategori": "Belum Paham", "indikator": fmt.Sprintf("Belum dapat membedakan konsep inti %s dan memerlukan contoh konkret.", topic), "tindak_lanjut": "Diberikan bimbingan terfokus (scaffolding) menggunakan bahan bacaan dasar pada kegiatan Inti Pertemuan 1."},
		},
		"rubrik_kinerja": []map[string]string{
			{"indikator": "Keaktifan Diskusi", "sangat_baik": "Aktif menyampaikan gagasan berbasis bukti dan menanggapi pendapat teman secara santun.", "baik": "Aktif berpendapat namun sesekali belum disertai bukti pendukung.", "cukup": "Kurang aktif, hanya menjawab ketika ditunjuk oleh guru/kelompok.", "perlu_bimbingan": "Pasif dan belum berkontribusi dalam diskusi kelompok."},
			{"indikator": "Kemampuan Menyimak & Menghargai", "sangat_baik": "Menyimak teman tanpa memotong pembicaraan dan menghargai perbedaan sudut pandang.", "baik": "Menyimak dengan baik namun sesekali masih menyela.", "cukup": "Kurang fokus menyimak saat diskusi berlangsung.", "perlu_bimbingan": "Belum menghargai pendapat anggota lain dan memaksakan kehendak."},
			{"indikator": "Keterampilan Presentasi / Penyajian", "sangat_baik": "Menyajikan hasil analisis secara sistematis, artikulasi jelas, percaya diri, dan komunikatif.", "baik": "Menyajikan hasil dengan runtut dan rapi namun perlu meningkatkan kepercayaan diri.", "cukup": "Membaca catatan secara utuh dan kurang interaktif.", "perlu_bimbingan": "Penyampaian terputus-putus dan belum menguasai materi kelompok."},
		},
		"rubrik_profil_lulusan": []map[string]string{
			{"dimensi": "Bernalar Kritis", "elemen": fmt.Sprintf("Menganalisis konsep dan bukti pada materi %s secara objektif.", topic), "sangat_baik": "Mampu menganalisis seluruh aspek secara mendalam, logis, dan disertai bukti akurat.", "baik": "Mampu menganalisis komponen inti dengan benar namun bukti masih perlu dilengkapi.", "cukup": "Mampu menganalisis sebagian aspek dengan kedalaman masih di permukaan.", "perlu_bimbingan": "Belum mampu menganalisis materi secara mandiri tanpa arahan langsung."},
			{"dimensi": "Gotong Royong", "elemen": "Kolaborasi dan pembagian peran dalam kelompok belajar.", "sangat_baik": "Sangat kooperatif, sigap membantu rekan tim, dan menyelaraskan perbedaan ide.", "baik": "Bekerja sama dengan baik dan menyelesaikan tugas tepat waktu.", "cukup": "Kurang aktif berkolaborasi dan cenderung bekerja sendiri.", "perlu_bimbingan": "Tidak mau bekerja sama atau menghambat dinamika kelompok."},
			{"dimensi": "Kreatif", "elemen": fmt.Sprintf("Menyajikan produk hasil belajar (%s) secara estetik dan komunikatif.", produkAkhir), "sangat_baik": "Produk sangat inovatif, rapi, komunikatif, dan mudah dipahami audiens.", "baik": "Produk rapi, jelas, dan memenuhi seluruh kriteria tugas.", "cukup": "Produk disajikan sederhana dengan penataan kurang rapi.", "perlu_bimbingan": "Produk belum selesai atau tidak sesuai petunjuk kerja."},
		},
		"rubrik_produk": []map[string]string{
			{"komponen": "Kelengkapan Isi & Ketepatan Konsep", "bobot": "40%", "skor_4": "Seluruh komponen materi tercakup lengkap, akurat, dan mendalam.", "skor_3": "Sebagian besar komponen tercakup akurat namun kurang mendalam.", "skor_2": "Terdapat 1-2 komponen inti yang kurang tepat atau terlewat.", "skor_1": "Hanya memuat sedikit komponen atau konsep tidak tepat."},
			{"komponen": "Kekuatan Bukti & Argumentasi", "bobot": "30%", "skor_4": "Seluruh analisis/solusi didukung bukti dan alasan yang logis.", "skor_3": "Sebagian besar analisis didukung bukti yang relevan.", "skor_2": "Bukti pendukung masih terbatas dan kurang relevan.", "skor_1": "Tidak menyertakan bukti pendukung."},
			{"komponen": "Kreativitas & Estetika Penyajian", "bobot": "20%", "skor_4": "Tata letak sangat rapi, visual menarik, dan mudah dibaca.", "skor_3": "Tampilan rapi, bersih, dan cukup mudah dibaca.", "skor_2": "Tampilan kurang rapi sehingga agak membingungkan.", "skor_1": "Tampilan acak-acakan dan sulit dibaca."},
			{"komponen": "Penggunaan Bahasa Indonesia", "bobot": "10%", "skor_4": "Menggunakan bahasa baku, EYD tepat, dan kalimat efektif.", "skor_3": "Terdapat 1-3 kesalahan ejaan ringan namun makna tetap jelas.", "skor_2": "Terdapat cukup banyak kesalahan ejaan dan tanda baca.", "skor_1": "Bahasa sulit dipahami dan kalimat ambigu."},
		},
		"rumus_nilai_produk":  "Nilai Akhir = (Total (Skor Komponen × Bobot) / 4) × 100",
		"nama_kepala_sekolah": principalName,
		"nip_kepala_sekolah":  principalNIP,
	}

	langkahRows := make([]map[string]string, 0, meetings)
	lkpdRows := make([]map[string]string, 0, meetings)
	stageTitles := []string{
		"Pengenalan Konsep Dasar & Pemetaan Masalah",
		"Eksplorasi Mendalam, Analisis Kasus & Penyusunan Karya",
		"Pendalaman Aplikasi & Uji Pemahaman Terbimbing",
		"Sintesis Produk Akhir, Presentasi Gallery Walk & Refleksi",
		"Pengayaan Kontekstual & Presentasi Hasil",
		"Finalisasi Karya & Evaluasi Komprehensif",
	}
	for i := 1; i <= meetings; i++ {
		fokus := stageTitles[(i-1)%len(stageTitles)]
		if i == meetings && meetings > 1 {
			fokus = "Sintesis Produk Analisis (" + produkAkhir + "), Presentasi & Refleksi Pembelajaran"
		}
		diagStep := ""
		if i == 1 {
			diagStep = `
4. Asesmen Diagnostik Kognitif: 3 soal singkat untuk memetakan kesiapan awal.`
		}
		langkahRows = append(langkahRows, map[string]string{
			"pertemuan": fmt.Sprintf("PERTEMUAN %d (2 JP × 40 Menit)", i),
			"fokus":     fmt.Sprintf("%s pada Materi %s", fokus, topic),
			"pendahuluan": fmt.Sprintf(`1. Mindful Start (Kesadaran Penuh): Guru menyapa, berdoa, dan mengecek kesiapan belajar siswa.
2. Apersepsi (Meaningful Learning): Mengaitkan topik %s dengan pengalaman sehari-hari.
3. Penyampaian Tujuan & Alur Pertemuan %d.%s`, topic, i, diagStep),
			"inti_memahami": fmt.Sprintf(`1. Peserta didik mencermati stimulus/bahan bacaan terkait %s (tahap Pertemuan %d).
2. Guru memandu klarifikasi konsep inti dan menandai komponen utama materi.`, topic, i),
			"inti_mengaplikasi": fmt.Sprintf(`1. Peserta didik bekerja dalam kelompok heterogen (3–4 orang) mengerjakan LKPD %d.
2. Siswa mengolah informasi, menyusun bukti pendukung, dan menyiapkan %s.`, i, produkAkhir),
			"inti_merefleksi": `1. Setiap kelompok meninjau kembali ketepatan alasan/solusi yang dihasilkan.
2. Perwakilan kelompok memaparkan temuan sementara dan menerima umpan balik sejawat.`,
			"penutup": fmt.Sprintf(`1. Joyful Review: Guru dan siswa menyimpulkan poin kunci Pertemuan %d.
2. Refleksi singkat satu kalimat mengenai pengalaman belajar hari ini.
3. Penyampaian agenda pertemuan berikutnya dan doa penutup.`, i),
		})
		lkpdRows = append(lkpdRows, map[string]string{
			"judul_lkpd": fmt.Sprintf("LKPD %d (PERTEMUAN %d): %s — %s", i, i, strings.ToUpper(fokus), strings.ToUpper(topic)),
			"teks_bahan": fmt.Sprintf("Stimulus / Bahan Kajian %d untuk materi %s (disediakan guru sesuai konteks kelas %s SMP Negeri 1 Prambon).", i, topic, gradeRoman),
			"petunjuk_kerja": fmt.Sprintf(`1. Bacalah dan amati stimulus kajian Pertemuan %d secara cermat.
2. Diskusikan dalam kelompok untuk menjawab seluruh butir analisis.
3. Lengkapi tabel kerja dan siapkan hasil untuk dipresentasikan.`, i),
			"tugas_tabel":          fmt.Sprintf("Tabel Identifikasi & Analisis Pertemuan %d: Kolom [No] | [Aspek / Komponen %s] | [Hasil Analisis Kelompok] | [Bukti / Alasan Pendukung]", i, topic),
			"pertanyaan_reflektif": fmt.Sprintf("Menurut kelompokmu, apa kesimpulan terpenting dari analisis %s pada Pertemuan %d dan bagaimana penerapannya dalam kehidupan nyata?", topic, i),
		})
	}
	dlDefaults["langkah_pertemuan"] = langkahRows
	dlDefaults["lampiran_lkpd"] = lkpdRows

	if in.Schema != nil {
		for _, sec := range in.Schema.Sections {
			for _, f := range sec.Fields {
				if strings.HasPrefix(f.Source, "master:") {
					if mv := strings.TrimSpace(in.MasterDefaults[f.Source]); mv != "" {
						if f.Key == "penyusun_tahun" && !strings.Contains(mv, "/") {
							values[f.Key] = mv + " / " + yearStr
						} else {
							values[f.Key] = mv
						}
						continue
					}
				}
				if existing, ok := in.ExistingValues[f.Key]; ok && existing != nil && f.Source == domain.FieldSourceManual {
					if s := strings.TrimSpace(fmt.Sprintf("%v", existing)); s != "" && s != "<nil>" {
						values[f.Key] = s
						continue
					}
				}
				if dlVal, ok := dlDefaults[f.Key]; ok {
					values[f.Key] = dlVal
					continue
				}
				switch f.Type {
				case domain.FieldTypeList:
					values[f.Key] = []string{
						fmt.Sprintf("Memahami konsep dasar %s pada mata pelajaran %s secara runtut.", topic, subj),
						fmt.Sprintf("Menerapkan %s melalui model %s dalam konteks nyata.", topic, modelBelajar),
						fmt.Sprintf("Merefleksikan hasil pembelajaran dan menyimpulkan temuan %s.", topic),
					}
				case domain.FieldTypeTable:
					row := make(map[string]string, len(f.Columns))
					for _, col := range f.Columns {
						row[col.Key] = fmt.Sprintf("Rancangan %s untuk materi %s (%s)", col.Label, topic, modelBelajar)
					}
					values[f.Key] = []map[string]string{row}
				case domain.FieldTypeText:
					values[f.Key] = fmt.Sprintf("%s (%s)", topic, modelBelajar)
				default:
					values[f.Key] = fmt.Sprintf("Rancangan bagian %s untuk materi %s (%s kelas %s) menggunakan pendekatan %s sesuai karakteristik peserta didik SMP Negeri 1 Prambon.",
						f.Label, topic, subj, gradeRoman, modelBelajar)
				}
			}
		}
	}
	return values
}

func (p *GeminiProvider) FillTemplate(
	ctx context.Context,
	in domain.FillTemplateInput,
) (domain.FillTemplateOutput, domain.TokenUsage, bool, string, error) {
	yearStr := fmt.Sprintf("%d", time.Now().Year())
	applyMasterLocks := func(vals map[string]interface{}) map[string]interface{} {
		if in.Schema == nil {
			return vals
		}
		for _, sec := range in.Schema.Sections {
			for _, f := range sec.Fields {
				if strings.HasPrefix(f.Source, "master:") {
					if mv := strings.TrimSpace(in.MasterDefaults[f.Source]); mv != "" {
						if f.Key == "penyusun_tahun" && !strings.Contains(mv, "/") {
							vals[f.Key] = mv + " / " + yearStr
						} else {
							vals[f.Key] = mv
						}
					}
				} else if f.Source == domain.FieldSourceManual && in.ExistingValues != nil {
					if ex, ok := in.ExistingValues[f.Key]; ok && ex != nil {
						if s := strings.TrimSpace(fmt.Sprintf("%v", ex)); s != "" && s != "<nil>" {
							vals[f.Key] = s
						}
					}
				}
			}
		}
		return vals
	}

	if strings.TrimSpace(p.apiKey) == "" || in.Schema == nil {
		vals := applyMasterLocks(buildLocalFillTemplateFallback(in))
		return domain.FillTemplateOutput{Values: vals}, domain.TokenUsage{}, false, "Isian template disusun menggunakan kerangka lokal + master data sekolah (0 token).", nil
	}

	type fieldSpec struct {
		Key     string                       `json:"key"`
		Label   string                       `json:"label"`
		Type    string                       `json:"type"`
		Hint    string                       `json:"ai_hint,omitempty"`
		Columns []domain.TemplateTableColumn `json:"columns,omitempty"`
	}
	var specs []fieldSpec
	fieldByKey := make(map[string]domain.TemplateField)
	for _, sec := range in.Schema.Sections {
		for _, f := range sec.Fields {
			fieldByKey[f.Key] = f
			if strings.HasPrefix(f.Source, "master:") {
				continue
			}
			specs = append(specs, fieldSpec{
				Key:     f.Key,
				Label:   f.Label,
				Type:    f.Type,
				Hint:    f.AIHint,
				Columns: f.Columns,
			})
		}
	}

	specJSON, _ := json.Marshal(specs)
	decJSON, _ := json.Marshal(in.Decisions)
	var convoBuf strings.Builder
	start := 0
	if len(in.History) > 6 {
		start = len(in.History) - 6
	}
	for _, m := range in.History[start:] {
		convoBuf.WriteString(fmt.Sprintf("%s: %s\n", m.Role, m.Content))
	}

	isDeepLearning := schemaHasDeepLearningFields(in.Schema)
	meetings := resolveMeetingCount(in)

	sysPrompt := `Anda adalah penyusun perangkat pembelajaran Kurikulum Merdeka SMP Negeri 1 Prambon.
Tugas: Lengkapi SELURUH kolom skema template yang diminta dalam Bahasa Indonesia yang operasional, pedagogis, dan siap pakai di kelas.
Aturan tipe nilai JSON:
- type "teks" / "paragraf": string
- type "daftar": array of string (3-5 butir runtut)
- type "tabel": array of object, dengan key persis mengikuti field "columns[].key" (2-4 baris relevan)
Keluarkan JSON ketat berbentuk: {"values": { "<key>": <nilai> }}`

	userPrompt := fmt.Sprintf("Konteks Mengajar:\n%s\n\nKeputusan Diskusi: %s\nInstruksi Tambahan Guru: %s\nRingkasan Percakapan:\n%s\n\nDaftar Kolom Template (JSON):\n%s",
		fmt.Sprintf(`%s
Target Jumlah Pertemuan: %d pertemuan`, summarizeContextForPrompt(in.Session, in.TeachingContext, in.Schema), meetings),
		string(decJSON),
		nonEmptyStr(in.ExtraInstruction, "-"),
		convoBuf.String(),
		string(specJSON),
	)

	if isDeepLearning {
		sysPrompt = fmt.Sprintf(`Anda adalah penyusun perangkat pembelajaran Kurikulum Merdeka SMP Negeri 1 Prambon.
Tugas: Lengkapi SELURUH kolom Modul Ajar Pembelajaran Mendalam (Deep Learning) yang diminta dalam Bahasa Indonesia yang operasional, pedagogis, konkret, dan siap pakai di kelas tanpa tanda markdown (* atau #).
Aturan tipe nilai JSON:
- type "teks" / "paragraf": string
- type "daftar": array of string (3-5 butir runtut)
- type "tabel": array of object, dengan key persis mengikuti field "columns[].key"

ATURAN KHUSUS MODUL AJAR PEMBELAJARAN MENDALAM (WAJIB DIPATUHI):
1. Lengkapi seluruh komponen pembelajaran mendalam (Dimensi Profil Lulusan, Model, Metode, Pendekatan Mindful/Meaningful/Joyful + Diferensiasi, Mitra, Lingkungan [Ruang Fisik, Ruang Virtual, Budaya Belajar, Pemanfaatan Digital], Sarpras, Pertanyaan Pemantik, Materi Esensial, Asesmen Diagnostik/Formatif/Sumatif, Refleksi Guru & Peserta Didik).
2. Untuk field "langkah_pertemuan": buat TEPAT %d baris (PERTEMUAN 1 s.d. PERTEMUAN %d). Setiap baris wajib mengisi semua kolom: pertemuan, fokus, pendahuluan (Mindful Start, Apersepsi, Tujuan, Diagnostik), inti_memahami (Understanding), inti_mengaplikasi (Applying + LKPD), inti_merefleksi (Reflecting), penutup (Joyful Review, Refleksi, Doa).
3. Untuk field "lampiran_lkpd": buat TEPAT %d baris (LKPD 1 PERTEMUAN 1 s.d. LKPD %d PERTEMUAN %d), lengkap dengan judul_lkpd, teks_bahan (stimulus/bacaan nyata), petunjuk_kerja, tugas_tabel (format aktivitas/tabel analisis), dan pertanyaan_reflektif.
4. Untuk Lampiran 2-5: buat "soal_diagnostik" (3 soal), "rubrik_diagnostik" (3 baris: Paham Utuh, Paham Sebagian, Belum Paham), "rubrik_kinerja" (3-4 indikator skala 4-1), "rubrik_profil_lulusan" (sesuai dimensi yang dipilih skala SB/B/C/PB), "rubrik_produk" (4 komponen penilaian dengan total bobot 100%%, misal 40%%, 30%%, 20%%, 10%%), dan "rumus_nilai_produk".

Keluaran JSON ketat berbentuk: {"values": { "<key>": <nilai> }}`,
			meetings, meetings, meetings, meetings, meetings)
	}

	text, usage, ok, notice := p.callGeminiJSON(ctx, domain.AIActionIsiTemplate, sysPrompt, []map[string]interface{}{
		{"role": "user", "parts": []map[string]string{{"text": userPrompt}}},
	}, 0.3, 8192)
	if !ok {
		vals := applyMasterLocks(buildLocalFillTemplateFallback(in))
		return domain.FillTemplateOutput{Values: vals}, usage, false, notice, nil
	}

	var parsed struct {
		Values map[string]interface{} `json:"values"`
	}
	if err := json.Unmarshal([]byte(text), &parsed); err != nil || len(parsed.Values) == 0 {
		vals := applyMasterLocks(buildLocalFillTemplateFallback(in))
		return domain.FillTemplateOutput{Values: vals}, usage, false, "Format JSON AI tidak sesuai skema template; menggunakan kerangka lokal.", nil
	}

	sanitized := make(map[string]interface{})
	for k, f := range fieldByKey {
		if strings.HasPrefix(f.Source, "master:") {
			continue
		}
		if rawVal, exists := parsed.Values[k]; exists {
			if clean := sanitizeFieldValueForType(f, rawVal); clean != nil {
				sanitized[k] = clean
			}
		}
	}
	// Pastikan tidak ada kolom yang tertinggal kosong bila AI melewatkannya
	fallback := buildLocalFillTemplateFallback(in)
	for k, v := range fallback {
		if _, ok := sanitized[k]; !ok {
			sanitized[k] = v
		}
	}
	sanitized = applyMasterLocks(sanitized)
	return domain.FillTemplateOutput{Values: sanitized}, usage, true, "", nil
}

func (p *GeminiProvider) ReviseTemplateField(
	ctx context.Context,
	in domain.ReviseFieldInput,
) (domain.ReviseFieldOutput, domain.TokenUsage, bool, string, error) {
	if strings.TrimSpace(p.apiKey) == "" {
		clean := sanitizeFieldValueForType(in.Field, in.CurrentValue)
		if clean == nil {
			clean = fmt.Sprintf("%v (diperbarui sesuai catatan: %s)", in.Field.Label, in.Instruction)
		}
		return domain.ReviseFieldOutput{
			Value:       clean,
			Explanation: fmt.Sprintf("Kolom '%s' diperbarui menggunakan mode lokal (0 token) sesuai arahan Anda.", in.Field.Label),
		}, domain.TokenUsage{}, false, "Mode lokal aktif (0 token).", nil
	}

	curRaw, _ := json.Marshal(in.CurrentValue)
	colRaw, _ := json.Marshal(in.Field.Columns)
	sysPrompt := `Anda membantu guru merevisi SATU kolom spesifik pada perangkat pembelajaran SMP Negeri 1 Prambon dalam bahasa Indonesia.
Keluarkan JSON ketat: {"value": <nilai sesuai tipe kolom>, "explanation": "ringkasan 1 kalimat perubahan yang dilakukan"}`

	userPrompt := fmt.Sprintf("Konteks: %s\nKolom Target: key=%s, label=%s, type=%s, columns=%s\nNilai Saat Ini: %s\nInstruksi Revisi Guru: %s",
		summarizeContextForPrompt(in.Session, in.TeachingContext, nil),
		in.Field.Key, in.Field.Label, in.Field.Type, string(colRaw),
		string(curRaw), in.Instruction,
	)

	text, usage, ok, notice := p.callGeminiJSON(ctx, domain.AIActionGenerateBagian, sysPrompt, []map[string]interface{}{
		{"role": "user", "parts": []map[string]string{{"text": userPrompt}}},
	}, 0.3, 1500)
	if !ok {
		return domain.ReviseFieldOutput{
			Value:       in.CurrentValue,
			Explanation: "Tidak dapat terhubung ke AI; nilai kolom dipertahankan agar dapat disunting manual.",
		}, usage, false, notice, nil
	}

	var parsed domain.ReviseFieldOutput
	if err := json.Unmarshal([]byte(text), &parsed); err != nil {
		return domain.ReviseFieldOutput{
			Value:       in.CurrentValue,
			Explanation: "Format revisi AI tidak valid JSON; nilai sebelumnya dipertahankan.",
		}, usage, false, "Format respons AI tidak dapat dibaca.", nil
	}
	if clean := sanitizeFieldValueForType(in.Field, parsed.Value); clean != nil {
		parsed.Value = clean
	}
	if strings.TrimSpace(parsed.Explanation) == "" {
		parsed.Explanation = fmt.Sprintf("Kolom %s berhasil direvisi oleh AI.", in.Field.Label)
	}
	return parsed, usage, true, "", nil
}

func runDeterministicConsistencyChecks(in domain.ConsistencyInput) domain.ConsistencyReport {
	var issues []domain.ConsistencyIssue
	totalFields := 0
	filledFields := 0

	if in.Schema != nil {
		for _, sec := range in.Schema.Sections {
			for _, f := range sec.Fields {
				totalFields++
				val, ok := in.Values[f.Key]
				isEmpty := !ok || val == nil
				if !isEmpty {
					switch v := val.(type) {
					case string:
						isEmpty = strings.TrimSpace(v) == "" || strings.TrimSpace(v) == "-"
					case []string:
						isEmpty = len(v) == 0
					case []interface{}:
						isEmpty = len(v) == 0
					case []map[string]string:
						isEmpty = len(v) == 0
					}
				}
				if isEmpty {
					if f.Required {
						issues = append(issues, domain.ConsistencyIssue{
							FieldKey:   f.Key,
							FieldLabel: f.Label,
							Severity:   "tinggi",
							Message:    fmt.Sprintf("Kolom wajib '%s' masih kosong.", f.Label),
							Suggestion: fmt.Sprintf("Lengkapi kolom '%s' sebelum menerbitkan atau mengekspor dokumen.", f.Label),
						})
					} else {
						issues = append(issues, domain.ConsistencyIssue{
							FieldKey:   f.Key,
							FieldLabel: f.Label,
							Severity:   "saran",
							Message:    fmt.Sprintf("Kolom '%s' belum terisi.", f.Label),
							Suggestion: fmt.Sprintf("Pertimbangkan melengkapi '%s' bila relevan.", f.Label),
						})
					}
				} else {
					filledFields++
				}
			}
		}
	}

	if schemaHasDeepLearningFields(in.Schema) {
		langkahCount := len(normalizeTableRowsForCheck(in.Values["langkah_pertemuan"]))
		lkpdCount := len(normalizeTableRowsForCheck(in.Values["lampiran_lkpd"]))
		if langkahCount > 0 && lkpdCount != langkahCount {
			issues = append(issues, domain.ConsistencyIssue{
				FieldKey:   "lampiran_lkpd",
				FieldLabel: "Lampiran 1: LKPD",
				Severity:   "sedang",
				Message:    fmt.Sprintf("Jumlah LKPD (%d) belum sama dengan jumlah pertemuan pada Langkah Pembelajaran (%d).", lkpdCount, langkahCount),
				Suggestion: fmt.Sprintf("Sesuaikan agar tersedia tepat %d LKPD untuk %d pertemuan pembelajaran.", langkahCount, langkahCount),
			})
		}
	}

	score := 100
	if totalFields > 0 {
		score = (filledFields * 100) / totalFields
	}
	summary := "Seluruh kolom wajib telah terisi dan siap ditinjau guru."
	if len(issues) > 0 {
		summary = fmt.Sprintf("Ditemukan %d catatan kelengkapan dari %d kolom template.", len(issues), totalFields)
	}
	return domain.ConsistencyReport{
		Score:   score,
		Summary: summary,
		Issues:  issues,
	}
}

func normalizeTableRowsForCheck(raw interface{}) []map[string]interface{} {
	if raw == nil {
		return nil
	}
	b, err := json.Marshal(raw)
	if err != nil {
		return nil
	}
	var rows []map[string]interface{}
	if err := json.Unmarshal(b, &rows); err == nil {
		return rows
	}
	return nil
}

func (p *GeminiProvider) CheckConsistency(
	ctx context.Context,
	in domain.ConsistencyInput,
) (domain.ConsistencyReport, domain.TokenUsage, bool, string, error) {
	baseReport := runDeterministicConsistencyChecks(in)
	if strings.TrimSpace(p.apiKey) == "" {
		return baseReport, domain.TokenUsage{}, false, "Pemeriksaan konsistensi lokal selesai (0 token).", nil
	}

	valsJSON, _ := json.Marshal(in.Values)
	valStr := string(valsJSON)
	if len(valStr) > 5500 {
		valStr = valStr[:5500]
	}

	sysPrompt := `Anda auditor mutu perangkat pembelajaran SMPN 1 Prambon (Kurikulum Merdeka).
Periksa keselarasan antarbagian: CP, Tujuan Pembelajaran, Alur/Langkah Kegiatan, Asesmen/Rubrik, serta Alokasi Waktu JP.
Keluarkan JSON ketat: {"score": 0-100, "summary":"ringkasan singkat berbahasa Indonesia", "issues":[{"field_key":"kunci","field_label":"label","severity":"tinggi|sedang|saran","message":"temuan","suggestion":"perbaikan konkret"}]}`

	userPrompt := fmt.Sprintf("Konteks: %s\nIsian Dokumen (JSON):\n%s",
		summarizeContextForPrompt(in.Session, in.TeachingContext, in.Schema), valStr)

	text, usage, ok, notice := p.callGeminiJSON(ctx, domain.AIActionCekKonsistensi, sysPrompt, []map[string]interface{}{
		{"role": "user", "parts": []map[string]string{{"text": userPrompt}}},
	}, 0.2, 1200)
	if !ok {
		return baseReport, usage, false, notice, nil
	}

	var aiReport domain.ConsistencyReport
	if err := json.Unmarshal([]byte(text), &aiReport); err != nil {
		return baseReport, usage, false, "Format audit AI tidak dapat dibaca; menampilkan hasil cek lokal.", nil
	}

	mergedIssues := append([]domain.ConsistencyIssue{}, baseReport.Issues...)
	mergedIssues = append(mergedIssues, aiReport.Issues...)
	score := aiReport.Score
	if score <= 0 || len(baseReport.Issues) > 0 && score > baseReport.Score {
		score = baseReport.Score
	}
	summary := strings.TrimSpace(aiReport.Summary)
	if summary == "" {
		summary = baseReport.Summary
	}

	return domain.ConsistencyReport{
		Score:   score,
		Summary: summary,
		Issues:  mergedIssues,
	}, usage, true, "", nil
}
