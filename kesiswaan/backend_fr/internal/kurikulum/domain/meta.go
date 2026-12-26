package domain

import (
	"sort"
	"strings"
)

type SchoolProfileMeta struct {
	Name          string `json:"name"`
	Address       string `json:"address"`
	PrincipalName string `json:"principal_name"`
	PrincipalNIP  string `json:"principal_nip"`
}

type AcademicPeriodMeta struct {
	AcademicYear string `json:"academic_year"`
	Semester     string `json:"semester"`
	StartDate    string `json:"start_date,omitempty"`
	EndDate      string `json:"end_date,omitempty"`
	KKM          int    `json:"kkm,omitempty"`
}

type DocTypeMeta struct {
	Code           string `json:"code"`
	Label          string `json:"label"`
	IsDeepLearning bool   `json:"is_deep_learning"`
}

type CodeLabelOption struct {
	Code  string `json:"code"`
	Label string `json:"label"`
}

type ValueLabelOption struct {
	Value string `json:"value"`
	Label string `json:"label"`
}

type GradeLevelMeta struct {
	Code  string `json:"code"`
	Roman string `json:"roman"`
	Label string `json:"label"`
	Fase  string `json:"fase"`
}

type QuotaDefaultsMeta struct {
	MonthlyPoints int            `json:"monthly_points"`
	DailyPoints   int            `json:"daily_points"`
	ActionWeights map[string]int `json:"action_weights"`
}

type StarterPromptMeta struct {
	Questions []string             `json:"questions"`
	Options   []ConsultativeOption `json:"options"`
}

type KurikulumMetaResponse struct {
	SchoolProfile             SchoolProfileMeta          `json:"school_profile"`
	ActivePeriod              AcademicPeriodMeta         `json:"active_period"`
	AcademicYears             []string                   `json:"academic_years"`
	Semesters                 []CodeLabelOption          `json:"semesters"`
	GradeLevels               []GradeLevelMeta           `json:"grade_levels"`
	DocTypes                  []DocTypeMeta              `json:"doc_types"`
	DocStatuses               []CodeLabelOption          `json:"doc_statuses"`
	DefaultRequiredDocTypes   []string                   `json:"default_required_doc_types"`
	TemplateFieldTypes        []ValueLabelOption         `json:"template_field_types"`
	TemplateFieldSources      []ValueLabelOption         `json:"template_field_sources"`
	MeetingCountOptions       []string                   `json:"meeting_count_options"`
	DefaultTargetPesertaDidik string                     `json:"default_target_peserta_didik"`
	DefaultMeetingCount       string                     `json:"default_meeting_count"`
	DefaultSchemas            map[string]*TemplateSchema `json:"default_schemas"`
	DefaultWeights            []WeightSchemeItem         `json:"default_weights"`
	DefaultContent            TeachingDocumentContent    `json:"default_content"`
	QuotaDefaults             QuotaDefaultsMeta          `json:"quota_defaults"`
	StarterPrompt             StarterPromptMeta          `json:"starter_prompt"`
}

func CanonicalDocTypes() []DocTypeMeta {
	return []DocTypeMeta{
		{Code: DocTypeCover, Label: "Cover Perangkat Ajar", IsDeepLearning: false},
		{Code: DocTypeKalender, Label: "Kalender Pendidikan", IsDeepLearning: false},
		{Code: DocTypeBedahCP, Label: "Analisis Keterkaitan CP & TP", IsDeepLearning: false},
		{Code: DocTypeAnalisisKompetensi, Label: "Analisis Kompetensi", IsDeepLearning: false},
		{Code: DocTypeAnalisisSKL, Label: "Analisis SKL", IsDeepLearning: false},
		{Code: DocTypeJurnalMengajar, Label: "Jurnal Mengajar Guru", IsDeepLearning: false},
		{Code: DocTypeKKTP, Label: "KKTP", IsDeepLearning: false},
		{Code: DocTypePemetaanPenilaian, Label: "Pemetaan Kompetensi & Teknik Penilaian", IsDeepLearning: false},
		{Code: DocTypeIPK, Label: "Penetapan Indikator (IPK)", IsDeepLearning: false},
		{Code: DocTypeRPE, Label: "Analisis Alokasi Waktu (RPE)", IsDeepLearning: false},
		{Code: DocTypePromes, Label: "Program Semester (Promes)", IsDeepLearning: false},
		{Code: DocTypeProta, Label: "Program Tahunan (Prota)", IsDeepLearning: false},
		{Code: DocTypeATP, Label: "Alur Tujuan Pembelajaran (ATP)", IsDeepLearning: false},
		{Code: DocTypeModulAjar, Label: "Modul Ajar", IsDeepLearning: true},
		{Code: DocTypeRPP, Label: "RPP", IsDeepLearning: true},
		{Code: DocTypeLKPD, Label: "LKPD", IsDeepLearning: false},
		{Code: DocTypeCP, Label: "Capaian Pembelajaran (CP)", IsDeepLearning: false},
		{Code: DocTypeTP, Label: "Tujuan Pembelajaran (TP)", IsDeepLearning: false},
	}
}

func CanonicalDocStatuses() []CodeLabelOption {
	return []CodeLabelOption{
		{Code: StatusDraft, Label: "Draf"},
		{Code: StatusPublished, Label: "Diterbitkan"},
		{Code: TemplateStatusArchived, Label: "Diarsipkan"},
	}
}

func CanonicalSemesters() []CodeLabelOption {
	return []CodeLabelOption{
		{Code: "GANJIL", Label: "Semester Ganjil"},
		{Code: "GENAP", Label: "Semester Genap"},
	}
}

