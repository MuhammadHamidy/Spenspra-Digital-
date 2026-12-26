package bk

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"regexp"
	"strings"
	"time"
)

const (
	defaultGeminiModel  = "gemini-3.1-flash-lite"
	fallbackGeminiModel = "gemini-flash-lite-latest"
	defaultGeminiBase   = "https://generativelanguage.googleapis.com"
	maxSlidingWindow    = 8
)

var (
	reEmail       = regexp.MustCompile(`(?i)[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}`)
	rePhoneID     = regexp.MustCompile(`(?i)(?:^|[^0-9])((?:\+?62|0)[\s\-]?8[1-9][0-9]{0,2}(?:[\s\-]?[0-9]{2,5}){2,3})`)
	reNumericID   = regexp.MustCompile(`\b\d{8,18}\b`)
	reAddressLine = regexp.MustCompile(`(?im)\b(?:jl\.?|jalan|gang|gg\.?)\s+[^\n,.;]{2,45}(?:\s+no\.?\s*\d+[a-z]?)?`)
	reRtRw        = regexp.MustCompile(`(?i)\bRT\s*0*\d{1,3}\s*/?\s*RW\s*0*\d{1,3}\b`)
	reBookingTag  = regexp.MustCompile(`(?is)\[BOOKING_JSON\]\s*(\{.*?\})\s*\[/BOOKING_JSON\]`)
	reTimeHHMM    = regexp.MustCompile(`\b([01]?\d|2[0-3])[:.]([0-5]\d)\b`)
	reHourWord    = regexp.MustCompile(`(?i)\bjam\s+([01]?\d|2[0-3])(?:\b|[^\d])`)
	wibLocation   = time.FixedZone("WIB", 7*3600)
)

var indoWeekdays = map[time.Weekday]string{
	time.Sunday:    "Minggu",
	time.Monday:    "Senin",
	time.Tuesday:   "Selasa",
	time.Wednesday: "Rabu",
	time.Thursday:  "Kamis",
	time.Friday:    "Jumat",
	time.Saturday:  "Sabtu",
}

// ExtractBookingIntent parses and strips an optional [BOOKING_JSON]...[/BOOKING_JSON] tag from AI replies.
func ExtractBookingIntent(rawReply string) (string, *AIBookingIntent) {
	raw := strings.TrimSpace(rawReply)
	if raw == "" {
		return "", nil
	}
	matches := reBookingTag.FindStringSubmatch(raw)
	if len(matches) < 2 {
		return raw, nil
	}
	var intent AIBookingIntent
	if err := json.Unmarshal([]byte(strings.TrimSpace(matches[1])), &intent); err != nil {
		cleaned := strings.TrimSpace(reBookingTag.ReplaceAllString(raw, ""))
		return cleaned, nil
	}
	cleaned := strings.TrimSpace(reBookingTag.ReplaceAllString(raw, ""))
	return cleaned, &intent
}

func nextSchoolDay(base time.Time) time.Time {
	d := time.Date(base.Year(), base.Month(), base.Day(), 0, 0, 0, 0, wibLocation)
	if base.In(wibLocation).Hour() >= 13 {
		d = d.AddDate(0, 0, 1)
	}
	for d.Weekday() == time.Saturday || d.Weekday() == time.Sunday {
		d = d.AddDate(0, 0, 1)
	}
	return d
}

