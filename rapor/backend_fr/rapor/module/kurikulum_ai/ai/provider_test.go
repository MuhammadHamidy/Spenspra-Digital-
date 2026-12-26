package ai

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/rapor/rapor-be/rapor/module/kurikulum_ai/domain"
)

func TestChatAssist_GreetingAsksClarificationWithEmptyPatch(t *testing.T) {
	p := &GeminiProvider{provider: "gemini", model: "gemini-2.5-flash", apiKey: ""}
	req := domain.ChatAssistRequest{
		DocType:     domain.DocTypeRPP,
		SubjectCode: "MAT",
		SubjectName: "Matematika",
		GradeLevel:  "7",
		Semester:    "GANJIL",
		Messages: []domain.ChatAssistMessage{
			{Role: "user", Content: "Halo, bantu saya menyusun RPP"},
		},
	}

	reply, title, patch, usage, fromAI, _, err := p.ChatAssist(context.Background(), req)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if fromAI {
		t.Fatalf("expected fromAI=false when apiKey empty")
	}
	if usage.TotalTokens != 0 {
		t.Fatalf("expected tokens=0, got %+v", usage)
	}
	if reply == "" {
		t.Fatalf("expected non-empty reply")
	}
	if title != "" {
		t.Fatalf("expected empty suggestedTitle on greeting, got %q", title)
	}
	if len(patch) != 0 {
		t.Fatalf("expected empty patch on greeting, got %v", patch)
	}
}

func TestChatAssist_TopicAndSectionsPopulatesPatch(t *testing.T) {
	p := &GeminiProvider{provider: "gemini", model: "gemini-2.5-flash", apiKey: ""}
	req := domain.ChatAssistRequest{
		DocType:     domain.DocTypeModulAjar,
		SubjectCode: "MAT",
		SubjectName: "Matematika",
		GradeLevel:  "7",
		Semester:    "GANJIL",
		Messages: []domain.ChatAssistMessage{
			{Role: "user", Content: "Buatkan CP, TP, dan langkah pembelajaran tentang Persamaan Linear Satu Variabel"},
		},
	}

	reply, title, patch, _, _, _, err := p.ChatAssist(context.Background(), req)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if reply == "" {
		t.Fatalf("expected non-empty reply")
	}
	if title == "" {
		t.Fatalf("expected non-empty suggestedTitle when CurrentTitle is empty")
	}
	requiredKeys := []string{
		"identitas",
		"capaian_pembelajaran",
		"tujuan_pembelajaran",
		"kegiatan_awal",
		"kegiatan_inti",
		"kegiatan_penutup",
	}
	for _, k := range requiredKeys {
		if _, ok := patch[k]; !ok {
			t.Fatalf("expected key %q in patch, got %v", k, patch)
		}
	}
}

func TestSanitizeTeachingContentPatch_FiltersDisallowedAndInvalidFields(t *testing.T) {
	raw := map[string]interface{}{
		"foo":                  "bar",
		"unknown_nested":       map[string]interface{}{"x": 1},
		"capaian_pembelajaran": "  Memahami konsep bilangan bulat  ",
		"identitas": map[string]interface{}{
			"materi_pokok": "Bilangan Bulat",
			"hacked_key":   "should be dropped",
		},
		"bobot_penilaian": []map[string]interface{}{
			{"component_code": "UH", "component_label": "UH", "weight_pct": 50, "source_type": "CBT_UH"},
		},
	}

	sanitized := sanitizeTeachingContentPatch(raw)
	if _, ok := sanitized["foo"]; ok {
		t.Fatalf("disallowed key foo should be stripped")
	}
	if _, ok := sanitized["unknown_nested"]; ok {
		t.Fatalf("disallowed key unknown_nested should be stripped")
	}
	if _, ok := sanitized["bobot_penilaian"]; ok {
		t.Fatalf("invalid bobot_penilaian (sum != 100) should be dropped")
	}
	if sanitized["capaian_pembelajaran"] != "Memahami konsep bilangan bulat" {
		t.Fatalf("unexpected capaian_pembelajaran: %v", sanitized["capaian_pembelajaran"])
	}
	ident, ok := sanitized["identitas"].(map[string]string)
	if !ok {
		t.Fatalf("expected identitas map[string]string, got %T", sanitized["identitas"])
	}
	if ident["materi_pokok"] != "Bilangan Bulat" {
		t.Fatalf("unexpected materi_pokok: %v", ident)
	}
	if _, hasHacked := ident["hacked_key"]; hasHacked {
		t.Fatalf("disallowed identitas key hacked_key should be stripped")
	}
}

