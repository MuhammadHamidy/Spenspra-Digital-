package domain

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"regexp"
	"strconv"
	"strings"
	"time"
)

const (
	MaxAssistantTurnsPerSession = 25
	AssistantStageObrolan          = "obrolan"
	AssistantStageDraf             = "draf"
	AssistantStageDisetujui        = "disetujui"
	AssistantStageDibuat           = "dibuat"
	AssistantStagePerluDibuatUlang = "perlu_dibuat_ulang"
	AssistantStageFinal            = "final"
	AssistantStageTersimpan        = "tersimpan"

	ProposalStatusPending   = "pending"
	ProposalStatusApplied   = "applied"
	ProposalStatusDismissed = "dismissed"

	PrincipalApprovalNotRequired = "NOT_REQUIRED"
	PrincipalApprovalPending     = "PENDING"
	PrincipalApprovalApproved    = "APPROVED"
	PrincipalApprovalRevision    = "REVISION_REQUESTED"

	CPStatusBelumDiverifikasi  = "belum_diverifikasi"
	CPStatusMenungguVerifikasi = "menunggu_verifikasi"
	CPStatusTerverifikasi      = "terverifikasi"
)

var (
	ErrStageLocked       = errors.New("dokumen sudah final atau tersimpan; buat versi baru untuk mengubah")
	ErrInvalidTransition = errors.New("perpindahan status dokumen tidak sesuai urutan")
)

// CPReference menyimpan rujukan resmi Capaian Pembelajaran per mapel dan fase.
type CPReference struct {
	ID                 string     `json:"id" gorm:"column:id;primaryKey"`
	SubjectCode        string     `json:"subject_code" gorm:"column:subject_code"`
	SubjectName        string     `json:"subject_name" gorm:"column:subject_name"`
	Fase               string     `json:"fase" gorm:"column:fase"`
	Elemen             string     `json:"elemen" gorm:"column:elemen"`
	CPText             string     `json:"cp_text" gorm:"column:cp_text;type:text"`
	SourceRef          string     `json:"source_ref" gorm:"column:source_ref"`
	SourcePage         string     `json:"source_page" gorm:"column:source_page;default:''"`
	VerificationStatus string     `json:"verification_status" gorm:"column:verification_status;default:'belum_diverifikasi'"`
	VerifiedByID       string     `json:"verified_by_id,omitempty" gorm:"column:verified_by_id;default:''"`
	VerifiedByName     string     `json:"verified_by_name,omitempty" gorm:"column:verified_by_name;default:''"`
	VerifiedAt         *time.Time `json:"verified_at,omitempty" gorm:"column:verified_at"`
	IsActive           bool       `json:"is_active" gorm:"column:is_active;default:false"`
	CreatedAt          time.Time  `json:"created_at" gorm:"column:created_at"`
	UpdatedAt          time.Time  `json:"updated_at" gorm:"column:updated_at"`
}

func (CPReference) TableName() string { return "kurikulum.cp_references" }

// DocumentMeeting menyimpan baris pertemuan terstruktur untuk satu rancangan/dokumen.
type DocumentMeeting struct {
	ID            string    `json:"id" gorm:"column:id;primaryKey"`
	SessionID     *string   `json:"session_id,omitempty" gorm:"column:session_id"`
	DocumentID    *string   `json:"document_id,omitempty" gorm:"column:document_id"`
	MeetingNumber int       `json:"meeting_number" gorm:"column:meeting_number"`
	JP            int       `json:"jp" gorm:"column:jp"`
	Focus         string    `json:"focus" gorm:"column:focus;type:text"`
	Objective     string    `json:"objective" gorm:"column:objective;type:text"`
	Material      string    `json:"material" gorm:"column:material;type:text"`
	Activities    string    `json:"activities" gorm:"column:activities;type:text"`
	Assessment    string    `json:"assessment" gorm:"column:assessment;type:text"`
	CreatedAt     time.Time `json:"created_at" gorm:"column:created_at"`
	UpdatedAt     time.Time `json:"updated_at" gorm:"column:updated_at"`
}

func (DocumentMeeting) TableName() string { return "kurikulum.document_meetings" }

// DocumentVersion menyimpan jejak berkas DOCX dan PDF berversi di folder perangkat ajar sekolah.
type DocumentVersion struct {
	ID            string    `json:"id" gorm:"column:id;primaryKey"`
	DocumentID    string    `json:"document_id" gorm:"column:document_id"`
	SessionID     *string   `json:"session_id,omitempty" gorm:"column:session_id"`
	Version       int       `json:"version" gorm:"column:version"`
	FolderPath    string    `json:"folder_path" gorm:"column:folder_path;type:text"`
	DocxPath      string    `json:"docx_path" gorm:"column:docx_path;type:text"`
	PdfPath       string    `json:"pdf_path" gorm:"column:pdf_path;type:text"`
	DocxSizeBytes int64     `json:"docx_size_bytes" gorm:"column:docx_size_bytes"`
	PdfSizeBytes  int64     `json:"pdf_size_bytes" gorm:"column:pdf_size_bytes"`
	CreatedAt     time.Time `json:"created_at" gorm:"column:created_at"`
}

func (DocumentVersion) TableName() string { return "kurikulum.document_versions" }

type DraftIdentitas struct {
	Sekolah     string `json:"sekolah"`
	Guru        string `json:"guru"`
	NIP         string `json:"nip"`
	Mapel       string `json:"mapel"`
	MapelKode   string `json:"mapel_kode"`
	Tingkat     string `json:"tingkat"`
	Rombel      string `json:"rombel,omitempty"`
	Fase        string `json:"fase"`
	Tahun       string `json:"tahun"`
	Semester    string `json:"semester"`
	JP          string `json:"jp"`
	Topik       string `json:"topik"`
	TargetSiswa string `json:"target_siswa"`
}

type DraftCP struct {
	Status string `json:"status"` // "empty" | "found" | "missing"
	Ref    string `json:"ref"`
	Text   string `json:"text"`
	Elemen string `json:"elemen"`
}

type DraftKomponen struct {
	ProfilLulusan      []string `json:"profil_lulusan,omitempty"`
	Model              string   `json:"model"`
	Metode             string   `json:"metode"`
	Pendekatan         string   `json:"pendekatan"`
	Mitra              string   `json:"mitra,omitempty"`
	Lingkungan         string   `json:"lingkungan,omitempty"`
	Sarana             string   `json:"sarana,omitempty"`
	PertanyaanPemantik string   `json:"pertanyaan_pemantik,omitempty"`
	MateriEsensial     string   `json:"materi_esensial"`
}

type DraftPertemuan struct {
	Nomor             int    `json:"nomor"`
	JP                string `json:"jp"`
	JPNum             int    `json:"jp_num,omitempty"`
	Menit             int    `json:"menit,omitempty"`
	MenitPendahuluan  int    `json:"menit_pendahuluan,omitempty"`
	MenitInti         int    `json:"menit_inti,omitempty"`
	MenitPenutup      int    `json:"menit_penutup,omitempty"`
	Fokus             string `json:"fokus"`
	Tujuan            string `json:"tujuan"`
	Materi            string `json:"materi"`
	Pendahuluan       string `json:"pendahuluan,omitempty"`
	IntiMemahami      string `json:"inti_memahami,omitempty"`
	IntiMengaplikasi  string `json:"inti_mengaplikasi,omitempty"`
	IntiMerefleksi    string `json:"inti_merefleksi,omitempty"`
	Penutup           string `json:"penutup,omitempty"`
	Kegiatan          string `json:"kegiatan"`
	Asesmen           string `json:"asesmen"`
}

type DraftAsesmen struct {
	Diagnostik    string `json:"diagnostik"`
	Formatif      string `json:"formatif"`
	Sumatif       string `json:"sumatif"`
	RubrikRingkas string `json:"rubrik_ringkas"`
	RefleksiGuru  string `json:"refleksi_guru,omitempty"`
	RefleksiSiswa string `json:"refleksi_siswa,omitempty"`
}

type DraftLKPD struct {
	Judul    string `json:"judul"`
	Bacaan   string `json:"bacaan"`
	Petunjuk string `json:"petunjuk"`
	Tugas    string `json:"tugas"`
	Refleksi string `json:"refleksi"`
}

type DraftPengesahan struct {
	KepsekNama    string `json:"kepsek_nama"`
	KepsekNIP     string `json:"kepsek_nip"`
	StatusKepsek  string `json:"status_kepsek"`
	StatusCode    string `json:"status_code,omitempty"`
	SignatureCode string `json:"signature_code,omitempty"`
	ApprovedAt    string `json:"approved_at,omitempty"`
	Note          string `json:"note,omitempty"`
}

type PrincipalApprovalRequest struct {
	Decision string `json:"decision"` // "APPROVED" | "REVISION_REQUESTED"
	Note     string `json:"note,omitempty"`
}

// ApprovedMeetingFilter menyaring pertemuan dari Modul Ajar yang sudah disetujui & TTD Kepala Sekolah.
type ApprovedMeetingFilter struct {
	SubjectCode  string
	SubjectName  string
	GradeLevel   string
	AcademicYear string
	Semester     string
	TeacherID    string
}

