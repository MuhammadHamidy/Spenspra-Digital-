package ai

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
)

func TestAssistantChat_ParsesStrictContractAndValidatesPartialPatch(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{
			"candidates": [{"content": {"parts": [{"text": "{\"balasan\":\"Metode sudah saya ubah ke debat terstruktur. Ada lagi?\",\"pilihan_cepat\":[\"Sudah cukup\",\"Ubah asesmen\",\"  \",\"Opsi 3\",\"Opsi 4\",\"Opsi 5\"],\"perubahan_rancangan\":{\"komponen\":{\"metode\":\"Debat terstruktur pendek\"}}}"}]}}],
			"usageMetadata": {"promptTokenCount": 80, "candidatesTokenCount": 40, "totalTokenCount": 120}
		}`))
	}))
	defer srv.Close()

	p := &GeminiProvider{
		provider:   "gemini",
		model:      "gemini-3-flash-preview",
		chatModel:  "gemini-3.1-flash-lite",
		apiKey:     "dummy-key",
		endpoint:   srv.URL,
		httpClient: srv.Client(),
	}

	base := domain.DraftRancangan{
		DocType: domain.DocTypeModulAjar,
		Title:   "Modul Ajar Informatika Kelas 7",
		Identitas: domain.DraftIdentitas{
			Sekolah: "SMP Negeri 1 Prambon",
			Guru:    "Hamid",
			NIP:     "12345",
			Mapel:   "Informatika",
			Tingkat: "7",
		},
		CP: domain.DraftCP{
			Status: "found",
			Ref:    "Kepka BSKAP 046/H/KR/2025",
			Text:   "CP Resmi Informatika",
		},
		Tujuan: "Tujuan awal tidak boleh berubah",
		Komponen: domain.DraftKomponen{
			Model:  "PBL",
			Metode: "Diskusi kelompok",
		},
	}

	reply, usage, fromAI, _, err := p.AssistantChat(context.Background(), domain.AssistantChatInput{
		Draft:   base,
		Message: "Ubah metodenya jadi debat terstruktur",
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !fromAI {
		t.Fatalf("expected fromAI=true")
	}
	if usage.TotalTokens != 120 {
		t.Fatalf("expected total tokens 120, got %+v", usage)
	}
	if len(reply.PilihanCepat) != 4 {
		t.Fatalf("expected pilihan_cepat capped at 4 valid entries, got %v", reply.PilihanCepat)
	}

	merged, changed := domain.ApplyDraftPatch(base, reply.PerubahanRancangan)
	if len(changed) != 1 || changed[0] != "komponen" {
		t.Fatalf("expected only komponen changed, got %v", changed)
	}
	if merged.Komponen.Metode != "Debat terstruktur pendek" {
		t.Fatalf("expected updated metode, got %q", merged.Komponen.Metode)
	}
	if merged.Komponen.Model != "PBL" || merged.Tujuan != "Tujuan awal tidak boleh berubah" || merged.CP.Text != "CP Resmi Informatika" {
		t.Fatalf("untouched fields or official CP must remain intact: %+v", merged)
	}
}

func TestAssistantChat_FallbackDoesNotForgeCP(t *testing.T) {
	p := &GeminiProvider{provider: "gemini", model: "gemini-3.1-flash-lite", apiKey: ""}
	reply, _, fromAI, _, err := p.AssistantChat(context.Background(), domain.AssistantChatInput{
		Draft: domain.DraftRancangan{
			DocType: domain.DocTypeModulAjar,
			CP:      domain.DraftCP{Status: "missing"},
		},
		Message: "Seni Budaya 7",
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if fromAI {
		t.Fatalf("expected fromAI=false when apiKey is empty")
	}
	merged, _ := domain.ApplyDraftPatch(domain.DraftRancangan{CP: domain.DraftCP{Status: "missing"}}, reply.EffectiveProposal())
	if merged.CP.Status != "missing" || merged.CP.Text != "" {
		t.Fatalf("AI patch must never fabricate CP, got %+v", merged.CP)
	}
	if reply.EffectiveProposal() != nil {
		t.Fatalf("free question in fallback mode must not propose draft changes, got %+v", reply.EffectiveProposal())
	}
}

func TestAssistantChat_UsulanPerubahanContract(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{
			"candidates": [{"content": {"parts": [{"text": "{\"balasan\":\"Ini usulan baris ATP untuk Anda tinjau.\",\"usulan_perubahan\":{\"atp_rows\":[{\"elemen\":\"Menulis\",\"tp\":\"Menulis laporan\",\"materi\":\"Teks Laporan\",\"total_jp\":20,\"summative_jp\":2}]}}"}]}}],
			"usageMetadata": {"promptTokenCount": 50, "candidatesTokenCount": 30, "totalTokenCount": 80}
		}`))
	}))
	defer srv.Close()

	p := &GeminiProvider{
		provider:   "gemini",
		model:      "gemini-3-flash-preview",
		chatModel:  "gemini-3.1-flash-lite",
		apiKey:     "dummy-key",
		endpoint:   srv.URL,
		httpClient: srv.Client(),
	}
	reply, _, fromAI, _, err := p.AssistantChat(context.Background(), domain.AssistantChatInput{
		Draft:   domain.DraftRancangan{DocType: domain.DocTypePaket},
		Message: "Usulkan 1 baris ATP",
	})
	if err != nil || !fromAI {
		t.Fatalf("unexpected err=%v fromAI=%v", err, fromAI)
	}
	prop := reply.EffectiveProposal()
	if !domain.HasProposal(prop) || len(prop.ATPRows) != 1 || prop.ATPRows[0].TotalJP != 20 {
		t.Fatalf("expected 1 ATP proposal row, got %+v", prop)
	}
	if len(prop.SKLRows) != 0 {
		t.Fatalf("ATP proposal must not touch SKL rows")
	}
}

