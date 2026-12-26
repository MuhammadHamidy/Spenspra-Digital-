package ai

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
)

func TestConsultativeAI_MockGeminiFlowAndMasterLock(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var body map[string]interface{}
		_ = json.NewDecoder(r.Body).Decode(&body)
		rawStr, _ := json.Marshal(body)
		s := string(rawStr)
		textResp := ""
		switch {
		case strings.Contains(s, "clarifying_questions"):
			textResp = `{"reply":"Topik algoritma cocok dengan pendekatan kontekstual. Bagaimana kesiapan kelas?","stage":"siap_susun","clarifying_questions":["Apakah siswa sudah mengenal diagram alir?"],"options":[{"id":"pbl","label":"Problem-Based Learning","category":"model","reason":"Mendorong pemecahan masalah nyata."}],"summary_decisions":{"topik_utama":"Algoritma"},"ready_to_fill":true}`
		case strings.Contains(s, "Daftar Kolom Template"):
			// Sengaja menyisipkan nama_mapel palsu dari AI untuk menguji master lock
			textResp = `{"values":{"mata_pelajaran":"Mapel Palsu AI","capaian_pembelajaran":"Memahami algoritma dasar","tujuan_pembelajaran":["TP 1","TP 2"]}}`
		case strings.Contains(s, "Kolom Target:"):
			textResp = `{"value":"Memahami algoritma dasar dengan studi kasus harian","explanation":"Ditambahkan contoh studi kasus harian."}`
		default:
			textResp = `{"score":92,"summary":"Perangkat konsisten antar bagian.","issues":[]}`
		}
		_ = json.NewEncoder(w).Encode(map[string]interface{}{
			"candidates": []map[string]interface{}{
				{"content": map[string]interface{}{"parts": []map[string]string{{"text": textResp}}}},
			},
			"usageMetadata": map[string]int{
				"promptTokenCount":     120,
				"candidatesTokenCount": 80,
				"totalTokenCount":      200,
			},
		})
	}))
	defer srv.Close()

	t.Setenv("AI_API_KEY", "dummy-test-key")
	t.Setenv("AI_API_BASE_URL", srv.URL)
	t.Setenv("AI_MODEL_CHAT", "gemini-2.5-flash-lite")
	t.Setenv("AI_MODEL_DOC", "gemini-2.5-flash")

	prov := NewGeminiProvider()
	schema := &domain.TemplateSchema{
		Version: 1,
		Mode:    domain.TemplateModePlaceholder,
		Sections: []domain.TemplateSection{
			{
				Key:   "identitas",
				Title: "Identitas",
				Fields: []domain.TemplateField{
					{Key: "mata_pelajaran", Label: "Mata Pelajaran", Type: domain.FieldTypeText, Required: true, Source: domain.FieldSourceMasterMapel},
				},
			},
			{
				Key:   "inti",
				Title: "Inti",
				Fields: []domain.TemplateField{
					{Key: "capaian_pembelajaran", Label: "CP", Type: domain.FieldTypeParagraph, Required: true, Source: domain.FieldSourceAI},
					{Key: "tujuan_pembelajaran", Label: "TP", Type: domain.FieldTypeList, Required: true, Source: domain.FieldSourceAI},
				},
			},
		},
	}

	bOut, bUsage, fromAI, _, err := prov.ConsultativeBrainstorm(context.Background(), domain.BrainstormInput{
		Session:     domain.AISession{SubjectCode: "INF", SubjectName: "Informatika", GradeLevel: "7"},
		Schema:      schema,
		UserMessage: "Saya mau buat modul algoritma",
	})
	if err != nil || !fromAI || bUsage.TotalTokens != 200 || !bOut.ReadyToFill || len(bOut.Options) == 0 {
		t.Fatalf("unexpected brainstorm result: %+v usage=%+v fromAI=%v err=%v", bOut, bUsage, fromAI, err)
	}

	fOut, fUsage, fromAI2, _, err := prov.FillTemplate(context.Background(), domain.FillTemplateInput{
		Session:        domain.AISession{SubjectCode: "INF", SubjectName: "Informatika"},
		Schema:         schema,
		MasterDefaults: map[string]string{domain.FieldSourceMasterMapel: "Informatika Asli Master"},
	})
	if err != nil || !fromAI2 || fUsage.TotalTokens != 200 {
		t.Fatalf("unexpected FillTemplate result: usage=%+v fromAI=%v err=%v", fUsage, fromAI2, err)
	}
	if fOut.Values["mata_pelajaran"] != "Informatika Asli Master" {
		t.Fatalf("expected master lock to preserve master subject name, got %v", fOut.Values["mata_pelajaran"])
	}

	rOut, _, fromAI3, _, err := prov.ReviseTemplateField(context.Background(), domain.ReviseFieldInput{
		Field:        schema.Sections[1].Fields[0],
		CurrentValue: "Lama",
		Instruction:  "Tambah studi kasus",
	})
	if err != nil || !fromAI3 || !strings.Contains(rOut.Value.(string), "studi kasus") {
		t.Fatalf("unexpected ReviseTemplateField result: %+v err=%v", rOut, err)
	}

	rep, _, fromAI4, _, err := prov.CheckConsistency(context.Background(), domain.ConsistencyInput{
		Schema: schema,
		Values: fOut.Values,
	})
	if err != nil || !fromAI4 || rep.Score != 92 {
		t.Fatalf("unexpected CheckConsistency result: %+v err=%v", rep, err)
	}
}

