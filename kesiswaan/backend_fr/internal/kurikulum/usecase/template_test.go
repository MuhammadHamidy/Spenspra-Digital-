package usecase

import (
	"archive/zip"
	"bytes"
	"context"
	"strings"
	"sync"
	"testing"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
	"github.com/spenspra/kesiswaan-be/internal/kurikulum/exporter"
)

type stubTemplateFullRepo struct {
	stubQuotaRepo
	tMu       sync.Mutex
	templates map[string]*domain.DocumentTemplate
	docs      map[string]*domain.TeachingDocument
}

func newStubTemplateFullRepo() *stubTemplateFullRepo {
	return &stubTemplateFullRepo{
		templates: make(map[string]*domain.DocumentTemplate),
		docs:      make(map[string]*domain.TeachingDocument),
	}
}

func (r *stubTemplateFullRepo) Create(_ context.Context, doc *domain.TeachingDocument) error {
	r.tMu.Lock()
	defer r.tMu.Unlock()
	cp := *doc
	r.docs[doc.ID] = &cp
	return nil
}

func (r *stubTemplateFullRepo) GetByID(_ context.Context, id string) (*domain.TeachingDocument, error) {
	r.tMu.Lock()
	defer r.tMu.Unlock()
	if d, ok := r.docs[id]; ok {
		cp := *d
		return &cp, nil
	}
	return nil, nil
}

func (r *stubTemplateFullRepo) Update(_ context.Context, doc *domain.TeachingDocument) error {
	r.tMu.Lock()
	defer r.tMu.Unlock()
	cp := *doc
	r.docs[doc.ID] = &cp
	return nil
}

func (r *stubTemplateFullRepo) ListTemplates(_ context.Context, f domain.TemplateFilter) ([]domain.DocumentTemplate, error) {
	r.tMu.Lock()
	defer r.tMu.Unlock()
	var out []domain.DocumentTemplate
	for _, t := range r.templates {
		if !f.IncludeAll && t.Status != domain.TemplateStatusPublished {
			continue
		}
		if f.Status != "" && !strings.EqualFold(t.Status, f.Status) {
			continue
		}
		if f.DocType != "" && !strings.EqualFold(t.DocType, f.DocType) {
			continue
		}
		out = append(out, *t)
	}
	return out, nil
}

func (r *stubTemplateFullRepo) GetTemplateByID(_ context.Context, id string) (*domain.DocumentTemplate, error) {
	r.tMu.Lock()
	defer r.tMu.Unlock()
	if t, ok := r.templates[id]; ok {
		cp := *t
		return &cp, nil
	}
	return nil, nil
}

func (r *stubTemplateFullRepo) CreateTemplate(_ context.Context, tpl *domain.DocumentTemplate) error {
	r.tMu.Lock()
	defer r.tMu.Unlock()
	cp := *tpl
	r.templates[tpl.ID] = &cp
	return nil
}

func (r *stubTemplateFullRepo) UpdateTemplate(_ context.Context, tpl *domain.DocumentTemplate) error {
	r.tMu.Lock()
	defer r.tMu.Unlock()
	cp := *tpl
	r.templates[tpl.ID] = &cp
	return nil
}

func (r *stubTemplateFullRepo) ClearDefaultTemplateForDocType(_ context.Context, docType, exceptID string) error {
	r.tMu.Lock()
	defer r.tMu.Unlock()
	for _, t := range r.templates {
		if strings.EqualFold(t.DocType, docType) && t.ID != exceptID {
			t.IsDefault = false
		}
	}
	return nil
}

func (r *stubTemplateFullRepo) CountDocumentsByTemplateID(_ context.Context, templateID string) (int64, error) {
	r.tMu.Lock()
	defer r.tMu.Unlock()
	var cnt int64
	for _, d := range r.docs {
		if d.TemplateID != nil && *d.TemplateID == templateID {
			cnt++
		}
	}
	return cnt, nil
}

func (r *stubTemplateFullRepo) DeleteTemplate(_ context.Context, id string) error {
	r.tMu.Lock()
	defer r.tMu.Unlock()
	delete(r.templates, id)
	return nil
}

func makeMiniPlaceholderDocx(t *testing.T) []byte {
	t.Helper()
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	files := map[string]string{
		"[Content_Types].xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
		"_rels/.rels":          `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
		"word/document.xml":    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>{{mata_pelajaran}} - {{ringkasan}}</w:t></w:r></w:p><w:sectPr/></w:body></w:document>`,
	}
	for name, val := range files {
		w, _ := zw.Create(name)
		_, _ = w.Write([]byte(val))
	}
	_ = zw.Close()
	return buf.Bytes()
}

