package usecase

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"path/filepath"
	"strings"
	"time"

	"github.com/rapor/rapor-be/rapor/module/kurikulum_ai/domain"
	"github.com/rapor/rapor-be/rapor/module/kurikulum_ai/exporter"
)

func canManageTemplates(role string) bool {
	switch strings.ToUpper(strings.TrimSpace(role)) {
	case "ADMIN", "WAKA_KURIKULUM":
		return true
	default:
		return false
	}
}

func (u *useCase) ListTemplates(ctx context.Context, actorRole string, f domain.TemplateFilter) ([]domain.DocumentTemplate, error) {
	filter := f
	if canManageTemplates(actorRole) {
		filter.IncludeAll = true
	} else {
		filter.IncludeAll = false
		filter.Status = domain.TemplateStatusPublished
	}
	return u.repo.ListTemplates(ctx, filter)
}

func (u *useCase) GetTemplate(ctx context.Context, actorRole, id string) (*domain.DocumentTemplate, error) {
	tpl, err := u.repo.GetTemplateByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if tpl == nil {
		return nil, errors.New("template dokumen sekolah tidak ditemukan")
	}
	if !canManageTemplates(actorRole) && tpl.Status != domain.TemplateStatusPublished {
		return nil, errors.New("template ini belum diterbitkan untuk guru")
	}
	return tpl, nil
}

func (u *useCase) UploadTemplate(
	ctx context.Context,
	actorID string,
	req domain.UploadTemplateRequest,
	fileName string,
	docxBytes []byte,
) (*domain.UploadTemplateResponse, error) {
	if !strings.EqualFold(filepath.Ext(strings.TrimSpace(fileName)), ".docx") {
		return nil, errors.New("file template wajib berformat .docx")
	}
	docType, err := domain.NormalizeDocType(req.DocType)
	if err != nil {
		return nil, err
	}

	parsed, err := exporter.ParseDocxTemplate(docxBytes, docType)
	if err != nil {
		return nil, err
	}

	name := strings.TrimSpace(req.Name)
	if name == "" {
		base := strings.TrimSuffix(filepath.Base(fileName), filepath.Ext(fileName))
		base = strings.NewReplacer("_", " ", "-", " ").Replace(strings.TrimSpace(base))
		if base == "" {
			base = "Template " + docType
		}
		name = base
	}

	finalSchema := parsed.Schema
	detectedByAI := false
	notice := "Skema kolom dideteksi langsung dari berkas DOCX sekolah."
	tokensUsed := 0

	if !req.SkipAI && u.aiProvider != nil {
		var aiSchema *domain.TemplateSchema
		var aiNotice string
		_, usage, fromAI, _, _, execErr := u.reserveAndExecuteAI(
			ctx,
			actorID,
			nil,
			domain.AIActionAdminTemplate,
			func(callCtx context.Context, _ string) (domain.TokenUsage, bool, error) {
				s, tk, okAI, ntc, dErr := u.aiProvider.DetectTemplateSchema(callCtx, domain.DetectTemplateSchemaRequest{
					TemplateName:         name,
					DocType:              docType,
					Mode:                 parsed.Mode,
					OutlineSummary:       parsed.OutlineSummary,
					DetectedPlaceholders: parsed.Placeholders,
					BaseSchema:           parsed.Schema,
				})
				aiSchema = s
				aiNotice = ntc
				return tk, okAI, dErr
			},
		)
		tokensUsed = usage.TotalTokens
		if execErr == nil && aiSchema != nil && fromAI {
			if err := domain.ValidateAndNormalizeTemplateSchema(aiSchema); err == nil {
				finalSchema = aiSchema
				detectedByAI = true
			}
		}
		if strings.TrimSpace(aiNotice) != "" {
			notice = aiNotice
		}
	}

	schemaRaw, err := json.Marshal(finalSchema)
	if err != nil {
		return nil, err
	}

	sum := sha256.Sum256(docxBytes)
	status := domain.NormalizeTemplateStatus(req.Status)
	now := time.Now()
	tpl := &domain.DocumentTemplate{
		ID:              newID("dtpl"),
		Name:            name,
		DocType:         docType,
		Description:     strings.TrimSpace(req.Description),
		TemplateMode:    parsed.Mode,
		SourceFileName:  filepath.Base(strings.TrimSpace(fileName)),
		SourceSizeBytes: int64(len(docxBytes)),
		SourceSHA256:    hex.EncodeToString(sum[:]),
		SourceDocxBytes: docxBytes,
		SchemaJSON:      schemaRaw,
		Status:          status,
		Version:         1,
		IsDefault:       req.IsDefault,
		CreatedBy:       strings.TrimSpace(actorID),
		UpdatedBy:       strings.TrimSpace(actorID),
		CreatedAt:       now,
		UpdatedAt:       now,
	}

	if err := u.repo.CreateTemplate(ctx, tpl); err != nil {
		return nil, err
	}
	if tpl.IsDefault {
		_ = u.repo.ClearDefaultTemplateForDocType(ctx, tpl.DocType, tpl.ID)
	}

	return &domain.UploadTemplateResponse{
		Template:     tpl,
		Schema:       finalSchema,
		DetectedByAI: detectedByAI,
		Notice:       notice,
		TokensUsed:   tokensUsed,
	}, nil
}

