package usecase

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"sort"
	"strconv"
	"strings"
	"time"

	gradeCompDomain "github.com/rapor/rapor-be/rapor/module/grade_components/domain"
	"github.com/rapor/rapor-be/rapor/module/kurikulum_ai/domain"
	"github.com/rapor/rapor-be/rapor/module/kurikulum_ai/exporter"
	parentWaDomain "github.com/rapor/rapor-be/rapor/module/parent_wa/domain"
	attendanceDomain "github.com/rapor/rapor-be/rapor/module/school_attendances/domain"
	"github.com/redis/go-redis/v9"
)

type useCase struct {
	repo         domain.Repository
	aiProvider   domain.AIProvider
	gradeCompUC  gradeCompDomain.UseCase
	attendanceUC attendanceDomain.UseCase
	waGateway    parentWaDomain.WhatsAppGateway
	redisClient  redis.UniversalClient
}

func NewUseCase(
	repo domain.Repository,
	aiProvider domain.AIProvider,
	gradeCompUC gradeCompDomain.UseCase,
	attendanceUC attendanceDomain.UseCase,
	waGateway parentWaDomain.WhatsAppGateway,
	redisClient redis.UniversalClient,
) domain.UseCase {
	return &useCase{
		repo:         repo,
		aiProvider:   aiProvider,
		gradeCompUC:  gradeCompUC,
		attendanceUC: attendanceUC,
		waGateway:    waGateway,
		redisClient:  redisClient,
	}
}

func newID(prefix string) string {
	b := make([]byte, 12)
	if _, err := rand.Read(b); err != nil {
		return fmt.Sprintf("%s-%d", prefix, time.Now().UnixNano())
	}
	return prefix + "-" + hex.EncodeToString(b)
}

func dailyQuotaLimit() int {
	if raw := strings.TrimSpace(os.Getenv("AI_DAILY_QUOTA_PER_TEACHER")); raw != "" {
		if n, err := strconv.Atoi(raw); err == nil && n > 0 {
			return n
		}
	}
	return 20
}

func quotaRedisKey(teacherID, dateStr string) string {
	return fmt.Sprintf("ai:quota:kurikulum:%s:%s", teacherID, dateStr)
}

func todayWIBStr() string {
	wib := time.FixedZone("WIB", 7*3600)
	return time.Now().In(wib).Format("2006-01-02")
}

func normalizeYear(v string) string {
	v = strings.TrimSpace(v)
	if v == "" {
		return "2026/2027"
	}
	return v
}

func normalizeSemester(v string) string {
	v = strings.ToUpper(strings.TrimSpace(v))
	if v == "" {
		return "GANJIL"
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
	case "ADMIN_RAPOR", "SUPER_ADMIN", "ADMIN", "KEPALA_SEKOLAH":
		return true
	default:
		return false
	}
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
	if strings.TrimSpace(req.SubjectCode) == "" || strings.TrimSpace(req.Title) == "" {
		return nil, errors.New("subject_code dan title perangkat ajar wajib diisi")
	}
	if err := domain.ValidateWeightScheme(req.Content.BobotPenilaian); err != nil {
		return nil, err
	}

	rawContent, err := json.Marshal(req.Content)
	if err != nil {
		return nil, err
	}

	shared := true
	if req.IsSharedReference != nil {
		shared = *req.IsSharedReference
	}

	now := time.Now()
	doc := &domain.TeachingDocument{
		ID:                newID("tdoc"),
		AcademicYear:      normalizeYear(req.AcademicYear),
		Semester:          normalizeSemester(req.Semester),
		SubjectCode:       strings.ToUpper(strings.TrimSpace(req.SubjectCode)),
		SubjectName:       strings.TrimSpace(req.SubjectName),
		GradeLevel:        strings.TrimSpace(req.GradeLevel),
		ClassTargets:      strings.TrimSpace(req.ClassTargets),
		TeacherSsoID:      strings.TrimSpace(actorID),
		TeacherName:       strings.TrimSpace(actorName),
		DocType:           docType,
		Title:             strings.TrimSpace(req.Title),
		ContentJSON:       rawContent,
		Status:            normalizeStatus(req.Status),
		IsSharedReference: shared,
		AIGenerated:       req.AIGenerated,
		AIProvider:        strings.TrimSpace(req.AIProvider),
		AITokensUsed:      req.AITokensUsed,
		Version:           1,
		CreatedAt:         now,
		UpdatedAt:         now,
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
		Version:           1,
		ParentDocID:       &parentID,
		CreatedAt:         now,
		UpdatedAt:         now,
	}

	if err := u.repo.Create(ctx, cloned); err != nil {
		return nil, err
	}
	return cloned, nil
}

