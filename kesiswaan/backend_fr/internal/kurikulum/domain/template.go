package domain

import (
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"
	"unicode"
)

const (
	TemplateModePlaceholder       = "placeholder"
	TemplateModeStructuredExample = "structured_example"

	TemplateFormatDocx = "docx"
	TemplateFormatXlsx = "xlsx"

	TemplateStatusDraft     = "DRAFT"
	TemplateStatusPublished = "PUBLISHED"
	TemplateStatusArchived  = "ARCHIVED"

	FieldTypeText      = "teks"
	FieldTypeParagraph = "paragraf"
	FieldTypeList      = "daftar"
	FieldTypeTable     = "tabel"

	FieldSourceAI             = "ai"
	FieldSourceManual         = "manual"
	FieldSourceMasterMapel     = "master:mapel"
	FieldSourceMasterGuru      = "master:guru"
	FieldSourceMasterNIPGuru   = "master:nip_guru"
	FieldSourceMasterKelas     = "master:kelas"
	FieldSourceMasterTingkat   = "master:tingkat"
	FieldSourceMasterTahun     = "master:tahun_ajaran"
	FieldSourceMasterSemester  = "master:semester"
	FieldSourceMasterAlokasi   = "master:alokasi_jp"
	FieldSourceMasterSekolah   = "master:sekolah"
	FieldSourceMasterKepsek    = "master:kepala_sekolah"
	FieldSourceMasterNIPKepsek = "master:nip_kepala_sekolah"
)

type TemplateTableColumn struct {
	Key         string `json:"key"`
	Label       string `json:"label"`
	Description string `json:"description,omitempty"`
}

type TemplateField struct {
	Key         string                `json:"key"`
	Label       string                `json:"label"`
	Type        string                `json:"type"`
	Required    bool                  `json:"required"`
	Source      string                `json:"source"`
	AIHint      string                `json:"ai_hint,omitempty"`
	Placeholder string                `json:"placeholder,omitempty"`
	Columns     []TemplateTableColumn `json:"columns,omitempty"`
	SampleValue interface{}           `json:"sample_value,omitempty"`
	Order       int                   `json:"order"`
}

type TemplateSection struct {
	Key         string          `json:"key"`
	Title       string          `json:"title"`
	Description string          `json:"description,omitempty"`
	Order       int             `json:"order"`
	Fields      []TemplateField `json:"fields"`
}

type TemplateSchema struct {
	Version              int               `json:"version"`
	Mode                 string            `json:"mode"`
	DetectedPlaceholders []string          `json:"detected_placeholders,omitempty"`
	Sections             []TemplateSection `json:"sections"`
}

type DocumentTemplate struct {
	ID              string          `json:"id" gorm:"column:id;primaryKey"`
	Name            string          `json:"name" gorm:"column:name"`
	DocType         string          `json:"doc_type" gorm:"column:doc_type"`
	Description     string          `json:"description" gorm:"column:description"`
	TemplateMode    string          `json:"template_mode" gorm:"column:template_mode"`
	FileFormat      string          `json:"file_format" gorm:"column:file_format;default:'docx'"`
	SubjectCode     string          `json:"subject_code" gorm:"column:subject_code;default:''"`
	SourceFileName  string          `json:"source_file_name" gorm:"column:source_file_name"`
	SourceSizeBytes int64           `json:"source_size_bytes" gorm:"column:source_size_bytes"`
	SourceSHA256    string          `json:"source_sha256" gorm:"column:source_sha256"`
	SourceDocxBytes []byte          `json:"-" gorm:"column:source_docx_bytes;type:bytea"`
	SchemaJSON      json.RawMessage `json:"schema_json" gorm:"column:schema_json;type:jsonb"`
	Status          string          `json:"status" gorm:"column:status"`
	Version         int             `json:"version" gorm:"column:version"`
	IsDefault       bool            `json:"is_default" gorm:"column:is_default"`
	CreatedBy       string          `json:"created_by" gorm:"column:created_by"`
	UpdatedBy       string          `json:"updated_by" gorm:"column:updated_by"`
	CreatedAt       time.Time       `json:"created_at" gorm:"column:created_at"`
	UpdatedAt       time.Time       `json:"updated_at" gorm:"column:updated_at"`
}