func TestTemplateUseCase_UploadPublishPreviewExportAndSafeDelete(t *testing.T) {
	repo := newStubTemplateFullRepo()
	prov := &stubAIProvider{
		docModel: "gemini-2.5-flash",
		fromAI:   true,
		usage:    domain.TokenUsage{InputTokens: 200, OutputTokens: 120, TotalTokens: 320},
	}
	uc := NewUseCase(repo, prov, nil, nil, nil)

	docxBytes := makeMiniPlaceholderDocx(t)
	upRes, err := uc.UploadTemplate(context.Background(), "wakakur-1", domain.UploadTemplateRequest{
		Name:      "Template Resmi Informatika",
		DocType:   domain.DocTypeModulAjar,
		IsDefault: true,
	}, "modul_resmi.docx", docxBytes)
	if err != nil {
		t.Fatalf("UploadTemplate failed: %v", err)
	}
	if !upRes.DetectedByAI || upRes.TokensUsed != 320 {
		t.Fatalf("expected AI detection tokens recorded (320), got ai=%v tokens=%d", upRes.DetectedByAI, upRes.TokensUsed)
	}

	// Admin action biaya 0 poin untuk guru/wakakur
	q, _ := uc.GetAIQuota(context.Background(), "wakakur-1")
	if q.Monthly.UsedPoints != 0 {
		t.Fatalf("expected 0 points deducted for template upload, got %d", q.Monthly.UsedPoints)
	}

	// Sebelum PUBLISHED, guru biasa tidak melihat template draft, tetapi wakakur melihatnya
	guruList, _ := uc.ListTemplates(context.Background(), "GURU", domain.TemplateFilter{})
	if len(guruList) != 0 {
		t.Fatalf("expected 0 published templates for GURU, got %d", len(guruList))
	}
	wakakurList, _ := uc.ListTemplates(context.Background(), "WAKA_KURIKULUM", domain.TemplateFilter{})
	if len(wakakurList) != 1 {
		t.Fatalf("expected 1 draft template for WAKA_KURIKULUM, got %d", len(wakakurList))
	}

	// Terbitkan template
	updated, err := uc.UpdateTemplate(context.Background(), "wakakur-1", upRes.Template.ID, domain.UpdateTemplateRequest{
		Status: domain.TemplateStatusPublished,
	})
	if err != nil || updated.Status != domain.TemplateStatusPublished {
		t.Fatalf("expected PUBLISHED template, got %v err=%v", updated, err)
	}

	// Preview HTML & DOCX
	_, ctHTML, htmlBytes, err := uc.PreviewTemplate(context.Background(), updated.ID, domain.PreviewTemplateRequest{Format: "html"})
	if err != nil || !strings.Contains(ctHTML, "text/html") || len(htmlBytes) == 0 {
		t.Fatalf("preview html failed: ct=%s err=%v", ctHTML, err)
	}
	_, ctDOCX, docxPreview, err := uc.PreviewTemplate(context.Background(), updated.ID, domain.PreviewTemplateRequest{Format: "docx"})
	if err != nil || !strings.Contains(ctDOCX, "wordprocessingml") || len(docxPreview) == 0 {
		t.Fatalf("preview docx failed: ct=%s err=%v", ctDOCX, err)
	}

	// Dokumen yang memakai template harus mengekspor mengikuti template, sedangkan dokumen lama tanpa template tetap berjalan
	tplID := updated.ID
	docWithTpl, err := uc.CreateDocument(context.Background(), "guru-1", "Ibu Guru", domain.SaveDocumentRequest{
		SubjectCode: "INF",
		SubjectName: "Informatika",
		DocType:     domain.DocTypeModulAjar,
		Title:       "Modul Berpikir Komputasional",
		TemplateID:  &tplID,
		TemplateValues: map[string]interface{}{
			"ringkasan": "Ringkasan khusus template sekolah",
		},
	})
	if err != nil {
		t.Fatalf("CreateDocument with template failed: %v", err)
	}
	_, _, expHTML, _, err := uc.ExportDocument(context.Background(), docWithTpl.ID, "html")
	if err != nil || !strings.Contains(string(expHTML), "Ringkasan khusus template sekolah") {
		t.Fatalf("expected template export output to contain custom template value, err=%v", err)
	}

	legacyDoc, err := uc.CreateDocument(context.Background(), "guru-1", "Ibu Guru", domain.SaveDocumentRequest{
		SubjectCode: "IPA",
		SubjectName: "IPA",
		DocType:     domain.DocTypeRPP,
		Title:       "RPP Lama",
		Content: domain.TeachingDocumentContent{
			CapaianPembelajaran: "CP Lama Tetap Utuh",
		},
	})
	if err != nil {
		t.Fatalf("CreateDocument legacy failed: %v", err)
	}
	_, _, legacyHTML, _, err := uc.ExportDocument(context.Background(), legacyDoc.ID, "html")
	if err != nil || !strings.Contains(string(legacyHTML), "CP Lama Tetap Utuh") {
		t.Fatalf("legacy export failed: %v", err)
	}

	// Hapus template yang sudah dipakai dokumen -> diarsipkan (aman), bukan hard delete
	archived, err := uc.DeleteTemplate(context.Background(), "wakakur-1", updated.ID)
	if err != nil || !archived {
		t.Fatalf("expected referenced template to be archived safely, got archived=%v err=%v", archived, err)
	}
}

