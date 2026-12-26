package domain

import (
	"testing"
)

func boolPtr(v bool) *bool { return &v }

func TestCalculateEffectiveWeeks_OverlapDedupAndNonEffectiveCategories(t *testing.T) {
	in := EffectiveWeeksInput{
		AcademicYear:      "2026/2027",
		Semester:          "GANJIL",
		StartDate:         "2026-07-13", // Senin
		EndDate:           "2026-08-07", // Jumat (4 pekan penuh)
		SchoolDaysPerWeek: 5,
		Events: []CalendarEventInput{
			// Pekan 1 (13–17 Jul): 2 event tumpang tindih -> harus tetap dihitung 1 pekan tidak efektif
			{Title: "MPLS", Category: "MPLS", StartDate: "2026-07-13", EndDate: "2026-07-17"},
			{Title: "Libur Tambahan", Category: "LIBUR", StartDate: "2026-07-15", EndDate: "2026-07-17"},
			// Pekan 2 (20–24 Jul): kegiatan biasa -> tidak mengurangi minggu efektif
			{Title: "Literasi Pagi", Category: "KEGIATAN", StartDate: "2026-07-20", EndDate: "2026-07-24"},
			// Pekan 3 (27–31 Jul): kegiatan biasa tetapi admin tandai IsNonEffective=true
			{Title: "Rapat Kerja Sekolah", Category: "KEGIATAN", StartDate: "2026-07-27", EndDate: "2026-07-29", IsNonEffective: boolPtr(true)},
		},
	}

	res, err := CalculateEffectiveWeeks(in)
	if err != nil {
		t.Fatalf("CalculateEffectiveWeeks error: %v", err)
	}
	if res.TotalWeeks != 4 || res.NonEffectiveWeeks != 2 || res.EffectiveWeeks != 2 {
		t.Fatalf("expected total=4 nonEff=2 eff=2, got total=%d nonEff=%d eff=%d", res.TotalWeeks, res.NonEffectiveWeeks, res.EffectiveWeeks)
	}

	sumMonthTotal, sumMonthNonEff, sumMonthEff := 0, 0, 0
	for _, m := range res.Monthly {
		sumMonthTotal += m.TotalWeeks
		sumMonthNonEff += m.NonEffectiveWeeks
		sumMonthEff += m.EffectiveWeeks
	}
	if sumMonthTotal != res.TotalWeeks || sumMonthNonEff != res.NonEffectiveWeeks || sumMonthEff != res.EffectiveWeeks {
		t.Fatalf("monthly sum mismatch: %+v vs total=%d/%d/%d", res.Monthly, res.TotalWeeks, res.NonEffectiveWeeks, res.EffectiveWeeks)
	}

	sumAct := 0
	for _, a := range res.NonEffectiveActivities {
		sumAct += a.WeeksCount
	}
	if sumAct != res.NonEffectiveWeeks {
		t.Fatalf("non-effective activities sum (%d) != NonEffectiveWeeks (%d): %+v", sumAct, res.NonEffectiveWeeks, res.NonEffectiveActivities)
	}
}

func TestCalculateJPAllocation_AndPromes_TestData20x5(t *testing.T) {
	// Angka 20 minggu x 5 JP = 100 JP HANYA sebagai data uji di *_test.go.
	const testWeeks = 20
	const testJPPerWeek = 5

	weeks := EffectiveWeeksResult{
		TotalWeeks:        25,
		NonEffectiveWeeks: 5,
		EffectiveWeeks:    testWeeks,
	}
	for i := 1; i <= 25; i++ {
		weeks.Weeks = append(weeks.Weeks, CalendarWeekSlot{
			WeekIndex:   i,
			IsEffective: i <= testWeeks,
		})
	}

	// Sumatif berada DI DALAM alokasi materi: 50 JP = 46 JP pembelajaran + 4 JP sumatif
	alloc := CalculateJPAllocation(JPAllocationInput{
		EffectiveWeeks: testWeeks,
		JPPerWeek:      testJPPerWeek,
		MinutesPerJP:   40,
		Materials: []MaterialAllocationInput{
			{ID: "m1", Code: "M1", Title: "Bab 1 Teks Diskusi", TotalJP: 50, SummativeJP: 4},
			{ID: "m2", Code: "M2", Title: "Bab 2 Teks Laporan", TotalJP: 50, SummativeJP: 4},
		},
		ReserveJP: 0,
	})
	if !alloc.CanGenerateDocuments || !alloc.IsBalanced {
		t.Fatalf("expected balanced allocation, got errors=%v", alloc.Errors)
	}
	if alloc.TotalEffectiveJP != 100 || alloc.TotalMaterialJP != 100 || alloc.TotalLearningJP != 92 || alloc.TotalSummativeJP != 8 || alloc.DeltaJP != 0 {
		t.Fatalf("unexpected totals: %+v", alloc)
	}

	promes, err := DistributePromesWeekly(weeks, alloc)
	if err != nil {
		t.Fatalf("DistributePromesWeekly error: %v", err)
	}
	if promes.TotalScheduledJP != 100 {
		t.Fatalf("expected 100 scheduled JP, got %d", promes.TotalScheduledJP)
	}
	for i := 1; i <= 20; i++ {
		if promes.WeekTotals[i] != testJPPerWeek {
			t.Fatalf("effective week %d expected %d JP, got %d", i, testJPPerWeek, promes.WeekTotals[i])
		}
	}
	for i := 21; i <= 25; i++ {
		if promes.WeekTotals[i] != 0 {
			t.Fatalf("non-effective week %d expected 0 JP, got %d", i, promes.WeekTotals[i])
		}
	}
}

