package usecase

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/redis/go-redis/v9"
	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
	"github.com/spenspra/kesiswaan-be/internal/kurikulum/exporter"
	"github.com/spenspra/kesiswaan-be/internal/ssoclient"
)

type WASender interface {
	Send(ctx context.Context, target, message string) (string, error)
}

type useCase struct {
	repo        domain.Repository
	aiProvider  domain.AIProvider
	ssoClient   *ssoclient.Client
	waGateway   WASender
	redisClient redis.UniversalClient
}

func NewUseCase(
	repo domain.Repository,
	aiProvider domain.AIProvider,
	ssoClient *ssoclient.Client,
	waGateway WASender,
	redisClient redis.UniversalClient,
) domain.UseCase {
	return &useCase{
		repo:        repo,
		aiProvider:  aiProvider,
		ssoClient:   ssoClient,
		waGateway:   waGateway,
		redisClient: redisClient,
	}
}

func newID(prefix string) string {
	b := make([]byte, 12)
	if _, err := rand.Read(b); err != nil {
		return fmt.Sprintf("%s-%d", prefix, time.Now().UnixNano())
	}
	return prefix + "-" + hex.EncodeToString(b)
}

func nowWIB() time.Time {
	wib := time.FixedZone("WIB", 7*3600)
	return time.Now().In(wib)
}

func normalizeYear(v string) string {
	v = strings.TrimSpace(v)
	if v == "" {
		now := nowWIB()
		y := now.Year()
		if now.Month() >= time.July {
			return fmt.Sprintf("%d/%d", y, y+1)
		}
		return fmt.Sprintf("%d/%d", y-1, y)
	}
	return v
}

func normalizeSemester(v string) string {
	v = strings.ToUpper(strings.TrimSpace(v))
	if v == "" {
		if nowWIB().Month() >= time.July {
			return "GANJIL"
		}
		return "GENAP"
	}
	return v
}

func normalizeStatus(v string) string {
	switch strings.ToUpper(strings.TrimSpace(v)) {
	case domain.StatusPublished:
		return domain.StatusPublished
	default:
		return domain.StatusDraft
	}
}

func isAdminRole(role string) bool {
	switch strings.ToUpper(strings.TrimSpace(role)) {
	case "ADMIN", "WAKA_KURIKULUM", "KEPALA_SEKOLAH":
		return true
	default:
		return false
	}
}

func marshalTemplateValues(vals map[string]interface{}, existing json.RawMessage) json.RawMessage {
	if vals != nil {
		if b, err := json.Marshal(vals); err == nil {
			return b
		}
	}
	if len(existing) > 0 {
		return existing
	}
	return json.RawMessage(`{}`)
}

func (u *useCase) ListFolders(ctx context.Context, academicYear, semester, teacherID string) ([]domain.SubjectFolderSummary, error) {
	return u.repo.ListFolders(ctx, academicYear, semester, teacherID)
}

func (u *useCase) ListDocuments(ctx context.Context, f domain.DocumentFilter) ([]domain.TeachingDocument, error) {
	return u.repo.ListDocuments(ctx, f)
}

func (u *useCase) GetDocument(ctx context.Context, id string) (*domain.TeachingDocument, error) {
	doc, err := u.repo.GetByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if doc == nil {
		return nil, errors.New("dokumen perangkat ajar tidak ditemukan")
	}
	return doc, nil
}

