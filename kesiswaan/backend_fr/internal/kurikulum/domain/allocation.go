package domain

import (
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"sort"
	"strings"
	"time"
)

const (
	CalendarStatusDraft    = "DRAFT"
	CalendarStatusVerified = "VERIFIED"

	CalendarSourceVerified = "kalender_terverifikasi"
	CalendarSourceSSO      = "kalender_sso"
	CalendarSourceEmpty    = "belum_diatur"
)

var (
	ErrCalendarReviewForbidden = errors.New("akses ditolak: hanya Admin atau Waka Kurikulum yang dapat memeriksa dan mengesahkan kalender pendidikan")
	ErrInvalidCalendarRange    = errors.New("rentang tanggal kalender pendidikan tidak valid")
)

var indonesianMonthNames = [...]string{
	"",
	"Januari", "Februari", "Maret", "April", "Mei", "Juni",
	"Juli", "Agustus", "September", "Oktober", "November", "Desember",
}

// IndonesianMonthName mengembalikan nama bulan berbahasa Indonesia untuk angka 1..12.
func IndonesianMonthName(month int) string {
	if month >= 1 && month <= 12 {
		return indonesianMonthNames[month]
	}
	return fmt.Sprintf("Bulan %d", month)
}

// CalendarEventInput adalah satu kegiatan/libur pada kalender pendidikan.
// Jika IsNonEffective bernilai nil, sistem menilai dari Category.
type CalendarEventInput struct {
	Title          string `json:"title"`
	Category       string `json:"category"`
	StartDate      string `json:"start_date"` // YYYY-MM-DD
	EndDate        string `json:"end_date"`   // YYYY-MM-DD (bila kosong mengikuti StartDate)
	IsNonEffective *bool  `json:"is_non_effective,omitempty"`
}

func isCategoryNonEffective(cat string) bool {
	up := strings.ToUpper(strings.TrimSpace(cat))
	switch up {
	case "LIBUR", "UJIAN", "MPLS", "RAPOR", "PTS", "KTS", "PAS", "SAS", "ASAS", "ANBK", "US", "NON_EFEKTIF", "TIDAK_EFEKTIF":
		return true
	default:
		return strings.Contains(up, "LIBUR") || strings.Contains(up, "UJIAN") || strings.Contains(up, "TIDAK_EFEKTIF") || strings.Contains(up, "NON_EFEKTIF")
	}
}

func (e CalendarEventInput) effectiveNonEffective() bool {
	if e.IsNonEffective != nil {
		return *e.IsNonEffective
	}
	return isCategoryNonEffective(e.Category)
}

// EffectiveWeeksInput adalah masukan murni untuk perhitungan minggu efektif semester.
type EffectiveWeeksInput struct {
	AcademicYear              string               `json:"academic_year"`
	Semester                  string               `json:"semester"`
	StartDate                 string               `json:"start_date"` // YYYY-MM-DD
	EndDate                   string               `json:"end_date"`   // YYYY-MM-DD
	SchoolDaysPerWeek         int                  `json:"school_days_per_week"`
	NonEffectiveThresholdDays int                  `json:"non_effective_threshold_days,omitempty"`
	Events                    []CalendarEventInput `json:"events"`
	WeekOverrides             map[string]bool      `json:"week_overrides,omitempty"`
	WeekOverrideReasons       map[string]string    `json:"week_override_reasons,omitempty"`
}

// CalendarWeekSlot mewakili satu pekan kalender yang beririsan dengan rentang semester.
type CalendarWeekSlot struct {
	WeekIndex        int      `json:"week_index"`
	Year             int      `json:"year"`
	Month            int      `json:"month"`
	MonthName        string   `json:"month_name"`
	WeekOfMonth      int      `json:"week_of_month"`
	StartDate        string   `json:"start_date"`
	EndDate          string   `json:"end_date"`
	SchoolDays       int      `json:"school_days"`
	NonEffectiveDays int      `json:"non_effective_days"`
	IsEffective      bool     `json:"is_effective"`
	Overridden       bool     `json:"overridden,omitempty"`
	PrimaryReason    string   `json:"primary_reason,omitempty"`
	Reasons          []string `json:"reasons,omitempty"`
}

// MonthlyWeekBreakdown merangkum jumlah pekan per bulan dalam semester.
type MonthlyWeekBreakdown struct {
	Year                int      `json:"year"`
	Month               int      `json:"month"`
	MonthName           string   `json:"month_name"`
	TotalWeeks          int      `json:"total_weeks"`
	NonEffectiveWeeks   int      `json:"non_effective_weeks"`
	EffectiveWeeks      int      `json:"effective_weeks"`
	NonEffectiveReasons []string `json:"non_effective_reasons,omitempty"`
}