func (u *useCase) UpdateTemplate(ctx context.Context, actorID, id string, req domain.UpdateTemplateRequest) (*domain.DocumentTemplate, error) {
	tpl, err := u.repo.GetTemplateByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if tpl == nil {
		return nil, errors.New("template dokumen sekolah tidak ditemukan")
	}

	if strings.TrimSpace(req.Name) != "" {
		tpl.Name = strings.TrimSpace(req.Name)
	}
	if strings.TrimSpace(req.DocType) != "" {
		dt, err := domain.NormalizeDocType(req.DocType)
		if err != nil {
			return nil, err
		}
		tpl.DocType = dt
	}
	if req.Description != "" {
		tpl.Description = strings.TrimSpace(req.Description)
	}
	if strings.TrimSpace(req.Status) != "" {
		tpl.Status = domain.NormalizeTemplateStatus(req.Status)
	}
	if req.IsDefault != nil {
		tpl.IsDefault = *req.IsDefault
	}
	if req.Schema != nil {
		req.Schema.Version = tpl.Version + 1
		if req.Schema.Mode == "" {
			req.Schema.Mode = tpl.TemplateMode
		}
		if err := domain.ValidateAndNormalizeTemplateSchema(req.Schema); err != nil {
			return nil, err
		}
		b, err := json.Marshal(req.Schema)
		if err != nil {
			return nil, err
		}
		tpl.SchemaJSON = b
		tpl.TemplateMode = req.Schema.Mode
		tpl.Version++
	}

	tpl.UpdatedBy = strings.TrimSpace(actorID)
	tpl.UpdatedAt = time.Now()

	if err := u.repo.UpdateTemplate(ctx, tpl); err != nil {
		return nil, err
	}
	if tpl.IsDefault {
		_ = u.repo.ClearDefaultTemplateForDocType(ctx, tpl.DocType, tpl.ID)
	}
	return tpl, nil
}

func (u *useCase) PreviewTemplate(ctx context.Context, id string, req domain.PreviewTemplateRequest) (string, string, []byte, error) {
	tpl, err := u.repo.GetTemplateByID(ctx, id)
	if err != nil {
		return "", "", nil, err
	}
	if tpl == nil {
		return "", "", nil, errors.New("template dokumen sekolah tidak ditemukan")
	}

	var schema domain.TemplateSchema
	if len(tpl.SchemaJSON) > 0 {
		_ = json.Unmarshal(tpl.SchemaJSON, &schema)
	}

	values := exporter.BuildSampleValues(&schema, tpl.DocType)
	for k, v := range req.Values {
		values[k] = v
	}

	previewDoc := &domain.TeachingDocument{
		ID:           "preview",
		AcademicYear: normalizeYear(""),
		Semester:     normalizeSemester(""),
		SubjectCode:  "INF",
		SubjectName:  "Informatika",
		GradeLevel:   "7",
		ClassTargets: "VII-A, VII-B",
		TeacherName:  "Guru Contoh SMPN 1 Prambon",
		DocType:      tpl.DocType,
		Title:        tpl.Name + " (Pratinjau)",
	}

	fmtLower := strings.ToLower(strings.TrimSpace(req.Format))
	if fmtLower == "html" {
		htmlStr := exporter.RenderTemplateHTML(tpl, previewDoc, &schema, values)
		return fmt.Sprintf("pratinjau_%s.html", tpl.ID), "text/html; charset=utf-8", []byte(htmlStr), nil
	}

	raw, err := exporter.RenderTemplateDocx(tpl, previewDoc, &schema, values)
	if err != nil {
		return "", "", nil, err
	}
	return fmt.Sprintf("pratinjau_%s.docx", tpl.ID), "application/vnd.openxmlformats-officedocument.wordprocessingml.document", raw, nil
}

func (u *useCase) DeleteTemplate(ctx context.Context, actorID, id string) (bool, error) {
	tpl, err := u.repo.GetTemplateByID(ctx, id)
	if err != nil {
		return false, err
	}
	if tpl == nil {
		return false, errors.New("template dokumen sekolah tidak ditemukan")
	}

	usedCount, err := u.repo.CountDocumentsByTemplateID(ctx, tpl.ID)
	if err != nil {
		return false, err
	}
	if usedCount > 0 {
		tpl.Status = domain.TemplateStatusArchived
		tpl.IsDefault = false
		tpl.UpdatedBy = strings.TrimSpace(actorID)
		tpl.UpdatedAt = time.Now()
		if err := u.repo.UpdateTemplate(ctx, tpl); err != nil {
			return false, err
		}
		return true, nil
	}
	if err := u.repo.DeleteTemplate(ctx, tpl.ID); err != nil {
		return false, err
	}
	return false, nil
}
