package domain

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"strings"
	"time"
	"unicode"
)

const (
	DocTypeRPP                = "RPP"
	DocTypeModulAjar          = "MODUL_AJAR"
	DocTypeRPE                = "RPE"
	DocTypeCP                 = "CP"
	DocTypeTP                 = "TP"
	DocTypeATP                = "ATP"
	DocTypeProta              = "PROTA"
	DocTypePromes             = "PROMES"
	DocTypeBedahCP            = "BEDAH_CP"
	DocTypeLKPD               = "LKPD"
	DocTypeCover              = "COVER"
	DocTypeKalender           = "KALENDER"
	DocTypePaket              = "PAKET_PERANGKAT"
	DocTypeAnalisisKompetensi = "ANALISIS_KOMPETENSI"
	DocTypeAnalisisSKL        = "ANALISIS_SKL"
	DocTypeJurnalMengajar     = "JURNAL_MENGAJAR"
	DocTypeKKTP               = "KKTP"
	DocTypePemetaanPenilaian  = "PEMETAAN_PENILAIAN"
	DocTypeIPK                = "IPK"

	StatusDraft     = "DRAFT"
	StatusPublished = "PUBLISHED"

	SectionCPTP         = "CP_TP"
	SectionATP          = "ATP"
	SectionKegiatanInti = "KEGIATAN_INTI"
	SectionAsesmen      = "ASESMEN_RUBRIK"
	SectionBobotNilai   = "BOBOT_NILAI"
	SectionRPEProta     = "RPE_PROTA_PROMES"
)

type TeachingDocument struct {
	ID                string          `json:"id" gorm:"column:id;primaryKey"`
	AcademicYear      string          `json:"academic_year" gorm:"column:academic_year"`
	Semester          string          `json:"semester" gorm:"column:semester"`
	SubjectCode       string          `json:"subject_code" gorm:"column:subject_code"`
	SubjectName       string          `json:"subject_name" gorm:"column:subject_name"`
	GradeLevel        string          `json:"grade_level" gorm:"column:grade_level"`
	ClassTargets      string          `json:"class_targets" gorm:"column:class_targets"`
	TeacherSsoID      string          `json:"teacher_sso_id" gorm:"column:teacher_sso_id"`
	TeacherName       string          `json:"teacher_name" gorm:"column:teacher_name"`
	DocType           string          `json:"doc_type" gorm:"column:doc_type"`
	Title             string          `json:"title" gorm:"column:title"`
	ContentJSON       json.RawMessage `json:"content_json" gorm:"column:content_json;type:jsonb"`
	ExportedFilePath  string          `json:"exported_file_path" gorm:"column:exported_file_path"`
	Status            string          `json:"status" gorm:"column:status"`
	IsSharedReference bool            `json:"is_shared_reference" gorm:"column:is_shared_reference"`
	AIGenerated       bool            `json:"ai_generated" gorm:"column:ai_generated"`
	AIProvider        string          `json:"ai_provider" gorm:"column:ai_provider"`
	AITokensUsed      int             `json:"ai_tokens_used" gorm:"column:ai_tokens_used"`
	Version            int             `json:"version" gorm:"column:version"`
	ParentDocID        *string         `json:"parent_doc_id,omitempty" gorm:"column:parent_doc_id"`
	TemplateID              *string         `json:"template_id,omitempty" gorm:"column:template_id"`
	TemplateVersion         *int            `json:"template_version,omitempty" gorm:"column:template_version"`
	TemplateValuesJSON      json.RawMessage `json:"template_values_json,omitempty" gorm:"column:template_values_json;type:jsonb;default:'{}'"`
	WorkflowStage           string          `json:"workflow_stage" gorm:"column:workflow_stage;default:'draf'"`
	TeacherApprovedAt       *time.Time      `json:"teacher_approved_at,omitempty" gorm:"column:teacher_approved_at"`
	PrincipalApprovalStatus string          `json:"principal_approval_status" gorm:"column:principal_approval_status;default:'PENDING'"`
	PrincipalApprovedBy     string          `json:"principal_approved_by,omitempty" gorm:"column:principal_approved_by"`
	PrincipalApprovedName   string          `json:"principal_approved_name,omitempty" gorm:"column:principal_approved_name"`
	PrincipalApprovedNIP    string          `json:"principal_approved_nip,omitempty" gorm:"column:principal_approved_nip"`
	PrincipalApprovedAt     *time.Time      `json:"principal_approved_at,omitempty" gorm:"column:principal_approved_at"`
	PrincipalSignatureCode  string          `json:"principal_signature_code,omitempty" gorm:"column:principal_signature_code"`
	PrincipalNote           string          `json:"principal_note,omitempty" gorm:"column:principal_note"`
	CreatedAt               time.Time       `json:"created_at" gorm:"column:created_at"`
	UpdatedAt               time.Time       `json:"updated_at" gorm:"column:updated_at"`
}