// NonEffectiveActivitySummary mengelompokkan pekan tidak efektif berdasarkan kegiatan utama.
type NonEffectiveActivitySummary struct {
	Reason     string `json:"reason"`
	WeeksCount int    `json:"weeks_count"`
}

// EffectiveWeeksResult adalah hasil perhitungan deterministik minggu efektif dari kalender.
type EffectiveWeeksResult struct {
	AcademicYear           string                        `json:"academic_year"`
	Semester               string                        `json:"semester"`
	StartDate              string                        `json:"start_date"`
	EndDate                string                        `json:"end_date"`
	SchoolDaysPerWeek      int                           `json:"school_days_per_week"`
	TotalWeeks             int                           `json:"total_weeks"`
	NonEffectiveWeeks      int                           `json:"non_effective_weeks"`
	EffectiveWeeks         int                           `json:"effective_weeks"`
	Monthly                []MonthlyWeekBreakdown        `json:"monthly"`
	NonEffectiveActivities []NonEffectiveActivitySummary `json:"non_effective_activities"`
	Weeks                  []CalendarWeekSlot            `json:"weeks"`
}

func parseDateISO(raw string) (time.Time, error) {
	s := strings.TrimSpace(raw)
	if len(s) > 10 {
		s = s[:10]
	}
	return time.Parse("2006-01-02", s)
}

func mondayOfWeek(t time.Time) time.Time {
	offset := int(t.Weekday()) - int(time.Monday)
	if offset < 0 {
		offset += 7
	}
	return t.AddDate(0, 0, -offset)
}