// DetectBookingRequestFallback detects explicit scheduling requests when the AI fallback is active.
func DetectBookingRequestFallback(userMsg, sessionTitle string, now time.Time) *AIBookingIntent {
	lower := strings.ToLower(strings.TrimSpace(userMsg))
	wantsBooking := strings.Contains(lower, "buatkan jadwal") ||
		strings.Contains(lower, "buatin jadwal") ||
		strings.Contains(lower, "buat jadwal") ||
		strings.Contains(lower, "jadwalkan") ||
		strings.Contains(lower, "booking jadwal") ||
		strings.Contains(lower, "tolong booking") ||
		strings.Contains(lower, "mau booking") ||
		(strings.Contains(lower, "bisa") && strings.Contains(lower, "jadwal"))
	if !wantsBooking {
		return nil
	}
	localNow := now.In(wibLocation)
	targetDate := nextSchoolDay(localNow)
	if strings.Contains(lower, "besok") {
		targetDate = time.Date(localNow.Year(), localNow.Month(), localNow.Day(), 0, 0, 0, 0, wibLocation).AddDate(0, 0, 1)
		for targetDate.Weekday() == time.Saturday || targetDate.Weekday() == time.Sunday {
			targetDate = targetDate.AddDate(0, 0, 1)
		}
	}
	preferredTime := DefaultPreferredTimeFromEnv()
	if m := reTimeHHMM.FindStringSubmatch(lower); len(m) == 3 {
		hh := m[1]
		if len(hh) == 1 {
			hh = "0" + hh
		}
		preferredTime = hh + ":" + m[2]
	} else if m := reHourWord.FindStringSubmatch(lower); len(m) == 2 {
		hh := m[1]
		if len(hh) == 1 {
			hh = "0" + hh
		}
		preferredTime = hh + ":00"
	}
	topic := strings.TrimSpace(sessionTitle)
	if topic == "" || strings.EqualFold(topic, "Sesi Konsultasi AI BK") {
		topic = "Konsultasi Bimbingan Konseling"
	}
	return &AIBookingIntent{
		Topic:         topic,
		PreferredDate: targetDate.Format("2006-01-02"),
		PreferredTime: preferredTime,
		Urgency:       UrgencyNormal,
		Description:   "Jadwal dibuat otomatis melalui percakapan Asisten AI BK.",
	}
}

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

func firstNonEmptyEnv(keys ...string) string {
	for _, k := range keys {
		if v := strings.TrimSpace(os.Getenv(k)); v != "" {
			return v
		}
	}
	return ""
}