func (DocumentTemplate) TableName() string { return "kurikulum.document_templates" }

type TemplateFilter struct {
	DocType     string
	SubjectCode string
	Status      string
	IncludeAll  bool
}

type UploadTemplateRequest struct {
	Name        string `json:"name"`
	DocType     string `json:"doc_type"`
	SubjectCode string `json:"subject_code,omitempty"`
	Description string `json:"description"`
	Status      string `json:"status"`
	IsDefault   bool   `json:"is_default"`
	SkipAI      bool   `json:"skip_ai"`
}

type UpdateTemplateRequest struct {
	Name        string          `json:"name"`
	DocType     string          `json:"doc_type"`
	SubjectCode *string         `json:"subject_code,omitempty"`
	Description string          `json:"description"`
	Status      string          `json:"status"`
	IsDefault   *bool           `json:"is_default"`
	Schema      *TemplateSchema `json:"schema"`
}

type PreviewTemplateRequest struct {
	Format string                 `json:"format"`
	Values map[string]interface{} `json:"values"`
}

type UploadTemplateResponse struct {
	Template     *DocumentTemplate `json:"template"`
	Schema       *TemplateSchema   `json:"schema"`
	DetectedByAI bool              `json:"detected_by_ai"`
	Notice       string            `json:"notice,omitempty"`
	TokensUsed   int               `json:"tokens_used"`
}

type DetectTemplateSchemaRequest struct {
	TemplateName         string          `json:"template_name"`
	DocType              string          `json:"doc_type"`
	Mode                 string          `json:"mode"`
	OutlineSummary       string          `json:"outline_summary"`
	DetectedPlaceholders []string        `json:"detected_placeholders"`
	BaseSchema           *TemplateSchema `json:"base_schema"`
}

func NormalizeTemplateStatus(raw string) string {
	switch strings.ToUpper(strings.TrimSpace(raw)) {
	case TemplateStatusPublished:
		return TemplateStatusPublished
	case TemplateStatusArchived:
		return TemplateStatusArchived
	default:
		return TemplateStatusDraft
	}
}

func NormalizeTemplateMode(raw string) string {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case TemplateModeStructuredExample:
		return TemplateModeStructuredExample
	default:
		return TemplateModePlaceholder
	}
}

func NormalizeFieldType(raw string) string {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case FieldTypeText, "text", "string":
		return FieldTypeText
	case FieldTypeParagraph, "paragraph", "textarea", "uraian":
		return FieldTypeParagraph
	case FieldTypeList, "list", "array", "poin":
		return FieldTypeList
	case FieldTypeTable, "table":
		return FieldTypeTable
	default:
		return FieldTypeParagraph
	}
}

func NormalizeFieldSource(raw string) string {
	s := strings.ToLower(strings.TrimSpace(raw))
	switch s {
	case FieldSourceAI,
		FieldSourceManual,
		FieldSourceMasterMapel,
		FieldSourceMasterGuru,
		FieldSourceMasterKelas,
		FieldSourceMasterTingkat,
		FieldSourceMasterTahun,
		FieldSourceMasterSemester,
		FieldSourceMasterAlokasi,
		FieldSourceMasterSekolah:
		return s
	default:
		if strings.HasPrefix(s, "master:") {
			return s
		}
		return FieldSourceAI
	}
}