// CalculateEffectiveWeeks menghitung jumlah minggu kalender, minggu tidak efektif (tanpa hitung ganda),
// dan minggu efektif berdasarkan rentang tanggal semester serta daftar kegiatan/libur.
func CalculateEffectiveWeeks(in EffectiveWeeksInput) (*EffectiveWeeksResult, error) {
	start, err := parseDateISO(in.StartDate)
	if err != nil {
		return nil, fmt.Errorf("%w: tanggal mulai '%s' harus berformat YYYY-MM-DD", ErrInvalidCalendarRange, in.StartDate)
	}
	end, err := parseDateISO(in.EndDate)
	if err != nil {
		return nil, fmt.Errorf("%w: tanggal selesai '%s' harus berformat YYYY-MM-DD", ErrInvalidCalendarRange, in.EndDate)
	}
	if end.Before(start) {
		return nil, fmt.Errorf("%w: tanggal selesai tidak boleh sebelum tanggal mulai", ErrInvalidCalendarRange)
	}

	schoolDaysPerWeek := in.SchoolDaysPerWeek
	if schoolDaysPerWeek <= 0 {
		schoolDaysPerWeek = 5
	}
	if schoolDaysPerWeek > 6 {
		schoolDaysPerWeek = 6
	}

	// Petakan tiap tanggal tidak efektif -> alasan utama (tanpa hitung ganda bila ada event tumpang tindih).
	nonEffByDate := make(map[string]string)
	reasonsByDate := make(map[string][]string)
	seenReasonDate := make(map[string]bool)

	for _, ev := range in.Events {
		if !ev.effectiveNonEffective() {
			continue
		}
		evStart, sErr := parseDateISO(ev.StartDate)
		if sErr != nil {
			continue
		}
		evEndStr := strings.TrimSpace(ev.EndDate)
		if evEndStr == "" {
			evEndStr = ev.StartDate
		}
		evEnd, eErr := parseDateISO(evEndStr)
		if eErr != nil || evEnd.Before(evStart) {
			evEnd = evStart
		}
		// Pangkas ke rentang semester agar iterasi selalu terbatas.
		if evEnd.Before(start) || evStart.After(end) {
			continue
		}
		if evStart.Before(start) {
			evStart = start
		}
		if evEnd.After(end) {
			evEnd = end
		}
		label := strings.TrimSpace(ev.Title)
		if label == "" {
			label = strings.TrimSpace(ev.Category)
		}
		if label == "" {
			label = "Kegiatan tidak efektif"
		}
		for d := evStart; !d.After(evEnd); d = d.AddDate(0, 0, 1) {
			key := d.Format("2006-01-02")
			if _, exists := nonEffByDate[key]; !exists {
				nonEffByDate[key] = label
			}
			rk := key + "|" + label
			if !seenReasonDate[rk] {
				seenReasonDate[rk] = true
				reasonsByDate[key] = append(reasonsByDate[key], label)
			}
		}
	}

	res := &EffectiveWeeksResult{
		AcademicYear:           strings.TrimSpace(in.AcademicYear),
		Semester:               strings.ToUpper(strings.TrimSpace(in.Semester)),
		StartDate:              start.Format("2006-01-02"),
		EndDate:                end.Format("2006-01-02"),
		SchoolDaysPerWeek:      schoolDaysPerWeek,
		Monthly:                []MonthlyWeekBreakdown{},
		NonEffectiveActivities: []NonEffectiveActivitySummary{},
		Weeks:                  []CalendarWeekSlot{},
	}

	type monthKey struct {
		Year  int
		Month int
	}
	monthOrder := make([]monthKey, 0)
	monthMap := make(map[monthKey]*MonthlyWeekBreakdown)
	weekOfMonthCounter := make(map[monthKey]int)
	activityCounts := make(map[string]int)
	activityOrder := make([]string, 0)

	weekStart := mondayOfWeek(start)
	weekIdx := 0

	for !weekStart.After(end) {
		weekEnd := weekStart.AddDate(0, 0, 6)
		slotStart := weekStart
		if slotStart.Before(start) {
			slotStart = start
		}
		slotEnd := weekEnd
		if slotEnd.After(end) {
			slotEnd = end
		}

		schoolDays := 0
		nonEffDays := 0
		monthDayCounts := make(map[monthKey]int)
		var firstSchoolDay time.Time
		reasonCounts := make(map[string]int)
		reasonSet := make(map[string]bool)
		reasons := make([]string, 0)

		for d := weekStart; !d.After(weekEnd); d = d.AddDate(0, 0, 1) {
			if d.Before(start) || d.After(end) {
				continue
			}
			wd := d.Weekday()
			if wd == time.Sunday || (schoolDaysPerWeek == 5 && wd == time.Saturday) {
				continue
			}
			if schoolDays == 0 {
				firstSchoolDay = d
			}
			schoolDays++
			mk := monthKey{Year: d.Year(), Month: int(d.Month())}
			monthDayCounts[mk]++

			key := d.Format("2006-01-02")
			if primary, isNonEff := nonEffByDate[key]; isNonEff {
				nonEffDays++
				reasonCounts[primary]++
				for _, rLabel := range reasonsByDate[key] {
					if !reasonSet[rLabel] {
						reasonSet[rLabel] = true
						reasons = append(reasons, rLabel)
					}
				}
			}
		}

		if schoolDays == 0 {
			weekStart = weekStart.AddDate(0, 0, 7)
			continue
		}

		// Bulan pemilik pekan = bulan dengan hari sekolah terbanyak (tie-breaker: hari sekolah pertama).
		ownerMonth := monthKey{Year: firstSchoolDay.Year(), Month: int(firstSchoolDay.Month())}
		bestCount := monthDayCounts[ownerMonth]
		for mk, cnt := range monthDayCounts {
			if cnt > bestCount || (cnt == bestCount && (mk.Year < ownerMonth.Year || (mk.Year == ownerMonth.Year && mk.Month < ownerMonth.Month))) {
				ownerMonth = mk
				bestCount = cnt
			}
		}

		threshold := in.NonEffectiveThresholdDays
		if threshold <= 0 {
			if schoolDays >= schoolDaysPerWeek && schoolDaysPerWeek >= 5 {
				threshold = 3
			} else {
				threshold = int(math.Ceil(float64(schoolDays) / 2.0))
				if threshold < 1 {
					threshold = 1
				}
			}
		}

	isEffective := nonEffDays < threshold && nonEffDays < schoolDays
	slotStartKey := slotStart.Format("2006-01-02")
	weekStartKey := weekStart.Format("2006-01-02")
	overridden := false
	overrideReason := ""
	if in.WeekOverrides != nil {
		if ov, ok := in.WeekOverrides[slotStartKey]; ok {
			isEffective = ov
			overridden = true
			if in.WeekOverrideReasons != nil {
				overrideReason = strings.TrimSpace(in.WeekOverrideReasons[slotStartKey])
			}
		} else if ov, ok := in.WeekOverrides[weekStartKey]; ok {
			isEffective = ov
			overridden = true
			if in.WeekOverrideReasons != nil {
				overrideReason = strings.TrimSpace(in.WeekOverrideReasons[weekStartKey])
			}
		}
	}
	primaryReason := ""
	if !isEffective {
		if overrideReason != "" {
			primaryReason = overrideReason
		} else {
			bestRC := -1
			for r, cnt := range reasonCounts {
				if cnt > bestRC || (cnt == bestRC && r < primaryReason) {
					primaryReason = r
					bestRC = cnt
				}
			}
			if primaryReason == "" {
				if overridden {
					primaryReason = "Diatur tidak efektif oleh admin"
				} else {
					primaryReason = "Kegiatan tidak efektif"
				}
			}
		}
		if _, ok := activityCounts[primaryReason]; !ok {
			activityOrder = append(activityOrder, primaryReason)
		}
		activityCounts[primaryReason]++
	}

	weekIdx++
	weekOfMonthCounter[ownerMonth]++

	if _, exists := monthMap[ownerMonth]; !exists {
		mb := &MonthlyWeekBreakdown{
			Year:      ownerMonth.Year,
			Month:     ownerMonth.Month,
			MonthName: IndonesianMonthName(ownerMonth.Month),
		}
		monthMap[ownerMonth] = mb
		monthOrder = append(monthOrder, ownerMonth)
	}
	mb := monthMap[ownerMonth]
	mb.TotalWeeks++
	res.TotalWeeks++
	if isEffective {
		mb.EffectiveWeeks++
		res.EffectiveWeeks++
	} else {
		mb.NonEffectiveWeeks++
		res.NonEffectiveWeeks++
		if primaryReason != "" {
			dup := false
			for _, er := range mb.NonEffectiveReasons {
				if strings.EqualFold(er, primaryReason) {
					dup = true
					break
				}
			}
			if !dup {
				mb.NonEffectiveReasons = append(mb.NonEffectiveReasons, primaryReason)
			}
		}
	}

	sort.Strings(reasons)
	res.Weeks = append(res.Weeks, CalendarWeekSlot{
		WeekIndex:        weekIdx,
		Year:             ownerMonth.Year,
		Month:            ownerMonth.Month,
		MonthName:        IndonesianMonthName(ownerMonth.Month),
		WeekOfMonth:      weekOfMonthCounter[ownerMonth],
		StartDate:        slotStartKey,
		EndDate:          slotEnd.Format("2006-01-02"),
		SchoolDays:       schoolDays,
		NonEffectiveDays: nonEffDays,
		IsEffective:      isEffective,
		Overridden:       overridden,
		PrimaryReason:    primaryReason,
		Reasons:          reasons,
	})

		weekStart = weekStart.AddDate(0, 0, 7)
	}

	sort.Slice(monthOrder, func(i, j int) bool {
		if monthOrder[i].Year != monthOrder[j].Year {
			return monthOrder[i].Year < monthOrder[j].Year
		}
		return monthOrder[i].Month < monthOrder[j].Month
	})
	for _, mk := range monthOrder {
		res.Monthly = append(res.Monthly, *monthMap[mk])
	}
	for _, r := range activityOrder {
		res.NonEffectiveActivities = append(res.NonEffectiveActivities, NonEffectiveActivitySummary{
			Reason:     r,
			WeeksCount: activityCounts[r],
		})
	}

	return res, nil
}