func (u *useCase) CreateDocument(ctx context.Context, actorID, actorName string, req domain.SaveDocumentRequest) (*domain.TeachingDocument, error) {
	docType, err := domain.NormalizeDocType(req.DocType)
	if err != nil {
		return nil, err
	}
	if strings.TrimSpace(req.SubjectCode) == "" {
		if sn := strings.TrimSpace(req.SubjectName); sn != "" {
			req.SubjectCode = strings.ToUpper(strings.ReplaceAll(sn, " ", "_"))
		} else {
			req.SubjectCode = "UMUM"
			req.SubjectName = "Umum / Lintas Mapel"
		}
	}
	if strings.TrimSpace(req.SubjectCode) == "" || strings.TrimSpace(req.Title) == "" {
		return nil, errors.New("Mata pelajaran dan judul perangkat ajar wajib diisi")
	}
	if err := domain.ValidateWeightScheme(req.Content.BobotPenilaian); err != nil {
		return nil, err
	}

	if strings.TrimSpace(req.Content.Identitas.GuruNIP) == "" {
		if nip := strings.TrimSpace(u.resolveTeacherNIP(ctx, ssoclient.AuthHeaderFromContext(ctx), actorID, actorName)); nip != "" {
			req.Content.Identitas.GuruNIP = nip
		}
	}
	if strings.TrimSpace(req.Content.Identitas.GuruNIP) != "" {
		if req.TemplateValues == nil {
			req.TemplateValues = map[string]interface{}{}
		}
		if cur, ok := req.TemplateValues["nip_guru"]; !ok || strings.TrimSpace(fmt.Sprintf("%v", cur)) == "" {
			req.TemplateValues["nip_guru"] = req.Content.Identitas.GuruNIP
		}
	}

	rawContent, err := json.Marshal(req.Content)
	if err != nil {
		return nil, err
	}

	shared := true
	if req.IsSharedReference != nil {
		shared = *req.IsSharedReference
	}

	var tplID *string
	var tplVer *int
	if req.TemplateID != nil && strings.TrimSpace(*req.TemplateID) != "" {
		tid := strings.TrimSpace(*req.TemplateID)
		tpl, err := u.repo.GetTemplateByID(ctx, tid)
		if err != nil {
			return nil, err
		}
		if tpl == nil || tpl.Status == domain.TemplateStatusArchived {
			return nil, errors.New("template dokumen sekolah tidak ditemukan atau sudah diarsipkan")
		}
		tplID = &tpl.ID
		v := tpl.Version
		tplVer = &v
	}

	now := time.Now()
	doc := &domain.TeachingDocument{
		ID:                 newID("tdoc"),
		AcademicYear:       normalizeYear(req.AcademicYear),
		Semester:           normalizeSemester(req.Semester),
		SubjectCode:        strings.ToUpper(strings.TrimSpace(req.SubjectCode)),
		SubjectName:        strings.TrimSpace(req.SubjectName),
		GradeLevel:         strings.TrimSpace(req.GradeLevel),
		ClassTargets:       strings.TrimSpace(req.ClassTargets),
		TeacherSsoID:       strings.TrimSpace(actorID),
		TeacherName:        strings.TrimSpace(actorName),
		DocType:            docType,
		Title:              strings.TrimSpace(req.Title),
		ContentJSON:        rawContent,
		Status:             normalizeStatus(req.Status),
		IsSharedReference:  shared,
		AIGenerated:        req.AIGenerated,
		AIProvider:         strings.TrimSpace(req.AIProvider),
		AITokensUsed:       req.AITokensUsed,
		Version:            1,
		TemplateID:         tplID,
		TemplateVersion:    tplVer,
		TemplateValuesJSON: marshalTemplateValues(req.TemplateValues, nil),
		CreatedAt:          now,
		UpdatedAt:          now,
	}
	if doc.GradeLevel == "" {
		doc.GradeLevel = "7"
	}

	if err := u.repo.Create(ctx, doc); err != nil {
		return nil, err
	}
	return doc, nil
}

