package bk

import (
	"fmt"
	"strings"
)

var crisisKeywords = []string{
	"bunuh diri",
	"ingin mati",
	"mau mati",
	"pengen mati",
	"lebih baik mati",
	"akhiri hidup",
	"mengakhiri hidup",
	"gantung diri",
	"melukai diri",
	"menyakiti diri",
	"sayat tangan",
	"nyayat",
	"cutting",
	"self harm",
	"self-harm",
	"suicide",
	"kill myself",
	"end my life",
	"overdosis",
	"minum racun",
	"loncat dari",
	"diperkosa",
	"pelecehan seksual",
	"dilecehkan",
	"dipukuli",
	"kekerasan berat",
}

// DetectCrisis performs a strict zero-token deterministic scan BEFORE hitting any LLM.
// If any severe crisis / self-harm / violence phrase matches, AI generation is bypassed completely.
func DetectCrisis(text string) (bool, string) {
	norm := strings.ToLower(strings.TrimSpace(text))
	if norm == "" {
		return false, ""
	}
	for _, kw := range crisisKeywords {
		if strings.Contains(norm, kw) {
			return true, kw
		}
	}
	return false, ""
}

func BuildCrisisResponse(studentName, className string, plot *CounselorPlot) string {
	name := strings.TrimSpace(studentName)
	if name == "" {
		name = "Kamu"
	}
	counselorLine := "Tim Guru BK SMP Negeri 1 Prambon"
	if plot != nil && strings.TrimSpace(plot.CounselorName) != "" {
		counselorLine = fmt.Sprintf("%s (Guru BK pembina %s)", plot.CounselorName, plot.ClassName)
	} else if strings.TrimSpace(className) != "" {
		counselorLine = fmt.Sprintf("Guru BK pembina kelas %s SMP Negeri 1 Prambon", className)
	}

	return fmt.Sprintf(
		"%s, terima kasih sudah berani bercerita. Perasaan berat yang sedang kamu alami sangat berarti dan kamu TIDAK sendirian.\n\n"+
			"Demi keselamatanmu, percakapan ini langsung kami tandai prioritas darurat untuk pendampingan manusia. Segera hubungi:\n"+
			"1. %s di Ruang BK sekolah atau melalui fitur Booking Darurat di halaman ini.\n"+
			"2. Orang tua, wali kelas, atau orang dewasa tepercaya di sekitarmu sekarang juga.\n"+
			"3. Layanan darurat Kementerian Kesehatan RI (Healing119): telepon 119 ext 8, atau Call Center Darurat 112.\n\n"+
			"Tolong jaga dirimu tetap aman dan temui %s sesegera mungkin.",
		name, counselorLine, counselorLine,
	)
}