// MaterialAllocationInput adalah input JP untuk satu materi/bab.
// SummativeJP selalu berada DI DALAM TotalJP (bukan tambahan di luar TotalJP).
type MaterialAllocationInput struct {
	ID          string `json:"id,omitempty"`
	Code        string `json:"code,omitempty"`
	TP          string `json:"tp,omitempty"`
	Title       string `json:"title"`
	TotalJP     int    `json:"total_jp"`
	SummativeJP int    `json:"summative_jp"`
}

// MaterialAllocationBreakdown adalah hasil rincian satu materi setelah pemisahan pembelajaran & sumatif.
type MaterialAllocationBreakdown struct {
	ID          string `json:"id,omitempty"`
	Code        string `json:"code,omitempty"`
	TP          string `json:"tp,omitempty"`
	Title       string `json:"title"`
	TotalJP     int    `json:"total_jp"`
	LearningJP  int    `json:"learning_jp"`
	SummativeJP int    `json:"summative_jp"`
}

// JPAllocationInput adalah masukan perhitungan alokasi JP satu semester.
type JPAllocationInput struct {
	EffectiveWeeks int                       `json:"effective_weeks"`
	JPPerWeek      int                       `json:"jp_per_week"`
	MinutesPerJP   int                       `json:"minutes_per_jp,omitempty"`
	Materials      []MaterialAllocationInput `json:"materials"`
	ReserveJP      int                       `json:"reserve_jp"`
}

// JPAllocationResult adalah hasil perhitungan & validasi ketat alokasi JP semester.
type JPAllocationResult struct {
	EffectiveWeeks       int                           `json:"effective_weeks"`
	JPPerWeek            int                           `json:"jp_per_week"`
	MinutesPerJP         int                           `json:"minutes_per_jp"`
	TotalEffectiveJP     int                           `json:"total_effective_jp"`
	TotalMaterialJP      int                           `json:"total_material_jp"`
	TotalLearningJP      int                           `json:"total_learning_jp"`
	TotalSummativeJP     int                           `json:"total_summative_jp"`
	ReserveJP            int                           `json:"reserve_jp"`
	TotalAllocatedJP     int                           `json:"total_allocated_jp"`
	DeltaJP              int                           `json:"delta_jp"` // TotalAllocatedJP - TotalEffectiveJP
	IsBalanced           bool                          `json:"is_balanced"`
	CanGenerateDocuments bool                          `json:"can_generate_documents"`
	Materials            []MaterialAllocationBreakdown `json:"materials"`
	Errors               []string                      `json:"errors,omitempty"`
}