func (u *useCase) UpdateDocument(ctx context.Context, actorID, actorRole, id string, req domain.SaveDocumentRequest) (*domain.TeachingDocument, error) {
	doc, err := u.repo.GetByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if doc == nil {
		return nil, errors.New("dokumen perangkat ajar tidak ditemukan")
	}
	if !strings.EqualFold(doc.TeacherSsoID, actorID) && !isAdminRole(actorRole) {
		return nil, errors.New("akses ditolak: hanya pemilik perangkat ajar atau admin yang dapat menyunting dokumen ini")
	}

	docType, err := domain.NormalizeDocType(req.DocType)
	if err != nil {
		return nil, err
	}
	if err := domain.ValidateWeightScheme(req.Content.BobotPenilaian); err != nil {
		return nil, err
	}

	if strings.TrimSpace(req.Content.Identitas.GuruNIP) == "" {
		if nip := strings.TrimSpace(u.resolveTeacherNIP(ctx, ssoclient.AuthHeaderFromContext(ctx), doc.TeacherSsoID, doc.TeacherName)); nip != "" {
			req.Content.Identitas.GuruNIP = nip
		}
	}
	if strings.TrimSpace(req.Content.Identitas.GuruNIP) != "" {
		if req.TemplateValues == nil {
			req.TemplateValues = map[string]interface{}{}
		}
		if cur, ok := req.TemplateValues["nip_guru"]; !ok || strings.TrimSpace(fmt.Sprintf("%v", cur)) == "" {
			req.TemplateValues["nip_guru"] = req.Content.Identitas.GuruNIP
		}
	}

	rawContent, err := json.Marshal(req.Content)
	if err != nil {
		return nil, err
	}

	doc.AcademicYear = normalizeYear(req.AcademicYear)
	doc.Semester = normalizeSemester(req.Semester)
	if strings.TrimSpace(req.SubjectCode) != "" {
		doc.SubjectCode = strings.ToUpper(strings.TrimSpace(req.SubjectCode))
	}
	if strings.TrimSpace(req.SubjectName) != "" {
		doc.SubjectName = strings.TrimSpace(req.SubjectName)
	}
	if strings.TrimSpace(req.GradeLevel) != "" {
		doc.GradeLevel = strings.TrimSpace(req.GradeLevel)
	}
	doc.ClassTargets = strings.TrimSpace(req.ClassTargets)
	doc.DocType = docType
	if strings.TrimSpace(req.Title) != "" {
		doc.Title = strings.TrimSpace(req.Title)
	}
	doc.ContentJSON = rawContent
	doc.Status = normalizeStatus(req.Status)
	if req.IsSharedReference != nil {
		doc.IsSharedReference = *req.IsSharedReference
	}
	if req.AIGenerated {
		doc.AIGenerated = true
	}
	if strings.TrimSpace(req.AIProvider) != "" {
		doc.AIProvider = strings.TrimSpace(req.AIProvider)
	}
	if req.AITokensUsed > doc.AITokensUsed {
		doc.AITokensUsed = req.AITokensUsed
	}
	if req.TemplateID != nil {
		tid := strings.TrimSpace(*req.TemplateID)
		if tid == "" {
			doc.TemplateID = nil
			doc.TemplateVersion = nil
		} else {
			tpl, err := u.repo.GetTemplateByID(ctx, tid)
			if err != nil {
				return nil, err
			}
			if tpl == nil {
				return nil, errors.New("template dokumen sekolah tidak ditemukan")
			}
			doc.TemplateID = &tpl.ID
			v := tpl.Version
			doc.TemplateVersion = &v
		}
	}
	doc.TemplateValuesJSON = marshalTemplateValues(req.TemplateValues, doc.TemplateValuesJSON)
	doc.Version++
	doc.UpdatedAt = time.Now()

	if err := u.repo.Update(ctx, doc); err != nil {
		return nil, err
	}
	return doc, nil
}

func (u *useCase) DeleteDocument(ctx context.Context, actorID, actorRole, id string) error {
	doc, err := u.repo.GetByID(ctx, id)
	if err != nil {
		return err
	}
	if doc == nil {
		return errors.New("dokumen perangkat ajar tidak ditemukan")
	}
	if !strings.EqualFold(doc.TeacherSsoID, actorID) && !isAdminRole(actorRole) {
		return errors.New("akses ditolak: hanya pemilik perangkat ajar atau admin yang dapat menghapus dokumen ini")
	}
	return u.repo.Delete(ctx, doc.ID)
}

func (u *useCase) CloneDocument(ctx context.Context, actorID, actorName, id string, req domain.CloneDocumentRequest) (*domain.TeachingDocument, error) {
	source, err := u.repo.GetByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if source == nil {
		return nil, errors.New("dokumen sumber clone tidak ditemukan")
	}

	gradeLevel := strings.TrimSpace(req.TargetGradeLevel)
	if gradeLevel == "" {
		gradeLevel = source.GradeLevel
	}
	title := strings.TrimSpace(req.TargetTitle)
	if title == "" {
		title = source.Title + " (Salinan Kelas " + gradeLevel + ")"
	}
	year := source.AcademicYear
	if strings.TrimSpace(req.AcademicYear) != "" {
		year = strings.TrimSpace(req.AcademicYear)
	}
	sem := source.Semester
	if strings.TrimSpace(req.Semester) != "" {
		sem = normalizeSemester(req.Semester)
	}

	now := time.Now()
	parentID := source.ID
	cloned := &domain.TeachingDocument{
		ID:                newID("tdoc"),
		AcademicYear:      year,
		Semester:          sem,
		SubjectCode:       source.SubjectCode,
		SubjectName:       source.SubjectName,
		GradeLevel:        gradeLevel,
		ClassTargets:      strings.TrimSpace(req.TargetClassTargets),
		TeacherSsoID:      strings.TrimSpace(actorID),
		TeacherName:       strings.TrimSpace(actorName),
		DocType:           source.DocType,
		Title:             title,
		ContentJSON:       source.ContentJSON,
		Status:            domain.StatusDraft,
		IsSharedReference: true,
		AIGenerated:       source.AIGenerated,
		AIProvider:        "CLONE_ZERO_TOKEN",
		AITokensUsed:      0,
		Version:            1,
		ParentDocID:        &parentID,
		TemplateID:         source.TemplateID,
		TemplateVersion:    source.TemplateVersion,
		TemplateValuesJSON: marshalTemplateValues(nil, source.TemplateValuesJSON),
		CreatedAt:          now,
		UpdatedAt:         now,
	}

	if err := u.repo.Create(ctx, cloned); err != nil {
		return nil, err
	}
	return cloned, nil
}

