package domain

import (
	"errors"
	"fmt"
	"strings"
)

// CanonicalCPSubjectCode menormalkan berbagai alias kode mapel ke kode kanonik tabel cp_references.
// Penting agar kode pendek seperti "BI" / "BIND" tidak tertukar dengan "BIG" (Bahasa Inggris).
func CanonicalCPSubjectCode(raw string) string {
	norm := strings.ToUpper(strings.TrimSpace(raw))
	norm = strings.ReplaceAll(norm, "-", "_")
	norm = strings.ReplaceAll(norm, " ", "_")
	switch norm {
	case "BI", "BIND", "BINDO", "B_INDO", "B_INDONESIA", "BAHASA_INDONESIA":
		return "BI"
	case "BIG", "BING", "B_ING", "BINGGRIS", "B_INGGRIS", "BAHASA_INGGRIS":
		return "BIG"
	case "MAT", "MTK", "MATEMATIKA":
		return "MAT"
	case "PP", "PPKN", "PKN", "PANCASILA", "PENDIDIKAN_PANCASILA":
		return "PP"
	case "PAI", "PABP", "PAI_BP", "AGAMA_ISLAM", "PENDIDIKAN_AGAMA_ISLAM":
		return "PAI"
	case "IPA", "SAINS", "ILMU_PENGETAHUAN_ALAM":
		return "IPA"
	case "IPS", "ILMU_PENGETAHUAN_SOSIAL":
		return "IPS"
	case "PJOK", "PENJAS", "OR":
		return "PJOK"
	case "INF", "INFORMATIKA", "TIK":
		return "INF"
	case "SBP", "SBDP", "SBK", "SENI", "SENI_BUDAYA", "PRAKARYA", "SENI_BUDAYA_DAN_PRAKARYA":
		return "SBP"
	default:
		return norm
	}
}

// CPSubjectCodeCandidates mengembalikan kode mentah dan kode kanonik yang valid untuk pencarian eksak.
func CPSubjectCodeCandidates(raw string) []string {
	rawUp := strings.ToUpper(strings.TrimSpace(raw))
	canon := CanonicalCPSubjectCode(rawUp)
	seen := make(map[string]bool)
	out := make([]string, 0, 3)
	add := func(v string) {
		v = strings.TrimSpace(v)
		if v != "" && !seen[v] {
			seen[v] = true
			out = append(out, v)
		}
	}
	add(canon)
	add(rawUp)
	if canon == "BI" {
		add("BIND")
	}
	return out
}

type ImportCPReferenceItem struct {
	ID          string `json:"id,omitempty"`
	SubjectCode string `json:"subject_code"`
	SubjectName string `json:"subject_name"`
	Fase        string `json:"fase"`
	Elemen      string `json:"elemen"`
	CPText      string `json:"cp_text"`
	SourceRef   string `json:"source_ref"`
	SourcePage  string `json:"source_page,omitempty"`
	IsActive    *bool  `json:"is_active,omitempty"`
}

type ImportCPReferencesRequest struct {
	Items []ImportCPReferenceItem `json:"items"`
}

type VerifyCPReferencesRequest struct {
	IDs []string `json:"ids"`
}

func NormalizeCPImportItem(idx int, in ImportCPReferenceItem) (CPReference, error) {
	sc := CanonicalCPSubjectCode(in.SubjectCode)
	sn := strings.TrimSpace(in.SubjectName)
	fase := strings.ToUpper(strings.TrimSpace(strings.TrimPrefix(strings.ToUpper(in.Fase), "FASE ")))
	elemen := strings.TrimSpace(in.Elemen)
	cpText := strings.TrimSpace(in.CPText)
	srcRef := strings.TrimSpace(in.SourceRef)
	srcPage := strings.TrimSpace(in.SourcePage)

	if sc == "" || sn == "" || fase == "" || elemen == "" || cpText == "" || srcRef == "" {
		return CPReference{}, fmt.Errorf("baris CP ke-%d belum lengkap (wajib: subject_code, subject_name, fase, elemen, cp_text, source_ref)", idx+1)
	}
	id := strings.TrimSpace(in.ID)
	if id == "" {
		id = fmt.Sprintf("cp-%s-%s-%s",
			strings.ToLower(NormalizeCode(sc)),
			strings.ToLower(NormalizeCode(fase)),
			strings.ToLower(NormalizeCode(elemen)),
		)
		if len(id) > 64 {
			id = id[:64]
		}
	}
	// Hasil impor selalu berstatus "menunggu_verifikasi" & nonaktif sampai admin memverifikasi terhadap lampiran resmi.
	return CPReference{
		ID:                 id,
		SubjectCode:        sc,
		SubjectName:        sn,
		Fase:               fase,
		Elemen:             elemen,
		CPText:             cpText,
		SourceRef:          srcRef,
		SourcePage:         srcPage,
		VerificationStatus: CPStatusMenungguVerifikasi,
		IsActive:           false,
	}, nil
}

var ErrCPImportForbidden = errors.New("akses ditolak: hanya Admin atau Waka Kurikulum yang dapat mengimpor CP resmi")