// CalculateJPAllocation menghitung total JP efektif, memisahkan JP pembelajaran dan JP sumatif
// di dalam tiap materi, lalu memverifikasi kecocokan total terhadap JP efektif semester.
func CalculateJPAllocation(in JPAllocationInput) JPAllocationResult {
	minutesPerJP := in.MinutesPerJP
	if minutesPerJP <= 0 {
		minutesPerJP = 40
	}
	res := JPAllocationResult{
		EffectiveWeeks: in.EffectiveWeeks,
		JPPerWeek:      in.JPPerWeek,
		MinutesPerJP:   minutesPerJP,
		ReserveJP:      in.ReserveJP,
		Materials:      make([]MaterialAllocationBreakdown, 0, len(in.Materials)),
		Errors:         []string{},
	}

	if in.EffectiveWeeks <= 0 {
		res.Errors = append(res.Errors, "jumlah minggu efektif harus lebih dari 0 (periksa kalender pendidikan)")
	}
	if in.JPPerWeek <= 0 {
		res.Errors = append(res.Errors, "JP per minggu harus lebih dari 0 (periksa Daftar Mata Pelajaran)")
	}
	if in.EffectiveWeeks > 0 && in.JPPerWeek > 0 {
		res.TotalEffectiveJP = in.EffectiveWeeks * in.JPPerWeek
	}

	if in.ReserveJP < 0 {
		res.Errors = append(res.Errors, "JP cadangan tidak boleh bernilai negatif")
	}

	if len(in.Materials) == 0 {
		res.Errors = append(res.Errors, "minimal satu materi pembelajaran harus diisi sebelum menghitung alokasi JP")
	}

	for i, m := range in.Materials {
		label := strings.TrimSpace(m.Title)
		if label == "" {
			label = fmt.Sprintf("Materi %d", i+1)
		}
		if m.TotalJP <= 0 {
			res.Errors = append(res.Errors, fmt.Sprintf("%s: alokasi JP materi harus lebih dari 0", label))
		}
		if m.SummativeJP < 0 {
			res.Errors = append(res.Errors, fmt.Sprintf("%s: JP sumatif tidak boleh negatif", label))
		}
		if m.TotalJP > 0 && m.SummativeJP > m.TotalJP {
			res.Errors = append(res.Errors, fmt.Sprintf("%s: JP sumatif (%d JP) melebihi alokasi JP materi (%d JP); sumatif harus berada di dalam alokasi materi", label, m.SummativeJP, m.TotalJP))
		}

		learningJP := m.TotalJP - m.SummativeJP
		if learningJP < 0 {
			learningJP = 0
		}
		res.Materials = append(res.Materials, MaterialAllocationBreakdown{
			ID:          strings.TrimSpace(m.ID),
			Code:        strings.TrimSpace(m.Code),
			TP:          strings.TrimSpace(m.TP),
			Title:       label,
			TotalJP:     m.TotalJP,
			LearningJP:  learningJP,
			SummativeJP: m.SummativeJP,
		})
		res.TotalMaterialJP += m.TotalJP
		res.TotalLearningJP += learningJP
		res.TotalSummativeJP += m.SummativeJP
	}

	res.TotalAllocatedJP = res.TotalMaterialJP + in.ReserveJP
	res.DeltaJP = res.TotalAllocatedJP - res.TotalEffectiveJP

	if res.TotalEffectiveJP > 0 && res.DeltaJP != 0 {
		if res.DeltaJP < 0 {
			res.Errors = append(res.Errors, fmt.Sprintf("total JP teralokasi (%d JP) kurang %d JP dari JP efektif semester (%d JP)", res.TotalAllocatedJP, -res.DeltaJP, res.TotalEffectiveJP))
		} else {
			res.Errors = append(res.Errors, fmt.Sprintf("total JP teralokasi (%d JP) melebihi JP efektif semester (%d JP) sebesar %d JP", res.TotalAllocatedJP, res.TotalEffectiveJP, res.DeltaJP))
		}
	}

	res.IsBalanced = len(res.Errors) == 0 && res.TotalEffectiveJP > 0 && res.DeltaJP == 0
	res.CanGenerateDocuments = res.IsBalanced
	return res
}

