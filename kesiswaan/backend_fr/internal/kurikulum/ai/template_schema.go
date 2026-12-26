package ai

import (
	"context"
	"encoding/json"
	"fmt"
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

	outline := strings.TrimSpace(req.OutlineSummary)
	if len(outline) > 6000 {
		outline = outline[:6000]
	}

	prompt := fmt.Sprintf(
		`Anda adalah analis kurikulum sekolah (Kurikulum Merdeka).
Tugas: Rapikan skema kolom untuk template perangkat pembelajaran sekolah berbasis DOCX/XLSX.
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

	cleanText, usage, ok, notice := p.callGeminiJSON(ctx, domain.AIActionAdminTemplate, "", []map[string]interface{}{
		{
			"role":  "user",
			"parts": []map[string]string{{"text": prompt}},
		},
	}, 0.2, 2048)
	if !ok {
		if strings.TrimSpace(notice) == "" {
			notice = "Skema kolom menggunakan hasil parser dokumen lokal (0 token)."
		}
		return req.BaseSchema, usage, false, notice, nil
	}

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
