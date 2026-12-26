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

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
	"github.com/spenspra/kesiswaan-be/internal/kurikulum/exporter"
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

func parseTemplateFile(fileName string, rawBytes []byte, docType string) (string, *exporter.ParsedDocxTemplate, error) {
	ext := strings.ToLower(filepath.Ext(strings.TrimSpace(fileName)))
	switch ext {
	case ".docx":
		parsed, err := exporter.ParseDocxTemplate(rawBytes, docType)
		return domain.TemplateFormatDocx, parsed, err
	case ".xlsx":
		parsed, err := exporter.ParseXlsxTemplate(rawBytes, docType)
		return domain.TemplateFormatXlsx, parsed, err
	default:
		return "", nil, errors.New("file template wajib berformat .docx atau .xlsx")
	}
}

func normalizeTemplateSubjectCode(raw string) string {
	s := strings.TrimSpace(raw)
	if s == "" {
		return ""
	}
	return domain.CanonicalCPSubjectCode(s)
}

func (u *useCase) clearDefaultInScope(ctx context.Context, docType, subjectCode, exceptID string) {
	sc := normalizeTemplateSubjectCode(subjectCode)
	if sc == "" {
		_ = u.repo.ClearDefaultTemplateForDocType(ctx, docType, exceptID)
		return
	}
	list, err := u.repo.ListTemplates(ctx, domain.TemplateFilter{
		DocType:     docType,
		SubjectCode: sc,
		IncludeAll:  true,
	})
	if err != nil {
		return
	}
	for i := range list {
		if list[i].ID == exceptID || !list[i].IsDefault {
			continue
		}
		if normalizeTemplateSubjectCode(list[i].SubjectCode) == sc {
			list[i].IsDefault = false
			_ = u.repo.UpdateTemplate(ctx, &list[i])
		}
	}
}

func (u *useCase) ResolveTemplate(ctx context.Context, docType, subjectCode string) (*domain.DocumentTemplate, error) {
	dt, err := domain.NormalizeDocType(docType)
	if err != nil {
		return nil, err
	}
	list, err := u.repo.ListTemplates(ctx, domain.TemplateFilter{
		DocType:    dt,
		Status:     domain.TemplateStatusPublished,
		IncludeAll: false,
	})
	if err != nil {
		return nil, err
	}
	if len(list) == 0 {
		return nil, nil
	}
	targetSC := normalizeTemplateSubjectCode(subjectCode)
	var generalBest *domain.DocumentTemplate
	var specificBest *domain.DocumentTemplate
	for i := range list {
		t := &list[i]
		tSC := normalizeTemplateSubjectCode(t.SubjectCode)
		if targetSC != "" && tSC == targetSC {
			if specificBest == nil || (t.IsDefault && !specificBest.IsDefault) || (t.IsDefault == specificBest.IsDefault && t.Version > specificBest.Version) {
				specificBest = t
			}
			continue
		}
		if tSC == "" {
			if generalBest == nil || (t.IsDefault && !generalBest.IsDefault) || (t.IsDefault == generalBest.IsDefault && t.Version > generalBest.Version) {
				generalBest = t
			}
		}
	}
	if specificBest != nil {
		return specificBest, nil
	}
	return generalBest, nil
}