// PromesRow adalah satu baris pada Program Semester (pembelajaran, sumatif, atau cadangan).
type PromesRow struct {
	RowNumber   int         `json:"row_number"`
	Kind        string      `json:"kind"` // "pembelajaran" | "sumatif" | "cadangan"
	MaterialID  string      `json:"material_id,omitempty"`
	Code        string      `json:"code,omitempty"`
	TP          string      `json:"tp,omitempty"`
	Title       string      `json:"title"`
	AllocatedJP int         `json:"allocated_jp"`
	ScheduledJP int         `json:"scheduled_jp"`
	WeeklyJP    map[int]int `json:"weekly_jp"` // key: CalendarWeekSlot.WeekIndex
}

// PromesDistributionResult adalah distribusi JP ke tiap pekan efektif untuk Program Semester.
type PromesDistributionResult struct {
	JPPerWeek        int         `json:"jp_per_week"`
	EffectiveWeeks   int         `json:"effective_weeks"`
	TotalScheduledJP int         `json:"total_scheduled_jp"`
	Rows             []PromesRow `json:"rows"`
	WeekTotals       map[int]int `json:"week_totals"`
}

// DistributePromesWeekly mendistribusikan JP pembelajaran, sumatif (di dalam materi), dan cadangan
// ke seluruh pekan efektif tanpa melebihi kapasitas JPPerWeek per pekan.
func DistributePromesWeekly(weeks EffectiveWeeksResult, alloc JPAllocationResult) (*PromesDistributionResult, error) {
	if !alloc.CanGenerateDocuments {
		return nil, errors.New("distribusi Program Semester ditolak: alokasi JP belum seimbang atau belum lengkap")
	}

	effectiveSlots := make([]CalendarWeekSlot, 0, weeks.EffectiveWeeks)
	for _, w := range weeks.Weeks {
		if w.IsEffective {
			effectiveSlots = append(effectiveSlots, w)
		}
	}
	if len(effectiveSlots) != alloc.EffectiveWeeks {
		return nil, fmt.Errorf("jumlah pekan efektif kalender (%d) tidak sesuai dengan alokasi (%d)", len(effectiveSlots), alloc.EffectiveWeeks)
	}

	rows := make([]PromesRow, 0, len(alloc.Materials)*2+1)
	rowNo := 0
	for _, m := range alloc.Materials {
		if m.LearningJP > 0 {
			rowNo++
			rows = append(rows, PromesRow{
				RowNumber:   rowNo,
				Kind:        "pembelajaran",
				MaterialID:  m.ID,
				Code:        m.Code,
				TP:          m.TP,
				Title:       m.Title,
				AllocatedJP: m.LearningJP,
				WeeklyJP:    make(map[int]int),
			})
		}
		if m.SummativeJP > 0 {
			rowNo++
			rows = append(rows, PromesRow{
				RowNumber:   rowNo,
				Kind:        "sumatif",
				MaterialID:  m.ID,
				Code:        m.Code,
				TP:          m.TP,
				Title:       "Asesmen Sumatif: " + m.Title,
				AllocatedJP: m.SummativeJP,
				WeeklyJP:    make(map[int]int),
			})
		}
	}
	if alloc.ReserveJP > 0 {
		rowNo++
		rows = append(rows, PromesRow{
			RowNumber:   rowNo,
			Kind:        "cadangan",
			Title:       "Cadangan / Pengayaan / Remedial",
			AllocatedJP: alloc.ReserveJP,
			WeeklyJP:    make(map[int]int),
		})
	}

	weekTotals := make(map[int]int, len(effectiveSlots))
	slotIdx := 0
	slotRemaining := alloc.JPPerWeek
	totalScheduled := 0

	for i := range rows {
		need := rows[i].AllocatedJP
		for need > 0 && slotIdx < len(effectiveSlots) {
			if slotRemaining <= 0 {
				slotIdx++
				slotRemaining = alloc.JPPerWeek
				continue
			}
			take := need
			if take > slotRemaining {
				take = slotRemaining
			}
			wk := effectiveSlots[slotIdx].WeekIndex
			rows[i].WeeklyJP[wk] += take
			rows[i].ScheduledJP += take
			weekTotals[wk] += take
			totalScheduled += take
			slotRemaining -= take
			need -= take
		}
	}

	return &PromesDistributionResult{
		JPPerWeek:        alloc.JPPerWeek,
		EffectiveWeeks:   alloc.EffectiveWeeks,
		TotalScheduledJP: totalScheduled,
		Rows:             rows,
		WeekTotals:       weekTotals,
	}, nil
}

// MeetingAllocationInput adalah alokasi waktu satu pertemuan di dalam Modul Ajar.
type MeetingAllocationInput struct {
	Number          int `json:"number"`
	JP              int `json:"jp"`
	DurationMinutes int `json:"duration_minutes,omitempty"`
	IntroMinutes    int `json:"intro_minutes,omitempty"`
	CoreMinutes     int `json:"core_minutes,omitempty"`
	ClosingMinutes  int `json:"closing_minutes,omitempty"`
}