// ApprovedModuleMeeting adalah ringkasan terstruktur pertemuan Modul Ajar untuk API internal presensi.
type ApprovedModuleMeeting struct {
	DocumentID             string `json:"document_id"`
	DocumentTitle          string `json:"document_title"`
	DocType                string `json:"doc_type"`
	Version                int    `json:"version"`
	SubjectCode            string `json:"subject_code"`
	SubjectName            string `json:"subject_name"`
	GradeLevel             string `json:"grade_level"`
	AcademicYear           string `json:"academic_year"`
	Semester               string `json:"semester"`
	TeacherID              string `json:"teacher_id"`
	TeacherName            string `json:"teacher_name"`
	PrincipalSignatureCode string `json:"principal_signature_code"`
	MeetingID              string `json:"meeting_id"`
	MeetingNumber          int    `json:"meeting_number"`
	JP                     int    `json:"jp"`
	DurationMinutes        int    `json:"duration_minutes"`
	ATPRowID               string `json:"atp_row_id,omitempty"`
	ATPMateri              string `json:"atp_materi,omitempty"`
	ATPTP                  string `json:"atp_tp,omitempty"`
	Focus                  string `json:"focus"`
	Objective              string `json:"objective"`
	Material               string `json:"material"`
	Activities             string `json:"activities"`
	Pendahuluan            string `json:"pendahuluan,omitempty"`
	IntiMemahami           string `json:"inti_memahami,omitempty"`
	IntiMengaplikasi       string `json:"inti_mengaplikasi,omitempty"`
	IntiMerefleksi         string `json:"inti_merefleksi,omitempty"`
	Penutup                string `json:"penutup,omitempty"`
	Assessment             string `json:"assessment"`
}

// ProfilLulusanDimensions adalah 8 dimensi resmi Profil Lulusan (Permendikdasmen 10/2025).
var ProfilLulusanDimensions = []string{
	"Keimanan dan ketakwaan terhadap Tuhan YME",
	"Kewargaan",
	"Penalaran kritis",
	"Kreativitas",
	"Kolaborasi",
	"Kemandirian",
	"Kesehatan",
	"Komunikasi",
}

// DraftSKLRow adalah satu baris Analisis SKL (disimpan terpisah dari ATP).
type DraftSKLRow struct {
	ID            string   `json:"id"`
	Elemen        string   `json:"elemen"`
	ProfilLulusan []string `json:"profil_lulusan"`
	TP            string   `json:"tp"`
	IKTP          string   `json:"iktp"`
	Materi        string   `json:"materi"`
	Penilaian     string   `json:"penilaian"`
}

// DraftATPRow adalah satu baris Alur Tujuan Pembelajaran (disimpan terpisah dari SKL).
type DraftATPRow struct {
	ID            string   `json:"id"`
	Urutan        int      `json:"urutan"`
	Elemen        string   `json:"elemen"`
	TP            string   `json:"tp"`
	IKTP          string   `json:"iktp"`
	Materi        string   `json:"materi"`
	ProfilLulusan []string `json:"profil_lulusan"`
	Penilaian     string   `json:"penilaian"`
	TotalJP       int      `json:"total_jp"`
	SummativeJP   int      `json:"summative_jp"`
	Semester      string   `json:"semester"`
}

var firstIntRe = regexp.MustCompile(`\d+`)

func lowerKeyMap(raw map[string]json.RawMessage) map[string]json.RawMessage {
	out := make(map[string]json.RawMessage, len(raw))
	for k, v := range raw {
		out[strings.ToLower(strings.TrimSpace(k))] = v
	}
	return out
}

func extractFirstString(raw map[string]json.RawMessage, keys ...string) string {
	for _, k := range keys {
		v, ok := raw[strings.ToLower(k)]
		if !ok || len(v) == 0 || string(v) == "null" {
			continue
		}
		var s string
		if err := json.Unmarshal(v, &s); err == nil {
			if trimmed := strings.TrimSpace(s); trimmed != "" {
				return trimmed
			}
			continue
		}
		var arr []string
		if err := json.Unmarshal(v, &arr); err == nil {
			parts := make([]string, 0, len(arr))
			for _, item := range arr {
				if trimmed := strings.TrimSpace(item); trimmed != "" {
					parts = append(parts, trimmed)
				}
			}
			if len(parts) > 0 {
				return strings.Join(parts, "; ")
			}
		}
	}
	return ""
}

func extractStringSlice(raw map[string]json.RawMessage, keys ...string) []string {
	for _, k := range keys {
		v, ok := raw[strings.ToLower(k)]
		if !ok || len(v) == 0 || string(v) == "null" {
			continue
		}
		var arr []string
		if err := json.Unmarshal(v, &arr); err == nil {
			out := make([]string, 0, len(arr))
			for _, item := range arr {
				if trimmed := strings.TrimSpace(item); trimmed != "" {
					out = append(out, trimmed)
				}
			}
			if len(out) > 0 {
				return out
			}
			continue
		}
		var s string
		if err := json.Unmarshal(v, &s); err == nil {
			s = strings.TrimSpace(s)
			if s == "" {
				continue
			}
			sep := ","
			if strings.Contains(s, ";") {
				sep = ";"
			}
			parts := strings.Split(s, sep)
			out := make([]string, 0, len(parts))
			for _, item := range parts {
				if trimmed := strings.TrimSpace(item); trimmed != "" {
					out = append(out, trimmed)
				}
			}
			if len(out) > 0 {
				return out
			}
		}
	}
	return nil
}

func extractFirstInt(raw map[string]json.RawMessage, keys ...string) int {
	for _, k := range keys {
		v, ok := raw[strings.ToLower(k)]
		if !ok || len(v) == 0 || string(v) == "null" {
			continue
		}
		var f float64
		if err := json.Unmarshal(v, &f); err == nil {
			return int(math.Round(f))
		}
		var s string
		if err := json.Unmarshal(v, &s); err == nil {
			if m := firstIntRe.FindString(s); m != "" {
				if n, convErr := strconv.Atoi(m); convErr == nil {
					return n
				}
			}
		}
	}
	return 0
}

// UnmarshalJSON menerima nama field kanonik maupun alias umum dari balasan LLM.
func (r *DraftSKLRow) UnmarshalJSON(data []byte) error {
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return err
	}
	m := lowerKeyMap(raw)
	*r = DraftSKLRow{
		ID:            extractFirstString(m, "id"),
		Elemen:        extractFirstString(m, "elemen", "elemen_cp", "element"),
		Materi:        extractFirstString(m, "materi", "materi_pokok", "materi_pembelajaran", "topik", "judul", "bab"),
		TP:            extractFirstString(m, "tp", "tujuan_pembelajaran", "tujuan"),
		IKTP:          extractFirstString(m, "iktp", "indikator", "indikator_ketercapaian", "indikator_tp", "kriteria_ketercapaian"),
		Penilaian:     extractFirstString(m, "penilaian", "rencana_penilaian", "asesmen", "teknik_penilaian"),
		ProfilLulusan: extractStringSlice(m, "profil_lulusan", "dimensi_profil_lulusan", "dimensi", "profil"),
	}
	return nil
}

// UnmarshalJSON menerima nama field kanonik maupun alias umum dari balasan LLM.
func (r *DraftATPRow) UnmarshalJSON(data []byte) error {
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return err
	}
	m := lowerKeyMap(raw)
	*r = DraftATPRow{
		ID:            extractFirstString(m, "id"),
		Urutan:        extractFirstInt(m, "urutan", "no", "nomor", "order"),
		Elemen:        extractFirstString(m, "elemen", "elemen_cp", "element"),
		Materi:        extractFirstString(m, "materi", "materi_pokok", "materi_pembelajaran", "topik", "judul", "bab"),
		TP:            extractFirstString(m, "tp", "tujuan_pembelajaran", "tujuan"),
		IKTP:          extractFirstString(m, "iktp", "indikator", "indikator_ketercapaian", "indikator_tp", "kriteria_ketercapaian"),
		Penilaian:     extractFirstString(m, "penilaian", "rencana_penilaian", "asesmen", "teknik_penilaian"),
		ProfilLulusan: extractStringSlice(m, "profil_lulusan", "dimensi_profil_lulusan", "dimensi", "profil"),
		TotalJP:       extractFirstInt(m, "total_jp", "alokasi_jp", "jp", "alokasi_waktu", "jumlah_jp"),
		SummativeJP:   extractFirstInt(m, "summative_jp", "jp_sumatif", "sumatif_jp", "sumatif"),
		Semester:      extractFirstString(m, "semester"),
	}
	return nil
}

// IsSKLRowMeaningful mengembalikan true hanya jika baris SKL memiliki minimal satu isi bermakna.
func IsSKLRowMeaningful(r DraftSKLRow) bool {
	return strings.TrimSpace(r.Elemen) != "" ||
		strings.TrimSpace(r.Materi) != "" ||
		strings.TrimSpace(r.TP) != "" ||
		strings.TrimSpace(r.IKTP) != "" ||
		strings.TrimSpace(r.Penilaian) != "" ||
		len(filterProfilDimensions(r.ProfilLulusan)) > 0
}

// IsATPRowMeaningful mengembalikan true hanya jika baris ATP memiliki minimal satu isi bermakna.
func IsATPRowMeaningful(r DraftATPRow) bool {
	return strings.TrimSpace(r.Elemen) != "" ||
		strings.TrimSpace(r.Materi) != "" ||
		strings.TrimSpace(r.TP) != "" ||
		strings.TrimSpace(r.IKTP) != "" ||
		strings.TrimSpace(r.Penilaian) != "" ||
		len(filterProfilDimensions(r.ProfilLulusan)) > 0 ||
		r.TotalJP > 0
}

