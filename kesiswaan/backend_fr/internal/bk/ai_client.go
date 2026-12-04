package bk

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
)

const (
	defaultGeminiModel = "gemini-2.5-flash-lite"
	maxSlidingWindow   = 8
)

type GeminiClient struct {
	apiKey     string
	model      string
	httpClient *http.Client
}

func NewGeminiClientFromEnv() *GeminiClient {
	key := strings.TrimSpace(os.Getenv("GEMINI_API_KEY"))
	if key == "" {
		key = strings.TrimSpace(os.Getenv("AI_API_KEY"))
	}
	model := strings.TrimSpace(os.Getenv("GEMINI_MODEL"))
	if model == "" {
		model = strings.TrimSpace(os.Getenv("AI_MODEL_BK"))
	}
	if model == "" {
		model = defaultGeminiModel
	}
	return &GeminiClient{
		apiKey: key,
		model:  model,
		httpClient: &http.Client{
			Timeout: 25 * time.Second,
		},
	}
}

type geminiPart struct {
	Text string `json:"text"`
}

type geminiContent struct {
	Role  string       `json:"role,omitempty"`
	Parts []geminiPart `json:"parts"`
}

type geminiRequest struct {
	SystemInstruction *geminiContent  `json:"systemInstruction,omitempty"`
	Contents          []geminiContent `json:"contents"`
	GenerationConfig  map[string]any  `json:"generationConfig,omitempty"`
}

type geminiResponse struct {
	Candidates []struct {
		Content struct {
			Parts []geminiPart `json:"parts"`
		} `json:"content"`
	} `json:"candidates"`
	Error *struct {
		Message string `json:"message"`
	} `json:"error"`
}

func (g *GeminiClient) GenerateCounselingReply(
	ctx context.Context,
	studentName, className, counselorName string,
	history []AIMessage,
	latestUserMsg string,
) (string, string, error) {
	if g == nil || strings.TrimSpace(g.apiKey) == "" {
		return BuildEmpatheticFallbackReply(studentName, className, counselorName, latestUserMsg), "bk-local-fallback", nil
	}

	counselorNote := "Guru BK sekolah"
	if strings.TrimSpace(counselorName) != "" {
		counselorNote = fmt.Sprintf("Guru BK pembina kelas (%s)", counselorName)
	}

	sysPrompt := fmt.Sprintf(
		"Kamu adalah Asisten Pendamping Awal Bimbingan Konseling (BK) SMP Negeri 1 Prambon untuk siswa SMP (usia 12-15 tahun). "+
			"Berbicaralah dengan bahasa Indonesia yang hangat, empatik, suportif, sopan, ringkas (maksimal 3-4 paragraf pendek), dan tidak menghakimi. "+
			"Jangan memberikan diagnosis medis atau psikologis klinis. Berikan pencerahan praktis dan langkah kecil yang aman, lalu anjurkan siswa menjadwalkan konseling tatap muka bersama %s jika masalah berlanjut. "+
			"Siswa saat ini: %s (Kelas: %s).",
		counselorNote, strings.TrimSpace(studentName), strings.TrimSpace(className),
	)

	// Sliding window: keep only the most recent maxSlidingWindow turns to control token cost.
	startIdx := 0
	if len(history) > maxSlidingWindow {
		startIdx = len(history) - maxSlidingWindow
	}

	contents := make([]geminiContent, 0, len(history)-startIdx+1)
	for _, msg := range history[startIdx:] {
		role := "user"
		if strings.ToUpper(msg.Role) == "ASSISTANT" || strings.ToUpper(msg.Role) == "SYSTEM_CRISIS" {
			role = "model"
		}
		if strings.TrimSpace(msg.Content) == "" {
			continue
		}
		contents = append(contents, geminiContent{
			Role:  role,
			Parts: []geminiPart{{Text: msg.Content}},
		})
	}
	contents = append(contents, geminiContent{
		Role:  "user",
		Parts: []geminiPart{{Text: latestUserMsg}},
	})

	reqBody := geminiRequest{
		SystemInstruction: &geminiContent{
			Parts: []geminiPart{{Text: sysPrompt}},
		},
		Contents: contents,
		GenerationConfig: map[string]any{
			"temperature":     0.65,
			"maxOutputTokens": 450,
		},
	}

	raw, err := json.Marshal(reqBody)
	if err != nil {
		return BuildEmpatheticFallbackReply(studentName, className, counselorName, latestUserMsg), "bk-local-fallback", nil
	}

	endpoint := fmt.Sprintf(
		"https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent?key=%s",
		g.model,
		g.apiKey,
	)

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(raw))
	if err != nil {
		return BuildEmpatheticFallbackReply(studentName, className, counselorName, latestUserMsg), "bk-local-fallback", nil
	}
	req.Header.Set("Content-Type", "application/json")

	resp, err := g.httpClient.Do(req)
	if err != nil {
		return BuildEmpatheticFallbackReply(studentName, className, counselorName, latestUserMsg), "bk-local-fallback", nil
	}
	defer resp.Body.Close()

	respBytes, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil || resp.StatusCode >= 400 {
		return BuildEmpatheticFallbackReply(studentName, className, counselorName, latestUserMsg), "bk-local-fallback", nil
	}

	var parsed geminiResponse
	if err := json.Unmarshal(respBytes, &parsed); err != nil || len(parsed.Candidates) == 0 {
		return BuildEmpatheticFallbackReply(studentName, className, counselorName, latestUserMsg), "bk-local-fallback", nil
	}

	var parts []string
	for _, p := range parsed.Candidates[0].Content.Parts {
		if t := strings.TrimSpace(p.Text); t != "" {
			parts = append(parts, t)
		}
	}
	reply := strings.TrimSpace(strings.Join(parts, "\n"))
	if reply == "" {
		return BuildEmpatheticFallbackReply(studentName, className, counselorName, latestUserMsg), "bk-local-fallback", nil
	}
	return reply, g.model, nil
}

