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

func (p *GeminiProvider) DetectTemplateSchema(
	ctx context.Context,
	req domain.DetectTemplateSchemaRequest,
) (*domain.TemplateSchema, domain.TokenUsage, bool, string, error) {
	var zeroUsage domain.TokenUsage
	if strings.TrimSpace(p.apiKey) == "" {
		return req.BaseSchema, zeroUsage, false, "Skema kolom dideteksi secara lokal dari struktur dokumen (0 token).", nil
	}

	model := p.ModelForAction(domain.AIActionAdminTemplate)
	url := fmt.Sprintf("%s/%s:generateContent?key=%s", p.endpoint, model, p.apiKey)

	outline := strings.TrimSpace(req.OutlineSummary)
	if len(outline) > 6000 {
		outline = outline[:6000]
	}

	prompt := fmt.Sprintf(
		`Anda adalah analis kurikulum SMP Negeri 1 Prambon (Kurikulum Merdeka).
Tugas: Rapikan skema kolom untuk template perangkat pembelajaran sekolah berbasis DOCX.
Nama Template: %s
Jenis Dokumen: %s
Mode Template: %s

Ringkasan Struktur Dokumen:
%s

Keluarkan JSON ketat sesuai struktur:
{
  "version": 1,
  "mode": "%s",
  "sections": [
    {
      "key": "snake_case",
      "title": "Judul Bagian Berbahasa Indonesia",
      "description": "Deskripsi singkat",
      "fields": [
        {
          "key": "snake_case_unik",
          "label": "Label Kolom",
          "type": "teks|paragraf|daftar|tabel",
          "required": true,
          "source": "ai|manual|master:sekolah|master:mapel|master:guru|master:kelas|master:tingkat|master:tahun_ajaran|master:semester|master:alokasi_jp",
          "ai_hint": "Panduan singkat untuk AI saat mengisi kolom ini",
          "columns": [{"key":"kolom_1","label":"Judul Kolom"}]
        }
      ]
    }
  ]
}
Aturan:
- Semua judul, label, dan panduan harus berbahasa Indonesia.
- Gunakan source "master:*" untuk identitas (mapel, guru, kelas, tingkat, tahun_ajaran, semester, alokasi_jp, sekolah).
- Jika mode "placeholder", PERTAHANKAN kunci kolom sesuai placeholder yang terdeteksi.`,
		strings.TrimSpace(req.TemplateName),
		strings.TrimSpace(req.DocType),
		strings.TrimSpace(req.Mode),
		outline,
		strings.TrimSpace(req.Mode),
	)

	payload := map[string]interface{}{
		"contents": []map[string]interface{}{
			{
				"role":  "user",
				"parts": []map[string]string{{"text": prompt}},
			},
		},
		"generationConfig": map[string]interface{}{
			"temperature":      0.2,
			"maxOutputTokens":  2048,
			"responseMimeType": "application/json",
		},
	}

	rawBody, err := json.Marshal(payload)
	if err != nil {
		return req.BaseSchema, zeroUsage, false, "Skema kolom menggunakan hasil parser dokumen lokal (0 token).", nil
	}

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(rawBody))
	if err != nil {
		return req.BaseSchema, zeroUsage, false, "Skema kolom menggunakan hasil parser dokumen lokal (0 token).", nil
	}
	httpReq.Header.Set("Content-Type", "application/json")

	resp, err := p.httpClient.Do(httpReq)
	if err != nil {
		return req.BaseSchema, zeroUsage, false, fmt.Sprintf("Koneksi AI gagal (%v); menggunakan hasil parser dokumen lokal (0 token).", err), nil
	}
	defer resp.Body.Close()

	respBytes, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return req.BaseSchema, zeroUsage, false, fmt.Sprintf("Layanan AI HTTP %d; menggunakan hasil parser dokumen lokal (0 token).", resp.StatusCode), nil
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
		return req.BaseSchema, zeroUsage, false, "Respons AI tidak terbaca; menggunakan hasil parser dokumen lokal (0 token).", nil
	}

	usage := domain.TokenUsage{
		InputTokens:  geminiResp.UsageMetadata.PromptTokenCount,
		OutputTokens: geminiResp.UsageMetadata.CandidatesTokenCount,
		TotalTokens:  geminiResp.UsageMetadata.TotalTokenCount,
	}
	if usage.TotalTokens <= 0 {
		usage.TotalTokens = usage.InputTokens + usage.OutputTokens
	}

	cleanText := stripMarkdownJSONFence(geminiResp.Candidates[0].Content.Parts[0].Text)
	var schema domain.TemplateSchema
	if err := json.Unmarshal([]byte(cleanText), &schema); err != nil {
		return req.BaseSchema, usage, false, "Format skema AI tidak valid JSON; menggunakan hasil parser dokumen lokal.", nil
	}

	schema.Mode = req.Mode
	if len(req.DetectedPlaceholders) > 0 {
		schema.DetectedPlaceholders = req.DetectedPlaceholders
	}
	if err := domain.ValidateAndNormalizeTemplateSchema(&schema); err != nil {
		return req.BaseSchema, usage, false, "Skema AI tidak lengkap; menggunakan hasil parser dokumen lokal.", nil
	}

	return &schema, usage, true, "Skema kolom template berhasil dideteksi AI (0 poin kuota guru).", nil
}