func TestCalculateJPAllocation_DifferentSubjectsDifferentJP(t *testing.T) {
	// Mapel 1: Informatika 2 JP/minggu, 18 minggu efektif = 36 JP (termasuk 2 JP cadangan)
	inf := CalculateJPAllocation(JPAllocationInput{
		EffectiveWeeks: 18,
		JPPerWeek:      2,
		Materials: []MaterialAllocationInput{
			{Title: "Berpikir Komputasional", TotalJP: 18, SummativeJP: 2},
			{Title: "Literasi Digital", TotalJP: 16, SummativeJP: 2},
		},
		ReserveJP: 2,
	})
	if !inf.CanGenerateDocuments || inf.TotalEffectiveJP != 36 || inf.TotalLearningJP != 30 || inf.TotalSummativeJP != 4 {
		t.Fatalf("unexpected INF allocation: %+v", inf)
	}

	// Mapel 2: Matematika 4 JP/minggu, 19 minggu efektif = 76 JP
	mat := CalculateJPAllocation(JPAllocationInput{
		EffectiveWeeks: 19,
		JPPerWeek:      4,
		Materials: []MaterialAllocationInput{
			{Title: "Bilangan", TotalJP: 28, SummativeJP: 4},
			{Title: "Aljabar", TotalJP: 24, SummativeJP: 4},
			{Title: "Geometri", TotalJP: 24, SummativeJP: 4},
		},
		ReserveJP: 0,
	})
	if !mat.CanGenerateDocuments || mat.TotalEffectiveJP != 76 || mat.TotalLearningJP != 64 || mat.TotalSummativeJP != 12 {
		t.Fatalf("unexpected MAT allocation: %+v", mat)
	}
}

func TestCalculateJPAllocation_BlocksMismatchAndInvalidSummative(t *testing.T) {
	// Kurang JP
	under := CalculateJPAllocation(JPAllocationInput{
		EffectiveWeeks: 10,
		JPPerWeek:      4,
		Materials:      []MaterialAllocationInput{{Title: "Materi 1", TotalJP: 36, SummativeJP: 4}},
	})
	if under.CanGenerateDocuments || under.DeltaJP != -4 {
		t.Fatalf("expected under-allocated blocked with delta=-4, got %+v", under)
	}

	// Lebih JP (mis. sumatif keliru ditambahkan di luar alokasi materi)
	over := CalculateJPAllocation(JPAllocationInput{
		EffectiveWeeks: 10,
		JPPerWeek:      4,
		Materials:      []MaterialAllocationInput{{Title: "Materi 1", TotalJP: 44, SummativeJP: 4}},
	})
	if over.CanGenerateDocuments || over.DeltaJP != 4 {
		t.Fatalf("expected over-allocated blocked with delta=4, got %+v", over)
	}

	// Sumatif > TotalJP materi
	badSum := CalculateJPAllocation(JPAllocationInput{
		EffectiveWeeks: 10,
		JPPerWeek:      2,
		Materials:      []MaterialAllocationInput{{Title: "Materi 1", TotalJP: 20, SummativeJP: 24}},
	})
	if badSum.CanGenerateDocuments || len(badSum.Errors) == 0 {
		t.Fatalf("expected invalid summative blocked, got %+v", badSum)
	}

	// JPPerWeek <= 0 & ReserveJP < 0
	badInputs := CalculateJPAllocation(JPAllocationInput{
		EffectiveWeeks: 10,
		JPPerWeek:      0,
		ReserveJP:      -2,
		Materials:      []MaterialAllocationInput{{Title: "Materi 1", TotalJP: 10}},
	})
	if badInputs.CanGenerateDocuments || len(badInputs.Errors) < 2 {
		t.Fatalf("expected invalid JPPerWeek & ReserveJP blocked, got %+v", badInputs)
	}
}

