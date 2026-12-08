package ai

import (
	"context"
	"testing"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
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

	reply, title, patch, tokens, fromAI, _, err := p.ChatAssist(context.Background(), req)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if fromAI {
		t.Fatalf("expected fromAI=false when apiKey empty")
	}
	if tokens != 0 {
		t.Fatalf("expected tokens=0, got %d", tokens)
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