func (TeachingDocument) TableName() string { return "kurikulum.teaching_documents" }

type DocumentIdentity struct {
	Fase         string `json:"fase"`
	AlokasiWaktu string `json:"alokasi_waktu"`
	PertemuanKe  string `json:"pertemuan_ke"`
	MateriPokok  string `json:"materi_pokok"`
	ProfilP5     string `json:"profil_p5"`
	GuruNIP      string `json:"guru_nip,omitempty"`
}

type RubricRow struct {
	Aspek       string `json:"aspek"`
	BaikSekali  string `json:"baik_sekali"`
	Baik        string `json:"baik"`
	Cukup       string `json:"cukup"`
	PerluBimbingan string `json:"perlu_bimbingan"`
}

type WeightSchemeItem struct {
	ComponentCode  string  `json:"component_code"`
	ComponentLabel string  `json:"component_label"`
	WeightPct      float64 `json:"weight_pct"`
	SourceType     string  `json:"source_type"`
}

type TeachingDocumentContent struct {
	Identitas           DocumentIdentity   `json:"identitas"`
	CapaianPembelajaran string             `json:"capaian_pembelajaran"`
	TujuanPembelajaran  []string           `json:"tujuan_pembelajaran"`
	AlurTujuan          []string           `json:"alur_tujuan"`
	KegiatanAwal        []string           `json:"kegiatan_awal"`
	KegiatanInti        []string           `json:"kegiatan_inti"`
	KegiatanPenutup     []string           `json:"kegiatan_penutup"`
	AsesmenFormatif     string             `json:"asesmen_formatif"`
	AsesmenSumatif      string             `json:"asesmen_sumatif"`
	Rubrik              []RubricRow        `json:"rubrik"`
	RpeRingkasan        string             `json:"rpe_ringkasan"`
	ProtaRingkasan      string             `json:"prota_ringkasan"`
	PromesRingkasan     string             `json:"promes_ringkasan"`
	BobotPenilaian      []WeightSchemeItem `json:"bobot_penilaian"`
	CatatanGuru         string             `json:"catatan_guru"`
}

type DocumentFilter struct {
	AcademicYear    string
	Semester        string
	SubjectCode     string
	GradeLevel      string
	DocType         string
	Status          string
	Scope           string // "mine" | "shared" | "all"
	TeacherID       string
	FilterTeacherID string
	ActorRole       string
	Search          string
}

type SubjectFolderSummary struct {
	AcademicYear   string `json:"academic_year"`
	Semester       string `json:"semester"`
	SubjectCode    string `json:"subject_code"`
	SubjectName    string `json:"subject_name"`
	GradeLevel     string `json:"grade_level"`
	TotalDocs      int64  `json:"total_docs"`
	PublishedDocs  int64  `json:"published_docs"`
	DraftDocs      int64  `json:"draft_docs"`
	MyDocs         int64  `json:"my_docs"`
	SharedDocs     int64  `json:"shared_docs"`
}

type AIQuotaInfo struct {
	Date           string           `json:"date"`
	Used           int              `json:"used"`
	Limit          int              `json:"limit"`
	Remaining      int              `json:"remaining"`
	Provider       string           `json:"provider"`
	Model          string           `json:"model"`
	DocModel       string           `json:"doc_model,omitempty"`
	ChatModel      string           `json:"chat_model,omitempty"`
	Configured     bool             `json:"configured"`
	Monthly        *AIQuotaBucket   `json:"monthly,omitempty"`
	Daily          *AIQuotaBucket   `json:"daily,omitempty"`
	ActionWeights  map[string]int   `json:"action_weights,omitempty"`
	ActiveOverride *AIQuotaOverride `json:"active_override,omitempty"`
}

