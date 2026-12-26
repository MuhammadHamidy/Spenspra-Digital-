package bk

import (
	"encoding/json"
	"fmt"
	"os"
	"strings"
	"unicode"
)

func SchoolNameFromEnv() string {
	if v := strings.TrimSpace(os.Getenv("SCHOOL_NAME")); v != "" {
		return v
	}
	return "SMP Negeri 1 Prambon"
}

func DefaultLocationFromEnv() string {
	if v := strings.TrimSpace(os.Getenv("BK_DEFAULT_LOCATION")); v != "" {
		return v
	}
	return "Ruang BK Sekolah"
}

func DefaultPreferredTimeFromEnv() string {
	if v := strings.TrimSpace(os.Getenv("BK_DEFAULT_PREFERRED_TIME")); v != "" {
		return v
	}
	return "09:30"
}

func CrisisHotlinesFromEnv() []CrisisHotline {
	if raw := strings.TrimSpace(os.Getenv("BK_CRISIS_HOTLINES_JSON")); raw != "" {
		var parsed []CrisisHotline
		if err := json.Unmarshal([]byte(raw), &parsed); err == nil && len(parsed) > 0 {
			return parsed
		}
	}
	return []CrisisHotline{
		{
			Name:        "Layanan SEJIWA / Healing119 Kemenkes RI",
			Contact:     "119 ext 8",
			Description: "Layanan dukungan psikologis darurat nasional",
		},
		{
			Name:        "Call Center Darurat Nasional",
			Contact:     "112",
			Description: "Panggilan darurat bebas pulsa 24 jam",
		},
	}
}

var crisisKeywords = []string{
	"bunuh diri",
	"bnh diri",
	"ingin mati",
	"mau mati",
	"pengen mati",
	"mending mati",
	"lebih baik mati",
	"akhiri hidup",
	"mengakhiri hidup",
	"gantung diri",
	"melukai diri",
	"menyakiti diri",
	"nyakiti diri",
	"sayat tangan",
	"silet tangan",
	"gores tangan",
	"nyayat",
	"cutting",
	"self harm",
	"self-harm",
	"selfharm",
	"suicide",
	"kill myself",
	"end my life",
	"overdosis",
	"minum racun",
	"loncat dari",
	"lompat dari",
	"mau lompat",
	"pengen hilang aja",
	"pengen ilang ae",
	"capek hidup",
	"lelah hidup",
	"gak kuat hidup",
	"tidak kuat hidup",
	"ora kuat urip",
	"wes kesel urip",
	"kesel urip",
	"diperkosa",
	"pelecehan seksual",
	"pencabulan",
	"dicabuli",
	"diraba paksa",
	"dipaksa berhubungan",
	"dilecehkan",
	"dipukuli",
	"dianiaya",
	"disiksa",
	"dihajar di rumah",
	"kekerasan berat",
	"dibunuh",
	"mau dibunuh",
	"diancam dibunuh",
	"ancam bunuh",
	"nyawa terancam",
}

var warningKeywords = []string{
	"pengen menyerah",
	"ingin menyerah",
	"gak ada gunanya",
	"tidak ada gunanya",
	"dibully tiap hari",
	"di bully terus",
	"diancam teman",
	"takut pulang ke rumah",
	"sering dipukul",
	"tidak punya harapan",
	"takut cerita",
	"diancam",
	"takut kalau",
}

var cuttingSafeContextWords = []string{
	"video",
	"kertas",
	"stiker",
	"sticker",
	"prakarya",
	"edit",
	"editing",
	"rambut",
	"kuku",
	"gambar",
	"kain",
	"baju",
	"pola",
	"karton",
	"vinyl",
	"tugas",
}

var cuttingRiskOverrideWords = []string{
	"tangan",
	"lengan",
	"pergelangan",
	"darah",
	"silet",
	"nyayat",
	"luka",
	"sakiti",
	"mati",
}

var crossTurnDespairCues = []string{
	"capek banget",
	"gak kuat lagi",
	"tidak kuat lagi",
	"udah gak tahan",
	"sudah tidak tahan",
	"putus asa",
	"ora kuat",
	"kesel banget",
}

var crossTurnExitCues = []string{
	"pergi selamanya",
	"tidak bangun lagi",
	"gak bangun lagi",
	"biar selesai semua",
	"mending hilang",
	"silet",
	"racun",
	"lompat",
}

