package domain

import (
	"encoding/json"
	"fmt"
	"strings"
	"time"
)

// PackageDocSpec mendefinisikan urutan & format kanonik 9 dokumen dalam satu paket perangkat ajar.
type PackageDocSpec struct {
	Number     int
	DocType    string
	Label      string
	FileFormat string
	BaseName   string
}

func CanonicalPackageDocSpecs() []PackageDocSpec {
	return []PackageDocSpec{
		{Number: 1, DocType: DocTypeCover, Label: "Cover Perangkat Ajar", FileFormat: TemplateFormatDocx, BaseName: "01_Cover"},
		{Number: 2, DocType: DocTypeKalender, Label: "Kalender Pendidikan", FileFormat: TemplateFormatXlsx, BaseName: "02_Kalender_Pendidikan"},
		{Number: 3, DocType: DocTypeBedahCP, Label: "Keterkaitan CP dan TP", FileFormat: TemplateFormatDocx, BaseName: "03_Keterkaitan_CP_TP"},
		{Number: 4, DocType: DocTypeAnalisisKompetensi, Label: "Analisis Kompetensi", FileFormat: TemplateFormatDocx, BaseName: "04_Analisis_Kompetensi"},
		{Number: 5, DocType: DocTypeAnalisisSKL, Label: "Analisis SKL", FileFormat: TemplateFormatDocx, BaseName: "05_Analisis_SKL"},
		{Number: 6, DocType: DocTypeRPE, Label: "Rincian Minggu Efektif", FileFormat: TemplateFormatDocx, BaseName: "06_Rincian_Minggu_Efektif"},
		{Number: 7, DocType: DocTypeProta, Label: "Program Tahunan", FileFormat: TemplateFormatDocx, BaseName: "07_Program_Tahunan"},
		{Number: 8, DocType: DocTypePromes, Label: "Program Semester", FileFormat: TemplateFormatXlsx, BaseName: "08_Program_Semester"},
		{Number: 9, DocType: DocTypeATP, Label: "Alur Tujuan Pembelajaran (ATP)", FileFormat: TemplateFormatDocx, BaseName: "09_ATP"},
	}
}

type PackageFileEntry struct {
	DocType         string `json:"doc_type"`
	Label           string `json:"label"`
	FileName        string `json:"file_name"`
	FileFormat      string `json:"file_format"`
	ContentType     string `json:"content_type"`
	FilePath        string `json:"file_path"`
	SizeBytes       int64  `json:"size_bytes"`
	TemplateID      string `json:"template_id,omitempty"`
	TemplateVersion int    `json:"template_version,omitempty"`
}

// DocumentPackage menyimpan satu versi paket 9 dokumen perangkat ajar yang dihasilkan dari rancangan inti.
type DocumentPackage struct {
	ID           string             `json:"id" gorm:"column:id;primaryKey"`
	SessionID    string             `json:"session_id" gorm:"column:session_id"`
	DocumentID   *string            `json:"document_id,omitempty" gorm:"column:document_id"`
	Version      int                `json:"version" gorm:"column:version"`
	AcademicYear string             `json:"academic_year" gorm:"column:academic_year"`
	Semester     string             `json:"semester" gorm:"column:semester"`
	SubjectCode  string             `json:"subject_code" gorm:"column:subject_code"`
	SubjectName  string             `json:"subject_name" gorm:"column:subject_name"`
	GradeLevel   string             `json:"grade_level" gorm:"column:grade_level"`
	TeacherID    string             `json:"teacher_id" gorm:"column:teacher_id"`
	TeacherName  string             `json:"teacher_name" gorm:"column:teacher_name"`
	FolderPath   string             `json:"folder_path" gorm:"column:folder_path;type:text"`
	Status       string             `json:"status" gorm:"column:status;default:'dibuat'"`
	FilesJSON    json.RawMessage    `json:"-" gorm:"column:files_json;type:jsonb;default:'[]'"`
	SnapshotJSON json.RawMessage    `json:"-" gorm:"column:snapshot_json;type:jsonb;default:'{}'"`
	Files        []PackageFileEntry `json:"files" gorm:"-"`
	CreatedAt    time.Time          `json:"created_at" gorm:"column:created_at"`
	UpdatedAt    time.Time          `json:"updated_at" gorm:"column:updated_at"`
}

func (DocumentPackage) TableName() string { return "kurikulum.document_packages" }

// PackageFolderParts membentuk jalur folder standar PRD:
// Perangkat Ajar / Tahun / Semester / Mapel / Kelas / Versi
func PackageFolderParts(academicYear, semester, subjectName, gradeLevel string, version int) ([]string, string) {
	if version <= 0 {
		version = 1
	}
	year := sanitizePathSeg(strings.ReplaceAll(academicYear, "/", "-"), "periode")
	sem := sanitizePathSeg(semester, "Ganjil")
	mapel := sanitizePathSeg(subjectName, "Umum")
	kelasRoman := GradeToRoman(ExtractGradeFromClassCode(gradeLevel))
	kelas := "Kelas " + sanitizePathSeg(kelasRoman, "VII")
	ver := fmt.Sprintf("v%d", version)
	parts := []string{"Perangkat Ajar", year, sem, mapel, kelas, ver}
	return parts, strings.Join(parts, " / ")
}