func SanitizeSnakeKey(raw string) string {
	lower := strings.ToLower(strings.TrimSpace(raw))
	if lower == "" {
		return ""
	}
	var b strings.Builder
	lastUnderscore := false
	for _, r := range lower {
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

// ValidateAndNormalizeTemplateSchema memastikan skema template valid, konsisten, dan tidak memiliki kunci ganda.
func ValidateAndNormalizeTemplateSchema(s *TemplateSchema) error {
	if s == nil {
		return errors.New("skema template tidak boleh kosong")
	}
	if s.Version <= 0 {
		s.Version = 1
	}
	s.Mode = NormalizeTemplateMode(s.Mode)
	if len(s.Sections) == 0 {
		return errors.New("skema template wajib memiliki minimal satu seksi")
	}

	usedSectionKeys := make(map[string]bool)
	usedFieldKeys := make(map[string]bool)
	totalFields := 0

	for si := range s.Sections {
		sec := &s.Sections[si]
		secKey := SanitizeSnakeKey(sec.Key)
		if secKey == "" {
			secKey = SanitizeSnakeKey(sec.Title)
		}
		if secKey == "" {
			secKey = fmt.Sprintf("bagian_%d", si+1)
		}
		baseSecKey := secKey
		suffix := 2
		for usedSectionKeys[secKey] {
			secKey = fmt.Sprintf("%s_%d", baseSecKey, suffix)
			suffix++
		}
		usedSectionKeys[secKey] = true
		sec.Key = secKey
		if strings.TrimSpace(sec.Title) == "" {
			sec.Title = fmt.Sprintf("Bagian %d", si+1)
		} else {
			sec.Title = strings.TrimSpace(sec.Title)
		}
		sec.Description = strings.TrimSpace(sec.Description)
		sec.Order = si + 1

		for fi := range sec.Fields {
			f := &sec.Fields[fi]
			fKey := SanitizeSnakeKey(f.Key)
			if fKey == "" {
				fKey = SanitizeSnakeKey(f.Label)
			}
			if fKey == "" {
				fKey = fmt.Sprintf("kolom_%d_%d", si+1, fi+1)
			}
			baseFKey := fKey
			fSuffix := 2
			for usedFieldKeys[fKey] {
				fKey = fmt.Sprintf("%s_%d", baseFKey, fSuffix)
				fSuffix++
			}
			usedFieldKeys[fKey] = true
			f.Key = fKey
			if strings.TrimSpace(f.Label) == "" {
				f.Label = strings.ReplaceAll(fKey, "_", " ")
			} else {
				f.Label = strings.TrimSpace(f.Label)
			}
			f.Type = NormalizeFieldType(f.Type)
			f.Source = NormalizeFieldSource(f.Source)
			f.AIHint = strings.TrimSpace(f.AIHint)
			if strings.TrimSpace(f.Placeholder) == "" && s.Mode == TemplateModePlaceholder {
				f.Placeholder = "{{" + f.Key + "}}"
			} else {
				f.Placeholder = strings.TrimSpace(f.Placeholder)
			}
			f.Order = fi + 1

			if f.Type == FieldTypeTable {
				usedColKeys := make(map[string]bool)
				for ci := range f.Columns {
					col := &f.Columns[ci]
					cKey := SanitizeSnakeKey(col.Key)
					if cKey == "" {
						cKey = SanitizeSnakeKey(col.Label)
					}
					if cKey == "" {
						cKey = fmt.Sprintf("kol_%d", ci+1)
					}
					baseCKey := cKey
					cSuffix := 2
					for usedColKeys[cKey] {
						cKey = fmt.Sprintf("%s_%d", baseCKey, cSuffix)
						cSuffix++
					}
					usedColKeys[cKey] = true
					col.Key = cKey
					if strings.TrimSpace(col.Label) == "" {
						col.Label = strings.ReplaceAll(cKey, "_", " ")
					} else {
						col.Label = strings.TrimSpace(col.Label)
					}
					col.Description = strings.TrimSpace(col.Description)
				}
				if len(f.Columns) == 0 {
					f.Columns = []TemplateTableColumn{
						{Key: "aspek", Label: "Aspek / Uraian"},
						{Key: "keterangan", Label: "Keterangan"},
					}
				}
			}
			totalFields++
		}
	}

	if totalFields == 0 {
		return errors.New("skema template wajib memiliki minimal satu kolom isian")
	}
	return nil
}