type GenerateSectionRequest struct {
	DocType     string `json:"doc_type"`
	Section     string `json:"section"`
	SubjectCode string `json:"subject_code"`
	SubjectName string `json:"subject_name"`
	GradeLevel  string `json:"grade_level"`
	Semester    string `json:"semester"`
	Topic       string `json:"topic"`
	ContextNote string `json:"context_note"`
}

type GenerateSectionResponse struct {
	Section      string                 `json:"section"`
	Provider     string                 `json:"provider"`
	Model        string                 `json:"model"`
	TokensUsed   int                    `json:"tokens_used"`
	InputTokens  int                    `json:"input_tokens,omitempty"`
	OutputTokens int                    `json:"output_tokens,omitempty"`
	PointsUsed   int                    `json:"points_used"`
	FromAI       bool                   `json:"from_ai"`
	Notice       string                 `json:"notice,omitempty"`
	Data         map[string]interface{} `json:"data"`
	Quota        *AIQuotaInfo           `json:"quota,omitempty"`
}

type SaveDocumentRequest struct {
	AcademicYear      string                  `json:"academic_year"`
	Semester          string                  `json:"semester"`
	SubjectCode       string                  `json:"subject_code"`
	SubjectName       string                  `json:"subject_name"`
	GradeLevel        string                  `json:"grade_level"`
	ClassTargets      string                  `json:"class_targets"`
	DocType           string                  `json:"doc_type"`
	Title             string                  `json:"title"`
	Content           TeachingDocumentContent `json:"content"`
	Status            string                  `json:"status"`
	IsSharedReference *bool                   `json:"is_shared_reference"`
	AIGenerated       bool                    `json:"ai_generated"`
	AIProvider        string                  `json:"ai_provider"`
	AITokensUsed      int                     `json:"ai_tokens_used"`
	TemplateID        *string                 `json:"template_id,omitempty"`
	TemplateValues    map[string]interface{}  `json:"template_values,omitempty"`
}

type CloneDocumentRequest struct {
	TargetGradeLevel   string `json:"target_grade_level"`
	TargetClassTargets string `json:"target_class_targets"`
	TargetTitle        string `json:"target_title"`
	AcademicYear       string `json:"academic_year"`
	Semester           string `json:"semester"`
}

type SyncWeightsRequest struct {
	ClassNames []string `json:"class_names"`
}

type ChatAssistMessage struct {
	Role    string `json:"role"` // "user" | "assistant"
	Content string `json:"content"`
}

type ChatAssistRequest struct {
	DocType        string                  `json:"doc_type"`
	SubjectCode    string                  `json:"subject_code"`
	SubjectName    string                  `json:"subject_name"`
	GradeLevel     string                  `json:"grade_level"`
	Semester       string                  `json:"semester"`
	CurrentTitle   string                  `json:"current_title"`
	CurrentContent TeachingDocumentContent `json:"current_content"`
	Messages       []ChatAssistMessage     `json:"messages"`
}

type ChatAssistResponse struct {
	Reply          string                 `json:"reply"`
	SuggestedTitle string                 `json:"suggested_title,omitempty"`
	Patch          map[string]interface{} `json:"patch,omitempty"`
	UpdatedFields  []string               `json:"updated_fields,omitempty"`
	Provider       string                 `json:"provider"`
	Model          string                 `json:"model"`
	TokensUsed     int                    `json:"tokens_used"`
	InputTokens    int                    `json:"input_tokens,omitempty"`
	OutputTokens   int                    `json:"output_tokens,omitempty"`
	PointsUsed     int                    `json:"points_used"`
	FromAI         bool                   `json:"from_ai"`
	Notice         string                 `json:"notice,omitempty"`
	Quota          *AIQuotaInfo           `json:"quota,omitempty"`
}