func countMeaningfulSKLRows(rows []DraftSKLRow) int {
	n := 0
	for _, r := range rows {
		if IsSKLRowMeaningful(r) {
			n++
		}
	}
	return n
}

func countMeaningfulATPRows(rows []DraftATPRow) int {
	n := 0
	for _, r := range rows {
		if IsATPRowMeaningful(r) {
			n++
		}
	}
	return n
}

// DraftRancangan adalah skema terstruktur rancangan perangkat ajar di panel kanan.
type DraftRancangan struct {
	DocType                string           `json:"doc_type"`
	Title                  string           `json:"title"`
	Version                int              `json:"version"`
	Identitas              DraftIdentitas   `json:"identitas"`
	CP                     DraftCP          `json:"cp"`
	JPPerWeek              int              `json:"jp_per_week,omitempty"`
	EffectiveWeeks         int              `json:"effective_weeks,omitempty"`
	ReserveJP              int              `json:"reserve_jp,omitempty"`
	SKLRows                []DraftSKLRow    `json:"skl_rows,omitempty"`
	ATPRows                []DraftATPRow    `json:"atp_rows,omitempty"`
	SKLNeedsReview         bool             `json:"skl_needs_review,omitempty"`
	ATPNeedsReview         bool             `json:"atp_needs_review,omitempty"`
	CPNeedsReview          bool             `json:"cp_needs_review,omitempty"`
	DerivativesNeedRebuild bool             `json:"derivatives_need_rebuild,omitempty"`
	ReviewNote             string            `json:"review_note,omitempty"`
	ATPLink                *ModulATPLink     `json:"atp_link,omitempty"`
	Tujuan                 string            `json:"tujuan"`
	Komponen               DraftKomponen     `json:"komponen"`
	Pertemuan              []DraftPertemuan  `json:"pertemuan"`
	Asesmen                DraftAsesmen      `json:"asesmen"`
	LKPD                   DraftLKPD         `json:"lkpd"`
	LKPDList               []DraftLKPDItem   `json:"lkpd_list,omitempty"`
	RubrikList             []DraftRubrikItem `json:"rubrik_list,omitempty"`
	Pengesahan             DraftPengesahan   `json:"pengesahan"`
}

// DraftKomponenPatch hanya memuat bagian yang diubah AI.
type DraftKomponenPatch struct {
	Model          *string `json:"model,omitempty"`
	Metode         *string `json:"metode,omitempty"`
	Pendekatan     *string `json:"pendekatan,omitempty"`
	MateriEsensial *string `json:"materi_esensial,omitempty"`
}

type DraftAsesmenPatch struct {
	Diagnostik    *string `json:"diagnostik,omitempty"`
	Formatif      *string `json:"formatif,omitempty"`
	Sumatif       *string `json:"sumatif,omitempty"`
	RubrikRingkas *string `json:"rubrik_ringkas,omitempty"`
}

type DraftLKPDPatch struct {
	Judul    *string `json:"judul,omitempty"`
	Bacaan   *string `json:"bacaan,omitempty"`
	Petunjuk *string `json:"petunjuk,omitempty"`
	Tugas    *string `json:"tugas,omitempty"`
	Refleksi *string `json:"refleksi,omitempty"`
}

// DraftRancanganPatch sengaja TIDAK menyediakan field CP, Guru, NIP, Sekolah, Tahun, Semester, atau Pengesahan
// agar AI tidak bisa mengarang CP maupun menimpa data master sekolah.
type DraftRancanganPatch struct {
	Title     *string             `json:"title,omitempty"`
	Mapel     *string             `json:"mapel,omitempty"`
	Tingkat   *string             `json:"tingkat,omitempty"`
	Topik     *string             `json:"topik,omitempty"`
	JP        *string             `json:"jp,omitempty"`
	ReserveJP *int                `json:"reserve_jp,omitempty"`
	Tujuan    *string             `json:"tujuan,omitempty"`
	SKLRows   []DraftSKLRow       `json:"skl_rows,omitempty"`
	ATPRows   []DraftATPRow       `json:"atp_rows,omitempty"`
	Komponen  *DraftKomponenPatch `json:"komponen,omitempty"`
	Pertemuan []DraftPertemuan    `json:"pertemuan,omitempty"`
	Asesmen   *DraftAsesmenPatch  `json:"asesmen,omitempty"`
	LKPD      *DraftLKPDPatch     `json:"lkpd,omitempty"`
}

// AssistantSource menyimpan tautan sumber hasil pencarian web (Google Search grounding).
type AssistantSource struct {
	Title string `json:"title"`
	URL   string `json:"url"`
}

// AssistantChatReply adalah kontrak JSON balasan AI: {balasan, usulan_perubahan (boleh null)}.
// PerubahanRancangan tetap diterima untuk kompatibilitas mundur.
type AssistantChatReply struct {
	Balasan            string               `json:"balasan"`
	PilihanCepat       []string             `json:"pilihan_cepat,omitempty"`
	UsulanPerubahan    *DraftRancanganPatch `json:"usulan_perubahan,omitempty"`
	PerubahanRancangan *DraftRancanganPatch `json:"perubahan_rancangan,omitempty"`
	Sources            []AssistantSource    `json:"sources,omitempty"`
	UsedWebSearch      bool                 `json:"used_web_search,omitempty"`
}

// EffectiveProposal mengembalikan usulan perubahan aktif (mengutamakan usulan_perubahan).
func (r AssistantChatReply) EffectiveProposal() *DraftRancanganPatch {
	if HasProposal(r.UsulanPerubahan) {
		return r.UsulanPerubahan
	}
	if HasProposal(r.PerubahanRancangan) {
		return r.PerubahanRancangan
	}
	return nil
}

// HasProposal memeriksa apakah objek patch benar-benar berisi minimal 1 usulan perubahan.
func HasProposal(p *DraftRancanganPatch) bool {
	if p == nil {
		return false
	}
	if p.Title != nil && strings.TrimSpace(*p.Title) != "" {
		return true
	}
	if p.Mapel != nil && strings.TrimSpace(*p.Mapel) != "" {
		return true
	}
	if p.Tingkat != nil && strings.TrimSpace(*p.Tingkat) != "" {
		return true
	}
	if p.Topik != nil && strings.TrimSpace(*p.Topik) != "" {
		return true
	}
	if p.JP != nil && strings.TrimSpace(*p.JP) != "" {
		return true
	}
	if p.ReserveJP != nil {
		return true
	}
	if p.Tujuan != nil && strings.TrimSpace(*p.Tujuan) != "" {
		return true
	}
	if countMeaningfulSKLRows(p.SKLRows) > 0 || countMeaningfulATPRows(p.ATPRows) > 0 || len(p.Pertemuan) > 0 {
		return true
	}
	if p.Komponen != nil && (p.Komponen.Model != nil || p.Komponen.Metode != nil || p.Komponen.Pendekatan != nil || p.Komponen.MateriEsensial != nil) {
		return true
	}
	if p.Asesmen != nil && (p.Asesmen.Diagnostik != nil || p.Asesmen.Formatif != nil || p.Asesmen.Sumatif != nil || p.Asesmen.RubrikRingkas != nil) {
		return true
	}
	if p.LKPD != nil && (p.LKPD.Judul != nil || p.LKPD.Bacaan != nil || p.LKPD.Petunjuk != nil || p.LKPD.Tugas != nil || p.LKPD.Refleksi != nil) {
		return true
	}
	return false
}

// SummarizeDraftPatch menyusun ringkasan bahasa Indonesia sederhana mengenai isi usulan perubahan.
func SummarizeDraftPatch(p *DraftRancanganPatch) string {
	if !HasProposal(p) {
		return ""
	}
	parts := make([]string, 0)
	if p.Title != nil && strings.TrimSpace(*p.Title) != "" {
		parts = append(parts, "judul")
	}
	if (p.Mapel != nil && strings.TrimSpace(*p.Mapel) != "") || (p.Tingkat != nil && strings.TrimSpace(*p.Tingkat) != "") || (p.Topik != nil && strings.TrimSpace(*p.Topik) != "") || (p.JP != nil && strings.TrimSpace(*p.JP) != "") {
		parts = append(parts, "identitas/topik")
	}
	if n := countMeaningfulSKLRows(p.SKLRows); n > 0 {
		parts = append(parts, fmt.Sprintf("%d baris SKL", n))
	}
	if n := countMeaningfulATPRows(p.ATPRows); n > 0 {
		parts = append(parts, fmt.Sprintf("%d baris ATP", n))
	}
	if p.ReserveJP != nil {
		parts = append(parts, fmt.Sprintf("cadangan %d JP", *p.ReserveJP))
	}
	if p.Tujuan != nil && strings.TrimSpace(*p.Tujuan) != "" {
		parts = append(parts, "tujuan pembelajaran")
	}
	if p.Komponen != nil {
		parts = append(parts, "komponen utama")
	}
	if len(p.Pertemuan) > 0 {
		parts = append(parts, fmt.Sprintf("%d pertemuan", len(p.Pertemuan)))
	}
	if p.Asesmen != nil {
		parts = append(parts, "asesmen")
	}
	if p.LKPD != nil {
		parts = append(parts, "LKPD")
	}
	if len(parts) == 0 {
		return "Usulan pembaruan rancangan"
	}
	return "Usulan mengubah: " + strings.Join(parts, ", ")
}