func CanonicalTemplateFieldTypes() []ValueLabelOption {
	return []ValueLabelOption{
		{Value: FieldTypeText, Label: "Teks Singkat"},
		{Value: FieldTypeParagraph, Label: "Paragraf Uraian"},
		{Value: FieldTypeList, Label: "Daftar Butir"},
		{Value: FieldTypeTable, Label: "Tabel Terstruktur"},
	}
}

func CanonicalTemplateFieldSources() []ValueLabelOption {
	return []ValueLabelOption{
		{Value: FieldSourceAI, Label: "Diisi Otomatis oleh AI"},
		{Value: FieldSourceManual, Label: "Diisi Manual oleh Guru"},
		{Value: FieldSourceMasterSekolah, Label: "Data Master: Nama Sekolah"},
		{Value: FieldSourceMasterMapel, Label: "Data Master: Mata Pelajaran"},
		{Value: FieldSourceMasterGuru, Label: "Data Master: Nama Guru"},
		{Value: FieldSourceMasterNIPGuru, Label: "Data Master: NIP Guru"},
		{Value: FieldSourceMasterTingkat, Label: "Data Master: Tingkat / Fase"},
		{Value: FieldSourceMasterKelas, Label: "Data Master: Kelas Target"},
		{Value: FieldSourceMasterTahun, Label: "Data Master: Tahun Ajaran"},
		{Value: FieldSourceMasterSemester, Label: "Data Master: Semester"},
		{Value: FieldSourceMasterAlokasi, Label: "Data Master: Alokasi JP"},
	}
}

func CanonicalDefaultWeights() []WeightSchemeItem {
	return []WeightSchemeItem{
		{ComponentCode: "TUGAS", ComponentLabel: "Tugas Harian", WeightPct: 20, SourceType: "MANUAL"},
		{ComponentCode: "KEAKTIFAN", ComponentLabel: "Keaktifan", WeightPct: 10, SourceType: "MANUAL"},
		{ComponentCode: "UH", ComponentLabel: "Ulangan Harian", WeightPct: 20, SourceType: "CBT_UH"},
		{ComponentCode: "UTS", ComponentLabel: "UTS / ASTS", WeightPct: 20, SourceType: "CBT_UTS"},
		{ComponentCode: "UAS", ComponentLabel: "UAS / ASAS", WeightPct: 30, SourceType: "CBT_UAS"},
	}
}

func CanonicalDefaultContent() TeachingDocumentContent {
	return TeachingDocumentContent{
		Identitas: DocumentIdentity{
			Fase:         "D",
			AlokasiWaktu: "",
			PertemuanKe:  "1-2",
			MateriPokok:  "",
			ProfilP5:     "Beriman dan Bertakwa, Bernalar Kritis, Mandiri, Gotong Royong",
		},
		CapaianPembelajaran: "",
		TujuanPembelajaran:  []string{},
		AlurTujuan:          []string{},
		KegiatanAwal:        []string{},
		KegiatanInti:        []string{},
		KegiatanPenutup:     []string{},
		AsesmenFormatif:     "",
		AsesmenSumatif:      "",
		Rubrik:              []RubricRow{},
		RpeRingkasan:        "",
		ProtaRingkasan:      "",
		PromesRingkasan:     "",
		BobotPenilaian:      CanonicalDefaultWeights(),
		CatatanGuru:         "",
	}
}

func CanonicalStarterPrompt() StarterPromptMeta {
	return StarterPromptMeta{
		Questions: []string{
			"Topik/bab apa yang akan kita bahas, dan berapa pertemuan pembelajaran yang direncanakan?",
			"Pendekatan atau kendala kelas apa yang paling perlu diperhatikan pada pembelajaran ini?",
		},
		Options: []ConsultativeOption{
			{
				ID:       "pbl_gba",
				Label:    "Problem-Based Learning + Deep Learning (2 Pertemuan)",
				Category: "model",
				Reason:   "Alur Memahami -> Mengaplikasi -> Merefleksi secara terstruktur beserta 2 LKPD per pertemuan.",
			},
			{
				ID:       "pjbl_4",
				Label:    "Project-Based Learning Kolaboratif (4 Pertemuan)",
				Category: "model",
				Reason:   "Cocok untuk materi proyek bertahap lengkap dengan 4 LKPD dan rubrik produk.",
			},
			{
				ID:       "discovery",
				Label:    "Discovery Learning + Tanya Jawab Interaktif (2 Pertemuan)",
				Category: "model",
				Reason:   "Mendorong siswa menemukan konsep sendiri lewat studi kasus dan refleksi berkesadaran.",
			},
		},
	}
}

func BuildGradeLevelsFromClasses(classes []MasterClassBrief) []GradeLevelMeta {
	seen := make(map[string]bool)
	var codes []string
	for _, cl := range classes {
		g := strings.TrimSpace(cl.GradeLevel)
		if g == "" {
			g = inferGradeLevelFromClassName(cl.Name)
		}
		if g != "" && !seen[g] {
			seen[g] = true
			codes = append(codes, g)
		}
	}
	if len(codes) == 0 {
		codes = []string{"7", "8", "9"}
	} else {
		sort.Strings(codes)
	}
	out := make([]GradeLevelMeta, 0, len(codes))
	for _, c := range codes {
		fase := "D"
		if c == "10" || c == "11" || c == "12" {
			fase = "E/F"
		} else if c == "1" || c == "2" {
			fase = "A"
		} else if c == "3" || c == "4" {
			fase = "B"
		} else if c == "5" || c == "6" {
			fase = "C"
		}
		out = append(out, GradeLevelMeta{
			Code:  c,
			Roman: GradeToRoman(c),
			Label: "Kelas " + c + " (Fase " + fase + ")",
			Fase:  fase,
		})
	}
	return out
}