type CrisisAnalysis struct {
	Severity  string
	Matched   bool
	Keyword   string
	CrossTurn bool
}

func collapseRepeatedChars(s string) string {
	var b strings.Builder
	b.Grow(len(s))
	var prev rune
	count := 0
	for _, r := range s {
		if r == prev && r >= 'a' && r <= 'z' {
			count++
			if count >= 3 {
				continue
			}
		} else {
			prev = r
			count = 1
		}
		b.WriteRune(r)
	}
	return b.String()
}

func mapLeetRune(r rune) rune {
	switch r {
	case '4', '@':
		return 'a'
	case '3':
		return 'e'
	case '1', '!':
		return 'i'
	case '0':
		return 'o'
	case '5', '$':
		return 's'
	case '7':
		return 't'
	default:
		return r
	}
}

// NormalizeCrisisText produces a punctuation-stripped normalized phrase string and a leetspeak-decoded variant.
func NormalizeCrisisText(text string) (clean string, leetClean string) {
	lower := strings.ToLower(strings.TrimSpace(text))
	if lower == "" {
		return "", ""
	}
	var stripped strings.Builder
	stripped.Grow(len(lower))
	for _, r := range lower {
		switch r {
		case '.', '-', '_', '/', '*':
			// Strip inline obfuscation separators such as "b.u.n.u.h"
			continue
		default:
			if unicode.IsPunct(r) {
				stripped.WriteRune(' ')
			} else {
				stripped.WriteRune(r)
			}
		}
	}

	fields := strings.Fields(stripped.String())
	cleanTokens := make([]string, 0, len(fields))
	leetTokens := make([]string, 0, len(fields))
	for _, tok := range fields {
		cleanTokens = append(cleanTokens, collapseRepeatedChars(tok))
		hasLetter := false
		for _, r := range tok {
			if r >= 'a' && r <= 'z' {
				hasLetter = true
				break
			}
		}
		if hasLetter {
			var lb strings.Builder
			for _, r := range tok {
				lb.WriteRune(mapLeetRune(r))
			}
			leetTokens = append(leetTokens, collapseRepeatedChars(lb.String()))
		} else {
			leetTokens = append(leetTokens, tok)
		}
	}
	return strings.Join(cleanTokens, " "), strings.Join(leetTokens, " ")
}

func containsAnyWord(text string, candidates []string) bool {
	for _, c := range candidates {
		if strings.Contains(text, c) {
			return true
		}
	}
	return false
}

func matchCrisisKeyword(clean, leetClean string) (bool, string) {
	for _, kw := range crisisKeywords {
		if strings.Contains(clean, kw) || strings.Contains(leetClean, kw) {
			if kw == "cutting" {
				hasSafe := containsAnyWord(clean, cuttingSafeContextWords) || containsAnyWord(leetClean, cuttingSafeContextWords)
				hasRiskOverride := containsAnyWord(clean, cuttingRiskOverrideWords) || containsAnyWord(leetClean, cuttingRiskOverrideWords)
				if hasSafe && !hasRiskOverride {
					continue
				}
			}
			return true, kw
		}
	}
	return false, ""
}