type AssistantChatMessage struct {
	ID              string               `json:"id"`
	Role            string               `json:"role"` // "ai" | "guru"
	Text            string               `json:"text"`
	PilihanCepat    []string             `json:"pilihan_cepat,omitempty"`
	Sources         []AssistantSource    `json:"sources,omitempty"`
	UsedWebSearch   bool                 `json:"used_web_search,omitempty"`
	UsulanPerubahan *DraftRancanganPatch `json:"usulan_perubahan,omitempty"`
	ProposalSummary string               `json:"proposal_summary,omitempty"`
	AppliedSummary  string               `json:"applied_summary,omitempty"`
	ProposalStatus  string               `json:"proposal_status,omitempty"` // "pending" | "applied" | "dismissed"
	AttachmentName  string               `json:"attachment_name,omitempty"`
	CreatedAt       time.Time            `json:"created_at"`
}

type AssistantChatInput struct {
	Session         *AISession
	TeachingContext *TeachingContextResponse
	Draft           DraftRancangan
	History         []AssistantChatMessage
	Message         string
	AttachmentName  string
	AttachmentText  string
	GenerateDraft   bool
	UseWebSearch    bool
}

type CreateAssistantSessionRequest struct {
	DocumentID   string `json:"document_id,omitempty"`
	DocType      string `json:"doc_type,omitempty"`
	AcademicYear string `json:"academic_year,omitempty"`
	Semester     string `json:"semester,omitempty"`
	Mapel        string `json:"mapel,omitempty"`
	MapelKode    string `json:"mapel_kode,omitempty"`
	Tingkat      string `json:"tingkat,omitempty"`
	Rombel       string `json:"rombel,omitempty"`
}

type AssistantChatRequest struct {
	Message        string `json:"message"`
	AttachmentName string `json:"attachment_name,omitempty"`
	AttachmentText string `json:"attachment_text,omitempty"`
	GenerateDraft  bool   `json:"generate_draft,omitempty"`
	UseWebSearch   bool   `json:"use_web_search,omitempty"`
}

type SaveAssistantDraftRequest struct {
	Draft DraftRancangan `json:"draft"`
}

type ApplyProposalReport struct {
	SummaryMessage string   `json:"summary_message"`
	FilledItems    []string `json:"filled_items"`
	MissingItems   []string `json:"missing_items"`
	Partial        bool     `json:"partial"`
}

type AssistantSessionResponse struct {
	SessionID              string                     `json:"session_id"`
	DocumentID             string                     `json:"document_id,omitempty"`
	DocType                string                     `json:"doc_type"`
	Stage                  string                     `json:"stage"`
	Version                int                        `json:"version"`
	PrincipalStatus        string                     `json:"principal_status,omitempty"`
	PrincipalSignatureCode string                     `json:"principal_signature_code,omitempty"`
	PrincipalNote          string                     `json:"principal_note,omitempty"`
	FolderPath             string                     `json:"folder_path,omitempty"`
	Versions               []DocumentVersion          `json:"versions,omitempty"`
	Packages               []DocumentPackage          `json:"packages,omitempty"`
	Messages               []AssistantChatMessage     `json:"messages"`
	Draft                  DraftRancangan             `json:"draft"`
	Allocation             *JPAllocationResult        `json:"allocation,omitempty"`
	ModulValidation        *ModulAjarValidationResult `json:"modul_validation,omitempty"`
	ApplyReport            *ApplyProposalReport       `json:"apply_report,omitempty"`
	MissingRequired        []string                   `json:"missing_required"`
	TurnsUsed              int                    `json:"turns_used"`
	MaxTurns               int                    `json:"max_turns"`
	Quota                  *AIQuotaInfo           `json:"quota,omitempty"`
	UpdatedAt              time.Time              `json:"updated_at"`
}

func sanitizePathSeg(v, fallback string) string {
	s := strings.TrimSpace(v)
	for _, bad := range []string{"\\", "/", ":", "*", "?", "\"", "<", ">", "|"} {
		s = strings.ReplaceAll(s, bad, " ")
	}
	s = strings.Join(strings.Fields(s), " ")
	if s == "" {
		return fallback
	}
	if len([]rune(s)) > 48 {
		r := []rune(s)
		return strings.TrimSpace(string(r[:48]))
	}
	return s
}

// DocumentFolderParts mengembalikan segmen direktori relatif dan nama berkas dasar tanpa ekstensi.
func DocumentFolderParts(d DraftRancangan) (relDirs []string, baseName string) {
	year := sanitizePathSeg(strings.ReplaceAll(d.Identitas.Tahun, "/", "-"), "2026-2027")
	sem := sanitizePathSeg(d.Identitas.Semester, "Ganjil")
	mapel := sanitizePathSeg(d.Identitas.Mapel, "Umum")
	ver := d.Version
	if ver <= 0 {
		ver = 1
	}
	if strings.EqualFold(strings.TrimSpace(d.DocType), DocTypePaket) {
		kelas := "Kelas " + sanitizePathSeg(GradeToRoman(d.Identitas.Tingkat), "VII")
		relDirs = []string{"Perangkat Ajar", year, sem, mapel, kelas, fmt.Sprintf("v%d", ver)}
		return relDirs, ""
	}
	typeName := "Modul Ajar"
	if strings.EqualFold(strings.TrimSpace(d.DocType), DocTypeLKPD) {
		typeName = "LKPD"
	}
	kelas := "Kelas " + sanitizePathSeg(d.Identitas.Tingkat, "7")
	topik := sanitizePathSeg(d.Identitas.Topik, "Rancangan")
	relDirs = []string{"Perangkat Ajar", year, sem, mapel, kelas}
	baseName = fmt.Sprintf("%s - %s - v%d", typeName, topik, ver)
	return relDirs, baseName
}

func BuildDocumentFolderPath(d DraftRancangan) string {
	relDirs, baseName := DocumentFolderParts(d)
	parts := append([]string{}, relDirs...)
	if strings.TrimSpace(baseName) != "" {
		parts = append(parts, baseName)
	}
	return strings.Join(parts, " / ")
}

type AssistantChatResponse struct {
	SessionID       string                 `json:"session_id"`
	DocumentID      string                 `json:"document_id,omitempty"`
	Stage           string                 `json:"stage"`
	Balasan         string                 `json:"balasan"`
	PilihanCepat    []string               `json:"pilihan_cepat"`
	Sources         []AssistantSource      `json:"sources,omitempty"`
	UsedWebSearch   bool                   `json:"used_web_search,omitempty"`
	ChangedSections []string               `json:"changed_sections"`
	Messages        []AssistantChatMessage `json:"messages"`
	Draft             DraftRancangan         `json:"draft"`
	Allocation        *JPAllocationResult    `json:"allocation,omitempty"`
	PendingProposal   *DraftRancanganPatch   `json:"pending_proposal,omitempty"`
	ProposalMessageID string                 `json:"proposal_message_id,omitempty"`
	ProposalSummary   string                 `json:"proposal_summary,omitempty"`
	MissingRequired   []string               `json:"missing_required"`
	TurnsUsed       int                    `json:"turns_used"`
	MaxTurns        int                    `json:"max_turns"`
	FromAI          bool                   `json:"from_ai"`
	Notice          string                 `json:"notice,omitempty"`
	Quota           *AIQuotaInfo           `json:"quota,omitempty"`
}

type AssistantRepository interface {
	ListCPReferences(ctx context.Context, subjectCode, subjectName, fase string) ([]CPReference, error)
	ListAllCPReferences(ctx context.Context, subjectCode, subjectName, fase, verificationStatus string) ([]CPReference, error)
	UpsertCPReferences(ctx context.Context, items []CPReference) error
	VerifyCPReferences(ctx context.Context, ids []string, verifierID, verifierName string) ([]CPReference, error)
	GetAcademicCalendar(ctx context.Context, academicYear, semester string) (*AcademicCalendarConfig, error)
	UpsertAcademicCalendar(ctx context.Context, cal *AcademicCalendarConfig) error
	ReplaceSessionMeetings(ctx context.Context, sessionID, documentID string, meetings []DocumentMeeting) error
	ListSessionMeetings(ctx context.Context, sessionID, documentID string) ([]DocumentMeeting, error)
	UpsertDocumentVersion(ctx context.Context, v *DocumentVersion) error
	ListDocumentVersions(ctx context.Context, documentID string) ([]DocumentVersion, error)
	GetDocumentVersion(ctx context.Context, documentID string, version int) (*DocumentVersion, error)
	CreateDocumentPackage(ctx context.Context, pkg *DocumentPackage) error
	ListSessionPackages(ctx context.Context, sessionID string) ([]DocumentPackage, error)
	GetDocumentPackageByID(ctx context.Context, id string) (*DocumentPackage, error)
	MarkSessionPackagesNeedRebuild(ctx context.Context, sessionID string) error
	ListApprovedModuleMeetings(ctx context.Context, filter ApprovedMeetingFilter) ([]ApprovedModuleMeeting, error)
}

type AssistantAIProvider interface {
	AssistantChat(ctx context.Context, in AssistantChatInput) (AssistantChatReply, TokenUsage, bool, string, error)
}