type AIProvider interface {
	ProviderInfo() (provider string, model string, configured bool)
	ModelForAction(action string) string
	GenerateSection(ctx context.Context, req GenerateSectionRequest) (data map[string]interface{}, usage TokenUsage, fromAI bool, notice string, err error)
	ChatAssist(ctx context.Context, req ChatAssistRequest) (reply string, suggestedTitle string, patch map[string]interface{}, usage TokenUsage, fromAI bool, notice string, err error)
	DetectTemplateSchema(ctx context.Context, req DetectTemplateSchemaRequest) (schema *TemplateSchema, usage TokenUsage, fromAI bool, notice string, err error)
	ConsultativeBrainstorm(ctx context.Context, in BrainstormInput) (out BrainstormOutput, usage TokenUsage, fromAI bool, notice string, err error)
	FillTemplate(ctx context.Context, in FillTemplateInput) (out FillTemplateOutput, usage TokenUsage, fromAI bool, notice string, err error)
	ReviseTemplateField(ctx context.Context, in ReviseFieldInput) (out ReviseFieldOutput, usage TokenUsage, fromAI bool, notice string, err error)
	CheckConsistency(ctx context.Context, in ConsistencyInput) (report ConsistencyReport, usage TokenUsage, fromAI bool, notice string, err error)
}

type Repository interface {
	ListDocuments(ctx context.Context, f DocumentFilter) ([]TeachingDocument, error)
	ListFolders(ctx context.Context, academicYear, semester, teacherID string) ([]SubjectFolderSummary, error)
	GetByID(ctx context.Context, id string) (*TeachingDocument, error)
	Create(ctx context.Context, doc *TeachingDocument) error
	Update(ctx context.Context, doc *TeachingDocument) error
	Delete(ctx context.Context, id string) error
	UpdateExportedFilePath(ctx context.Context, id, filePath string) error

	ListAssignments(ctx context.Context, academicYear, semester string, activeOnly bool) ([]DocumentAssignment, error)
	GetAssignmentByID(ctx context.Context, id string) (*DocumentAssignment, error)
	CreateAssignment(ctx context.Context, a *DocumentAssignment) error
	UpdateAssignment(ctx context.Context, a *DocumentAssignment) error
	DeleteAssignment(ctx context.Context, id string) error

	CreateReminder(ctx context.Context, r *AssignmentReminder) error
	ListRemindersByAssignment(ctx context.Context, assignmentID string) ([]AssignmentReminder, error)
	ListRemindersForTeacher(ctx context.Context, teacherID, teacherName string, limit int) ([]AssignmentReminder, error)
	MarkReminderRead(ctx context.Context, reminderID, teacherID, teacherName string) error

	ReserveAIQuota(ctx context.Context, entry *AIUsageLog, defaultMonthly, defaultDaily int, monthStart, dayStart, monthReset, dayReset time.Time) (effMonthly, effDaily, usedMonthly, usedDaily int, activeOverride *AIQuotaOverride, err error)
	FinalizeAIUsage(ctx context.Context, id, status, model string, tokenIn, tokenOut, finalPoints int) error
	GetAIQuotaSnapshot(ctx context.Context, guruID string, defaultMonthly, defaultDaily int, monthStart, dayStart time.Time) (effMonthly, effDaily, usedMonthly, usedDaily int, activeOverride *AIQuotaOverride, err error)
	ListQuotaOverrides(ctx context.Context) ([]AIQuotaOverride, error)
	UpsertQuotaOverride(ctx context.Context, ov *AIQuotaOverride) error
	DeleteQuotaOverride(ctx context.Context, id string) error

	ListTemplates(ctx context.Context, f TemplateFilter) ([]DocumentTemplate, error)
	GetTemplateByID(ctx context.Context, id string) (*DocumentTemplate, error)
	CreateTemplate(ctx context.Context, tpl *DocumentTemplate) error
	UpdateTemplate(ctx context.Context, tpl *DocumentTemplate) error
	ClearDefaultTemplateForDocType(ctx context.Context, docType, exceptID string) error
	CountDocumentsByTemplateID(ctx context.Context, templateID string) (int64, error)
	DeleteTemplate(ctx context.Context, id string) error

	ListTeacherSchedules(ctx context.Context, teacherID, teacherName, academicYear, semester string) ([]TeacherScheduleRow, error)
	ListScheduleTeachers(ctx context.Context, academicYear, semester string) ([]TeacherIdentity, error)
	ListDistinctAcademicYears(ctx context.Context) ([]string, error)
	ListAISessions(ctx context.Context, guruID, documentID, templateID string, limit int) ([]AISession, error)
	GetAISessionByID(ctx context.Context, id string) (*AISession, error)
	CreateAISession(ctx context.Context, s *AISession) error
	UpdateAISession(ctx context.Context, s *AISession) error
}