func (u *useCase) SyncWeightsToRapor(ctx context.Context, actorID, docID string, req domain.SyncWeightsRequest) (int, error) {
	if u.gradeCompUC == nil {
		return 0, errors.New("layanan komponen nilai e-Rapor belum terhubung")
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

	compInputs := make([]gradeCompDomain.ConfigItemInput, 0, len(content.BobotPenilaian))
	for idx, w := range content.BobotPenilaian {
		compInputs = append(compInputs, gradeCompDomain.ConfigItemInput{
			ComponentCode:  w.ComponentCode,
			ComponentLabel: w.ComponentLabel,
			WeightPct:      w.WeightPct,
			SourceType:     w.SourceType,
			DisplayOrder:   idx + 1,
		})
	}

	synced := 0
	docIDCopy := doc.ID
	for _, cls := range classes {
		_, saveErr := u.gradeCompUC.SaveConfigs(ctx, gradeCompDomain.SaveConfigRequest{
			AcademicYear: doc.AcademicYear,
			Semester:     doc.Semester,
			SubjectCode:  doc.SubjectCode,
			SubjectName:  doc.SubjectName,
			ClassName:    cls,
			TeacherSsoID: doc.TeacherSsoID,
			SourceDocID:  &docIDCopy,
			Components:   compInputs,
		}, actorID)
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

	fmtLower := strings.ToLower(strings.TrimSpace(format))
	safeSubj := strings.ReplaceAll(strings.ToUpper(doc.SubjectCode), "/", "_")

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

func (u *useCase) GetAIQuota(ctx context.Context, actorID string) (*domain.AIQuotaInfo, error) {
	dateStr := todayWIBStr()
	limit := dailyQuotaLimit()
	used := 0

	if u.redisClient != nil && strings.TrimSpace(actorID) != "" {
		if val, err := u.redisClient.Get(ctx, quotaRedisKey(actorID, dateStr)).Int(); err == nil && val > 0 {
			used = val
		}
	}
	rem := limit - used
	if rem < 0 {
		rem = 0
	}

	provider, model, configured := u.aiProvider.ProviderInfo()
	return &domain.AIQuotaInfo{
		Date:       dateStr,
		Used:       used,
		Limit:      limit,
		Remaining:  rem,
		Provider:   provider,
		Model:      model,
		Configured: configured,
	}, nil
}

func (u *useCase) GenerateSection(ctx context.Context, actorID string, req domain.GenerateSectionRequest) (*domain.GenerateSectionResponse, error) {
	if _, err := domain.NormalizeGenerateSection(req.Section); err != nil {
		return nil, err
	}
	if strings.TrimSpace(req.SubjectCode) == "" && strings.TrimSpace(req.SubjectName) == "" {
		return nil, errors.New("pilih mata pelajaran terlebih dahulu sebelum generate AI")
	}

	quota, err := u.GetAIQuota(ctx, actorID)
	if err != nil {
		return nil, err
	}
	if quota.Remaining <= 0 {
		return nil, fmt.Errorf("kuota generate AI harian (%d permintaan/hari) untuk akun Anda telah habis; Anda masih dapat menyunting manual atau melakukan clone dokumen", quota.Limit)
	}

	data, tokensUsed, fromAI, notice, err := u.aiProvider.GenerateSection(ctx, req)
	if err != nil {
		return nil, err
	}

	if fromAI && u.redisClient != nil && strings.TrimSpace(actorID) != "" {
		key := quotaRedisKey(actorID, quota.Date)
		_ = u.redisClient.Incr(ctx, key).Err()
		_ = u.redisClient.Expire(ctx, key, 26*time.Hour).Err()
		quota, _ = u.GetAIQuota(ctx, actorID)
	}

	provider, model, _ := u.aiProvider.ProviderInfo()
	return &domain.GenerateSectionResponse{
		Section:    strings.ToUpper(strings.TrimSpace(req.Section)),
		Provider:   provider,
		Model:      model,
		TokensUsed: tokensUsed,
		FromAI:     fromAI,
		Notice:     notice,
		Data:       data,
		Quota:      quota,
	}, nil
}

func (u *useCase) ChatAssist(ctx context.Context, actorID string, req domain.ChatAssistRequest) (*domain.ChatAssistResponse, error) {
	if len(req.Messages) == 0 || strings.TrimSpace(req.Messages[len(req.Messages)-1].Content) == "" {
		return nil, errors.New("pesan obrolan tidak boleh kosong")
	}
	if len(req.Messages) > 40 {
		req.Messages = req.Messages[len(req.Messages)-40:]
	}

	quota, err := u.GetAIQuota(ctx, actorID)
	if err != nil {
		return nil, err
	}
	if quota.Remaining <= 0 {
		return nil, fmt.Errorf("kuota asisten AI harian (%d permintaan/hari) untuk akun Anda telah habis; Anda masih dapat menyunting manual", quota.Limit)
	}

	reply, suggestedTitle, patch, tokensUsed, fromAI, notice, err := u.aiProvider.ChatAssist(ctx, req)
	if err != nil {
		return nil, err
	}

	if fromAI && u.redisClient != nil && strings.TrimSpace(actorID) != "" {
		key := quotaRedisKey(actorID, quota.Date)
		_ = u.redisClient.Incr(ctx, key).Err()
		_ = u.redisClient.Expire(ctx, key, 26*time.Hour).Err()
		quota, _ = u.GetAIQuota(ctx, actorID)
	}

	updated := make([]string, 0, len(patch))
	for k := range patch {
		updated = append(updated, k)
	}
	sort.Strings(updated)

	provider, model, _ := u.aiProvider.ProviderInfo()
	return &domain.ChatAssistResponse{
		Reply:          reply,
		SuggestedTitle: suggestedTitle,
		Patch:          patch,
		UpdatedFields:  updated,
		Provider:       provider,
		Model:          model,
		TokensUsed:     tokensUsed,
		FromAI:         fromAI,
		Notice:         notice,
		Quota:          quota,
	}, nil
}
