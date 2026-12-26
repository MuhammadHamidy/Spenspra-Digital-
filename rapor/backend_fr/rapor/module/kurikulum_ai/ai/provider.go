package ai

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/rapor/rapor-be/rapor/module/kurikulum_ai/domain"
)

type GeminiProvider struct {
	provider   string
	model      string
	chatModel  string
	apiKey     string
	endpoint   string
	httpClient *http.Client
}

func firstNonEmptyEnv(keys ...string) string {
	for _, k := range keys {
		if v := strings.TrimSpace(os.Getenv(k)); v != "" {
			return v
		}
	}
	return ""
}

func NewGeminiProvider() domain.AIProvider {
	provider := firstNonEmptyEnv("AI_PROVIDER")
	if provider == "" {
		provider = "gemini"
	}
	docModel := firstNonEmptyEnv("AI_MODEL_DOC", "AI_MODEL", "GEMINI_MODEL")
	if docModel == "" {
		docModel = "gemini-2.5-flash"
	}
	chatModel := firstNonEmptyEnv("AI_MODEL_CHAT")
	if chatModel == "" {
		chatModel = docModel
	}
	apiKey := firstNonEmptyEnv("AI_API_KEY", "GEMINI_API_KEY")
	endpoint := firstNonEmptyEnv("AI_API_BASE_URL")
	if endpoint == "" {
		endpoint = "https://generativelanguage.googleapis.com/v1beta/models"
	}

	return &GeminiProvider{
		provider:   provider,
		model:      docModel,
		chatModel:  chatModel,
		apiKey:     apiKey,
		endpoint:   strings.TrimRight(endpoint, "/"),
		httpClient: &http.Client{Timeout: 25 * time.Second},
	}
}

// NewLocalOnlyProvider returns a Kurikulum AI provider that never reads Gemini/AI API keys
// or makes external LLM calls. AI Gemini is reserved exclusively for BK counseling chat.
func NewLocalOnlyProvider() domain.AIProvider {
	return &GeminiProvider{
		provider:   "local-only",
		model:      "disabled",
		chatModel:  "disabled",
		apiKey:     "",
		httpClient: &http.Client{Timeout: 5 * time.Second},
	}
}

func (p *GeminiProvider) ProviderInfo() (string, string, bool) {
	return p.provider, p.model, p.apiKey != ""
}

func (p *GeminiProvider) ModelForAction(action string) string {
	switch strings.ToLower(strings.TrimSpace(action)) {
	case domain.AIActionChatRingan:
		if strings.TrimSpace(p.chatModel) != "" {
			return p.chatModel
		}
	}
	if strings.TrimSpace(p.model) != "" {
		return p.model
	}
	return "gemini-2.5-flash"
}