func (u *useCase) SyncWeightsToRapor(ctx context.Context, actorID, docID string, req domain.SyncWeightsRequest) (int, error) {
	if u.ssoClient == nil {
		return 0, errors.New("layanan integrasi e-Rapor belum terhubung")
	}
	doc, err := u.repo.GetByID(ctx, docID)
	if err != nil {
		return 0, err
	}
	if doc == nil {
		return 0, errors.New("dokumen perangkat ajar tidak ditemukan")
	}

	var content domain.TeachingDocumentContent
	if err := json.Unmarshal(doc.ContentJSON, &content); err != nil {
		return 0, errors.New("isi dokumen perangkat ajar tidak valid")
	}
	if len(content.BobotPenilaian) == 0 {
		return 0, errors.New("dokumen ini belum memiliki skema bobot penilaian; lengkapi bobot berjumlah 100% terlebih dahulu")
	}
	if err := domain.ValidateWeightScheme(content.BobotPenilaian); err != nil {
		return 0, err
	}

	classes := make([]string, 0, len(req.ClassNames))
	for _, c := range req.ClassNames {
		if t := strings.TrimSpace(c); t != "" {
			classes = append(classes, t)
		}
	}
	if len(classes) == 0 && strings.TrimSpace(doc.ClassTargets) != "" {
		for _, part := range strings.Split(doc.ClassTargets, ",") {
			if t := strings.TrimSpace(part); t != "" {
				classes = append(classes, t)
			}
		}
	}
	if len(classes) == 0 {
		return 0, errors.New("pilih minimal satu kelas rombel target untuk menerapkan bobot penilaian")
	}

	compInputs := make([]ssoclient.GradeComponentInput, 0, len(content.BobotPenilaian))
	for idx, w := range content.BobotPenilaian {
		compInputs = append(compInputs, ssoclient.GradeComponentInput{
			ComponentCode:  w.ComponentCode,
			ComponentLabel: w.ComponentLabel,
			WeightPct:      w.WeightPct,
			SourceType:     w.SourceType,
			DisplayOrder:   idx + 1,
		})
	}

	synced := 0
	docIDCopy := doc.ID
	authHeader := ssoclient.AuthHeaderFromContext(ctx)
	for _, cls := range classes {
		saveErr := u.ssoClient.SaveGradeComponentConfig(ctx, authHeader, ssoclient.SaveGradeConfigRequest{
			AcademicYear: doc.AcademicYear,
			Semester:     doc.Semester,
			SubjectCode:  doc.SubjectCode,
			SubjectName:  doc.SubjectName,
			ClassName:    cls,
			TeacherSsoID: doc.TeacherSsoID,
			SourceDocID:  &docIDCopy,
			Components:   compInputs,
		})
		if saveErr != nil {
			return synced, saveErr
		}
		synced++
	}
	return synced, nil
}