func TestValidateModulAjarAllocation(t *testing.T) {
	// Valid: 8 JP = 4 pertemuan x 2 JP @ 40 menit (15 + 55 + 10 = 80 menit)
	okRes := ValidateModulAjarAllocation(ModulAjarAllocationInput{
		ATPMaxJP:                 50,
		ATPReservedSummativeJP:   4,
		ExistingSiblingModulesJP: 12,
		ModuleJP:                 8,
		MinutesPerJP:             40,
		Meetings: []MeetingAllocationInput{
			{Number: 1, JP: 2, DurationMinutes: 80, IntroMinutes: 15, CoreMinutes: 55, ClosingMinutes: 10},
			{Number: 2, JP: 2, DurationMinutes: 80, IntroMinutes: 10, CoreMinutes: 60, ClosingMinutes: 10},
			{Number: 3, JP: 2, DurationMinutes: 80, IntroMinutes: 10, CoreMinutes: 60, ClosingMinutes: 10},
			{Number: 4, JP: 2, DurationMinutes: 80, IntroMinutes: 10, CoreMinutes: 55, ClosingMinutes: 15},
		},
	})
	if !okRes.Valid || len(okRes.Warnings) != 0 {
		t.Fatalf("expected valid modul without warning, got %+v", okRes)
	}

	// Peringatan saat menyentuh jatah sumatif ATP namun belum melebihi ATPMaxJP
	warnRes := ValidateModulAjarAllocation(ModulAjarAllocationInput{
		ATPMaxJP:                 50,
		ATPReservedSummativeJP:   4,
		ExistingSiblingModulesJP: 40,
		ModuleJP:                 8,
		MinutesPerJP:             40,
		Meetings:                 []MeetingAllocationInput{{Number: 1, JP: 8, DurationMinutes: 320}},
	})
	if !warnRes.Valid || len(warnRes.Warnings) != 1 {
		t.Fatalf("expected valid with summative warning, got %+v", warnRes)
	}

	// Gagal: total JP pertemuan != modul, menit salah, dan melebihi ATPMaxJP
	badRes := ValidateModulAjarAllocation(ModulAjarAllocationInput{
		ATPMaxJP:                 50,
		ExistingSiblingModulesJP: 44,
		ModuleJP:                 8,
		MinutesPerJP:             40,
		Meetings: []MeetingAllocationInput{
			{Number: 1, JP: 2, DurationMinutes: 70, IntroMinutes: 10, CoreMinutes: 50, ClosingMinutes: 10},
			{Number: 2, JP: 2, DurationMinutes: 80},
		},
	})
	if badRes.Valid || len(badRes.Errors) < 3 {
		t.Fatalf("expected at least 3 validation errors, got %+v", badRes)
	}
}

func TestCalculateEffectiveWeeks_AdminWeekOverridesAndMonthlyReasons(t *testing.T) {
	yes := true
	no := false
	// 2 minggu penuh Senin-Jumat:
	// Pekan 1 (2026-07-06..12): 1 hari libur -> default EFEKTIF, di-override admin menjadi TIDAK EFEKTIF
	// Pekan 2 (2026-07-13..19): 3 hari libur -> default TIDAK EFEKTIF, di-override admin menjadi EFEKTIF
	// Pekan 3 (2026-07-20..26): 0 hari libur, ada event kategori UJIAN tapi IsNonEffective=false -> tetap EFEKTIF
	in := EffectiveWeeksInput{
		AcademicYear:      "2026/2027",
		Semester:          "GANJIL",
		StartDate:         "2026-07-06",
		EndDate:           "2026-07-24",
		SchoolDaysPerWeek: 5,
		Events: []CalendarEventInput{
			{Title: "Libur 1 Hari", Category: "LIBUR", StartDate: "2026-07-08", EndDate: "2026-07-08", IsNonEffective: &yes},
			{Title: "Libur 3 Hari", Category: "LIBUR", StartDate: "2026-07-13", EndDate: "2026-07-15", IsNonEffective: &yes},
			{Title: "Ujian Tidak Kurangi Hari", Category: "UJIAN", StartDate: "2026-07-20", EndDate: "2026-07-24", IsNonEffective: &no},
		},
		WeekOverrides: map[string]bool{
			"2026-07-06": false,
			"2026-07-13": true,
		},
		WeekOverrideReasons: map[string]string{
			"2026-07-06": "Disepakati rapat kurikulum",
		},
	}

	res, err := CalculateEffectiveWeeks(in)
	if err != nil {
		t.Fatalf("CalculateEffectiveWeeks failed: %v", err)
	}
	if res.TotalWeeks != 3 || res.NonEffectiveWeeks != 1 || res.EffectiveWeeks != 2 {
		t.Fatalf("expected 3 total / 1 non-effective / 2 effective, got %+v", res)
	}
	if res.Weeks[0].IsEffective || !res.Weeks[0].Overridden || res.Weeks[0].PrimaryReason != "Disepakati rapat kurikulum" {
		t.Fatalf("expected week 1 overridden non-effective with reason, got %+v", res.Weeks[0])
	}
	if !res.Weeks[1].IsEffective || !res.Weeks[1].Overridden {
		t.Fatalf("expected week 2 overridden effective, got %+v", res.Weeks[1])
	}
	if !res.Weeks[2].IsEffective {
		t.Fatalf("expected week 3 effective when IsNonEffective=false, got %+v", res.Weeks[2])
	}
	if len(res.Monthly) != 1 || len(res.Monthly[0].NonEffectiveReasons) != 1 || res.Monthly[0].NonEffectiveReasons[0] != "Disepakati rapat kurikulum" {
		t.Fatalf("expected monthly non_effective_reasons populated, got %+v", res.Monthly)
	}
}