// ModulAjarAllocationInput adalah masukan validasi JP & menit Modul Ajar terhadap satu baris ATP.
type ModulAjarAllocationInput struct {
	ATPMaxJP                 int                      `json:"atp_max_jp"`
	ATPReservedSummativeJP   int                      `json:"atp_reserved_summative_jp,omitempty"`
	ExistingSiblingModulesJP int                      `json:"existing_sibling_modules_jp,omitempty"`
	ModuleJP                 int                      `json:"module_jp"`
	MinutesPerJP             int                      `json:"minutes_per_jp,omitempty"`
	Meetings                 []MeetingAllocationInput `json:"meetings"`
}

// ModulAjarValidationResult adalah hasil pemeriksaan konsistensi JP & menit Modul Ajar.
type ModulAjarValidationResult struct {
	Valid             bool     `json:"valid"`
	MinutesPerJP      int      `json:"minutes_per_jp"`
	ModuleJP          int      `json:"module_jp"`
	SumMeetingsJP     int      `json:"sum_meetings_jp"`
	TotalModulesForTP int      `json:"total_modules_for_tp"`
	Errors            []string `json:"errors,omitempty"`
	Warnings          []string `json:"warnings,omitempty"`
}

// ValidateModulAjarAllocation memeriksa kecocokan JP pertemuan == JP modul, menit per pertemuan,
// dan batas total JP seluruh modul pada satu materi ATP.
func ValidateModulAjarAllocation(in ModulAjarAllocationInput) ModulAjarValidationResult {
	minutesPerJP := in.MinutesPerJP
	if minutesPerJP <= 0 {
		minutesPerJP = 40
	}
	res := ModulAjarValidationResult{
		MinutesPerJP:      minutesPerJP,
		ModuleJP:          in.ModuleJP,
		TotalModulesForTP: in.ExistingSiblingModulesJP + in.ModuleJP,
		Errors:            []string{},
		Warnings:          []string{},
	}

	if in.ModuleJP <= 0 {
		res.Errors = append(res.Errors, "JP modul ajar harus lebih dari 0")
	}
	if len(in.Meetings) == 0 {
		res.Errors = append(res.Errors, "modul ajar harus memiliki minimal satu pertemuan")
	}

	for i, mtg := range in.Meetings {
		no := mtg.Number
		if no <= 0 {
			no = i + 1
		}
		if mtg.JP <= 0 {
			res.Errors = append(res.Errors, fmt.Sprintf("pertemuan %d: JP harus lebih dari 0", no))
			continue
		}
		res.SumMeetingsJP += mtg.JP
		expectedMin := mtg.JP * minutesPerJP
		if mtg.DurationMinutes > 0 && mtg.DurationMinutes != expectedMin {
			res.Errors = append(res.Errors, fmt.Sprintf("pertemuan %d: durasi %d menit tidak cocok dengan %d JP x %d menit (%d menit)", no, mtg.DurationMinutes, mtg.JP, minutesPerJP, expectedMin))
		}
		if mtg.IntroMinutes < 0 || mtg.CoreMinutes < 0 || mtg.ClosingMinutes < 0 {
			res.Errors = append(res.Errors, fmt.Sprintf("pertemuan %d: rincian menit pendahuluan/inti/penutup tidak boleh negatif", no))
			continue
		}
		if sumPart := mtg.IntroMinutes + mtg.CoreMinutes + mtg.ClosingMinutes; sumPart > 0 && sumPart != expectedMin {
			res.Errors = append(res.Errors, fmt.Sprintf("pertemuan %d: total menit pendahuluan+inti+penutup (%d menit) tidak sama dengan %d menit (%d JP x %d menit)", no, sumPart, expectedMin, mtg.JP, minutesPerJP))
		}
	}

	if in.ModuleJP > 0 && len(in.Meetings) > 0 && res.SumMeetingsJP != in.ModuleJP {
		res.Errors = append(res.Errors, fmt.Sprintf("jumlah JP semua pertemuan (%d JP) tidak sama dengan JP modul ajar (%d JP)", res.SumMeetingsJP, in.ModuleJP))
	}

	if in.ATPMaxJP > 0 && res.TotalModulesForTP > in.ATPMaxJP {
		res.Errors = append(res.Errors, fmt.Sprintf("total JP semua modul pada materi ini (%d JP) melebihi alokasi JP di ATP (%d JP)", res.TotalModulesForTP, in.ATPMaxJP))
	} else if in.ATPMaxJP > 0 && in.ATPReservedSummativeJP > 0 {
		learningCap := in.ATPMaxJP - in.ATPReservedSummativeJP
		if res.TotalModulesForTP > learningCap {
			res.Warnings = append(res.Warnings, fmt.Sprintf("total JP modul (%d JP) menggunakan sebagian porsi JP sumatif materi (%d JP pembelajaran + %d JP sumatif)", res.TotalModulesForTP, learningCap, in.ATPReservedSummativeJP))
		}
	}

	res.Valid = len(res.Errors) == 0
	return res
}