type UseCase interface {
	ListFolders(ctx context.Context, academicYear, semester, teacherID string) ([]SubjectFolderSummary, error)
	ListTeacherFolders(ctx context.Context, f TeacherFolderFilter) (*TeacherFoldersResponse, error)
	ListDocuments(ctx context.Context, f DocumentFilter) ([]TeachingDocument, error)
	GetDocument(ctx context.Context, id string) (*TeachingDocument, error)
	CreateDocument(ctx context.Context, actorID, actorName string, req SaveDocumentRequest) (*TeachingDocument, error)
	UpdateDocument(ctx context.Context, actorID, actorRole, id string, req SaveDocumentRequest) (*TeachingDocument, error)
	DeleteDocument(ctx context.Context, actorID, actorRole, id string) error
	CloneDocument(ctx context.Context, actorID, actorName, id string, req CloneDocumentRequest) (*TeachingDocument, error)
	SyncWeightsToRapor(ctx context.Context, actorID, docID string, req SyncWeightsRequest) (int, error)
	ExportDocument(ctx context.Context, docID, format string) (fileName, contentType string, payload []byte, savedPath string, err error)
	GetAIQuota(ctx context.Context, actorID string) (*AIQuotaInfo, error)
	ListQuotaOverrides(ctx context.Context) ([]AIQuotaOverride, error)
	UpsertQuotaOverride(ctx context.Context, actorID string, req SaveQuotaOverrideRequest) (*AIQuotaOverride, error)
	DeleteQuotaOverride(ctx context.Context, id string) error
	GenerateSection(ctx context.Context, actorID string, req GenerateSectionRequest) (*GenerateSectionResponse, error)
	ChatAssist(ctx context.Context, actorID string, req ChatAssistRequest) (*ChatAssistResponse, error)

	UploadDocument(ctx context.Context, actorID, actorName string, req UploadDocumentRequest, originalFilename string, payload []byte) (*TeachingDocument, error)
	DownloadUploadedDocument(ctx context.Context, docID string) (fileName, contentType string, payload []byte, err error)
	ListAssignments(ctx context.Context, academicYear, semester string, activeOnly bool) ([]DocumentAssignment, error)
	CreateAssignment(ctx context.Context, actorID, actorName string, req SaveAssignmentRequest) (*DocumentAssignment, error)
	UpdateAssignment(ctx context.Context, id string, req SaveAssignmentRequest) (*DocumentAssignment, error)
	DeleteAssignment(ctx context.Context, id string) error
	GetMonitoringChecklist(ctx context.Context, filter ChecklistFilter) (*MonitoringChecklistResponse, error)
	SendReminders(ctx context.Context, assignmentID, actorID, actorName string, req SendReminderRequest) ([]AssignmentReminder, error)
	ListReminders(ctx context.Context, assignmentID string) ([]AssignmentReminder, error)
	GetMyTasksAndReminders(ctx context.Context, actorID, actorUsername, actorName string) (*MyTasksResponse, error)
	MarkReminderRead(ctx context.Context, reminderID, actorID, actorName string) error

	ListTemplates(ctx context.Context, actorRole string, f TemplateFilter) ([]DocumentTemplate, error)
	GetTemplate(ctx context.Context, actorRole, id string) (*DocumentTemplate, error)
	ResolveTemplate(ctx context.Context, docType, subjectCode string) (*DocumentTemplate, error)
	UploadTemplate(ctx context.Context, actorID string, req UploadTemplateRequest, fileName string, docxBytes []byte) (*UploadTemplateResponse, error)
	ReplaceTemplateFile(ctx context.Context, actorID, id, fileName string, rawBytes []byte) (*UploadTemplateResponse, error)
	DownloadTemplateSource(ctx context.Context, actorRole, id string) (fileName, contentType string, payload []byte, err error)
	UpdateTemplate(ctx context.Context, actorID, id string, req UpdateTemplateRequest) (*DocumentTemplate, error)
	PreviewTemplate(ctx context.Context, id string, req PreviewTemplateRequest) (fileName, contentType string, payload []byte, err error)
	DeleteTemplate(ctx context.Context, actorID, id string) (archived bool, err error)

	GetTeachingContext(ctx context.Context, actorID, actorName, academicYear, semester string) (*TeachingContextResponse, error)
	GetKurikulumMeta(ctx context.Context, actorID, actorName string) (*KurikulumMetaResponse, error)
	GetPublicKurikulumMeta(ctx context.Context) (*KurikulumMetaResponse, error)
	ListPublicTeacherFolders(ctx context.Context, f TeacherFolderFilter) (*TeacherFoldersResponse, error)
	DownloadPublicUploadedDocument(ctx context.Context, docID string) (fileName, contentType string, payload []byte, err error)
	ExportPublicDocument(ctx context.Context, docID, format string) (fileName, contentType string, payload []byte, err error)
	ListAISessions(ctx context.Context, actorID, documentID, templateID string) ([]AISession, error)
	CreateAISession(ctx context.Context, actorID, actorName string, req CreateSessionRequest) (*AISession, error)
	GetAISession(ctx context.Context, actorID, actorRole, id string) (*AISession, error)
	SendSessionMessage(ctx context.Context, actorID, actorRole, sessionID string, req SessionMessageRequest) (*SessionMessageResponse, error)
	FillTemplateFromSession(ctx context.Context, actorID, actorRole, sessionID string, req FillTemplateRequest) (*FillTemplateResponse, error)
	ReviseSessionField(ctx context.Context, actorID, actorRole, sessionID string, req ReviseFieldRequest) (*ReviseFieldResponse, error)
	CheckSessionConsistency(ctx context.Context, actorID, actorRole, sessionID string, req CheckConsistencyRequest) (*CheckConsistencyResponse, error)

	ListCPReferences(ctx context.Context, subjectCode, subjectName, fase string) ([]CPReference, error)
	ListAdminCPReferences(ctx context.Context, actorRole, subjectCode, subjectName, fase, verificationStatus string) ([]CPReference, error)
	ImportCPReferences(ctx context.Context, actorRole string, req ImportCPReferencesRequest) ([]CPReference, error)
	VerifyCPReferences(ctx context.Context, actorID, actorRole, actorName string, req VerifyCPReferencesRequest) ([]CPReference, error)
	GetEffectiveWeeks(ctx context.Context, academicYear, semester string) (*EffectiveWeeksResponse, error)
	SaveAcademicCalendar(ctx context.Context, actorID, actorRole, actorName string, req SaveAcademicCalendarRequest) (*EffectiveWeeksResponse, error)
	CalculateAllocation(ctx context.Context, req CalculateAllocationRequest) (*CalculateAllocationResponse, error)
	ValidateModulAllocation(ctx context.Context, req ModulAjarAllocationInput) ModulAjarValidationResult
	ListAssistantSessions(ctx context.Context, actorID, documentID string) ([]AssistantSessionResponse, error)
	CreateAssistantSession(ctx context.Context, actorID, actorName string, req CreateAssistantSessionRequest) (*AssistantSessionResponse, error)
	CreateModulSessionFromATP(ctx context.Context, actorID, actorName string, req CreateModulFromATPRequest) (*AssistantSessionResponse, error)
	GenerateModulSection(ctx context.Context, actorID, actorRole, sessionID string, req GenerateModulSectionRequest) (*AssistantSessionResponse, error)
	GetAssistantSession(ctx context.Context, actorID, actorRole, id string) (*AssistantSessionResponse, error)
	SendAssistantChat(ctx context.Context, actorID, actorRole, sessionID string, req AssistantChatRequest) (*AssistantChatResponse, error)
	ApplyAssistantProposal(ctx context.Context, actorID, actorRole, sessionID, messageID string) (*AssistantSessionResponse, error)
	DismissAssistantProposal(ctx context.Context, actorID, actorRole, sessionID, messageID string) (*AssistantSessionResponse, error)
	SaveAssistantDraft(ctx context.Context, actorID, actorRole, sessionID string, req SaveAssistantDraftRequest) (*AssistantSessionResponse, error)
	ApproveAssistantSession(ctx context.Context, actorID, actorRole, sessionID string) (*AssistantSessionResponse, error)
	FinalizeAssistantSession(ctx context.Context, actorID, actorRole, sessionID string) (*AssistantSessionResponse, error)
	SaveAssistantSession(ctx context.Context, actorID, actorRole, sessionID string) (*AssistantSessionResponse, error)
	CreateNewAssistantVersion(ctx context.Context, actorID, actorRole, sessionID string) (*AssistantSessionResponse, error)
	ListPrincipalApprovalDocuments(ctx context.Context, status string) ([]TeachingDocument, error)
	ReviewPrincipalApproval(ctx context.Context, actorID, actorRole, actorName, docID string, req PrincipalApprovalRequest) (*TeachingDocument, error)
	ListDocumentVersions(ctx context.Context, actorID, actorRole, docID string) ([]DocumentVersion, error)
	DownloadDocumentVersion(ctx context.Context, actorID, actorRole, docID string, version int, format string) (fileName, contentType string, payload []byte, err error)
	GeneratePackageForSession(ctx context.Context, actorID, actorRole, sessionID string) (*AssistantSessionResponse, error)
	ListSessionPackages(ctx context.Context, actorID, actorRole, sessionID string) ([]DocumentPackage, error)
	DownloadPackageFile(ctx context.Context, actorID, actorRole, packageID, docType string) (fileName, contentType string, payload []byte, err error)
	ListApprovedModuleMeetings(ctx context.Context, filter ApprovedMeetingFilter) ([]ApprovedModuleMeeting, error)
}

