package ai

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"unicode"

	"github.com/rapor/rapor-be/rapor/module/kurikulum_ai/domain"
)

// allowedPatchKeys adalah daftar kunci TeachingDocumentContent yang boleh diisi asisten.
var allowedPatchKeys = map[string]bool{
	"identitas":            true,
	"capaian_pembelajaran": true,
	"tujuan_pembelajaran":  true,
	"alur_tujuan":          true,
	"kegiatan_awal":        true,
	"kegiatan_inti":        true,
	"kegiatan_penutup":     true,
	"asesmen_formatif":     true,
	"asesmen_sumatif":      true,
	"rubrik":               true,
	"rpe_ringkasan":        true,
	"prota_ringkasan":      true,
	"promes_ringkasan":     true,
	"bobot_penilaian":      true,
	"catatan_guru":         true,
}

var allowedIdentityKeys = map[string]bool{
	"fase":          true,
	"alokasi_waktu": true,
	"pertemuan_ke":  true,
	"materi_pokok":  true,
	"profil_p5":     true,
}

func roundTrip(src interface{}, dst interface{}) error {
	raw, err := json.Marshal(src)
	if err != nil {
		return err
	}
	return json.Unmarshal(raw, dst)
}

func cleanStringList(items []string) []string {
	out := make([]string, 0, len(items))
	for _, it := range items {
		if t := strings.TrimSpace(it); t != "" {
			out = append(out, t)
		}
	}
	return out
}

// sanitizeTeachingContentPatch hanya meloloskan kunci & tipe data yang sesuai skema TeachingDocumentContent.
func sanitizeTeachingContentPatch(raw map[string]interface{}) map[string]interface{} {
	out := map[string]interface{}{}
	for key, val := range raw {
		if !allowedPatchKeys[key] || val == nil {
			continue
		}
		switch key {
		case "identitas":
			var m map[string]interface{}
			if err := roundTrip(val, &m); err != nil {
				continue
			}
			ident := map[string]string{}
			for k, v := range m {
				if !allowedIdentityKeys[k] {
					continue
				}
				if s, ok := v.(string); ok && strings.TrimSpace(s) != "" {
					ident[k] = strings.TrimSpace(s)
				}
			}
			if len(ident) > 0 {
				out[key] = ident
			}
		case "tujuan_pembelajaran", "alur_tujuan", "kegiatan_awal", "kegiatan_inti", "kegiatan_penutup":
			var list []string
			if err := roundTrip(val, &list); err != nil {
				continue
			}
			if cleaned := cleanStringList(list); len(cleaned) > 0 {
				out[key] = cleaned
			}
		case "rubrik":
			var rows []domain.RubricRow
			if err := roundTrip(val, &rows); err != nil {
				continue
			}
			valid := make([]domain.RubricRow, 0, len(rows))
			for _, r := range rows {
				if strings.TrimSpace(r.Aspek) != "" {
					valid = append(valid, r)
				}
			}
			if len(valid) > 0 {
				out[key] = valid
			}
		case "bobot_penilaian":
			var items []domain.WeightSchemeItem
			if err := roundTrip(val, &items); err != nil || len(items) == 0 {
				continue
			}
			if err := domain.ValidateWeightScheme(items); err != nil {
				continue
			}
			out[key] = items
		default:
			s, ok := val.(string)
			if !ok {
				continue
			}
			if t := strings.TrimSpace(s); t != "" {
				out[key] = t
			}
		}
	}
	return out
}

func lastUserMessage(msgs []domain.ChatAssistMessage) string {
	for i := len(msgs) - 1; i >= 0; i-- {
		if strings.EqualFold(strings.TrimSpace(msgs[i].Role), "user") {
			return strings.TrimSpace(msgs[i].Content)
		}
	}
	return ""
}

func wordSet(text string) map[string]bool {
	words := strings.FieldsFunc(strings.ToLower(text), func(r rune) bool {
		return !unicode.IsLetter(r) && !unicode.IsDigit(r)
	})
	set := make(map[string]bool, len(words))
	for _, w := range words {
		set[w] = true
	}
	return set
}

func hasAny(set map[string]bool, words ...string) bool {
	for _, w := range words {
		if set[w] {
			return true
		}
	}
	return false
}