func TestNewGeminiProvider_ModelSelectionAndFallback(t *testing.T) {
	t.Setenv("AI_MODEL_DOC", "gemini-2.5-flash")
	t.Setenv("AI_MODEL_CHAT", "gemini-2.5-flash-lite")
	p := NewGeminiProvider()
	if got := p.ModelForAction(domain.AIActionChatRingan); got != "gemini-2.5-flash-lite" {
		t.Fatalf("expected AI_MODEL_CHAT for chat_ringan, got %q", got)
	}
	if got := p.ModelForAction(domain.AIActionIsiTemplate); got != "gemini-2.5-flash" {
		t.Fatalf("expected AI_MODEL_DOC for isi_template, got %q", got)
	}

	t.Setenv("AI_MODEL_CHAT", "")
	p2 := NewGeminiProvider()
	if got := p2.ModelForAction(domain.AIActionChatRingan); got != "gemini-2.5-flash" {
		t.Fatalf("expected fallback to AI_MODEL_DOC when AI_MODEL_CHAT empty, got %q", got)
	}
}

func TestChatAssist_ParsesRealUsageMetadataAndUsesChatModel(t *testing.T) {
	var hitPath string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hitPath = r.URL.Path
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{
			"candidates": [{"content": {"parts": [{"text": "{\"reply\":\"Siap, mari bahas tujuan pembelajaran.\",\"suggested_title\":\"\",\"patch\":{}}"}]}}],
			"usageMetadata": {"promptTokenCount": 145, "candidatesTokenCount": 55, "totalTokenCount": 200}
		}`))
	}))
	defer srv.Close()

	p := &GeminiProvider{
		provider:   "gemini",
		model:      "gemini-2.5-flash",
		chatModel:  "gemini-2.5-flash-lite",
		apiKey:     "test-dummy-key",
		endpoint:   srv.URL,
		httpClient: srv.Client(),
	}

	reply, _, _, usage, fromAI, _, err := p.ChatAssist(context.Background(), domain.ChatAssistRequest{
		DocType:     domain.DocTypeRPP,
		SubjectCode: "INF",
		SubjectName: "Informatika",
		GradeLevel:  "7",
		Semester:    "GANJIL",
		Messages:    []domain.ChatAssistMessage{{Role: "user", Content: "Halo"}},
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !fromAI || reply == "" {
		t.Fatalf("expected fromAI=true with non-empty reply, got fromAI=%v reply=%q", fromAI, reply)
	}
	if !strings.Contains(hitPath, "gemini-2.5-flash-lite:generateContent") {
		t.Fatalf("expected chat request to hit AI_MODEL_CHAT, got path %q", hitPath)
	}
	if usage.InputTokens != 145 || usage.OutputTokens != 55 || usage.TotalTokens != 200 {
		t.Fatalf("expected real usageMetadata (145, 55, 200), got %+v", usage)
	}
}

func TestNewLocalOnlyProvider_IgnoresGeminiKeys(t *testing.T) {
	t.Setenv("GEMINI_API_KEY", "should-not-be-used")
	t.Setenv("AI_API_KEY", "should-not-be-used")
	p := NewLocalOnlyProvider()
	prov, model, ready := p.ProviderInfo()
	if ready {
		t.Fatalf("expected ready=false for local-only provider even when Gemini keys are set, got provider=%q model=%q", prov, model)
	}
	if prov != "local-only" {
		t.Fatalf("expected provider=local-only, got %q", prov)
	}
}