func NormalizeDocType(raw string) (string, error) {
	s := strings.ToUpper(strings.TrimSpace(raw))
	if s == "" {
		return DocTypeRPP, nil
	}
	switch s {
	case DocTypeRPP, DocTypeModulAjar, DocTypeRPE, DocTypeCP, DocTypeTP, DocTypeATP,
		DocTypeProta, DocTypePromes, DocTypeBedahCP, DocTypeLKPD,
		DocTypeCover, DocTypeKalender, DocTypePaket, DocTypeAnalisisKompetensi, DocTypeAnalisisSKL,
		DocTypeJurnalMengajar, DocTypeKKTP, DocTypePemetaanPenilaian, DocTypeIPK:
		return s, nil
	default:
		return "", fmt.Errorf("jenis perangkat ajar '%s' tidak valid", raw)
	}
}

func NormalizeGenerateSection(raw string) (string, error) {
	s := strings.ToUpper(strings.TrimSpace(raw))
	switch s {
	case SectionCPTP, SectionATP, SectionKegiatanInti, SectionAsesmen, SectionBobotNilai, SectionRPEProta:
		return s, nil
	default:
		return "", fmt.Errorf("bagian generate AI '%s' tidak valid", raw)
	}
}

func NormalizeCode(code string) string {
	trimmed := strings.ToUpper(strings.TrimSpace(code))
	if trimmed == "" {
		return ""
	}
	var b strings.Builder
	lastUnderscore := false
	for _, r := range trimmed {
		if unicode.IsLetter(r) || unicode.IsDigit(r) {
			b.WriteRune(r)
			lastUnderscore = false
		} else if !lastUnderscore && b.Len() > 0 {
			b.WriteRune('_')
			lastUnderscore = true
		}
	}
	return strings.Trim(b.String(), "_")
}

