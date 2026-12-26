package domain

import (
	"context"
	"fmt"
	"strconv"
	"strings"
)

const (
	ModulSectionKomponenUtama    = "komponen_utama"
	ModulSectionLangkahPertemuan = "langkah_pertemuan"
	ModulSectionPenilaianRefleksi = "penilaian_refleksi"
	ModulSectionLampiranLKPD     = "lampiran_lkpd"
	ModulSectionLampiranRubrik   = "lampiran_rubrik"
)

// ModulATPLink menautkan satu Modul Ajar ke baris ATP asal pada paket yang sudah disetujui.
type ModulATPLink struct {
	PackageSessionID string `json:"package_session_id,omitempty"`
	ATPRowID         string `json:"atp_row_id,omitempty"`
	ATPMateri        string `json:"atp_materi,omitempty"`
	ATPTP            string `json:"atp_tp,omitempty"`
	ATPIKTP          string `json:"atp_iktp,omitempty"`
	ATPMaxJP         int    `json:"atp_max_jp,omitempty"`
	ATPSummativeJP   int    `json:"atp_summative_jp,omitempty"`
	ModuleJP         int    `json:"module_jp,omitempty"`
	MinutesPerJP     int    `json:"minutes_per_jp,omitempty"`
}

// DraftLKPDItem adalah LKPD terstruktur untuk satu pertemuan di dalam Modul Ajar.
type DraftLKPDItem struct {
	PertemuanKe     int    `json:"pertemuan_ke"`
	Judul           string `json:"judul"`
	Bacaan          string `json:"bacaan,omitempty"`
	Petunjuk        string `json:"petunjuk"`
	LangkahKegiatan string `json:"langkah_kegiatan,omitempty"`
	Tugas           string `json:"tugas"`
}

// DraftRubrikItem adalah satu baris rubrik penilaian terstruktur.
type DraftRubrikItem struct {
	Aspek          string `json:"aspek"`
	SangatBaik     string `json:"sangat_baik"`
	Baik           string `json:"baik"`
	Cukup          string `json:"cukup"`
	PerluBimbingan string `json:"perlu_bimbingan"`
}

type CreateModulFromATPRequest struct {
	PackageSessionID string `json:"package_session_id"`
	ATPRowID         string `json:"atp_row_id"`
	ModuleJP         int    `json:"module_jp,omitempty"`
	MeetingCount     int    `json:"meeting_count,omitempty"`
	JPPerMeeting     int    `json:"jp_per_meeting,omitempty"`
	Topik            string `json:"topik,omitempty"`
}

type GenerateModulSectionRequest struct {
	Section       string `json:"section"`
	MeetingNumber int    `json:"meeting_number,omitempty"`
	Instruction   string `json:"instruction,omitempty"`
}

type GenerateModulSectionInput struct {
	Section       string
	MeetingNumber int
	Instruction   string
	Draft         DraftRancangan
	MinutesPerJP  int
}

type GenerateModulSectionOutput struct {
	Section     string             `json:"section"`
	Komponen    *DraftKomponen     `json:"komponen,omitempty"`
	Pertemuan   []DraftPertemuan   `json:"pertemuan,omitempty"`
	Asesmen     *DraftAsesmen      `json:"asesmen,omitempty"`
	LKPDList    []DraftLKPDItem    `json:"lkpd_list,omitempty"`
	RubrikList  []DraftRubrikItem  `json:"rubrik_list,omitempty"`
	Explanation string             `json:"explanation,omitempty"`
}

type ModulSectionAIProvider interface {
	GenerateModulSection(ctx context.Context, in GenerateModulSectionInput) (GenerateModulSectionOutput, TokenUsage, bool, string, error)
}

func NormalizeModulSection(raw string) (string, error) {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case ModulSectionKomponenUtama:
		return ModulSectionKomponenUtama, nil
	case ModulSectionLangkahPertemuan:
		return ModulSectionLangkahPertemuan, nil
	case ModulSectionPenilaianRefleksi:
		return ModulSectionPenilaianRefleksi, nil
	case ModulSectionLampiranLKPD:
		return ModulSectionLampiranLKPD, nil
	case ModulSectionLampiranRubrik:
		return ModulSectionLampiranRubrik, nil
	default:
		return "", fmt.Errorf("bagian modul ajar '%s' tidak dikenali", raw)
	}
}

func ParseMeetingJP(m DraftPertemuan) int {
	if m.JPNum > 0 {
		return m.JPNum
	}
	var digits strings.Builder
	for _, r := range m.JP {
		if r >= '0' && r <= '9' {
			digits.WriteRune(r)
		} else if digits.Len() > 0 {
			break
		}
	}
	if n, err := strconv.Atoi(digits.String()); err == nil && n > 0 {
		return n
	}
	return 0
}

// MeetingDurationMinutes mengembalikan durasi pertemuan dalam menit.
func MeetingDurationMinutes(m DraftPertemuan) int {
	if m.Menit > 0 {
		return m.Menit
	}
	if jp := ParseMeetingJP(m); jp > 0 {
		return jp * 40
	}
	return 0
}

// ComposeMeetingActivities menyusun ringkasan kegiatan dari field bebas atau
// tahapan Pembelajaran Mendalam terstruktur (Fase 6).
func ComposeMeetingActivities(m DraftPertemuan) string {
	if k := strings.TrimSpace(m.Kegiatan); k != "" {
		return k
	}
	parts := make([]string, 0, 5)
	if v := strings.TrimSpace(m.Pendahuluan); v != "" {
		parts = append(parts, "Pendahuluan: "+v)
	}
	if v := strings.TrimSpace(m.IntiMemahami); v != "" {
		parts = append(parts, "Inti - Memahami: "+v)
	}
	if v := strings.TrimSpace(m.IntiMengaplikasi); v != "" {
		parts = append(parts, "Inti - Mengaplikasi: "+v)
	}
	if v := strings.TrimSpace(m.IntiMerefleksi); v != "" {
		parts = append(parts, "Inti - Merefleksi: "+v)
	}
	if v := strings.TrimSpace(m.Penutup); v != "" {
		parts = append(parts, "Penutup: "+v)
	}
	return strings.Join(parts, "\n")
}

// BuildModulValidation menjalankan validasi ketat JP pertemuan, menit per pertemuan,
// dan batas total JP seluruh modul pada satu baris ATP.
func BuildModulValidation(d DraftRancangan, existingSiblingJP int) *ModulAjarValidationResult {
	if d.ATPLink == nil {
		return nil
	}
	minutesPerJP := d.ATPLink.MinutesPerJP
	if minutesPerJP <= 0 {
		minutesPerJP = 40
	}
	meetings := make([]MeetingAllocationInput, 0, len(d.Pertemuan))
	for i, m := range d.Pertemuan {
		no := m.Nomor
		if no <= 0 {
			no = i + 1
		}
		meetings = append(meetings, MeetingAllocationInput{
			Number:          no,
			JP:              ParseMeetingJP(m),
			DurationMinutes: m.Menit,
			IntroMinutes:    m.MenitPendahuluan,
			CoreMinutes:     m.MenitInti,
			ClosingMinutes:  m.MenitPenutup,
		})
	}
	res := ValidateModulAjarAllocation(ModulAjarAllocationInput{
		ATPMaxJP:                 d.ATPLink.ATPMaxJP,
		ATPReservedSummativeJP:   d.ATPLink.ATPSummativeJP,
		ExistingSiblingModulesJP: existingSiblingJP,
		ModuleJP:                 d.ATPLink.ModuleJP,
		MinutesPerJP:             minutesPerJP,
		Meetings:                 meetings,
	})
	return &res
}