func NewGeminiClientFromEnv() *GeminiClient {
	key := firstNonEmptyEnv("BK_GEMINI_API_KEY", "GEMINI_API_KEY", "AI_API_KEY")
	model := firstNonEmptyEnv("BK_GEMINI_MODEL", "AI_MODEL_BK", "GEMINI_MODEL")
	if model == "" {
		model = defaultGeminiModel
	}
	baseURL := firstNonEmptyEnv("GEMINI_BASE_URL", "AI_API_BASE_URL")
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

func (g *GeminiClient) Enabled() bool {
	return g != nil && strings.TrimSpace(g.apiKey) != ""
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
	UsageMetadata *struct {
		PromptTokenCount     int `json:"promptTokenCount"`
		CandidatesTokenCount int `json:"candidatesTokenCount"`
		TotalTokenCount      int `json:"totalTokenCount"`
	} `json:"usageMetadata"`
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
	reply, modelUsed, _, err := g.GenerateCounselingReplyWithUsage(ctx, studentName, className, counselorName, history, latestUserMsg)
	return reply, modelUsed, err
}

func (g *GeminiClient) GenerateCounselingReplyWithUsage(
	ctx context.Context,
	studentName, className, counselorName string,
	history []AIMessage,
	latestUserMsg string,
) (string, string, AITokenUsage, error) {
	var zeroUsage AITokenUsage
	if g == nil || strings.TrimSpace(g.apiKey) == "" {
		return BuildContextualFallbackReply(studentName, className, counselorName, history, latestUserMsg), "bk-local-fallback", zeroUsage, nil
	}

	// Strictly omit student name, class name, counselor name, and school name from external AI prompts.
	nowWIB := time.Now().In(wibLocation)
	todayLabel := fmt.Sprintf("%s, %s", indoWeekdays[nowWIB.Weekday()], nowWIB.Format("2006-01-02"))
	defaultTime := DefaultPreferredTimeFromEnv()
	sysPrompt := "Kamu adalah Asisten Pendamping Awal Bimbingan Konseling (BK) untuk siswa SMP (usia 12-15 tahun). " +
		"Berbicaralah secara interaktif dan natural seperti percakapan nyata dalam bahasa Indonesia yang hangat, ramah, empatik, sopan, ringkas, dan tidak menghakimi. " +
		"Gunakan teks biasa yang bersih tanpa tanda bintang markdown (* atau **). " +
		"Jika siswa hanya menyapa singkat (seperti 'hi', 'hai', 'halo', 'assalamualaikum', atau 'p'), balas dengan sapaan yang santai, singkat (1-2 kalimat), dan tanyakan apa yang ingin diceritakan—jangan langsung berasumsi siswa sedang punya masalah berat atau kejadian tertentu. " +
		"Selalu tanggapi langsung isi pesan terbaru siswa sesuai konteks percakapan sebelumnya, hindari template kaku yang berulang, dan bila sesuai akhiri dengan satu pertanyaan lembut atau opsi langkah kecil yang aman. " +
		fmt.Sprintf("Hari ini adalah %s (WIB) dan jam layanan konseling default sekolah adalah %s WIB. ", todayLabel, defaultTime) +
		"PENTING: Kamu MAMPU membuatkan jadwal pertemuan konseling tatap muka bersama Guru BK secara otomatis di sistem sekolah ini. JANGAN pernah menolak dengan alasan kamu hanya asisten virtual atau tidak bisa membuat jadwal. " +
		"Jika siswa meminta dibuatkan jadwal, menanyakan apakah bisa dibuatkan jadwal, atau mengonfirmasi ingin dijadwalkan bertemu Guru BK, balas dengan hangat bahwa jadwalnya sedang langsung dibuatkan oleh sistem, lalu WAJIB tambahkan blok terstruktur ini di baris paling akhir pesanmu: " +
		"[BOOKING_JSON]{\"topic\":\"ringkasan topik singkat\",\"preferred_date\":\"YYYY-MM-DD\",\"preferred_time\":\"HH:MM\",\"urgency\":\"NORMAL\",\"description\":\"ringkasan singkat kebutuhan konseling tanpa PII\"}[/BOOKING_JSON] " +
		"(gunakan hari sekolah terdekat Senin-Jumat bila siswa tidak menyebut tanggal, atau hitung tanggalnya dari hari ini bila siswa menyebut 'besok', 'Senin depan', dll; gunakan urgency 'URGENT' bila terdengar mendesak; jika jam tidak disebut gunakan jam default sekolah). " +
		"Jangan pernah menyebut nama merek penyedia AI (seperti Gemini atau Google) ataupun nama model teknis. " +
		"Jangan pernah meminta atau mengulang data pribadi siswa seperti nama lengkap, kelas, NISN, alamat, atau nomor telepon. " +
		"Jangan memberikan diagnosis medis atau psikologis klinis."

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

	appendNormalizedContent := func(list []geminiContent, role, text string) []geminiContent {
		if strings.TrimSpace(text) == "" {
			return list
		}
		if len(list) > 0 && list[len(list)-1].Role == role {
			list[len(list)-1].Parts[0].Text += "\n" + text
			return list
		}
		return append(list, geminiContent{
			Role:  role,
			Parts: []geminiPart{{Text: text}},
		})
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
		contents = appendNormalizedContent(contents, role, sanitized)
	}
	sanitizedLatest := SanitizeForExternalAI(latestUserMsg, knownPII...)
	if sanitizedLatest == "" {
		sanitizedLatest = "Siswa mengirim pesan konseling."
	}
	contents = appendNormalizedContent(contents, "user", sanitizedLatest)

	reqBody := geminiRequest{
		SystemInstruction: &geminiContent{
			Parts: []geminiPart{{Text: sysPrompt}},
		},
		Contents: contents,
		GenerationConfig: map[string]any{
			"temperature":     0.7,
			"maxOutputTokens": 500,
		},
	}

	raw, err := json.Marshal(reqBody)
	if err != nil {
		return BuildContextualFallbackReply(studentName, className, counselorName, history, latestUserMsg), "bk-local-fallback", zeroUsage, nil
	}

	baseURL := strings.TrimRight(strings.TrimSpace(g.baseURL), "/")
	if baseURL == "" {
		baseURL = defaultGeminiBase
	}
	baseURL = strings.TrimSuffix(baseURL, "/models")

	callModel := func(targetModel string) (string, AITokenUsage, error) {
		var u AITokenUsage
		endpoint := fmt.Sprintf("%s/v1beta/models/%s:generateContent", baseURL, targetModel)
		if strings.Contains(baseURL, "/v1beta") {
			endpoint = fmt.Sprintf("%s/models/%s:generateContent", baseURL, targetModel)
		}
		req, rErr := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(raw))
		if rErr != nil {
			return "", u, rErr
		}
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("x-goog-api-key", g.apiKey)

		resp, dErr := g.httpClient.Do(req)
		if dErr != nil {
			return "", u, dErr
		}
		defer resp.Body.Close()

		respBytes, rdErr := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
		if rdErr != nil {
			return "", u, rdErr
		}
		if resp.StatusCode >= 400 {
			snippet := strings.TrimSpace(string(respBytes))
			if len(snippet) > 220 {
				snippet = snippet[:220]
			}
			return "", u, fmt.Errorf("gemini status %d (%s): %s", resp.StatusCode, targetModel, snippet)
		}

		var parsed geminiResponse
		if uErr := json.Unmarshal(respBytes, &parsed); uErr != nil || len(parsed.Candidates) == 0 {
			return "", u, fmt.Errorf("gemini empty/invalid response (%s)", targetModel)
		}
		var parts []string
		for _, p := range parsed.Candidates[0].Content.Parts {
			if t := strings.TrimSpace(p.Text); t != "" {
				parts = append(parts, t)
			}
		}
		reply := strings.TrimSpace(strings.Join(parts, "\n"))
		if reply == "" {
			return "", u, fmt.Errorf("gemini empty text (%s)", targetModel)
		}
		if parsed.UsageMetadata != nil {
			u.PromptTokens = parsed.UsageMetadata.PromptTokenCount
			u.CompletionTokens = parsed.UsageMetadata.CandidatesTokenCount
			u.TotalTokens = parsed.UsageMetadata.TotalTokenCount
			if u.TotalTokens == 0 && (u.PromptTokens+u.CompletionTokens) > 0 {
				u.TotalTokens = u.PromptTokens + u.CompletionTokens
			}
		}
		return reply, u, nil
	}

	primaryModel := g.Model()
	if reply, usage, callErr := callModel(primaryModel); callErr == nil {
		return reply, primaryModel, usage, nil
	} else {
		log.Printf("[BK AI] primary call failed: %v", callErr)
		if primaryModel != fallbackGeminiModel {
			if retryReply, retryUsage, retryErr := callModel(fallbackGeminiModel); retryErr == nil {
				return retryReply, fallbackGeminiModel, retryUsage, nil
			} else {
				log.Printf("[BK AI] fallback model failed: %v", retryErr)
			}
		}
	}

	return BuildContextualFallbackReply(studentName, className, counselorName, history, latestUserMsg), "bk-local-fallback", zeroUsage, nil
}