func TestAssistantChat_RetriesOnceWhenProposalIncomplete(t *testing.T) {
	calls := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		w.Header().Set("Content-Type", "application/json")
		if calls == 1 {
			_, _ = w.Write([]byte(`{
				"candidates": [{"content": {"parts": [{"text": "{\"balasan\":\"Ini usulan awal ATP.\",\"usulan_perubahan\":{\"atp_rows\":[{\"materi\":\"Teks Deskripsi\"}]}}"}]}}],
				"usageMetadata": {"promptTokenCount": 40, "candidatesTokenCount": 20, "totalTokenCount": 60}
			}`))
			return
		}
		_, _ = w.Write([]byte(`{
			"candidates": [{"content": {"parts": [{"text": "{\"balasan\":\"Berikut usulan lengkap ATP dan SKL.\",\"usulan_perubahan\":{\"atp_rows\":[{\"id\":\"atp-1\",\"urutan\":1,\"elemen\":\"Menyimak\",\"materi\":\"Teks Deskripsi\",\"tp\":\"Menganalisis teks deskripsi\",\"iktp\":\"Menentukan ide pokok\",\"penilaian\":\"Tes tulis\",\"total_jp\":16,\"summative_jp\":2,\"semester\":\"Ganjil\"}],\"skl_rows\":[{\"id\":\"skl-1\",\"elemen\":\"Menyimak\",\"materi\":\"Teks Deskripsi\",\"tp\":\"Menganalisis teks deskripsi\",\"iktp\":\"Menentukan ide pokok\",\"penilaian\":\"Tes tulis\",\"profil_lulusan\":[\"Penalaran kritis\",\"Komunikasi\"]}]}}"}]}}],
			"usageMetadata": {"promptTokenCount": 70, "candidatesTokenCount": 60, "totalTokenCount": 130}
		}`))
	}))
	defer srv.Close()

	p := &GeminiProvider{
		provider:   "gemini",
		model:      "gemini-3-flash-preview",
		chatModel:  "gemini-3.1-flash-lite",
		apiKey:     "dummy-key",
		endpoint:   srv.URL,
		httpClient: srv.Client(),
	}
	reply, usage, fromAI, notice, err := p.AssistantChat(context.Background(), domain.AssistantChatInput{
		Draft:   domain.DraftRancangan{DocType: domain.DocTypePaket},
		Message: "Buatkan ATP dan SKL Bahasa Indonesia kelas 7",
	})
	if err != nil || !fromAI {
		t.Fatalf("unexpected err=%v fromAI=%v", err, fromAI)
	}
	if calls != 2 {
		t.Fatalf("expected exactly 2 calls (initial + 1 retry), got %d", calls)
	}
	if usage.TotalTokens != 190 {
		t.Fatalf("expected summed tokens 190, got %+v", usage)
	}
	if notice != "" {
		t.Fatalf("expected empty notice after successful retry, got %q", notice)
	}
	prop := reply.EffectiveProposal()
	if len(prop.ATPRows) != 1 || prop.ATPRows[0].Elemen != "Menyimak" || prop.ATPRows[0].TotalJP != 16 {
		t.Fatalf("expected complete ATP row after retry, got %+v", prop.ATPRows)
	}
	if len(prop.SKLRows) != 1 || len(prop.SKLRows[0].ProfilLulusan) != 2 {
		t.Fatalf("expected complete SKL row after retry, got %+v", prop.SKLRows)
	}
}