func ValidateWeightScheme(items []WeightSchemeItem) error {
	if len(items) == 0 {
		return nil
	}
	seen := make(map[string]bool, len(items))
	sum := 0.0
	for i, it := range items {
		code := NormalizeCode(it.ComponentCode)
		if code == "" {
			return fmt.Errorf("kode komponen bobot ke-%d wajib diisi", i+1)
		}
		if seen[code] {
			return fmt.Errorf("kode komponen bobot '%s' duplikat", code)
		}
		seen[code] = true
		if strings.TrimSpace(it.ComponentLabel) == "" {
			return fmt.Errorf("label komponen '%s' wajib diisi", code)
		}
		if it.WeightPct < 0 || it.WeightPct > 100 || math.IsNaN(it.WeightPct) {
			return fmt.Errorf("bobot komponen '%s' harus 0-100", code)
		}
		sum += it.WeightPct
	}
	if math.Abs(sum-100.0) > 0.01 {
		return fmt.Errorf("total bobot penilaian RPP harus 100%% (saat ini %.2f%%)", sum)
	}
	return nil
}

// BuildModularPrompt menyusun prompt ultra-ringkas dalam format JSON terstruktur untuk menghemat token LLM.
func BuildModularPrompt(req GenerateSectionRequest) (string, int) {
	subj := strings.TrimSpace(req.SubjectName)
	if subj == "" {
		subj = strings.TrimSpace(req.SubjectCode)
	}
	grade := strings.TrimSpace(req.GradeLevel)
	if grade == "" {
		grade = "7"
	}
	sem := strings.ToUpper(strings.TrimSpace(req.Semester))
	if sem == "" {
		sem = "GANJIL"
	}
	topic := strings.TrimSpace(req.Topic)
	if topic == "" {
		topic = "Topik Inti Semester " + sem
	}
	note := strings.TrimSpace(req.ContextNote)

	header := fmt.Sprintf("Kurikulum Merdeka SMP Kelas %s Semester %s, Mapel: %s, Topik: %s.", grade, sem, subj, topic)
	if note != "" {
		header += " Catatan guru: " + note + "."
	}

	section, _ := NormalizeGenerateSection(req.Section)
	switch section {
	case SectionCPTP:
		return header + ` Hasilkan JSON ringkas berbahasa Indonesia: {"capaian_pembelajaran":"string maksimal 2 kalimat","tujuan_pembelajaran":["TP 1...","TP 2...","TP 3..."]}.`, 480
	case SectionATP:
		return header + ` Hasilkan JSON ringkas berbahasa Indonesia: {"alur_tujuan":["Pertemuan 1: ...","Pertemuan 2: ...","Pertemuan 3: ...","Pertemuan 4: ..."]}.`, 480
	case SectionKegiatanInti:
		return header + ` Hasilkan JSON langkah pembelajaran ringkas: {"kegiatan_awal":["1...","2..."],"kegiatan_inti":["1...","2...","3...","4..."],"kegiatan_penutup":["1...","2..."]}.`, 720
	case SectionAsesmen:
		return header + ` Hasilkan JSON asesmen & rubrik ringkas: {"asesmen_formatif":"string","asesmen_sumatif":"string","rubrik":[{"aspek":"Pemahaman Konsep","baik_sekali":"...","baik":"...","cukup":"...","perlu_bimbingan":"..."}]}.`, 720
	case SectionBobotNilai:
		return header + ` Hasilkan JSON rekomendasi bobot komponen penilaian berjumlah TEPAT 100%: {"bobot_penilaian":[{"component_code":"TUGAS","component_label":"Tugas Harian","weight_pct":20,"source_type":"MANUAL"},{"component_code":"KEAKTIFAN","component_label":"Keaktifan","weight_pct":10,"source_type":"MANUAL"},{"component_code":"UH","component_label":"Ulangan Harian","weight_pct":20,"source_type":"CBT_UH"},{"component_code":"UTS","component_label":"UTS / ASTS","weight_pct":20,"source_type":"CBT_UTS"},{"component_code":"UAS","component_label":"UAS / ASAS","weight_pct":30,"source_type":"CBT_UAS"}]}.`, 520
	case SectionRPEProta:
		return header + ` Hasilkan JSON ringkas RPE/Prota/Promes SMP: {"rpe_ringkasan":"string rincian pekan efektif","prota_ringkasan":"string alokasi JP setahun","promes_ringkasan":"string distribusi materi semester"}.`, 640
	default:
		return header + ` Hasilkan JSON ringkas sesuai konteks.`, 480
	}
}