func BuildContextualFallbackReply(studentName, className, counselorName string, history []AIMessage, userMsg string) string {
	name := strings.TrimSpace(studentName)
	if name == "" {
		name = "Sobat Konseling"
	}
	bkRef := "Guru BK pembina kelasmu"
	if strings.TrimSpace(counselorName) != "" {
		bkRef = fmt.Sprintf("Ibu/Bapak %s (Guru BK %s)", counselorName, className)
	}

	isFollowUp := false
	for _, m := range history {
		if strings.EqualFold(strings.TrimSpace(m.Role), "USER") {
			isFollowUp = true
			break
		}
	}

	lower := strings.ToLower(strings.TrimSpace(userMsg))
	trimmedClean := strings.Trim(lower, "!?., ")
	switch trimmedClean {
	case "hi", "hai", "halo", "hello", "hey", "p", "tes", "test", "assalamualaikum", "assalamu'alaikum", "permisi":
		return fmt.Sprintf("Halo %s! Ada hal yang ingin kamu ceritakan atau tanyakan hari ini? Kamu bebas bercerita dengan santai di sini.", name)
	}
	if isFollowUp {
		switch {
		case strings.Contains(lower, "takut") || strings.Contains(lower, "ancam") || strings.Contains(lower, "berani") || strings.Contains(lower, "laporkan"):
			return fmt.Sprintf(
				"Rasa takut untuk bercerita itu sangat bisa dipahami, terutama kalau kamu khawatir ada balasan dari pihak lain. Keselamatan dan ketenanganmu adalah hal yang paling utama.\n\n"+
					"Kamu tidak harus menghadapinya sendirian atau langsung berkonfrontasi. Kamu bisa mencatat waktu kejadian atau menyimpan bukti seperlunya, lalu menyampaikannya secara rahasia kepada %s atau orang dewasa yang kamu percaya.\n\n"+
					"Apakah ada satu guru atau wali kelas yang paling membuatmu merasa aman untuk diajak bicara secara tertutup?",
				bkRef,
			)
		case strings.Contains(lower, "penampilan") || strings.Contains(lower, "jelek") || strings.Contains(lower, "ejek") || strings.Contains(lower, "malu") || strings.Contains(lower, "bully"):
			return fmt.Sprintf(
				"Tidak ada satu pun orang yang pantas diejek atau direndahkan karena penampilannya. Ucapan buruk dari orang lain mencerminkan sikap mereka, bukan nilai dirimu.\n\n"+
					"Kalau kejadian itu terjadi berulang di sekolah, kamu berhak mendapatkan perlindungan. Ceritakan bagian mana yang paling sering terjadi atau siapa saja yang ada di dekatmu saat itu agar kita bisa memikirkan langkah aman bersama %s.",
				bkRef,
			)
		case strings.Contains(lower, "belajar") || strings.Contains(lower, "nilai") || strings.Contains(lower, "tugas") || strings.Contains(lower, "ujian"):
			return fmt.Sprintf(
				"Terima kasih sudah menjelaskan kelanjutannya. Supaya tidak terasa menumpuk sekaligus, coba pilih 1 hal paling mendesak saja untuk diselesaikan dalam 15–20 menit hari ini.\n\n"+
					"Kalau masih bingung dari mana memulainya, mata pelajaran atau bagian tugas mana yang saat ini paling membebani pikiranmu? Kamu juga bisa menjadwalkan diskusi santai dengan %s lewat tombol Booking di bawah.",
				bkRef,
			)
		case strings.Contains(lower, "keluarga") || strings.Contains(lower, "orang tua") || strings.Contains(lower, "rumah"):
			return fmt.Sprintf(
				"Situasi di rumah memang sering memengaruhi perasaan sepanjang hari di sekolah. Wajar sekali jika kamu merasa lelah memikirkannya sendirian.\n\n"+
					"Hal apa yang paling membuatmu merasa tertekan belakangan ini? Jika kamu butuh ruang aman untuk berbicara empat mata, %s siap mendengarkan dengan menjaga kerahasiaanmu.",
				bkRef,
			)
		default:
			return fmt.Sprintf(
				"Terima kasih sudah menceritakan hal ini lebih lanjut, %s. Aku mendengarkan ceritamu dengan serius.\n\n"+
					"Dari situasi tersebut, bagian mana yang saat ini paling membuatmu tidak nyaman atau paling ingin segera kamu temukan jalan keluarnya? Jika kamu siap bercerita langsung, %s juga bisa mendampingimu lewat menu 'Booking Pertemuan Tatap Muka'.",
				name, bkRef,
			)
		}
	}

	topicHint := "mengelola perasaan dan mencari langkah tenang yang paling nyaman untukmu"
	followQuestion := "Hal apa yang paling membuatmu kepikiran sejak kejadian ini terjadi?"
	if strings.Contains(lower, "belajar") || strings.Contains(lower, "nilai") || strings.Contains(lower, "tugas") || strings.Contains(lower, "ujian") {
		topicHint = "menyusun target belajar kecil 20 menit per hari dan berdiskusi dengan guru mata pelajaran atau wali kelas"
		followQuestion = "Mata pelajaran atau bagian mana yang saat ini terasa paling sulit bagimu?"
	} else if strings.Contains(lower, "teman") || strings.Contains(lower, "bully") || strings.Contains(lower, "ejek") || strings.Contains(lower, "berantem") || strings.Contains(lower, "penampilan") {
		topicHint = "menjaga jarak aman sementara, tidak membalas ejekan, dan menceritakan kronologinya kepada wali kelas atau Guru BK"
		followQuestion = "Sejak kapan kejadian ini berlangsung, dan apakah ada teman dekat atau guru yang sudah mengetahuinya?"
	} else if strings.Contains(lower, "keluarga") || strings.Contains(lower, "orang tua") || strings.Contains(lower, "rumah") {
		topicHint = "menenangkan diri sejenak dan menuliskan hal utama yang ingin kamu sampaikan secara tenang"
		followQuestion = "Bagaimana perasaanmu saat berada di sekolah dibanding saat di rumah akhir-akhir ini?"
	}

	return fmt.Sprintf(
		"Halo %s, terima kasih sudah berani bercerita di ruang konseling ini. Apa yang sedang kamu rasakan wajar untuk diperhatikan.\n\n"+
			"Sebagai langkah awal yang aman, kamu bisa mencoba %s. %s\n\n"+
			"Jika kamu ingin pendampingan langsung dan rahasia, kamu juga selalu bisa menjadwalkan pertemuan tatap muka bersama %s.",
		name, topicHint, followQuestion, bkRef,
	)
}

func BuildEmpatheticFallbackReply(studentName, className, counselorName, userMsg string) string {
	return BuildContextualFallbackReply(studentName, className, counselorName, nil, userMsg)
}