// extractTopic mencoba menemukan topik/materi dari kalimat guru.
func extractTopic(text string) string {
	lower := strings.ToLower(text)
	markers := []string{"materi pokok ", "materi pokoknya ", "tentang ", "mengenai ", "topik ", "topiknya ", "materi ", "materinya ", "bab "}
	for _, mk := range markers {
		idx := strings.Index(lower, mk)
		if idx < 0 {
			continue
		}
		rest := text[idx+len(mk):]
		restLower := strings.ToLower(rest)
		cut := len(rest)
		for _, stop := range []string{",", ".", "\n", "?", "!", ";", " untuk ", " kelas ", " dengan ", " dan isikan", " tolong", " lalu ", " kemudian "} {
			if p := strings.Index(restLower, stop); p >= 0 && p < cut {
				cut = p
			}
		}
		topic := strings.TrimSpace(rest[:cut])
		topic = strings.Trim(topic, "\"'`:-")
		if len([]rune(topic)) > 80 {
			topic = string([]rune(topic)[:80])
		}
		if len([]rune(topic)) >= 3 {
			return topic
		}
	}
	return ""
}

func docTypeLabel(docType string) string {
	switch strings.ToUpper(strings.TrimSpace(docType)) {
	case domain.DocTypeModulAjar:
		return "Modul Ajar"
	case "":
		return "RPP"
	default:
		return strings.ToUpper(strings.TrimSpace(docType))
	}
}

var sectionFieldLabels = map[string]string{
	domain.SectionCPTP:         "Capaian & Tujuan Pembelajaran",
	domain.SectionATP:          "Alur Tujuan Pembelajaran",
	domain.SectionKegiatanInti: "Langkah Pembelajaran (Pendahuluan, Inti, Penutup)",
	domain.SectionAsesmen:      "Asesmen Formatif, Sumatif & Rubrik",
	domain.SectionBobotNilai:   "Bobot Penilaian e-Rapor (100%)",
	domain.SectionRPEProta:     "Ringkasan RPE, Prota & Promes",
}

// buildFallbackChatReply adalah asisten obrolan lokal (0 token) ketika AI belum dikonfigurasi/gagal.
func buildFallbackChatReply(req domain.ChatAssistRequest) (string, string, map[string]interface{}) {
	latest := lastUserMessage(req.Messages)
	words := wordSet(latest)

	subj := strings.TrimSpace(req.SubjectName)
	if subj == "" {
		subj = strings.TrimSpace(req.SubjectCode)
	}
	if subj == "" {
		subj = "mata pelajaran ini"
	}
	grade := strings.TrimSpace(req.GradeLevel)
	if grade == "" {
		grade = "7"
	}

	topic := extractTopic(latest)
	topicFromLatest := topic != ""
	if topic == "" {
		for i := len(req.Messages) - 2; i >= 0 && topic == ""; i-- {
			if strings.EqualFold(req.Messages[i].Role, "user") {
				topic = extractTopic(req.Messages[i].Content)
			}
		}
	}
	if topic == "" {
		topic = strings.TrimSpace(req.CurrentContent.Identitas.MateriPokok)
	}

	wantAll := hasAny(words, "semua", "lengkap", "seluruh", "sekaligus", "lengkapi", "full")
	sections := []string{}
	addSection := func(s string) {
		for _, ex := range sections {
			if ex == s {
				return
			}
		}
		sections = append(sections, s)
	}
	if wantAll {
		for _, s := range []string{domain.SectionCPTP, domain.SectionATP, domain.SectionKegiatanInti, domain.SectionAsesmen} {
			addSection(s)
		}
	}
	if hasAny(words, "cp", "tp", "capaian", "tujuan") {
		addSection(domain.SectionCPTP)
	}
	if hasAny(words, "atp", "alur") {
		addSection(domain.SectionATP)
	}
	if hasAny(words, "langkah", "kegiatan", "pendahuluan", "inti", "penutup", "sintaks", "skenario", "metode") {
		addSection(domain.SectionKegiatanInti)
	}
	if hasAny(words, "asesmen", "rubrik", "evaluasi", "formatif", "sumatif") {
		addSection(domain.SectionAsesmen)
	}
	if hasAny(words, "bobot", "persentase", "persen") {
		addSection(domain.SectionBobotNilai)
	}
	if hasAny(words, "rpe", "prota", "promes", "pekan") {
		addSection(domain.SectionRPEProta)
	}
	wantIdentity := hasAny(words, "identitas", "alokasi", "judul") || topicFromLatest

	// Belum ada topik & belum ada bagian spesifik: ajak berdiskusi dulu.
	if len(sections) == 0 && !wantIdentity {
		if topic == "" {
			return fmt.Sprintf(
				"Baik, saya siap membantu menyusun %s %s kelas %s. Supaya isinya pas, boleh ceritakan dulu:\n1. Topik/materi pokok yang akan diajarkan?\n2. Alokasi waktu & jumlah pertemuan?\n3. Bagian mana yang ingin diisi dulu (CP/TP, ATP, langkah pembelajaran, asesmen, atau semuanya)?",
				docTypeLabel(req.DocType), subj, grade,
			), "", map[string]interface{}{}
		}
		return fmt.Sprintf(
			"Topik yang tercatat saat ini adalah \"%s\". Bagian mana yang ingin saya isikan? Misalnya: \"isikan CP dan TP\", \"buatkan langkah pembelajaran\", \"susun asesmen dan rubrik\", atau \"lengkapi semuanya\".",
			topic,
		), "", map[string]interface{}{}
	}

	// Ada permintaan bagian namun topik belum jelas.
	if topic == "" {
		return "Saya bisa mengisikannya, tetapi topik/materi pokoknya belum disebutkan. Materi apa yang akan dibahas? Contoh: \"materi persamaan linear satu variabel\".", "", map[string]interface{}{}
	}

	// Topik baru tanpa bagian spesifik: isi identitas + CP/TP + ATP sebagai pondasi.
	if len(sections) == 0 {
		addSection(domain.SectionCPTP)
		addSection(domain.SectionATP)
	}

	raw := map[string]interface{}{}
	if wantIdentity || strings.TrimSpace(req.CurrentContent.Identitas.MateriPokok) == "" {
		raw["identitas"] = map[string]interface{}{"materi_pokok": topic}
	}
	filled := []string{}
	if _, ok := raw["identitas"]; ok {
		filled = append(filled, "Identitas (materi pokok)")
	}
	for _, sec := range sections {
		data := BuildLocalTemplateSection(domain.GenerateSectionRequest{
			DocType:     req.DocType,
			Section:     sec,
			SubjectCode: req.SubjectCode,
			SubjectName: req.SubjectName,
			GradeLevel:  req.GradeLevel,
			Semester:    req.Semester,
			Topic:       topic,
		})
		for k, v := range data {
			raw[k] = v
		}
		if label, ok := sectionFieldLabels[sec]; ok {
			filled = append(filled, label)
		}
	}
	patch := sanitizeTeachingContentPatch(raw)

	suggestedTitle := ""
	if strings.TrimSpace(req.CurrentTitle) == "" {
		suggestedTitle = fmt.Sprintf("%s %s Kelas %s - %s", docTypeLabel(req.DocType), subj, grade, topic)
	}

	nextHint := "Silakan periksa hasilnya di formulir. Ingin saya sesuaikan bagian tertentu, misalnya membuat langkah pembelajaran lebih berbasis proyek atau menambah rubrik?"
	if len(sections) == 2 && sections[0] == domain.SectionCPTP && sections[1] == domain.SectionATP && !wantAll {
		nextHint = "Langkah berikutnya, mau saya lanjutkan dengan langkah pembelajaran dan asesmen sekalian?"
	}

	reply := fmt.Sprintf(
		"Sudah saya isikan untuk topik \"%s\":\n- %s\n\n%s",
		topic, strings.Join(filled, "\n- "), nextHint,
	)
	return reply, suggestedTitle, patch
}

