package ai

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
)

func TestDetectTemplateSchema_WithMockGeminiAndFallback(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		schemaPayload := `{"version":1,"mode":"structured_example","sections":[{"key":"identitas","title":"Identitas Sekolah","fields":[{"key":"mata_pelajaran","label":"Mata Pelajaran","type":"teks","required":true,"source":"master:mapel"}]},{"key":"inti","title":"Inti Bedah CP","fields":[{"key":"tujuan_pembelajaran","label":"Tujuan Pembelajaran","type":"tabel","required":true,"source":"ai","columns":[{"key":"kode_tp","label":"Kode TP"},{"key":"rumusan","label":"Rumusan TP"}]}]}]}`
		_ = json.NewEncoder(w).Encode(map[string]interface{}{
			"candidates": []map[string]interface{}{
				{"content": map[string]interface{}{"parts": []map[string]string{{"text": schemaPayload}}}},
			},
			"usageMetadata": map[string]int{
				"promptTokenCount":     140,
				"candidatesTokenCount": 90,
				"totalTokenCount":      230,
			},
		})
	}))
	defer srv.Close()

	t.Setenv("AI_API_KEY", "test-dummy-key")
	t.Setenv("AI_API_BASE_URL", srv.URL)
	t.Setenv("AI_MODEL_DOC", "gemini-2.5-flash")

	prov := NewGeminiProvider()
	base := &domain.TemplateSchema{
		Version: 1,
		Mode:    domain.TemplateModeStructuredExample,
		Sections: []domain.TemplateSection{
			{Key: "dasar", Title: "Dasar", Fields: []domain.TemplateField{{Key: "isi", Label: "Isi", Type: domain.FieldTypeParagraph, Source: domain.FieldSourceAI}}},
		},
	}

	got, usage, fromAI, _, err := prov.DetectTemplateSchema(context.Background(), domain.DetectTemplateSchemaRequest{
		TemplateName:   "Bedah CP",
		DocType:        domain.DocTypeBedahCP,
		Mode:           domain.TemplateModeStructuredExample,
		OutlineSummary: "Header Bedah CP",
		BaseSchema:     base,
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !fromAI || usage.TotalTokens != 230 || len(got.Sections) != 2 {
		t.Fatalf("expected AI-detected schema with 230 tokens and 2 sections, got fromAI=%v usage=%+v sections=%d", fromAI, usage, len(got.Sections))
	}

	// Fallback saat API key kosong
	t.Setenv("AI_API_KEY", "")
	t.Setenv("GEMINI_API_KEY", "")
	provLocal := NewGeminiProvider()
	gotLocal, usageLocal, fromAILocal, _, err := provLocal.DetectTemplateSchema(context.Background(), domain.DetectTemplateSchemaRequest{
		TemplateName: "Bedah CP",
		DocType:      domain.DocTypeBedahCP,
		Mode:         domain.TemplateModeStructuredExample,
		BaseSchema:   base,
	})
	if err != nil || fromAILocal || usageLocal.TotalTokens != 0 || gotLocal != base {
		t.Fatalf("expected local fallback schema with 0 tokens, got fromAI=%v tokens=%d", fromAILocal, usageLocal.TotalTokens)
	}
}