func TestTemplateXLSX_ReplaceFile_AndSubjectResolution(t *testing.T) {
	specs, err := exporter.BuildOfficialSchoolTemplates()
	if err != nil {
		t.Fatalf("BuildOfficialSchoolTemplates failed: %v", err)
	}
	var promesSpec exporter.OfficialTemplateSpec
	for _, s := range specs {
		if s.DocType == domain.DocTypePromes {
			promesSpec = s
			break
		}
	}
	if len(promesSpec.Bytes) == 0 {
		t.Fatalf("PROMES official template not found")
	}

	repo := newStubTemplateFullRepo()
	uc := NewUseCase(repo, &stubAIProvider{}, nil, nil, nil)

	// 1. Upload template umum PROMES.xlsx
	genResp, err := uc.UploadTemplate(context.Background(), "admin-1", domain.UploadTemplateRequest{
		Name:      "Promes Umum",
		DocType:   domain.DocTypePromes,
		Status:    domain.TemplateStatusPublished,
		IsDefault: true,
		SkipAI:    true,
	}, "promes_umum.xlsx", promesSpec.Bytes)
	if err != nil || genResp.Template.FileFormat != domain.TemplateFormatXlsx {
		t.Fatalf("upload general xlsx failed: %+v err=%v", genResp, err)
	}

	// 2. Upload template khusus PAI (tidak boleh menimpa default umum!)
	paiResp, err := uc.UploadTemplate(context.Background(), "admin-1", domain.UploadTemplateRequest{
		Name:        "Promes Khusus PAI",
		DocType:     domain.DocTypePromes,
		SubjectCode: "PAI_BP",
		Status:      domain.TemplateStatusPublished,
		IsDefault:   true,
		SkipAI:      true,
	}, "promes_pai.xlsx", promesSpec.Bytes)
	if err != nil || paiResp.Template.SubjectCode != "PAI" {
		t.Fatalf("upload PAI xlsx failed: %+v err=%v", paiResp, err)
	}

	// 3. Resolusi: PAI mendapat template khusus, INF mendapat template umum
	gotPAI, err := uc.ResolveTemplate(context.Background(), domain.DocTypePromes, "PAI")
	if err != nil || gotPAI == nil || gotPAI.ID != paiResp.Template.ID {
		t.Fatalf("expected PAI specific template, got %+v err=%v", gotPAI, err)
	}
	gotINF, err := uc.ResolveTemplate(context.Background(), domain.DocTypePromes, "INF")
	if err != nil || gotINF == nil || gotINF.ID != genResp.Template.ID {
		t.Fatalf("expected general template for INF, got %+v err=%v", gotINF, err)
	}

	// 4. Admin mengganti berkas template -> ID sama, Version naik jadi 2
	replaced, err := uc.ReplaceTemplateFile(context.Background(), "admin-1", paiResp.Template.ID, "promes_pai_v2.xlsx", promesSpec.Bytes)
	if err != nil || replaced.Template.Version != 2 || replaced.Template.ID != paiResp.Template.ID {
		t.Fatalf("ReplaceTemplateFile failed: %+v err=%v", replaced, err)
	}

	// 5. Unduh berkas sumber mengembalikan content-type xlsx
	fname, ct, raw, err := uc.DownloadTemplateSource(context.Background(), "ADMIN", paiResp.Template.ID)
	if err != nil || fname != "promes_pai_v2.xlsx" || !strings.Contains(ct, "spreadsheetml.sheet") || len(raw) == 0 {
		t.Fatalf("DownloadTemplateSource failed: fname=%s ct=%s len=%d err=%v", fname, ct, len(raw), err)
	}
}