func ValidateAssistantChatReply(reply *AssistantChatReply) error {
	if reply == nil {
		return errors.New("balasan AI kosong")
	}
	reply.Balasan = strings.TrimSpace(reply.Balasan)
	if reply.Balasan == "" {
		return errors.New("bidang balasan AI tidak boleh kosong")
	}
	cleaned := make([]string, 0, len(reply.PilihanCepat))
	seen := make(map[string]bool)
	for _, raw := range reply.PilihanCepat {
		s := strings.TrimSpace(raw)
		if s == "" || len([]rune(s)) > 60 {
			continue
		}
		key := strings.ToLower(s)
		if seen[key] {
			continue
		}
		seen[key] = true
		cleaned = append(cleaned, s)
		if len(cleaned) >= 4 {
			break
		}
	}
	reply.PilihanCepat = cleaned
	return nil
}

func applyOptionalStr(dst *string, src *string) bool {
	if src == nil {
		return false
	}
	val := strings.TrimSpace(*src)
	if val == "" || val == *dst {
		return false
	}
	*dst = val
	return true
}

// ApplyDraftPatch menggabungkan perubahan parsial dari AI tanpa menyentuh field master atau CP resmi.
func ApplyDraftPatch(base DraftRancangan, patch *DraftRancanganPatch) (DraftRancangan, []string) {
	if base.Pertemuan == nil {
		base.Pertemuan = []DraftPertemuan{}
	}
	if patch == nil {
		return base, []string{}
	}
	changed := make([]string, 0)
	if applyOptionalStr(&base.Title, patch.Title) {
		changed = append(changed, "title")
	}
	if applyOptionalStr(&base.Identitas.Mapel, patch.Mapel) {
		changed = append(changed, "identitas")
	}
	if applyOptionalStr(&base.Identitas.Tingkat, patch.Tingkat) {
		changed = append(changed, "identitas")
	}
	if applyOptionalStr(&base.Identitas.Topik, patch.Topik) {
		changed = append(changed, "identitas")
	}
	if applyOptionalStr(&base.Identitas.JP, patch.JP) {
		changed = append(changed, "identitas")
	}
	if applyOptionalStr(&base.Tujuan, patch.Tujuan) {
		changed = append(changed, "tujuan")
	}
	if patch.ReserveJP != nil && *patch.ReserveJP >= 0 && *patch.ReserveJP != base.ReserveJP {
		base.ReserveJP = *patch.ReserveJP
		changed = append(changed, "alokasi_jp")
	}
	// Proses ATP terlebih dahulu agar SKL dapat dilengkapi/diturunkan dari ATP yang terbaru.
	if len(patch.ATPRows) > 0 {
		next := make([]DraftATPRow, 0, len(patch.ATPRows))
		for _, r := range patch.ATPRows {
			if !IsATPRowMeaningful(r) {
				continue
			}
			id := strings.TrimSpace(r.ID)
			if id == "" {
				id = fmt.Sprintf("atp-%d", len(next)+1)
			}
			urutan := r.Urutan
			if urutan <= 0 {
				urutan = len(next) + 1
			}
			next = append(next, DraftATPRow{
				ID:            id,
				Urutan:        urutan,
				Elemen:        strings.TrimSpace(r.Elemen),
				TP:            strings.TrimSpace(r.TP),
				IKTP:          strings.TrimSpace(r.IKTP),
				Materi:        strings.TrimSpace(r.Materi),
				ProfilLulusan: filterProfilDimensions(r.ProfilLulusan),
				Penilaian:     strings.TrimSpace(r.Penilaian),
				TotalJP:       r.TotalJP,
				SummativeJP:   r.SummativeJP,
				Semester:      strings.TrimSpace(r.Semester),
			})
		}
		if len(next) > 0 {
			base.ATPRows = next
			changed = append(changed, "atp")
		}
	}
	if len(patch.SKLRows) > 0 && (countMeaningfulSKLRows(patch.SKLRows) > 0 || countMeaningfulSKLRows(base.SKLRows) == 0) {
		next := make([]DraftSKLRow, 0, len(patch.SKLRows))
		for i, r := range patch.SKLRows {
			matched := findMatchingATPRow(base.ATPRows, r.Materi, i)
			elemen := strings.TrimSpace(r.Elemen)
			materi := strings.TrimSpace(r.Materi)
			tp := strings.TrimSpace(r.TP)
			iktp := strings.TrimSpace(r.IKTP)
			penilaian := strings.TrimSpace(r.Penilaian)
			profil := filterProfilDimensions(r.ProfilLulusan)
			if matched != nil {
				if elemen == "" {
					elemen = strings.TrimSpace(matched.Elemen)
				}
				if materi == "" {
					materi = strings.TrimSpace(matched.Materi)
				}
				if tp == "" {
					tp = strings.TrimSpace(matched.TP)
				}
				if iktp == "" {
					iktp = strings.TrimSpace(matched.IKTP)
				}
				if penilaian == "" {
					penilaian = strings.TrimSpace(matched.Penilaian)
				}
				if len(profil) == 0 {
					profil = filterProfilDimensions(matched.ProfilLulusan)
				}
			}
			row := DraftSKLRow{
				ID:            strings.TrimSpace(r.ID),
				Elemen:        elemen,
				ProfilLulusan: profil,
				TP:            tp,
				IKTP:          iktp,
				Materi:        materi,
				Penilaian:     penilaian,
			}
			if !IsSKLRowMeaningful(row) {
				continue
			}
			if len(row.ProfilLulusan) == 0 {
				row.ProfilLulusan = InferProfilLulusan(row.Elemen, row.Materi, row.TP, row.IKTP, row.Penilaian)
			}
			if row.ID == "" {
				row.ID = fmt.Sprintf("skl-%d", len(next)+1)
			}
			next = append(next, row)
		}
		if len(next) > 0 {
			base.SKLRows = next
			changed = append(changed, "skl")
		}
	}
	// Jangan biarkan SKL kosong ketika ATP sudah ada: turunkan otomatis dari ATP
	// tanpa menimpa SKL valid yang sudah tersimpan.
	if len(base.ATPRows) > 0 && countMeaningfulSKLRows(base.SKLRows) == 0 {
		derived := BuildSKLRowsFromATP(base.ATPRows)
		if len(derived) > 0 {
			base.SKLRows = derived
			changed = append(changed, "skl")
		}
	}
	if patch.Komponen != nil {
		kc := false
		kc = applyOptionalStr(&base.Komponen.Model, patch.Komponen.Model) || kc
		kc = applyOptionalStr(&base.Komponen.Metode, patch.Komponen.Metode) || kc
		kc = applyOptionalStr(&base.Komponen.Pendekatan, patch.Komponen.Pendekatan) || kc
		kc = applyOptionalStr(&base.Komponen.MateriEsensial, patch.Komponen.MateriEsensial) || kc
		if kc {
			changed = append(changed, "komponen")
		}
	}
	if len(patch.Pertemuan) > 0 {
		normalized := make([]DraftPertemuan, 0, len(patch.Pertemuan))
		for i, m := range patch.Pertemuan {
			jp := strings.TrimSpace(m.JP)
			if jp == "" {
				jp = "2 JP"
			}
			normalized = append(normalized, DraftPertemuan{
				Nomor:    i + 1,
				JP:       jp,
				Fokus:    strings.TrimSpace(m.Fokus),
				Tujuan:   strings.TrimSpace(m.Tujuan),
				Materi:   strings.TrimSpace(m.Materi),
				Kegiatan: strings.TrimSpace(m.Kegiatan),
				Asesmen:  strings.TrimSpace(m.Asesmen),
			})
		}
		base.Pertemuan = normalized
		if patch.JP == nil || strings.TrimSpace(*patch.JP) == "" {
			base.Identitas.JP = fmt.Sprintf("%d JP (%d Pertemuan × 2 JP)", len(normalized)*2, len(normalized))
		}
		changed = append(changed, "pertemuan")
	}
	if patch.Asesmen != nil {
		ac := false
		ac = applyOptionalStr(&base.Asesmen.Diagnostik, patch.Asesmen.Diagnostik) || ac
		ac = applyOptionalStr(&base.Asesmen.Formatif, patch.Asesmen.Formatif) || ac
		ac = applyOptionalStr(&base.Asesmen.Sumatif, patch.Asesmen.Sumatif) || ac
		ac = applyOptionalStr(&base.Asesmen.RubrikRingkas, patch.Asesmen.RubrikRingkas) || ac
		if ac {
			changed = append(changed, "asesmen")
		}
	}
	if patch.LKPD != nil {
		lc := false
		lc = applyOptionalStr(&base.LKPD.Judul, patch.LKPD.Judul) || lc
		lc = applyOptionalStr(&base.LKPD.Bacaan, patch.LKPD.Bacaan) || lc
		lc = applyOptionalStr(&base.LKPD.Petunjuk, patch.LKPD.Petunjuk) || lc
		lc = applyOptionalStr(&base.LKPD.Tugas, patch.LKPD.Tugas) || lc
		lc = applyOptionalStr(&base.LKPD.Refleksi, patch.LKPD.Refleksi) || lc
		if lc {
			changed = append(changed, "lkpd")
		}
	}
	// Deduplikasi nama bagian yang berubah
	seen := make(map[string]bool)
	unique := make([]string, 0, len(changed))
	for _, s := range changed {
		if !seen[s] {
			seen[s] = true
			unique = append(unique, s)
		}
	}
	return base, unique
}