func BuildEmpatheticFallbackReply(studentName, className, counselorName, userMsg string) string {
	name := strings.TrimSpace(studentName)
	if name == "" {
		name = "Sobat Spenspra"
	}
	bkRef := "Guru BK pembina kelasmu"
	if strings.TrimSpace(counselorName) != "" {
		bkRef = fmt.Sprintf("Ibu/Bapak %s (Guru BK %s)", counselorName, className)
	}

	lower := strings.ToLower(userMsg)
	topicHint := "mengelola perasaan dan mencari langkah tenang yang paling nyaman untukmu"
	if strings.Contains(lower, "belajar") || strings.Contains(lower, "nilai") || strings.Contains(lower, "tugas") || strings.Contains(lower, "ujian") {
		topicHint = "menyusun target belajar kecil 20 menit per hari dan berdiskusi dengan guru mata pelajaran atau wali kelas"
	} else if strings.Contains(lower, "teman") || strings.Contains(lower, "bully") || strings.Contains(lower, "ejek") || strings.Contains(lower, "berantem") {
		topicHint = "menjaga jarak aman sementara dan menceritakan kronologi kejadian kepada wali kelas atau Guru BK"
	} else if strings.Contains(lower, "keluarga") || strings.Contains(lower, "orang tua") || strings.Contains(lower, "rumah") {
		topicHint = "menenangkan diri sejenak dan menuliskan hal utama yang ingin kamu sampaikan secara tenang"
	}

	return fmt.Sprintf(
		"Halo %s, terima kasih sudah mau berbagi cerita di ruang konseling ini. Apa yang sedang kamu rasakan wajar untuk diperhatikan, dan kamu boleh mengambil napas pelan sejenak.\n\n"+
			"Sebagai langkah awal yang ringan, kamu bisa mencoba %s.\n\n"+
			"Jika cerita ini ingin dibahas lebih dalam agar kamu mendapat pendampingan langsung yang lebih personal, silakan klik tombol 'Booking Pertemuan Tatap Muka' di bawah untuk bertemu dengan %s.",
		name, topicHint, bkRef,
	)
}
