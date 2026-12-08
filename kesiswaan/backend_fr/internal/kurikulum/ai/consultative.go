package ai

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"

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
	url := fmt.Sprintf("%s/%s:generateContent?key=%s", p.endpoint, model, p.apiKey)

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

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(rawBody))
	if err != nil {
		return "", zero, false, "Gagal membuat permintaan HTTP AI; menggunakan panduan lokal."
	}
	httpReq.Header.Set("Content-Type", "application/json")

	resp, err := p.httpClient.Do(httpReq)
	if err != nil {
		return "", zero, false, fmt.Sprintf("Koneksi AI terganggu (%v); menggunakan panduan lokal (0 token).", err)
	}
	defer resp.Body.Close()

	respBytes, _ := io.ReadAll(io.LimitReader(resp.Body, 2<<20))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return "", zero, false, fmt.Sprintf("Layanan AI HTTP %d; menggunakan panduan lokal (0 token).", resp.StatusCode)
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
			Reply: fmt.Sprintf("Mari kita rancang perangkat ajar %s Kelas %s bersama-sama. Supaya tepat sasaran, mohon bantu jawab beberapa hal singkat berikut:",
				subj, nonEmptyStr(in.Session.GradeLevel, "7")),
			Stage: domain.SessionStageBrainstorm,
			ClarifyingQuestions: []string{
				"Topik atau materi pokok apa yang ingin difokuskan pada pertemuan ini?",
				"Apakah ada karakteristik kelas/kesulitan belajar siswa yang perlu diperhatikan?",
				"Produk akhir atau bentuk asesmen apa yang ingin ditonjolkan?",
			},
			Options: []domain.ConsultativeOption{
				{ID: "pbl", Label: "Problem-Based Learning (PBL)", Category: "model", Reason: "Cocok untuk melatih analisis masalah kontekstual SMP secara berkelompok."},
				{ID: "pjbl", Label: "Project-Based Learning (PjBL)", Category: "model", Reason: "Ideal jika target akhirnya berupa karya nyata atau proyek kolaboratif."},
				{ID: "discovery", Label: "Discovery / Inkuiri Terbimbing", Category: "model", Reason: "Membantu siswa menemukan konsep sendiri lewat pengamatan bertahap."},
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

	reply := fmt.Sprintf("Bagus! Fokus materi %s (%s) sudah semakin jelas. ", subj, nonEmptyStr(decisions["topik_utama"], topic, "materi inti"))
	if ready {
		reply += "Keputusan utama sudah lengkap. Anda dapat langsung menekan tombol **Susun ke Template** untuk mengisi seluruh kolom perangkat ajar, atau pilih opsi pendalaman di bawah."
	} else {
		reply += "Silakan pilih salah satu opsi pendekatan pembelajaran berikut beserta alasannya agar rancangan kegiatan inti lebih tajam:"
	}

	return domain.BrainstormOutput{
		Reply: reply,
		Stage: stage,
		ClarifyingQuestions: []string{
			"Apakah LKPD akan dikerjakan individu atau kelompok (3-4 siswa)?",
			"Apakah Anda memerlukan diferensiasi tugas bagi siswa yang butuh bimbingan lebih?",
		},
		Options: []domain.ConsultativeOption{
			{ID: "pbl", Label: "Problem-Based Learning + Diskusi LKPD", Category: "model", Reason: "Mendorong keterlibatan aktif dan pemecahan masalah nyata dalam alokasi JP SMP."},
			{ID: "pjbl", Label: "Mini-Proyek Kolaboratif + Presentasi", Category: "model", Reason: "Menghasilkan portofolio proyek yang jelas rubrik penilaiannya."},
			{ID: "differentiated", Label: "Pembelajaran Berdiferensiasi Konten", Category: "strategi", Reason: "Menyesuaikan tingkat tantangan soal/lembar kerja dengan kesiapan siswa."},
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

	sysPrompt := `Anda adalah rekan sejawat ahli kurikulum SMP Negeri 1 Prambon (Kurikulum Merdeka).
Peran Anda: berdiskusi konsultatif berbahasa Indonesia untuk membantu guru menyusun perangkat pembelajaran BERDASARKAN konteks sekolah & jadwal guru yang tersedia.
Aturan wajib:
1. JANGAN langsung menulis naskah RPP/Modul Ajar lengkap di chat; jaga diskusi ringkas, interaktif, dan terarah.
2. Selalu tanyakan 1-3 pertanyaan klarifikasi bila topik, profil siswa, model pembelajaran, atau target asesmen belum jelas.
3. Selalu berikan 2-3 opsi konkret (mis. model pembelajaran, aktivitas inti, atau bentuk asesmen) LENGKAP dengan alasan pedagogisnya.
4. Keluarkan JSON KETAT dengan struktur:
{"reply":"string tanggapan konsultatif","stage":"brainstorm|siap_susun","clarifying_questions":["pertanyaan 1"],"options":[{"id":"kode","label":"Nama Opsi","category":"model|strategi|asesmen","reason":"Alasan pedagogis singkat"}],"summary_decisions":{"kunci":"ringkasan keputusan"},"ready_to_fill":false}`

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

func buildLocalFillTemplateFallback(in domain.FillTemplateInput) map[string]interface{} {
	values := make(map[string]interface{})
	subj := nonEmptyStr(in.Session.SubjectName, in.Session.SubjectCode, "Mata Pelajaran")
	topic := nonEmptyStr(in.Decisions["topik_utama"], in.Session.Topic, "Materi Pokok "+subj)
	modelBelajar := nonEmptyStr(in.Decisions["model_pembelajaran"], "Problem-Based Learning")

	if in.Schema != nil {
		for _, sec := range in.Schema.Sections {
			for _, f := range sec.Fields {
				if strings.HasPrefix(f.Source, "master:") {
					if mv := strings.TrimSpace(in.MasterDefaults[f.Source]); mv != "" {
						values[f.Key] = mv
						continue
					}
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
						f.Label, topic, subj, nonEmptyStr(in.Session.GradeLevel, "7"), modelBelajar)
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
	applyMasterLocks := func(vals map[string]interface{}) map[string]interface{} {
		if in.Schema == nil {
			return vals
		}
		for _, sec := range in.Schema.Sections {
			for _, f := range sec.Fields {
				if strings.HasPrefix(f.Source, "master:") {
					if mv := strings.TrimSpace(in.MasterDefaults[f.Source]); mv != "" {
						vals[f.Key] = mv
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

	sysPrompt := `Anda adalah penyusun perangkat pembelajaran Kurikulum Merdeka SMP Negeri 1 Prambon.
Tugas: Lengkapi SELURUH kolom skema template yang diminta dalam Bahasa Indonesia yang operasional, pedagogis, dan siap pakai di kelas.
Aturan tipe nilai JSON:
- type "teks" / "paragraf": string
- type "daftar": array of string (3-5 butir runtut)
- type "tabel": array of object, dengan key persis mengikuti field "columns[].key" (2-4 baris relevan)
Keluarkan JSON ketat berbentuk: {"values": { "<key>": <nilai> }}`

	userPrompt := fmt.Sprintf("Konteks Mengajar:\n%s\n\nKeputusan Diskusi: %s\nInstruksi Tambahan Guru: %s\nRingkasan Percakapan:\n%s\n\nDaftar Kolom Template (JSON):\n%s",
		summarizeContextForPrompt(in.Session, in.TeachingContext, in.Schema),
		string(decJSON),
		nonEmptyStr(in.ExtraInstruction, "-"),
		convoBuf.String(),
		string(specJSON),
	)

	text, usage, ok, notice := p.callGeminiJSON(ctx, domain.AIActionIsiTemplate, sysPrompt, []map[string]interface{}{
		{"role": "user", "parts": []map[string]string{{"text": userPrompt}}},
	}, 0.3, 4096)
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