func filterProfilDimensions(in []string) []string {
	if len(in) == 0 {
		return []string{}
	}
	allowed := make(map[string]string, len(ProfilLulusanDimensions))
	for _, d := range ProfilLulusanDimensions {
		allowed[strings.ToLower(d)] = d
	}
	seen := make(map[string]bool)
	out := make([]string, 0, len(in))
	for _, raw := range in {
		trimmed := strings.TrimSpace(raw)
		if trimmed == "" {
			continue
		}
		canonical := trimmed
		if match, ok := allowed[strings.ToLower(trimmed)]; ok {
			canonical = match
		}
		key := strings.ToLower(canonical)
		if !seen[key] {
			seen[key] = true
			out = append(out, canonical)
		}
	}
	return out
}

func tpMateriSignature(skl []DraftSKLRow, atp []DraftATPRow) (sklSig string, atpSig string) {
	var sb strings.Builder
	for _, r := range skl {
		sb.WriteString(strings.ToLower(strings.TrimSpace(r.TP)))
		sb.WriteByte('|')
		sb.WriteString(strings.ToLower(strings.TrimSpace(r.Materi)))
		sb.WriteByte(';')
	}
	var ab strings.Builder
	for _, r := range atp {
		ab.WriteString(strings.ToLower(strings.TrimSpace(r.TP)))
		ab.WriteByte('|')
		ab.WriteString(strings.ToLower(strings.TrimSpace(r.Materi)))
		ab.WriteByte(';')
	}
	return sb.String(), ab.String()
}

// DetectTPOrMaterialChange memeriksa apakah TP atau materi pada SKL/ATP berubah dibanding rancangan sebelumnya.
func DetectTPOrMaterialChange(prev, next DraftRancangan) bool {
	prevSKL, prevATP := tpMateriSignature(prev.SKLRows, prev.ATPRows)
	nextSKL, nextATP := tpMateriSignature(next.SKLRows, next.ATPRows)
	if prevSKL != "" && prevSKL != nextSKL {
		return true
	}
	if prevATP != "" && prevATP != nextATP {
		return true
	}
	return false
}

// ComputeDraftAllocation menjalankan kalkulator JP Fase 2 untuk rancangan Paket 9 Dokumen / ATP.
func ComputeDraftAllocation(d DraftRancangan) *JPAllocationResult {
	isPaket := strings.EqualFold(strings.TrimSpace(d.DocType), DocTypePaket)
	if !isPaket && len(d.ATPRows) == 0 {
		return nil
	}
	mats := make([]MaterialAllocationInput, 0, len(d.ATPRows))
	for _, r := range d.ATPRows {
		mats = append(mats, MaterialAllocationInput{
			ID:          r.ID,
			TP:          r.TP,
			Title:       r.Materi,
			TotalJP:     r.TotalJP,
			SummativeJP: r.SummativeJP,
		})
	}
	res := CalculateJPAllocation(JPAllocationInput{
		EffectiveWeeks: d.EffectiveWeeks,
		JPPerWeek:      d.JPPerWeek,
		Materials:      mats,
		ReserveJP:      d.ReserveJP,
	})
	return &res
}

func ComputeMissingRequiredSections(d DraftRancangan) []string {
	missing := make([]string, 0)
	if strings.TrimSpace(d.Identitas.Mapel) == "" || strings.TrimSpace(d.Identitas.Tingkat) == "" {
		missing = append(missing, "Mata pelajaran & kelas")
	}
	if strings.TrimSpace(d.CP.Status) != "found" || d.CPNeedsReview {
		missing = append(missing, "CP resmi belum tersedia atau belum terverifikasi")
	}
	dt := strings.ToUpper(strings.TrimSpace(d.DocType))
	if dt == DocTypePaket {
		if d.EffectiveWeeks <= 0 {
			missing = append(missing, "Kalender pendidikan belum diatur admin (minggu efektif = 0)")
		}
		if len(d.SKLRows) == 0 {
			missing = append(missing, "Baris Analisis SKL")
		}
		if len(d.ATPRows) == 0 {
			missing = append(missing, "Baris ATP")
		}
		if alloc := ComputeDraftAllocation(d); alloc != nil && !alloc.CanGenerateDocuments {
			missing = append(missing, "Alokasi JP belum cocok dengan JP efektif semester")
		}
		return missing
	}
	if strings.TrimSpace(d.Identitas.Topik) == "" {
		missing = append(missing, "Topik materi")
	}
	if strings.TrimSpace(d.Tujuan) == "" {
		missing = append(missing, "Tujuan pembelajaran")
	}
	if dt == DocTypeLKPD {
		if strings.TrimSpace(d.LKPD.Judul) == "" {
			missing = append(missing, "Judul LKPD")
		}
		if strings.TrimSpace(d.LKPD.Petunjuk) == "" || strings.TrimSpace(d.LKPD.Tugas) == "" {
			missing = append(missing, "Petunjuk & tugas LKPD")
		}
		return missing
	}
	if strings.TrimSpace(d.Komponen.Model) == "" {
		missing = append(missing, "Model pembelajaran")
	}
	if len(d.Pertemuan) == 0 {
		missing = append(missing, "Daftar pertemuan")
	}
	if strings.TrimSpace(d.Asesmen.Formatif) == "" && strings.TrimSpace(d.Asesmen.Sumatif) == "" {
		missing = append(missing, "Asesmen")
	}
	if val := BuildModulValidation(d, 0); val != nil && !val.Valid {
		missing = append(missing, val.Errors...)
	}
	return missing
}

func NormalizeAssistantDocType(raw string) string {
	switch strings.ToUpper(strings.TrimSpace(raw)) {
	case DocTypeLKPD:
		return DocTypeLKPD
	case DocTypePaket:
		return DocTypePaket
	default:
		return DocTypeModulAjar
	}
}

// GuardAssistantReply memastikan balasan AI tidak mengklaim sudah membuat/menerapkan/menyimpan
// isi rancangan, CP, atau kalender ketika fakta server menyatakan sebaliknya.
func GuardAssistantReply(reply *AssistantChatReply, draft DraftRancangan) {
	GuardAssistantReplyWithStage(reply, draft, "")
}

// GuardAssistantReplyWithStage memperketat guard balasan AI dengan informasi tahap dokumen di server.
func GuardAssistantReplyWithStage(reply *AssistantChatReply, draft DraftRancangan, stage string) {
	if reply == nil {
		return
	}
	low := strings.ToLower(reply.Balasan)
	claimWords := []string{
		"sudah saya buat",
		"telah saya buat",
		"sudah dibuat",
		"telah menyusun",
		"sudah menyusun",
		"telah saya susun",
		"sudah saya susun",
		"saya menyusun",
		"sudah diterapkan",
		"sudah saya terapkan",
		"telah diterapkan",
		"sudah saya perbarui",
		"sudah diperbarui",
		"sudah tersimpan",
		"sudah saya masukkan",
		"sudah masuk ke rancangan",
		"sudah ditambahkan ke rancangan",
	}
	claimsDone := false
	for _, w := range claimWords {
		if strings.Contains(low, w) {
			claimsDone = true
			break
		}
	}

	dt := strings.ToUpper(strings.TrimSpace(draft.DocType))
	isEmptyDraft := false
	switch dt {
	case DocTypePaket:
		isEmptyDraft = len(draft.ATPRows) == 0 && len(draft.SKLRows) == 0
	case DocTypeLKPD:
		isEmptyDraft = strings.TrimSpace(draft.LKPD.Judul) == "" && strings.TrimSpace(draft.LKPD.Tugas) == ""
	default:
		isEmptyDraft = strings.TrimSpace(draft.Tujuan) == "" && len(draft.Pertemuan) == 0
	}

	hasProposal := HasProposal(reply.EffectiveProposal())
	notes := make([]string, 0, 4)

	if claimsDone {
		if hasProposal {
			notes = append(notes, `Catatan sistem: usulan perubahan di bawah BELUM masuk ke rancangan sampai Anda menekan tombol "Pakai usulan ini".`)
		} else if isEmptyDraft {
			notes = append(notes, "Catatan sistem: rancangan di panel kanan saat ini masih kosong dan belum ada data yang diterapkan.")
		}
	}

	if (draft.CP.Status != "found" || draft.CPNeedsReview) && claimsCPAvailable(low) {
		reply.Balasan = sanitizeFalseCPClaims(reply.Balasan)
		low = strings.ToLower(reply.Balasan)
		notes = append(notes, "Catatan sistem: CP resmi untuk mata pelajaran ini belum tersedia atau belum diverifikasi admin, sehingga dokumen belum dapat dibuat.")
	}

	st := strings.ToLower(strings.TrimSpace(stage))
	if st != AssistantStageDibuat && st != AssistantStageTersimpan && claimsDocumentCreated(low) {
		notes = append(notes, "Catatan sistem: dokumen belum dibuat atau disimpan di sistem. Lengkapi rancangan lalu tekan tombol Setujui Rancangan dan Buat Dokumen.")
	}

	if dt == DocTypePaket && draft.EffectiveWeeks <= 0 &&
		(strings.Contains(low, "minggu efektif sudah") || strings.Contains(low, "kalender sudah siap") || strings.Contains(low, "kalender sudah diatur") || strings.Contains(low, "kalender sudah terverifikasi")) {
		notes = append(notes, "Catatan sistem: kalender pendidikan belum diatur atau belum diverifikasi admin (minggu efektif = 0).")
	}

	if len(notes) > 0 {
		reply.Balasan = strings.TrimSpace(reply.Balasan) + "\n\n" + strings.Join(notes, "\n")
	}
}