func TestAssistantChat_NotifiesTeacherIfStillIncompleteAfterRetry(t *testing.T) {
	calls := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{
			"candidates": [{"content": {"parts": [{"text": "{\"balasan\":\"Ini usulan awal ATP.\",\"usulan_perubahan\":{\"atp_rows\":[{\"materi\":\"Teks Deskripsi\"}]}}"}]}}],
			"usageMetadata": {"promptTokenCount": 30, "candidatesTokenCount": 15, "totalTokenCount": 45}
		}`))
	}))
	defer srv.Close()

	p := &GeminiProvider{
		provider:   "gemini",
		model:      "gemini-3-flash-preview",
		chatModel:  "gemini-3.1-flash-lite",
		apiKey:     "dummy-key",
		endpoint:   srv.URL,
		httpClient: srv.Client(),
	}
	reply, _, fromAI, notice, err := p.AssistantChat(context.Background(), domain.AssistantChatInput{
		Draft:   domain.DraftRancangan{DocType: domain.DocTypePaket},
		Message: "Buatkan ATP Bahasa Indonesia kelas 7",
	})
	if err != nil || !fromAI {
		t.Fatalf("unexpected err=%v fromAI=%v", err, fromAI)
	}
	if calls != 2 {
		t.Fatalf("expected exactly 2 calls, got %d", calls)
	}
	if !strings.Contains(reply.Balasan, "belum lengkap") || !strings.Contains(reply.Balasan, "Baris ATP #1") {
		t.Fatalf("expected reply to inform teacher of missing columns, got %q", reply.Balasan)
	}
	if !strings.Contains(notice, "belum lengkap") {
		t.Fatalf("expected notice about incomplete columns, got %q", notice)
	}
}

func TestAssistantChat_UsesGoogleSearchToolAndExtractsSources(t *testing.T) {
	var sawSearchTool bool
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		if strings.Contains(string(body), `"google_search"`) {
			sawSearchTool = true
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{
			"candidates": [{
				"content": {"parts": [{"text": "{\"balasan\":\"Ini ringkasan berita terbaru pendidikan 2026.\",\"usulan_perubahan\":null}"}]},
				"groundingMetadata": {
					"groundingChunks": [
						{"web": {"uri": "https://kemendikdasmen.go.id/berita-2026", "title": "Kemendikdasmen"}},
						{"web": {"uri": "https://kemendikdasmen.go.id/berita-2026", "title": "Duplikat"}},
						{"web": {"uri": "https://www.antaranews.com/pendidikan", "title": "ANTARA News"}}
					]
				}
			}],
			"usageMetadata": {"promptTokenCount": 50, "candidatesTokenCount": 25, "totalTokenCount": 75}
		}`))
	}))
	defer srv.Close()

	p := &GeminiProvider{
		provider:   "gemini",
		model:      "gemini-3-flash-preview",
		chatModel:  "gemini-3.1-flash-lite",
		apiKey:     "dummy-key",
		endpoint:   srv.URL,
		httpClient: srv.Client(),
	}
	reply, _, fromAI, _, err := p.AssistantChat(context.Background(), domain.AssistantChatInput{
		Draft:   domain.DraftRancangan{DocType: domain.DocTypePaket},
		Message: "Cari berita terbaru pendidikan 2026",
	})
	if err != nil || !fromAI {
		t.Fatalf("unexpected err=%v fromAI=%v", err, fromAI)
	}
	if !sawSearchTool {
		t.Fatalf("expected request payload to include google_search tool")
	}
	if !reply.UsedWebSearch || len(reply.Sources) != 2 {
		t.Fatalf("expected UsedWebSearch=true and 2 deduplicated sources, got used=%v sources=%+v", reply.UsedWebSearch, reply.Sources)
	}
	if reply.EffectiveProposal() != nil {
		t.Fatalf("general web search answer must not propose draft changes")
	}
}