func buildChatSystemInstruction(req domain.ChatAssistRequest) string {
	ctxJSON, _ := json.Marshal(req.CurrentContent)
	return fmt.Sprintf(`Anda adalah asisten penyusunan perangkat pembelajaran Kurikulum Merdeka untuk guru SMP Negeri 1 Prambon.
Berkomunikasilah dalam Bahasa Indonesia yang ramah, singkat, dan profesional seperti rekan sejawat.

Konteks dokumen saat ini:
- Jenis dokumen: %s
- Mata pelajaran: %s (%s)
- Kelas: %s, Semester: %s
- Judul saat ini: %q
- Isi formulir saat ini (JSON): %s

Aturan:
1. Jika informasi guru belum cukup (misal topik/materi belum jelas), ajukan pertanyaan klarifikasi singkat dan kembalikan "patch" kosong {}.
2. Jika guru meminta mengisi/merevisi bagian tertentu, isi HANYA kunci yang relevan di "patch" sesuai skema berikut:
   identitas{fase,alokasi_waktu,pertemuan_ke,materi_pokok,profil_p5} (string), capaian_pembelajaran (string),
   tujuan_pembelajaran, alur_tujuan, kegiatan_awal, kegiatan_inti, kegiatan_penutup (array string),
   asesmen_formatif, asesmen_sumatif, rpe_ringkasan, prota_ringkasan, promes_ringkasan, catatan_guru (string),
   rubrik (array objek {aspek,baik_sekali,baik,cukup,perlu_bimbingan}),
   bobot_penilaian (array objek {component_code,component_label,weight_pct,source_type}, total weight_pct harus 100; source_type salah satu MANUAL, CBT_UH, CBT_UTS, CBT_UAS, CBT_TKA).
3. Jangan menambah kunci lain di luar skema. Jangan menulis ulang bagian yang tidak diminta.
4. Di "reply", jelaskan singkat apa yang diisi lalu tanyakan apa yang ingin disempurnakan berikutnya.
5. "suggested_title" diisi hanya jika judul masih kosong atau guru meminta judul baru; selain itu string kosong.

Balas HANYA dengan JSON valid: {"reply":"...","suggested_title":"...","patch":{...}}`,
		docTypeLabel(req.DocType), req.SubjectName, req.SubjectCode, req.GradeLevel, req.Semester, req.CurrentTitle, string(ctxJSON))
}