// IsSchoolSourceOfTruthQuery mengembalikan true jika pertanyaan menyangkut CP resmi,
// alokasi JP, atau kalender pendidikan sekolah — data tersebut WAJIB dari database sekolah,
// bukan dari pencarian web atau ingatan model.
func IsSchoolSourceOfTruthQuery(low string) bool {
	keywords := []string{
		"cp resmi",
		"capaian pembelajaran",
		"teks cp",
		"isi cp",
		"minggu efektif",
		"kalender pendidikan",
		"kalender sekolah",
		"alokasi jp",
		"jp per minggu",
		"jp efektif",
		"jadwal mengajar",
	}
	for _, kw := range keywords {
		if strings.Contains(low, kw) {
			return true
		}
	}
	return false
}

// ShouldUseWebSearch menentukan apakah panggilan AI harus memakai pencarian web Google Search.
// CP, JP, dan kalender sekolah selalu dikunci ke database sekolah (return false).
func ShouldUseWebSearch(message string, generateDraft bool, explicit bool) bool {
	if generateDraft {
		return false
	}
	low := strings.ToLower(strings.TrimSpace(message))
	if low == "" {
		return false
	}
	if IsSchoolSourceOfTruthQuery(low) {
		return false
	}
	if explicit {
		return true
	}
	searchCues := []string{
		"cari di web",
		"cari di internet",
		"cari di google",
		"carikan",
		"cari berita",
		"cari info",
		"cari informasi",
		"googling",
		"searching",
		"sumber web",
		"tautan",
		"link resmi",
	}
	for _, cue := range searchCues {
		if strings.Contains(low, cue) {
			return true
		}
	}
	recencyCues := []string{
		"terbaru",
		"terkini",
		"hari ini",
		"sekarang",
		"minggu ini",
		"bulan ini",
		"tahun ini",
		"berita",
		"pengumuman",
		"aturan baru",
		"peraturan terbaru",
		"kebijakan terbaru",
		"harga",
		"cuaca",
		"update",
		"2025",
		"2026",
	}
	for _, cue := range recencyCues {
		if strings.Contains(low, cue) {
			return true
		}
	}
	return false
}

var falseCPReplacements = []struct {
	re   *regexp.Regexp
	repl string
}{
	{regexp.MustCompile(`(?i)\bkarena\s+cp\s+resmi\s+sudah\s+tersedia\b`), "meskipun CP resmi belum tersedia"},
	{regexp.MustCompile(`(?i)\bcp\s+resmi\s+sudah\s+tersedia\b`), "CP resmi belum tersedia"},
	{regexp.MustCompile(`(?i)\bcp\s+sudah\s+tersedia\b`), "CP belum tersedia"},
	{regexp.MustCompile(`(?i)\bcp\s+resmi\s+sudah\s+dimuat\b`), "CP resmi belum dimuat"},
	{regexp.MustCompile(`(?i)\bcp\s+sudah\s+dimuat\b`), "CP belum dimuat"},
	{regexp.MustCompile(`(?i)\bcp\s+resmi\s+tersedia\b`), "CP resmi belum tersedia"},
	{regexp.MustCompile(`(?i)\bcp\s+resmi\s+sudah\s+ada\b`), "CP resmi belum ada"},
	{regexp.MustCompile(`(?i)\bcp\s+sudah\s+ada\b`), "CP belum ada"},
}

func sanitizeFalseCPClaims(text string) string {
	out := text
	for _, item := range falseCPReplacements {
		out = item.re.ReplaceAllString(out, item.repl)
	}
	return out
}

func claimsDocumentCreated(low string) bool {
	phrases := []string{
		"dokumen sudah dibuat",
		"dokumen telah dibuat",
		"paket 9 dokumen sudah dibuat",
		"paket dokumen sudah dibuat",
		"paket sudah dibuat",
		"dokumen sudah jadi",
		"dokumen sudah selesai dibuat",
		"berkas sudah dibuat",
		"file sudah dibuat",
		"paket sudah jadi",
	}
	for _, p := range phrases {
		if strings.Contains(low, p) {
			return true
		}
	}
	return false
}

// ValidateProposalCompleteness memeriksa kelengkapan semua kolom wajib ATP dan SKL pada usulan AI.
func ValidateProposalCompleteness(p *DraftRancanganPatch, docType string) []string {
	if !HasProposal(p) {
		return nil
	}
	issues := make([]string, 0)
	atpCount := 0
	for _, r := range p.ATPRows {
		if !IsATPRowMeaningful(r) {
			continue
		}
		atpCount++
		miss := missingATPRowColumns(r)
		if len(miss) > 0 {
			issues = append(issues, fmt.Sprintf("Baris ATP #%d belum lengkap (kosong: %s)", atpCount, strings.Join(miss, ", ")))
		}
	}
	sklCount := 0
	for _, r := range p.SKLRows {
		if !IsSKLRowMeaningful(r) {
			continue
		}
		sklCount++
		miss := missingSKLRowColumns(r)
		if len(miss) > 0 {
			issues = append(issues, fmt.Sprintf("Baris SKL #%d belum lengkap (kosong: %s)", sklCount, strings.Join(miss, ", ")))
		}
	}
	if strings.EqualFold(strings.TrimSpace(docType), DocTypePaket) && len(p.SKLRows) > 0 && sklCount == 0 && atpCount == 0 {
		issues = append(issues, "Usulan baris SKL dan ATP kosong")
	}
	return issues
}

func missingATPRowColumns(r DraftATPRow) []string {
	miss := make([]string, 0, 6)
	if strings.TrimSpace(r.Elemen) == "" {
		miss = append(miss, "Elemen CP")
	}
	if strings.TrimSpace(r.Materi) == "" {
		miss = append(miss, "Materi")
	}
	if strings.TrimSpace(r.TP) == "" {
		miss = append(miss, "TP")
	}
	if strings.TrimSpace(r.IKTP) == "" {
		miss = append(miss, "IKTP")
	}
	if strings.TrimSpace(r.Penilaian) == "" {
		miss = append(miss, "Rencana penilaian")
	}
	if r.TotalJP <= 0 {
		miss = append(miss, "Total JP")
	}
	return miss
}

func missingSKLRowColumns(r DraftSKLRow) []string {
	miss := make([]string, 0, 6)
	if strings.TrimSpace(r.Elemen) == "" {
		miss = append(miss, "Elemen CP")
	}
	if strings.TrimSpace(r.Materi) == "" {
		miss = append(miss, "Materi")
	}
	if strings.TrimSpace(r.TP) == "" {
		miss = append(miss, "TP")
	}
	if strings.TrimSpace(r.IKTP) == "" {
		miss = append(miss, "IKTP")
	}
	if strings.TrimSpace(r.Penilaian) == "" {
		miss = append(miss, "Rencana penilaian")
	}
	if len(filterProfilDimensions(r.ProfilLulusan)) == 0 {
		miss = append(miss, "Dimensi Profil Lulusan")
	}
	return miss
}

func findMatchingATPRow(atpRows []DraftATPRow, materi string, fallbackIdx int) *DraftATPRow {
	target := strings.ToLower(strings.TrimSpace(materi))
	if target != "" {
		for i := range atpRows {
			if strings.ToLower(strings.TrimSpace(atpRows[i].Materi)) == target {
				return &atpRows[i]
			}
		}
	}
	if fallbackIdx >= 0 && fallbackIdx < len(atpRows) {
		return &atpRows[fallbackIdx]
	}
	return nil
}

// InferProfilLulusan memilih 1–3 dimensi relevan dari 8 dimensi Permendikdasmen 10/2025.
func InferProfilLulusan(elemen, materi, tp, iktp, penilaian string) []string {
	text := strings.ToLower(strings.Join([]string{elemen, materi, tp, iktp, penilaian}, " "))
	rules := []struct {
		dim      string
		keywords []string
	}{
		{"Keimanan dan ketakwaan terhadap Tuhan YME", []string{"agama", "iman", "akhlak", "ibadah", "syukur", "doa", "tuhan"}},
		{"Kewargaan", []string{"pancasila", "norma", "sosial", "budaya", "lingkungan", "negara", "warga", "gotong royong", "demokrasi"}},
		{"Penalaran kritis", []string{"analisis", "evaluasi", "identifikasi", "struktur", "masalah", "diskusi", "logika", "menelaah", "bandingkan", "argumen"}},
		{"Kreativitas", []string{"kreatif", "karya", "menulis", "cipta", "rancang", "proyek", "puisi", "cerita", "poster", "produk", "inovasi"}},
		{"Kolaborasi", []string{"kelompok", "kolaborasi", "kerja sama", "tim", "bersama", "peer"}},
		{"Kemandirian", []string{"mandiri", "refleksi", "praktik", "latihan", "disiplin", "tanggung jawab"}},
		{"Kesehatan", []string{"sehat", "olahraga", "jasmani", "kebugaran", "gizi", "senam", "permainan"}},
		{"Komunikasi", []string{"menyimak", "membaca", "berbicara", "menulis", "presentasi", "teks", "bahasa", "komunikasi", "lisan", "deskripsi", "narasi"}},
	}
	out := make([]string, 0, 3)
	for _, rule := range rules {
		for _, kw := range rule.keywords {
			if strings.Contains(text, kw) {
				out = append(out, rule.dim)
				break
			}
		}
		if len(out) >= 3 {
			break
		}
	}
	if len(out) == 0 {
		return []string{"Penalaran kritis", "Komunikasi"}
	}
	return out
}