func TestConsultativeAI_LocalFallbacksWithoutKey(t *testing.T) {
	t.Setenv("AI_API_KEY", "")
	t.Setenv("GEMINI_API_KEY", "")
	prov := NewGeminiProvider()

	out, usage, fromAI, _, err := prov.ConsultativeBrainstorm(context.Background(), domain.BrainstormInput{
		Session: domain.AISession{SubjectName: "Matematika", GradeLevel: "8"},
	})
	if err != nil || fromAI || usage.TotalTokens != 0 || len(out.ClarifyingQuestions) == 0 || len(out.Options) == 0 {
		t.Fatalf("expected consultative local fallback with questions & options, got %+v", out)
	}

	dlSchema := domain.BuildDeepLearningModulAjarSchema(domain.DocTypeModulAjar)
	fillOut, fUsage, fFromAI, _, fErr := prov.FillTemplate(context.Background(), domain.FillTemplateInput{
		Session: domain.AISession{
			DocType:     domain.DocTypeModulAjar,
			SubjectCode: "BIND",
			SubjectName: "Bahasa Indonesia",
			GradeLevel:  "9",
			GuruName:    "M. Miftakul Bashori, S.Pd.",
			Topic:       "Teks Diskusi",
		},
		Schema: dlSchema,
		MasterDefaults: map[string]string{
			domain.FieldSourceMasterMapel:   "Bahasa Indonesia",
			domain.FieldSourceMasterGuru:    "M. Miftakul Bashori, S.Pd.",
			domain.FieldSourceMasterTingkat: "Kelas IX / Fase D",
		},
		ExistingValues: map[string]interface{}{
			"jumlah_pertemuan": "4",
		},
	})
	if fErr != nil || fFromAI || fUsage.TotalTokens != 0 {
		t.Fatalf("expected 0-token local Deep Learning fill fallback, err=%v fromAI=%v usage=%+v", fErr, fFromAI, fUsage)
	}
	langkah, okLangkah := fillOut.Values["langkah_pertemuan"].([]map[string]string)
	lkpd, okLKPD := fillOut.Values["lampiran_lkpd"].([]map[string]string)
	if !okLangkah || len(langkah) != 4 {
		t.Fatalf("expected 4 meeting steps matching jumlah_pertemuan=4, got %T len=%d", fillOut.Values["langkah_pertemuan"], len(langkah))
	}
	if !okLKPD || len(lkpd) != 4 {
		t.Fatalf("expected 4 LKPD matching jumlah_pertemuan=4, got %T len=%d", fillOut.Values["lampiran_lkpd"], len(lkpd))
	}
	if _, ok := fillOut.Values["rubrik_produk"]; !ok {
		t.Fatalf("expected rubrik_produk in Deep Learning filled values")
	}
}