func (u *useCase) UploadTemplate(
	ctx context.Context,
	actorID string,
	req domain.UploadTemplateRequest,
	fileName string,
	docxBytes []byte,
) (*domain.UploadTemplateResponse, error) {
	docType, err := domain.NormalizeDocType(req.DocType)
	if err != nil {
		return nil, err
	}
	fileFormat, parsed, err := parseTemplateFile(fileName, docxBytes, docType)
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
	notice := "Skema kolom dideteksi langsung dari berkas " + strings.ToUpper(fileFormat) + " sekolah."
	tokensUsed := 0

	if !req.SkipAI && fileFormat == domain.TemplateFormatDocx && u.aiProvider != nil {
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
	subjectCode := normalizeTemplateSubjectCode(req.SubjectCode)
	now := time.Now()
	tpl := &domain.DocumentTemplate{
		ID:              newID("dtpl"),
		Name:            name,
		DocType:         docType,
		Description:     strings.TrimSpace(req.Description),
		TemplateMode:    parsed.Mode,
		FileFormat:      fileFormat,
		SubjectCode:     subjectCode,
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
		u.clearDefaultInScope(ctx, tpl.DocType, tpl.SubjectCode, tpl.ID)
	}

	return &domain.UploadTemplateResponse{
		Template:     tpl,
		Schema:       finalSchema,
		DetectedByAI: detectedByAI,
		Notice:       notice,
		TokensUsed:   tokensUsed,
	}, nil
}

func (u *useCase) ReplaceTemplateFile(ctx context.Context, actorID, id, fileName string, rawBytes []byte) (*domain.UploadTemplateResponse, error) {
	tpl, err := u.repo.GetTemplateByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if tpl == nil {
		return nil, errors.New("template dokumen sekolah tidak ditemukan")
	}
	fileFormat, parsed, err := parseTemplateFile(fileName, rawBytes, tpl.DocType)
	if err != nil {
		return nil, err
	}
	parsed.Schema.Version = tpl.Version + 1
	schemaRaw, err := json.Marshal(parsed.Schema)
	if err != nil {
		return nil, err
	}
	sum := sha256.Sum256(rawBytes)
	tpl.FileFormat = fileFormat
	tpl.TemplateMode = parsed.Mode
	tpl.SourceFileName = filepath.Base(strings.TrimSpace(fileName))
	tpl.SourceSizeBytes = int64(len(rawBytes))
	tpl.SourceSHA256 = hex.EncodeToString(sum[:])
	tpl.SourceDocxBytes = rawBytes
	tpl.SchemaJSON = schemaRaw
	tpl.Version++
	tpl.UpdatedBy = strings.TrimSpace(actorID)
	tpl.UpdatedAt = time.Now()
	if err := u.repo.UpdateTemplate(ctx, tpl); err != nil {
		return nil, err
	}
	return &domain.UploadTemplateResponse{
		Template:     tpl,
		Schema:       parsed.Schema,
		DetectedByAI: false,
		Notice:       fmt.Sprintf("Berkas template diperbarui ke versi %d (%s).", tpl.Version, strings.ToUpper(fileFormat)),
	}, nil
}

func (u *useCase) DownloadTemplateSource(ctx context.Context, actorRole, id string) (string, string, []byte, error) {
	tpl, err := u.GetTemplate(ctx, actorRole, id)
	if err != nil {
		return "", "", nil, err
	}
	if len(tpl.SourceDocxBytes) == 0 {
		return "", "", nil, errors.New("berkas sumber template belum tersedia")
	}
	format := strings.ToLower(strings.TrimSpace(tpl.FileFormat))
	if format == "" {
		if strings.EqualFold(filepath.Ext(tpl.SourceFileName), ".xlsx") {
			format = domain.TemplateFormatXlsx
		} else {
			format = domain.TemplateFormatDocx
		}
	}
	ct := "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
	if format == domain.TemplateFormatXlsx {
		ct = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
	}
	name := strings.TrimSpace(tpl.SourceFileName)
	if name == "" {
		name = tpl.ID + "." + format
	}
	return name, ct, tpl.SourceDocxBytes, nil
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
	if req.SubjectCode != nil {
		tpl.SubjectCode = normalizeTemplateSubjectCode(*req.SubjectCode)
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
		u.clearDefaultInScope(ctx, tpl.DocType, tpl.SubjectCode, tpl.ID)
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
	if _, ok := values["nama_sekolah"]; !ok {
		values["nama_sekolah"] = "Nama Sekolah Anda"
	}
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
		TeacherName:  "Guru Contoh",
		DocType:      tpl.DocType,
		Title:        tpl.Name + " (Pratinjau)",
	}

	fmtLower := strings.ToLower(strings.TrimSpace(req.Format))
	if fmtLower == "html" {
		htmlStr := exporter.RenderTemplateHTML(tpl, previewDoc, &schema, values)
		return fmt.Sprintf("pratinjau_%s.html", tpl.ID), "text/html; charset=utf-8", []byte(htmlStr), nil
	}

	ext, ct, raw, err := exporter.RenderTemplateBytes(tpl, previewDoc, &schema, values)
	if err != nil {
		return "", "", nil, err
	}
	return fmt.Sprintf("pratinjau_%s%s", tpl.ID, ext), ct, raw, nil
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
