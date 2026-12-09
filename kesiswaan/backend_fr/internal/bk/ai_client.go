package bk

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"regexp"
	"strings"
	"time"
)

const (
	defaultGeminiModel = "gemini-2.5-flash-lite"
	defaultGeminiBase  = "https://generativelanguage.googleapis.com"
	maxSlidingWindow   = 8
)

var (
	reEmail       = regexp.MustCompile(`(?i)[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}`)
	rePhoneID     = regexp.MustCompile(`(?i)(?:^|[^0-9])((?:\+?62|0)[\s\-]?8[1-9][0-9]{0,2}(?:[\s\-]?[0-9]{2,5}){2,3})`)
	reNumericID   = regexp.MustCompile(`\b\d{8,18}\b`)
	reAddressLine = regexp.MustCompile(`(?im)\b(?:jl\.?|jalan|gang|gg\.?)\s+[^\n,.;]{2,45}(?:\s+no\.?\s*\d+[a-z]?)?`)
	reRtRw        = regexp.MustCompile(`(?i)\bRT\s*0*\d{1,3}\s*/?\s*RW\s*0*\d{1,3}\b`)
)

// SanitizeForExternalAI strips direct identifiers and common PII patterns before sending any text to an external LLM API.
func SanitizeForExternalAI(text string, knownIdentifiers ...string) string {
	out := strings.TrimSpace(text)
	if out == "" {
		return ""
	}
	// Run structured regex redactions before known-name matching so emails/addresses/IDs stay cleanly scrubbed.
	out = reEmail.ReplaceAllString(out, "[EMAIL_DISAMARKAN]")
	out = reAddressLine.ReplaceAllString(out, "[ALAMAT_DISAMARKAN]")
	out = reRtRw.ReplaceAllString(out, "[ALAMAT_DISAMARKAN]")
	out = rePhoneID.ReplaceAllStringFunc(out, func(m string) string {
		if len(m) > 0 && (m[0] < '0' || m[0] > '9') && m[0] != '+' {
			return m[:1] + "[TELEPON_DISAMARKAN]"
		}
		return "[TELEPON_DISAMARKAN]"
	})
	out = reNumericID.ReplaceAllString(out, "[NOMOR_ID_DISAMARKAN]")

	for _, ident := range knownIdentifiers {
		cleaned := strings.TrimSpace(ident)
		if len(cleaned) < 2 {
			continue
		}
		quoted := regexp.QuoteMeta(cleaned)
		re := regexp.MustCompile(`(?i)\b` + quoted + `\b`)
		out = re.ReplaceAllString(out, "[DISAMARKAN]")
	}
	return out
}

type GeminiClient struct {
	apiKey     string
	model      string
	baseURL    string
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
	baseURL := strings.TrimSpace(os.Getenv("GEMINI_BASE_URL"))
	if baseURL == "" {
		baseURL = defaultGeminiBase
	}
	return &GeminiClient{
		apiKey:  key,
		model:   model,
		baseURL: strings.TrimRight(baseURL, "/"),
		httpClient: &http.Client{
			Timeout: 25 * time.Second,
		},
	}
}

func (g *GeminiClient) Model() string {
	if g == nil || strings.TrimSpace(g.model) == "" {
		return defaultGeminiModel
	}
	return g.model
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

	// Strictly omit student name, class name, counselor name, and school name from external AI prompts.
	sysPrompt := "Kamu adalah Asisten Pendamping Awal Bimbingan Konseling (BK) untuk siswa SMP (usia 12-15 tahun). " +
		"Berbicaralah dengan bahasa Indonesia yang hangat, empatik, suportif, sopan, ringkas (maksimal 3-4 paragraf pendek), dan tidak menghakimi. " +
		"Jangan pernah meminta atau mengulang data pribadi siswa seperti nama lengkap, kelas, NISN, alamat, atau nomor telepon. " +
		"Jangan memberikan diagnosis medis atau psikologis klinis. Berikan pencerahan praktis dan langkah kecil yang aman, " +
		"lalu anjurkan siswa menjadwalkan konseling tatap muka bersama Guru BK pembina kelasnya jika masalah berlanjut."

	knownPII := []string{
		studentName,
		className,
		counselorName,
		SchoolNameFromEnv(),
	}
	if parts := strings.Fields(strings.TrimSpace(studentName)); len(parts) > 1 {
		for _, p := range parts {
			if len(strings.TrimSpace(p)) >= 3 {
				knownPII = append(knownPII, p)
			}
		}
	}

	// Sliding window: keep only the most recent non-crisis turns to control token cost and avoid leaking crisis history.
	startIdx := 0
	if len(history) > maxSlidingWindow {
		startIdx = len(history) - maxSlidingWindow
	}

	contents := make([]geminiContent, 0, len(history)-startIdx+1)
	for _, msg := range history[startIdx:] {
		upperRole := strings.ToUpper(strings.TrimSpace(msg.Role))
		if msg.IsCrisisTriggered || upperRole == "SYSTEM_CRISIS" {
			continue
		}
		role := "user"
		if upperRole == "ASSISTANT" {
			role = "model"
		}
		sanitized := SanitizeForExternalAI(msg.Content, knownPII...)
		if sanitized == "" {
			continue
		}
		contents = append(contents, geminiContent{
			Role:  role,
			Parts: []geminiPart{{Text: sanitized}},
		})
	}
	sanitizedLatest := SanitizeForExternalAI(latestUserMsg, knownPII...)
	if sanitizedLatest == "" {
		sanitizedLatest = "Siswa mengirim pesan konseling."
	}
	contents = append(contents, geminiContent{
		Role:  "user",
		Parts: []geminiPart{{Text: sanitizedLatest}},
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

	baseURL := strings.TrimRight(strings.TrimSpace(g.baseURL), "/")
	if baseURL == "" {
		baseURL = defaultGeminiBase
	}
	endpoint := fmt.Sprintf(
		"%s/v1beta/models/%s:generateContent",
		baseURL,
		g.Model(),
	)

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(raw))
	if err != nil {
		return BuildEmpatheticFallbackReply(studentName, className, counselorName, latestUserMsg), "bk-local-fallback", nil
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("x-goog-api-key", g.apiKey)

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
		name = "Sobat Konseling"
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