func BuildLocalTemplateSection(req domain.GenerateSectionRequest) map[string]interface{} {
	subj := strings.TrimSpace(req.SubjectName)
	if subj == "" {
		subj = strings.TrimSpace(req.SubjectCode)
	}
	if subj == "" {
		subj = "Mata Pelajaran"
	}
	grade := strings.TrimSpace(req.GradeLevel)
	if grade == "" {
		grade = "7"
	}
	sem := strings.ToUpper(strings.TrimSpace(req.Semester))
	if sem == "" {
		sem = "GANJIL"
	}
	topic := strings.TrimSpace(req.Topic)
	if topic == "" {
		topic = "Materi Inti " + subj
	}

	section, _ := domain.NormalizeGenerateSection(req.Section)
	switch section {
	case domain.SectionCPTP:
		return map[string]interface{}{
			"capaian_pembelajaran": fmt.Sprintf("Pada akhir fase D kelas %s, peserta didik mampu memahami konsep esensial, menganalisis fenomena terkait %s pada mata pelajaran %s, dan menerapkannya dalam pemecahan masalah nyata.", grade, topic, subj),
			"tujuan_pembelajaran": []string{
				fmt.Sprintf("Menjelaskan konsep dasar %s secara runtut dengan bahasa sendiri.", topic),
				fmt.Sprintf("Menerapkan prinsip %s dalam penyelesaian soal atau studi kasus kontekstual.", topic),
				fmt.Sprintf("Menyajikan hasil analisis terkait %s secara kolaboratif.", topic),
			},
		}
	case domain.SectionATP:
		return map[string]interface{}{
			"alur_tujuan": []string{
				fmt.Sprintf("Pertemuan 1: Pengenalan konsep & pemetaan pengetahuan awal tentang %s.", topic),
				fmt.Sprintf("Pertemuan 2: Eksplorasi terstruktur & diskusi kelompok materi %s.", topic),
				fmt.Sprintf("Pertemuan 3: Latihan penerapan dan umpan balik formatif %s.", topic),
				fmt.Sprintf("Pertemuan 4: Refleksi akhir dan asesmen sumatif lingkup materi %s.", topic),
			},
		}
	case domain.SectionKegiatanInti:
		return map[string]interface{}{
			"kegiatan_awal": []string{
				"Guru membuka pelajaran dengan salam, doa bersama, dan mengecek kesiapan belajar peserta didik.",
				fmt.Sprintf("Apersepsi singkat mengaitkan materi %s dengan pengalaman sehari-hari dan menyampaikan Tujuan Pembelajaran.", topic),
			},
			"kegiatan_inti": []string{
				fmt.Sprintf("Orientasi Masalah: Peserta didik mengamati stimulus ringkas terkait %s.", topic),
				"Eksplorasi & Kolaborasi: Peserta didik berdiskusi kelompok mengolah data dan menyelesaikan LKPD.",
				"Presentasi & Konfirmasi: Perwakilan kelompok memaparkan hasil, guru memberikan penguatan konsep.",
			},
			"kegiatan_penutup": []string{
				"Guru dan siswa menyimpulkan poin utama pembelajaran dan melakukan refleksi singkat.",
				"Penyampaian tindak lanjut/tugas terstruktur dan doa penutup.",
			},
		}
	case domain.SectionAsesmen:
		return map[string]interface{}{
			"asesmen_formatif": fmt.Sprintf("Observasi keaktifan diskusi kelompok, tanya jawab lisan, dan kuis singkat 3 butir pada materi %s.", topic),
			"asesmen_sumatif":  fmt.Sprintf("Penilaian akhir lingkup materi (%s) berbentuk uraian terstruktur / tes CBT pada akhir bab.", topic),
			"rubrik": []map[string]string{
				{
					"aspek":           "Pemahaman Konsep " + topic,
					"baik_sekali":     "Mampu menjelaskan dan menerapkan konsep secara tepat dan mandiri (86-100)",
					"baik":            "Memahami konsep utama dengan sedikit bantuan pada variasi soal (76-85)",
					"cukup":           "Memahami sebagian konsep dasar namun perlu latihan tambahan (66-75)",
					"perlu_bimbingan": "Belum memahami konsep dasar dan memerlukan pendampingan khusus (< 66)",
				},
			},
		}
	case domain.SectionBobotNilai:
		return map[string]interface{}{
			"bobot_penilaian": []map[string]interface{}{
				{"component_code": "TUGAS", "component_label": "Tugas Harian & Proyek", "weight_pct": 20, "source_type": "MANUAL"},
				{"component_code": "KEAKTIFAN", "component_label": "Keaktifan & Sikap Belajar", "weight_pct": 10, "source_type": "MANUAL"},
				{"component_code": "UH", "component_label": "Ulangan Harian (UH)", "weight_pct": 20, "source_type": "CBT_UH"},
				{"component_code": "UTS", "component_label": "UTS / ASTS", "weight_pct": 20, "source_type": "CBT_UTS"},
				{"component_code": "UAS", "component_label": "UAS / ASAS", "weight_pct": 30, "source_type": "CBT_UAS"},
			},
		}
	case domain.SectionRPEProta:
		return map[string]interface{}{
			"rpe_ringkasan":    fmt.Sprintf("Semester %s: ±20 pekan kalender, ±16 pekan efektif tatap muka setelah dikurangi PTS, PAS, dan jeda semester.", sem),
			"prota_ringkasan":  fmt.Sprintf("Alokasi total %s kelas %s ditetapkan sesuai struktur Kurikulum Merdeka SMP (intrakurikuler + penguatan P5).", subj, grade),
			"promes_ringkasan": fmt.Sprintf("Distribusi %s dijadwalkan merata pada pekan efektif Semester %s dengan alokasi UH setelah tiap bab selesai.", topic, sem),
		}
	default:
		return map[string]interface{}{}
	}
}