// AcademicCalendarConfig menyimpan kalender pendidikan hasil tinjauan/verifikasi admin per semester.
type AcademicCalendarConfig struct {
	ID                string          `json:"id" gorm:"column:id;primaryKey"`
	AcademicYear      string          `json:"academic_year" gorm:"column:academic_year"`
	Semester          string          `json:"semester" gorm:"column:semester"`
	StartDate         string          `json:"start_date" gorm:"column:start_date"`
	EndDate           string          `json:"end_date" gorm:"column:end_date"`
	SchoolDaysPerWeek int             `json:"school_days_per_week" gorm:"column:school_days_per_week;default:5"`
	SourceFilename    string          `json:"source_filename,omitempty" gorm:"column:source_filename"`
	SourceFileBytes   []byte          `json:"-" gorm:"column:source_file_bytes"`
	EventsJSON              json.RawMessage `json:"events_json" gorm:"column:events_json;type:jsonb;default:'[]'"`
	SummaryJSON             json.RawMessage `json:"summary_json" gorm:"column:summary_json;type:jsonb;default:'{}'"`
	WeekOverridesJSON       json.RawMessage `json:"week_overrides_json" gorm:"column:week_overrides_json;type:jsonb;default:'{}'"`
	WeekOverrideReasonsJSON json.RawMessage `json:"week_override_reasons_json" gorm:"column:week_override_reasons_json;type:jsonb;default:'{}'"`
	Status                  string          `json:"status" gorm:"column:status;default:'DRAFT'"`
	VerifiedByID      string          `json:"verified_by_id,omitempty" gorm:"column:verified_by_id"`
	VerifiedByName    string          `json:"verified_by_name,omitempty" gorm:"column:verified_by_name"`
	VerifiedAt        *time.Time      `json:"verified_at,omitempty" gorm:"column:verified_at"`
	CreatedByID       string          `json:"created_by_id,omitempty" gorm:"column:created_by_id"`
	CreatedAt         time.Time       `json:"created_at" gorm:"column:created_at"`
	UpdatedAt         time.Time       `json:"updated_at" gorm:"column:updated_at"`
}

func (AcademicCalendarConfig) TableName() string { return "kurikulum.academic_calendars" }

type SaveAcademicCalendarRequest struct {
	AcademicYear              string               `json:"academic_year"`
	Semester                  string               `json:"semester"`
	StartDate                 string               `json:"start_date"`
	EndDate                   string               `json:"end_date"`
	SchoolDaysPerWeek         int                  `json:"school_days_per_week"`
	NonEffectiveThresholdDays int                  `json:"non_effective_threshold_days,omitempty"`
	SourceFilename            string               `json:"source_filename,omitempty"`
	Status                    string               `json:"status"` // "DRAFT" | "VERIFIED"
	Events                    []CalendarEventInput `json:"events"`
	WeekOverrides             map[string]bool      `json:"week_overrides,omitempty"`
	WeekOverrideReasons       map[string]string    `json:"week_override_reasons,omitempty"`
}

type EffectiveWeeksResponse struct {
	CalendarVerified    bool                 `json:"calendar_verified"`
	Status              string               `json:"status"`
	Source              string               `json:"source"`
	Notice              string               `json:"notice,omitempty"`
	VerifiedByName      string               `json:"verified_by_name,omitempty"`
	VerifiedAt          *time.Time           `json:"verified_at,omitempty"`
	WeekOverrides       map[string]bool      `json:"week_overrides,omitempty"`
	WeekOverrideReasons map[string]string    `json:"week_override_reasons,omitempty"`
	Result              EffectiveWeeksResult `json:"result"`
}

type CalculateAllocationRequest struct {
	AcademicYear     string                    `json:"academic_year"`
	Semester         string                    `json:"semester"`
	SubjectCode      string                    `json:"subject_code,omitempty"`
	GradeLevel       string                    `json:"grade_level,omitempty"`
	JPPerWeek        int                       `json:"jp_per_week,omitempty"`
	MinutesPerJP     int                       `json:"minutes_per_jp,omitempty"`
	Materials        []MaterialAllocationInput `json:"materials"`
	ReserveJP        int                       `json:"reserve_jp"`
	CalendarOverride *EffectiveWeeksInput      `json:"calendar_override,omitempty"`
}

type CalculateAllocationResponse struct {
	EffectiveWeeks EffectiveWeeksResponse    `json:"effective_weeks"`
	Allocation     JPAllocationResult        `json:"allocation"`
	Promes         *PromesDistributionResult `json:"promes,omitempty"`
}