func (p *GeminiProvider) callGemini(ctx context.Context, model string, payload map[string]interface{}) (string, domain.TokenUsage, error) {
	var zero domain.TokenUsage
	url := fmt.Sprintf("%s/%s:generateContent?key=%s", p.endpoint, model, p.apiKey)
	rawBody, err := json.Marshal(payload)
	if err != nil {
		return "", zero, err
	}
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(rawBody))
	if err != nil {
		return "", zero, err
	}
	httpReq.Header.Set("Content-Type", "application/json")
	resp, err := p.httpClient.Do(httpReq)
	if err != nil {
		return "", zero, err
	}
	defer resp.Body.Close()
	respBytes, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return "", zero, fmt.Errorf("layanan AI HTTP %d", resp.StatusCode)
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
	if err := json.Unmarshal(respBytes, &geminiResp); err != nil || len(geminiResp.Candidates) == 0 || len(geminiResp.Candidates[0].Content.Parts) == 0 {
		return "", zero, errors.New("respons AI tidak dapat dibaca")
	}
	usage := domain.TokenUsage{
		InputTokens:  geminiResp.UsageMetadata.PromptTokenCount,
		OutputTokens: geminiResp.UsageMetadata.CandidatesTokenCount,
		TotalTokens:  geminiResp.UsageMetadata.TotalTokenCount,
	}
	if usage.TotalTokens == 0 && (usage.InputTokens+usage.OutputTokens) > 0 {
		usage.TotalTokens = usage.InputTokens + usage.OutputTokens
	}
	return geminiResp.Candidates[0].Content.Parts[0].Text, usage, nil
}

func (p *GeminiProvider) ChatAssist(
	ctx context.Context,
	req domain.ChatAssistRequest,
) (string, string, map[string]interface{}, domain.TokenUsage, bool, string, error) {
	var zero domain.TokenUsage
	if p.apiKey == "" {
		reply, title, patch := buildFallbackChatReply(req)
		return reply, title, patch, zero, false, "AI_API_KEY belum diset; asisten memakai kerangka lokal Kurikulum Merdeka (0 token).", nil
	}

	msgs := req.Messages
	if len(msgs) > 12 {
		msgs = msgs[len(msgs)-12:]
	}
	contents := make([]map[string]interface{}, 0, len(msgs))
	for _, m := range msgs {
		text := strings.TrimSpace(m.Content)
		if text == "" {
			continue
		}
		role := "user"
		if strings.EqualFold(m.Role, "assistant") || strings.EqualFold(m.Role, "model") {
			role = "model"
		}
		if len(contents) == 0 && role == "model" {
			continue // Gemini mewajibkan giliran pertama dari user.
		}
		contents = append(contents, map[string]interface{}{
			"role":  role,
			"parts": []map[string]string{{"text": text}},
		})
	}
	if len(contents) == 0 {
		reply, title, patch := buildFallbackChatReply(req)
		return reply, title, patch, zero, false, "", nil
	}

	payload := map[string]interface{}{
		"systemInstruction": map[string]interface{}{
			"parts": []map[string]string{{"text": buildChatSystemInstruction(req)}},
		},
		"contents": contents,
		"generationConfig": map[string]interface{}{
			"temperature":      0.4,
			"maxOutputTokens":  4096,
			"responseMimeType": "application/json",
		},
	}

	text, usage, err := p.callGemini(ctx, p.ModelForAction(domain.AIActionChatRingan), payload)
	if err != nil {
		reply, title, patch := buildFallbackChatReply(req)
		return reply, title, patch, zero, false, fmt.Sprintf("Koneksi AI gagal (%v); asisten memakai kerangka lokal (0 token).", err), nil
	}

	var parsed struct {
		Reply          string                 `json:"reply"`
		SuggestedTitle string                 `json:"suggested_title"`
		Patch          map[string]interface{} `json:"patch"`
	}
	if err := json.Unmarshal([]byte(stripMarkdownJSONFence(text)), &parsed); err != nil || strings.TrimSpace(parsed.Reply) == "" {
		reply, title, patch := buildFallbackChatReply(req)
		return reply, title, patch, usage, false, "Format jawaban AI tidak sesuai; asisten memakai kerangka lokal.", nil
	}

	return strings.TrimSpace(parsed.Reply), strings.TrimSpace(parsed.SuggestedTitle), sanitizeTeachingContentPatch(parsed.Patch), usage, true, "", nil
}