func (u *useCase) ExportDocument(ctx context.Context, docID, format string) (string, string, []byte, string, error) {
	doc, err := u.repo.GetByID(ctx, docID)
	if err != nil {
		return "", "", nil, "", err
	}
	if doc == nil {
		return "", "", nil, "", errors.New("dokumen perangkat ajar tidak ditemukan")
	}

	var content domain.TeachingDocumentContent
	if len(doc.ContentJSON) > 0 {
		_ = json.Unmarshal(doc.ContentJSON, &content)
	}
	if strings.TrimSpace(content.Identitas.GuruNIP) == "" {
		if nip := strings.TrimSpace(u.resolveTeacherNIP(ctx, ssoclient.AuthHeaderFromContext(ctx), doc.TeacherSsoID, doc.TeacherName)); nip != "" {
			content.Identitas.GuruNIP = nip
		}
	}

	fmtLower := strings.ToLower(strings.TrimSpace(format))
	safeSubj := strings.ReplaceAll(strings.ToUpper(doc.SubjectCode), "/", "_")

	if fmtLower == "xls" || fmtLower == "xlsx" || fmtLower == "excel" {
		rawValues := make(map[string]interface{})
		if len(doc.TemplateValuesJSON) > 0 {
			_ = json.Unmarshal(doc.TemplateValuesJSON, &rawValues)
		}
		xlsBytes, xlsErr := exporter.BuildExcelBytes(doc, &content, rawValues)
		if xlsErr != nil {
			return "", "", nil, "", xlsErr
		}
		fileName := fmt.Sprintf("%s_%s_Kls%s.xls", doc.DocType, safeSubj, doc.GradeLevel)
		return fileName, "application/vnd.ms-excel; charset=utf-8", xlsBytes, "", nil
	}

	if doc.TemplateID != nil && strings.TrimSpace(*doc.TemplateID) != "" {
		tpl, tplErr := u.repo.GetTemplateByID(ctx, *doc.TemplateID)
		if tplErr == nil && tpl != nil && len(tpl.SourceDocxBytes) > 0 {
			var schema domain.TemplateSchema
			if len(tpl.SchemaJSON) > 0 {
				_ = json.Unmarshal(tpl.SchemaJSON, &schema)
			}
			rawValues := make(map[string]interface{})
			if len(doc.TemplateValuesJSON) > 0 {
				_ = json.Unmarshal(doc.TemplateValuesJSON, &rawValues)
			}
			if fmtLower == "html" || fmtLower == "pdf" {
				htmlStr := exporter.RenderTemplateHTML(tpl, doc, &schema, rawValues)
				fileName := fmt.Sprintf("%s_%s_Kls%s.html", doc.DocType, safeSubj, doc.GradeLevel)
				return fileName, "text/html; charset=utf-8", []byte(htmlStr), "", nil
			}
			savedPath, rawBytes, expErr := exporter.SaveTemplateDocxToDisk(tpl, doc, &schema, rawValues)
			if expErr != nil {
				return "", "", nil, "", expErr
			}
			if savedPath != "" {
				_ = u.repo.UpdateExportedFilePath(ctx, doc.ID, savedPath)
			}
			fileName := fmt.Sprintf("%s_%s_Kls%s.docx", doc.DocType, safeSubj, doc.GradeLevel)
			return fileName, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", rawBytes, savedPath, nil
		}
	}

	if len(doc.TemplateValuesJSON) > 0 {
		rawValues := make(map[string]interface{})
		_ = json.Unmarshal(doc.TemplateValuesJSON, &rawValues)
		if domain.HasDeepLearningValues(rawValues) || (domain.IsDeepLearningDocType(doc.DocType) && len(rawValues) > 0) {
			if fmtLower == "html" || fmtLower == "pdf" {
				htmlStr := exporter.BuildDeepLearningHTML(doc, rawValues)
				fileName := fmt.Sprintf("%s_%s_Kls%s.html", doc.DocType, safeSubj, doc.GradeLevel)
				return fileName, "text/html; charset=utf-8", []byte(htmlStr), "", nil
			}
			savedPath, rawBytes, dlErr := exporter.SaveDeepLearningDocxToDisk(doc, rawValues)
			if dlErr != nil {
				return "", "", nil, "", dlErr
			}
			if savedPath != "" {
				_ = u.repo.UpdateExportedFilePath(ctx, doc.ID, savedPath)
			}
			fileName := fmt.Sprintf("%s_%s_Kls%s.docx", doc.DocType, safeSubj, doc.GradeLevel)
			return fileName, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", rawBytes, savedPath, nil
		}
	}

	if fmtLower == "html" || fmtLower == "pdf" {
		htmlStr := exporter.BuildPrintableHTML(doc, &content)
		fileName := fmt.Sprintf("%s_%s_Kls%s.html", doc.DocType, safeSubj, doc.GradeLevel)
		return fileName, "text/html; charset=utf-8", []byte(htmlStr), "", nil
	}

	savedPath, rawBytes, err := exporter.SaveDocxToDisk(doc, &content)
	if err != nil {
		return "", "", nil, "", err
	}
	if savedPath != "" {
		_ = u.repo.UpdateExportedFilePath(ctx, doc.ID, savedPath)
	}
	fileName := fmt.Sprintf("%s_%s_Kls%s.docx", doc.DocType, safeSubj, doc.GradeLevel)
	return fileName, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", rawBytes, savedPath, nil
}