// BuildSKLRowsFromATP menurunkan baris Analisis SKL lengkap dari baris ATP agar tidak pernah kosong.
func BuildSKLRowsFromATP(atpRows []DraftATPRow) []DraftSKLRow {
	out := make([]DraftSKLRow, 0, len(atpRows))
	for _, r := range atpRows {
		if !IsATPRowMeaningful(r) {
			continue
		}
		profil := filterProfilDimensions(r.ProfilLulusan)
		if len(profil) == 0 {
			profil = InferProfilLulusan(r.Elemen, r.Materi, r.TP, r.IKTP, r.Penilaian)
		}
		out = append(out, DraftSKLRow{
			ID:            fmt.Sprintf("skl-%d", len(out)+1),
			Elemen:        strings.TrimSpace(r.Elemen),
			Materi:        strings.TrimSpace(r.Materi),
			TP:            strings.TrimSpace(r.TP),
			IKTP:          strings.TrimSpace(r.IKTP),
			Penilaian:     strings.TrimSpace(r.Penilaian),
			ProfilLulusan: profil,
		})
	}
	return out
}

// BuildApplyProposalReport menghitung secara akurat dari isi rancangan di server
// bagian apa yang sudah terisi dan apa yang masih kosong setelah usulan diterapkan.
func BuildApplyProposalReport(draft DraftRancangan, changed []string) ApplyProposalReport {
	changedSet := make(map[string]bool, len(changed))
	for _, c := range changed {
		changedSet[strings.ToLower(strings.TrimSpace(c))] = true
	}
	filled := make([]string, 0)
	missing := make([]string, 0)
	addUniqueMissing := func(item string) {
		trimmed := strings.TrimSpace(item)
		if trimmed == "" {
			return
		}
		for _, cur := range missing {
			if strings.EqualFold(cur, trimmed) {
				return
			}
		}
		missing = append(missing, trimmed)
	}

	dt := strings.ToUpper(strings.TrimSpace(draft.DocType))
	if changedSet["title"] && strings.TrimSpace(draft.Title) != "" {
		filled = append(filled, "Judul")
	}
	if changedSet["identitas"] {
		filled = append(filled, "Identitas/Topik")
	}
	if changedSet["alokasi_jp"] {
		filled = append(filled, fmt.Sprintf("JP Cadangan (%d JP)", draft.ReserveJP))
	}

	if dt == DocTypePaket {
		if len(draft.ATPRows) > 0 {
			cols := summarizeATPFilledCols(draft.ATPRows)
			if len(cols) > 0 {
				filled = append(filled, fmt.Sprintf("ATP (%d baris: %s)", len(draft.ATPRows), strings.Join(cols, ", ")))
			}
			for i, r := range draft.ATPRows {
				if miss := missingATPRowColumns(r); len(miss) > 0 {
					addUniqueMissing(fmt.Sprintf("Baris ATP #%d (%s)", i+1, strings.Join(miss, ", ")))
				}
			}
		} else {
			addUniqueMissing("Baris ATP")
		}
		if len(draft.SKLRows) > 0 {
			cols := summarizeSKLFilledCols(draft.SKLRows)
			if len(cols) > 0 {
				filled = append(filled, fmt.Sprintf("Analisis SKL (%d baris: %s)", len(draft.SKLRows), strings.Join(cols, ", ")))
			}
			for i, r := range draft.SKLRows {
				if miss := missingSKLRowColumns(r); len(miss) > 0 {
					addUniqueMissing(fmt.Sprintf("Baris SKL #%d (%s)", i+1, strings.Join(miss, ", ")))
				}
			}
		} else {
			addUniqueMissing("Baris Analisis SKL")
		}
	} else {
		if strings.TrimSpace(draft.Identitas.Topik) != "" {
			filled = append(filled, "Topik")
		}
		if strings.TrimSpace(draft.Tujuan) != "" {
			filled = append(filled, "Tujuan pembelajaran")
		}
		if dt == DocTypeLKPD {
			if strings.TrimSpace(draft.LKPD.Judul) != "" {
				filled = append(filled, "Judul LKPD")
			}
			if strings.TrimSpace(draft.LKPD.Petunjuk) != "" || strings.TrimSpace(draft.LKPD.Tugas) != "" {
				filled = append(filled, "Petunjuk & tugas LKPD")
			}
		} else {
			if strings.TrimSpace(draft.Komponen.Model) != "" || strings.TrimSpace(draft.Komponen.Metode) != "" {
				filled = append(filled, "Komponen pembelajaran")
			}
			if len(draft.Pertemuan) > 0 {
				filled = append(filled, fmt.Sprintf("%d pertemuan", len(draft.Pertemuan)))
			}
			if strings.TrimSpace(draft.Asesmen.Formatif) != "" || strings.TrimSpace(draft.Asesmen.Sumatif) != "" {
				filled = append(filled, "Asesmen")
			}
		}
	}

	for _, req := range ComputeMissingRequiredSections(draft) {
		addUniqueMissing(req)
	}

	var summary string
	partial := len(missing) > 0
	switch {
	case len(filled) == 0:
		summary = "Tidak ada kolom baru yang terisi dari usulan ini. Masih kosong: " + strings.Join(missing, "; ") + "."
	case len(missing) > 0:
		summary = "Diterapkan — Terisi: " + strings.Join(filled, ", ") + ". Masih kosong/perlu dilengkapi: " + strings.Join(missing, "; ") + "."
	default:
		summary = "Diterapkan lengkap — Terisi: " + strings.Join(filled, ", ") + "."
	}

	return ApplyProposalReport{
		SummaryMessage: summary,
		FilledItems:    filled,
		MissingItems:   missing,
		Partial:        partial,
	}
}

func summarizeATPFilledCols(rows []DraftATPRow) []string {
	var hasElemen, hasMateri, hasTP, hasIKTP, hasPenilaian, hasJP bool
	for _, r := range rows {
		if strings.TrimSpace(r.Elemen) != "" {
			hasElemen = true
		}
		if strings.TrimSpace(r.Materi) != "" {
			hasMateri = true
		}
		if strings.TrimSpace(r.TP) != "" {
			hasTP = true
		}
		if strings.TrimSpace(r.IKTP) != "" {
			hasIKTP = true
		}
		if strings.TrimSpace(r.Penilaian) != "" {
			hasPenilaian = true
		}
		if r.TotalJP > 0 {
			hasJP = true
		}
	}
	cols := make([]string, 0, 6)
	if hasElemen {
		cols = append(cols, "elemen")
	}
	if hasMateri {
		cols = append(cols, "materi")
	}
	if hasTP {
		cols = append(cols, "TP")
	}
	if hasIKTP {
		cols = append(cols, "IKTP")
	}
	if hasPenilaian {
		cols = append(cols, "penilaian")
	}
	if hasJP {
		cols = append(cols, "JP")
	}
	return cols
}

func summarizeSKLFilledCols(rows []DraftSKLRow) []string {
	var hasElemen, hasMateri, hasTP, hasIKTP, hasPenilaian, hasProfil bool
	for _, r := range rows {
		if strings.TrimSpace(r.Elemen) != "" {
			hasElemen = true
		}
		if strings.TrimSpace(r.Materi) != "" {
			hasMateri = true
		}
		if strings.TrimSpace(r.TP) != "" {
			hasTP = true
		}
		if strings.TrimSpace(r.IKTP) != "" {
			hasIKTP = true
		}
		if strings.TrimSpace(r.Penilaian) != "" {
			hasPenilaian = true
		}
		if len(filterProfilDimensions(r.ProfilLulusan)) > 0 {
			hasProfil = true
		}
	}
	cols := make([]string, 0, 6)
	if hasElemen {
		cols = append(cols, "elemen")
	}
	if hasMateri {
		cols = append(cols, "materi")
	}
	if hasTP {
		cols = append(cols, "TP")
	}
	if hasIKTP {
		cols = append(cols, "IKTP")
	}
	if hasPenilaian {
		cols = append(cols, "penilaian")
	}
	if hasProfil {
		cols = append(cols, "profil lulusan")
	}
	return cols
}

func claimsCPAvailable(low string) bool {
	strong := []string{
		"cp resmi sudah tersedia",
		"cp sudah tersedia",
		"cp resmi tersedia",
		"cp sudah ada",
		"cp resmi sudah ada",
		"cp resmi sudah dimuat",
		"cp sudah dimuat",
	}
	for _, phrase := range strong {
		if strings.Contains(low, phrase) {
			return true
		}
	}
	// Tangkap "cp tersedia" hanya jika tidak diawali negasi atau syarat.
	const needle = "cp tersedia"
	offset := 0
	for {
		idx := strings.Index(low[offset:], needle)
		if idx < 0 {
			break
		}
		abs := offset + idx
		start := abs - 14
		if start < 0 {
			start = 0
		}
		prefix := low[start:abs]
		if !strings.Contains(prefix, "belum") &&
			!strings.Contains(prefix, "tidak") &&
			!strings.Contains(prefix, "bukan") &&
			!strings.Contains(prefix, "jika") &&
			!strings.Contains(prefix, "bila") &&
			!strings.Contains(prefix, "apabila") &&
			!strings.Contains(prefix, "ketika") &&
			!strings.Contains(prefix, "kalau") &&
			!strings.Contains(prefix, "sampai") &&
			!strings.Contains(prefix, "setelah") &&
			!strings.Contains(prefix, "hingga") {
			return true
		}
		offset = abs + len(needle)
	}
	return false
}