func stripMarkdownJSONFence(raw string) string {
	trimmed := strings.TrimSpace(raw)
	trimmed = strings.TrimPrefix(trimmed, "```json")
	trimmed = strings.TrimPrefix(trimmed, "```")
	trimmed = strings.TrimSuffix(trimmed, "```")
	return strings.TrimSpace(trimmed)
}

func (p *GeminiProvider) GenerateSection(
	ctx context.Context,
	req domain.GenerateSectionRequest,
) (map[string]interface{}, domain.TokenUsage, bool, string, error) {
	var zeroUsage domain.TokenUsage
	if p.apiKey == "" {
		data := BuildLocalTemplateSection(req)
		return data, zeroUsage, false, "AI_API_KEY belum diset di backend; draf kerangka Kurikulum Merdeka lokal (0 token) siap disunting.", nil
	}

	prompt, maxTokens := domain.BuildModularPrompt(req)
	model := p.ModelForAction(domain.AIActionGenerateBagian)
	url := fmt.Sprintf("%s/%s:generateContent?key=%s", p.endpoint, model, p.apiKey)

	payload := map[string]interface{}{
		"contents": []map[string]interface{}{
			{
				"role": "user",
				"parts": []map[string]string{
					{"text": prompt},
				},
			},
		},
		"generationConfig": map[string]interface{}{
			"temperature":      0.3,
			"maxOutputTokens":  maxTokens,
			"responseMimeType": "application/json",
		},
	}

	rawBody, err := json.Marshal(payload)
	if err != nil {
		return BuildLocalTemplateSection(req), zeroUsage, false, "Fallback kerangka lokal digunakan.", nil
	}

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(rawBody))
	if err != nil {
		return BuildLocalTemplateSection(req), zeroUsage, false, "Fallback kerangka lokal digunakan.", nil
	}
	httpReq.Header.Set("Content-Type", "application/json")

	resp, err := p.httpClient.Do(httpReq)
	if err != nil {
		return BuildLocalTemplateSection(req), zeroUsage, false, fmt.Sprintf("Koneksi AI gagal (%v); menggunakan draf kerangka lokal (0 token).", err), nil
	}
	defer resp.Body.Close()

	respBytes, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return BuildLocalTemplateSection(req), zeroUsage, false, fmt.Sprintf("Layanan AI HTTP %d; menggunakan draf kerangka lokal (0 token).", resp.StatusCode), nil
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
		return BuildLocalTemplateSection(req), zeroUsage, false, "Respons AI tidak dapat dibaca; menggunakan draf kerangka lokal (0 token).", nil
	}

	usage := domain.TokenUsage{
		InputTokens:  geminiResp.UsageMetadata.PromptTokenCount,
		OutputTokens: geminiResp.UsageMetadata.CandidatesTokenCount,
		TotalTokens:  geminiResp.UsageMetadata.TotalTokenCount,
	}
	if usage.TotalTokens == 0 && (usage.InputTokens+usage.OutputTokens) > 0 {
		usage.TotalTokens = usage.InputTokens + usage.OutputTokens
	}

	rawJSON := stripMarkdownJSONFence(geminiResp.Candidates[0].Content.Parts[0].Text)
	var parsed map[string]interface{}
	if err := json.Unmarshal([]byte(rawJSON), &parsed); err != nil {
		return BuildLocalTemplateSection(req), usage, false, "Format JSON AI tidak sesuai; menggunakan draf kerangka lokal.", nil
	}

	return parsed, usage, true, "", nil
}