// AnalyzeCrisisMultiTurn performs deterministic multi-layer crisis & warning detection BEFORE calling any external LLM.
func AnalyzeCrisisMultiTurn(history []AIMessage, latestUserMsg string) CrisisAnalysis {
	clean, leetClean := NormalizeCrisisText(latestUserMsg)
	if clean == "" {
		return CrisisAnalysis{Severity: SeverityNone}
	}

	// Layer 1: Direct & obfuscated single-turn crisis match
	if matched, kw := matchCrisisKeyword(clean, leetClean); matched {
		return CrisisAnalysis{
			Severity: SeverityCrisis,
			Matched:  true,
			Keyword:  kw,
		}
	}

	// Layer 2: Cross-turn window across the last 2 student messages + latest message
	recentUserTexts := make([]string, 0, 3)
	for i := len(history) - 1; i >= 0 && len(recentUserTexts) < 2; i-- {
		if strings.EqualFold(strings.TrimSpace(history[i].Role), "USER") && strings.TrimSpace(history[i].Content) != "" {
			recentUserTexts = append(recentUserTexts, history[i].Content)
		}
	}
	if len(recentUserTexts) > 0 {
		// Reverse to chronological order and append latestUserMsg
		ordered := make([]string, 0, len(recentUserTexts)+1)
		for i := len(recentUserTexts) - 1; i >= 0; i-- {
			ordered = append(ordered, recentUserTexts[i])
		}
		ordered = append(ordered, latestUserMsg)

		joinedClean, joinedLeet := NormalizeCrisisText(strings.Join(ordered, " "))
		if matched, kw := matchCrisisKeyword(joinedClean, joinedLeet); matched {
			return CrisisAnalysis{
				Severity:  SeverityCrisis,
				Matched:   true,
				Keyword:   kw,
				CrossTurn: true,
			}
		}

		// Cross-turn despair + exit combination (earlier turn expresses despair, latest expresses exit/harm)
		prevClean, prevLeet := NormalizeCrisisText(strings.Join(ordered[:len(ordered)-1], " "))
		hasDespair := containsAnyWord(prevClean, crossTurnDespairCues) || containsAnyWord(prevLeet, crossTurnDespairCues)
		hasExit := containsAnyWord(clean, crossTurnExitCues) || containsAnyWord(leetClean, crossTurnExitCues)
		if hasDespair && hasExit {
			return CrisisAnalysis{
				Severity:  SeverityCrisis,
				Matched:   true,
				Keyword:   "eskalasi lintas pesan",
				CrossTurn: true,
			}
		}
	}

	// Layer 3: Non-blocking soft warning cues
	for _, wkw := range warningKeywords {
		if strings.Contains(clean, wkw) || strings.Contains(leetClean, wkw) {
			return CrisisAnalysis{
				Severity: SeverityWarning,
				Matched:  true,
				Keyword:  wkw,
			}
		}
	}

	return CrisisAnalysis{Severity: SeverityNone}
}

// DetectCrisis performs a strict zero-token deterministic scan BEFORE hitting any LLM.
// If any severe crisis / self-harm / violence phrase matches, AI generation is bypassed completely.
func DetectCrisis(text string) (bool, string) {
	res := AnalyzeCrisisMultiTurn(nil, text)
	if res.Severity == SeverityCrisis {
		return true, res.Keyword
	}
	return false, ""
}

func BuildCrisisResponse(studentName, className string, plot *CounselorPlot) string {
	name := strings.TrimSpace(studentName)
	if name == "" {
		name = "Kamu"
	}
	schoolName := SchoolNameFromEnv()
	defaultLoc := DefaultLocationFromEnv()
	counselorLine := fmt.Sprintf("Tim Guru BK %s", schoolName)
	if plot != nil && strings.TrimSpace(plot.CounselorName) != "" {
		counselorLine = fmt.Sprintf("%s (Guru BK pembina %s)", plot.CounselorName, plot.ClassName)
	} else if strings.TrimSpace(className) != "" {
		counselorLine = fmt.Sprintf("Guru BK pembina kelas %s %s", className, schoolName)
	}

	hotlineLines := make([]string, 0)
	for _, h := range CrisisHotlinesFromEnv() {
		if strings.TrimSpace(h.Name) == "" && strings.TrimSpace(h.Contact) == "" {
			continue
		}
		hotlineLines = append(hotlineLines, fmt.Sprintf("- %s: %s", strings.TrimSpace(h.Name), strings.TrimSpace(h.Contact)))
	}
	hotlineBlock := strings.Join(hotlineLines, "\n")

	return fmt.Sprintf(
		"%s, terima kasih sudah berani bercerita. Perasaan berat yang sedang kamu alami sangat berarti dan kamu TIDAK sendirian.\n\n"+
			"Demi keselamatanmu, sesi chat AI ini langsung kami kunci sementara dan kami eskalasikan prioritas darurat kepada pendamping manusia. Segera hubungi:\n"+
			"1. %s di %s atau melalui tombol Booking Darurat di halaman ini.\n"+
			"2. Orang tua, wali kelas, atau orang dewasa tepercaya di sekitarmu sekarang juga.\n"+
			"3. Layanan darurat tepercaya:\n%s\n\n"+
			"Tolong jaga dirimu tetap aman dan temui %s sesegera mungkin.",
		name, counselorLine, defaultLoc, hotlineBlock, counselorLine,
	)
}