func TestAssistantChat_DisablesGoogleSearchForCPAndCalendarQueries(t *testing.T) {
	var sawSearchTool bool
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		if strings.Contains(string(body), `"google_search"`) {
			sawSearchTool = true
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{
			"candidates": [{"content": {"parts": [{"text": "{\"balasan\":\"CP resmi belum tersedia di database sekolah.\",\"usulan_perubahan\":null}"}]}}],
			"usageMetadata": {"promptTokenCount": 30, "candidatesTokenCount": 15, "totalTokenCount": 45}
		}`))
	}))
	defer srv.Close()

	p := &GeminiProvider{
		provider:   "gemini",
		model:      "gemini-3-flash-preview",
		chatModel:  "gemini-3.1-flash-lite",
		apiKey:     "dummy-key",
		endpoint:   srv.URL,
		httpClient: srv.Client(),
	}
	reply, _, _, _, err := p.AssistantChat(context.Background(), domain.AssistantChatInput{
		Draft:        domain.DraftRancangan{DocType: domain.DocTypePaket, CP: domain.DraftCP{Status: "missing"}},
		Message:      "Apa teks CP resmi Bahasa Indonesia Fase D?",
		UseWebSearch: true,
	})
	if err != nil {
		t.Fatalf("unexpected err=%v", err)
	}
	if sawSearchTool || reply.UsedWebSearch {
		t.Fatalf("google_search MUST be disabled for CP queries even when UseWebSearch=true")
	}
}

func TestAssistantChat_FallsBackToPlainTextSearchWhenSearchJSONUnsupported(t *testing.T) {
	calls := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		body, _ := io.ReadAll(r.Body)
		if strings.Contains(string(body), `"responseMimeType"`) {
			w.WriteHeader(http.StatusBadRequest)
			_, _ = w.Write([]byte(`{"error":{"message":"unsupported combination"}}`))
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{
			"candidates": [{
				"content": {"parts": [{"text": "Cuaca Surabaya hari ini cerah berawan."}]},
				"groundingMetadata": {
					"groundingChunks": [
						{"web": {"uri": "https://www.bmkg.go.id/cuaca", "title": "BMKG"}}
					]
				}
			}],
			"usageMetadata": {"promptTokenCount": 40, "candidatesTokenCount": 20, "totalTokenCount": 60}
		}`))
	}))
	defer srv.Close()

	p := &GeminiProvider{
		provider:   "gemini",
		model:      "gemini-3-flash-preview",
		chatModel:  "gemini-3.1-flash-lite",
		apiKey:     "dummy-key",
		endpoint:   srv.URL,
		httpClient: srv.Client(),
	}
	reply, _, fromAI, _, err := p.AssistantChat(context.Background(), domain.AssistantChatInput{
		Draft:   domain.DraftRancangan{DocType: domain.DocTypePaket},
		Message: "Cuaca Surabaya hari ini",
	})
	if err != nil || !fromAI {
		t.Fatalf("unexpected err=%v fromAI=%v", err, fromAI)
	}
	if calls != 2 || !reply.UsedWebSearch || len(reply.Sources) != 1 || !strings.Contains(reply.Balasan, "BMKG") && !strings.Contains(reply.Balasan, "Cuaca Surabaya") {
		t.Fatalf("unexpected fallback result calls=%d used=%v sources=%+v text=%q", calls, reply.UsedWebSearch, reply.Sources, reply.Balasan)
	}
}
