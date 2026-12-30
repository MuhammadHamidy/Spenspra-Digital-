package usecase_test

import (
	"context"
	"strings"
	"testing"

	"github.com/spenspra/kesiswaan-be/internal/presensi/domain"
	"github.com/spenspra/kesiswaan-be/internal/presensi/usecase"
)

type stubMeetingCatalog struct {
	items []domain.ApprovedModuleMeetingRef
}

func (s *stubMeetingCatalog) ListApprovedModuleMeetings(_ context.Context, _, _, gradeLevel, _, _, _ string) ([]domain.ApprovedModuleMeetingRef, error) {
	var out []domain.ApprovedModuleMeetingRef
	for _, it := range s.items {
		if gradeLevel == "" || it.GradeLevel == gradeLevel {
			out = append(out, it)
		}
	}
	return out, nil
}

type statefulMeetingRepo struct {
	mockPresensiRepo
	journals map[string]*domain.LessonJournal
	progress map[string][]domain.MeetingProgressRow
}

func newStatefulMeetingRepo() *statefulMeetingRepo {
	return &statefulMeetingRepo{
		journals: make(map[string]*domain.LessonJournal),
		progress: make(map[string][]domain.MeetingProgressRow),
	}
}

func (r *statefulMeetingRepo) CreateJournalWithAttendances(_ context.Context, journal *domain.LessonJournal, _ []domain.LessonAttendance) error {
	cp := *journal
	r.journals[journal.ID] = &cp
	return nil
}

func (r *statefulMeetingRepo) GetJournalByID(_ context.Context, id string) (*domain.LessonJournal, error) {
	if j, ok := r.journals[id]; ok {
		cp := *j
		return &cp, nil
	}
	return nil, nil
}

func (r *statefulMeetingRepo) UpdateJournalAndAttendances(_ context.Context, journalID, topicSummary, cpTpRef string, teachingDocID, meetingID *string, meetingNumber int, deliveryStatus string, _ []domain.LessonAttendance) error {
	j, ok := r.journals[journalID]
	if !ok {
		return nil
	}
	j.TopicSummary = topicSummary
	j.CpTpRef = cpTpRef
	if teachingDocID != nil && *teachingDocID != "" {
		d := *teachingDocID
		j.TeachingDocID = &d
	}
	if meetingID != nil && *meetingID != "" {
		m := *meetingID
		j.MeetingID = &m
		j.MeetingNumber = meetingNumber
	}
	if deliveryStatus != "" {
		j.DeliveryStatus = deliveryStatus
	}
	if j.MeetingID != nil && *j.MeetingID != "" {
		row := domain.MeetingProgressRow{
			MeetingID:      *j.MeetingID,
			MeetingNumber:  j.MeetingNumber,
			DeliveryStatus: j.DeliveryStatus,
			SessionDate:    j.SessionDate,
			PeriodNumber:   j.PeriodNumber,
			JournalID:      j.ID,
		}
		// Prepend newest-first as SQL ORDER BY DESC does
		r.progress[j.ClassName] = append([]domain.MeetingProgressRow{row}, r.progress[j.ClassName]...)
	}
	return nil
}

func (r *statefulMeetingRepo) UpdateJournalExtra(_ context.Context, journalID string, extra domain.JournalExtraUpdate) error {
	j, ok := r.journals[journalID]
	if !ok {
		return nil
	}
	if extra.PeriodNumber > 0 {
		j.PeriodNumber = extra.PeriodNumber
	}
	if extra.EndPeriodNumber > 0 {
		j.EndPeriodNumber = extra.EndPeriodNumber
	}
	if extra.ClearTeachingPhoto {
		j.TeachingPhotoData = ""
		j.TeachingPhotoTakenAt = nil
	} else if extra.TeachingPhotoData != "" {
		j.TeachingPhotoData = extra.TeachingPhotoData
		j.TeachingPhotoTakenAt = extra.TeachingPhotoTakenAt
	}
	return nil
}

func (r *statefulMeetingRepo) ListClassMeetingProgress(_ context.Context, className, _ string) ([]domain.MeetingProgressRow, error) {
	return r.progress[className], nil
}

func TestSuggestedMeetings_PerRombelProgressionAndOpenJournalAutoFill(t *testing.T) {
	ctx := context.Background()
	repo := newStatefulMeetingRepo()
	catalog := &stubMeetingCatalog{
		items: []domain.ApprovedModuleMeetingRef{
			{
				DocumentID:             "doc-inf-7",
				DocumentTitle:          "Modul Ajar Informatika VII - Ancaman Siber",
				DocType:                "MODUL_AJAR",
				Version:                1,
				SubjectCode:            "INF",
				SubjectName:            "Informatika",
				GradeLevel:             "7",
				TeacherName:            "Hamid",
				PrincipalSignatureCode: "TTD-KS-SPENSPRA-1111AAAA",
				MeetingID:              "mtg-inf-1",
				MeetingNumber:          1,
				JP:                     2,
				Focus:                  "Mengenali ancaman siber",
				Objective:              "Siswa mampu mengidentifikasi phishing dan malware.",
				Material:               "Jenis-jenis ancaman siber sehari-hari",
			},
			{
				DocumentID:             "doc-inf-7",
				DocumentTitle:          "Modul Ajar Informatika VII - Ancaman Siber",
				DocType:                "MODUL_AJAR",
				Version:                1,
				SubjectCode:            "INF",
				SubjectName:            "Informatika",
				GradeLevel:             "7",
				TeacherName:            "Hamid",
				PrincipalSignatureCode: "TTD-KS-SPENSPRA-1111AAAA",
				MeetingID:              "mtg-inf-2",
				MeetingNumber:          2,
				JP:                     2,
				Focus:                  "Melindungi data pribadi",
				Objective:              "Siswa mampu membuat kata sandi kuat dan autentikasi dua faktor.",
				Material:               "Praktik keamanan akun digital",
			},
		},
	}

	uc := usecase.NewUseCaseWithMeetingProvider(repo, catalog)

	// 1. Awalnya VII-A dan VII-B sama-sama disarankan Pertemuan 1.
	sugA, err := uc.GetSuggestedMeetings(ctx, "VII-A", "INF", "Informatika", "2026/2027", "GANJIL", "guru-1")
	if err != nil || sugA.Suggested == nil || sugA.Suggested.MeetingNumber != 1 {
		t.Fatalf("expected VII-A initial suggestion=1, got %+v err=%v", sugA, err)
	}
	sugB, err := uc.GetSuggestedMeetings(ctx, "VII-B", "INF", "Informatika", "2026/2027", "GANJIL", "guru-1")
	if err != nil || sugB.Suggested == nil || sugB.Suggested.MeetingNumber != 1 {
		t.Fatalf("expected VII-B initial suggestion=1, got %+v err=%v", sugB, err)
	}

	// 2. OpenJournal pada VII-A otomatis mengisi MeetingID, TopicSummary, CpTpRef, TeachingDocID.
	openedA, err := uc.OpenJournal(ctx, "guru-1", "Hamid", "GURU", domain.OpenJournalRequest{
		ClassName:    "VII-A",
		SubjectCode:  "INF",
		SubjectName:  "Informatika",
		SessionDate:  "2026-12-23",
		PeriodNumber: 1,
	})
	if err != nil {
		t.Fatalf("OpenJournal failed: %v", err)
	}
	if openedA.Journal.MeetingID == nil || *openedA.Journal.MeetingID != "mtg-inf-1" {
		t.Fatalf("expected auto-filled meeting_id=mtg-inf-1, got %+v", openedA.Journal.MeetingID)
	}
	if openedA.Journal.TopicSummary != "Jenis-jenis ancaman siber sehari-hari" {
		t.Fatalf("expected auto-filled topic_summary, got %q", openedA.Journal.TopicSummary)
	}
	if !strings.Contains(openedA.Journal.CpTpRef, "Pertemuan 1") {
		t.Fatalf("expected auto-filled cp_tp_ref with Pertemuan 1, got %q", openedA.Journal.CpTpRef)
	}

	// 3. Status keterlaksanaan tidak valid wajib ditolak server.
	mid1 := "mtg-inf-1"
	if _, err := uc.UpdateJournalAttendances(ctx, "guru-1", "GURU", openedA.Journal.ID, domain.UpdateJournalAttendancesRequest{
		MeetingID:      &mid1,
		MeetingNumber:  1,
		DeliveryStatus: "NGASAL",
	}); err == nil {
		t.Fatalf("expected invalid delivery_status to be rejected")
	}

	// 4. Tandai VII-A Pertemuan 1 SEBAGIAN -> tetap disarankan Pertemuan 1 lagi.
	if _, err := uc.UpdateJournalAttendances(ctx, "guru-1", "GURU", openedA.Journal.ID, domain.UpdateJournalAttendancesRequest{
		TopicSummary:   openedA.Journal.TopicSummary,
		CpTpRef:        openedA.Journal.CpTpRef,
		MeetingID:      &mid1,
		MeetingNumber:  1,
		DeliveryStatus: domain.DeliveryStatusSebagian,
	}); err != nil {
		t.Fatalf("update SEBAGIAN failed: %v", err)
	}
	sugAAfterPartial, _ := uc.GetSuggestedMeetings(ctx, "VII-A", "INF", "Informatika", "2026/2027", "GANJIL", "guru-1")
	if sugAAfterPartial.Suggested == nil || sugAAfterPartial.Suggested.MeetingNumber != 1 || sugAAfterPartial.Suggested.DeliveryStatus != domain.DeliveryStatusSebagian {
		t.Fatalf("expected VII-A to still suggest Pertemuan 1 (SEBAGIAN), got %+v", sugAAfterPartial.Suggested)
	}

	// 5. Tandai VII-A Pertemuan 1 SELESAI -> VII-A maju ke Pertemuan 2, VII-B tetap Pertemuan 1.
	if _, err := uc.UpdateJournalAttendances(ctx, "guru-1", "GURU", openedA.Journal.ID, domain.UpdateJournalAttendancesRequest{
		TopicSummary:   openedA.Journal.TopicSummary,
		CpTpRef:        openedA.Journal.CpTpRef,
		MeetingID:      &mid1,
		MeetingNumber:  1,
		DeliveryStatus: domain.DeliveryStatusSelesai,
	}); err != nil {
		t.Fatalf("update SELESAI failed: %v", err)
	}
	sugAAfterDone, _ := uc.GetSuggestedMeetings(ctx, "VII-A", "INF", "Informatika", "2026/2027", "GANJIL", "guru-1")
	if sugAAfterDone.Suggested == nil || sugAAfterDone.Suggested.MeetingNumber != 2 {
		t.Fatalf("expected VII-A to advance to Pertemuan 2, got %+v", sugAAfterDone.Suggested)
	}
	sugBAfterADone, _ := uc.GetSuggestedMeetings(ctx, "VII-B", "INF", "Informatika", "2026/2027", "GANJIL", "guru-1")
	if sugBAfterADone.Suggested == nil || sugBAfterADone.Suggested.MeetingNumber != 1 {
		t.Fatalf("expected VII-B to remain at Pertemuan 1, got %+v", sugBAfterADone.Suggested)
	}
}

func TestSuggestedMeetings_Fase6ATPMetadataAndDeepLearningFields(t *testing.T) {
	// Verifikasi alias kode mapel tidak salah cocok (BI ↔ BIND, bukan BIG).
	biAliases := domain.SubjectCodeAliases("BI")
	foundBIND := false
	for _, a := range biAliases {
		if a == "BIND" {
			foundBIND = true
		}
		if a == "BIG" {
			t.Fatalf("SubjectCodeAliases(BI) must never include BIG: %+v", biAliases)
		}
	}
	if !foundBIND {
		t.Fatalf("SubjectCodeAliases(BI) must include BIND: %+v", biAliases)
	}

	ctx := context.Background()
	repo := newStatefulMeetingRepo()
	catalog := &stubMeetingCatalog{
		items: []domain.ApprovedModuleMeetingRef{
			{
				DocumentID:             "doc-bi-9",
				DocumentTitle:          "Modul Ajar Bahasa Indonesia IX",
				DocType:                "MODUL_AJAR",
				Version:                2,
				SubjectCode:            "BI",
				SubjectName:            "Bahasa Indonesia",
				GradeLevel:             "9",
				TeacherName:            "Guru BI",
				PrincipalSignatureCode: "TTD-KS-BI-001",
				MeetingID:              "mtg-bi-1",
				MeetingNumber:          1,
				JP:                     3,
				DurationMinutes:        120,
				ATPRowID:               "atp-bi-1",
				ATPMateri:              "Teks Laporan Percobaan",
				ATPTP:                  "Menganalisis struktur dan kebahasaan teks laporan percobaan",
				Focus:                  "Membedah struktur laporan",
				Pendahuluan:            "Apersepsi fenomena sekitar",
				IntiMemahami:           "Membaca model teks laporan",
				IntiMengaplikasi:       "Menelaah bagian teks bersama kelompok",
				IntiMerefleksi:         "Menyimpulkan temuan utama",
				Penutup:                "Refleksi dan penugasan singkat",
			},
			{
				DocumentID:             "doc-bi-9",
				DocumentTitle:          "Modul Ajar Bahasa Indonesia IX",
				DocType:                "MODUL_AJAR",
				Version:                2,
				SubjectCode:            "BI",
				SubjectName:            "Bahasa Indonesia",
				GradeLevel:             "9",
				TeacherName:            "Guru BI",
				PrincipalSignatureCode: "TTD-KS-BI-001",
				MeetingID:              "mtg-bi-2",
				MeetingNumber:          2,
				JP:                     2,
				// DurationMinutes sengaja 0 untuk menguji fallback JP * 40
				ATPRowID:  "atp-bi-1",
				ATPMateri: "Teks Laporan Percobaan",
				ATPTP:     "Menyusun kerangka teks laporan percobaan",
				Focus:     "Merancang kerangka laporan",
			},
		},
	}

	uc := usecase.NewUseCaseWithMeetingProvider(repo, catalog)

	sug, err := uc.GetSuggestedMeetings(ctx, "IX-A", "BIND", "Bahasa Indonesia", "2026/2027", "GANJIL", "guru-bi")
	if err != nil {
		t.Fatalf("GetSuggestedMeetings failed: %v", err)
	}
	if sug.Suggested == nil {
		t.Fatalf("expected suggested meeting, got nil")
	}
	if sug.Suggested.ATPMateri != "Teks Laporan Percobaan" || sug.Suggested.ATPRowID != "atp-bi-1" {
		t.Fatalf("expected ATP metadata preserved, got %+v", sug.Suggested)
	}
	if sug.Suggested.DurationMinutes != 120 {
		t.Fatalf("expected duration_minutes=120, got %d", sug.Suggested.DurationMinutes)
	}
	if sug.Suggested.IntiMengaplikasi == "" || sug.Suggested.Pendahuluan == "" {
		t.Fatalf("expected deep learning steps preserved, got %+v", sug.Suggested)
	}
	if sug.Meetings[1].DurationMinutes != 80 {
		t.Fatalf("expected fallback duration_minutes=80 for meeting 2 (2 JP), got %d", sug.Meetings[1].DurationMinutes)
	}

	// OpenJournal otomatis mengisi dari ATPMateri & ATPTP saat Material & Objective kosong.
	opened, err := uc.OpenJournal(ctx, "guru-bi", "Guru BI", "GURU", domain.OpenJournalRequest{
		ClassName:    "IX-A",
		SubjectCode:  "BIND",
		SubjectName:  "Bahasa Indonesia",
		SessionDate:  "2026-12-23",
		PeriodNumber: 1,
	})
	if err != nil {
		t.Fatalf("OpenJournal failed: %v", err)
	}
	if opened.Journal.TopicSummary != "Teks Laporan Percobaan" {
		t.Fatalf("expected topic_summary fallback to ATPMateri, got %q", opened.Journal.TopicSummary)
	}
	if !strings.Contains(opened.Journal.CpTpRef, "Menganalisis struktur dan kebahasaan teks laporan percobaan") {
		t.Fatalf("expected cp_tp_ref fallback to ATPTP, got %q", opened.Journal.CpTpRef)
	}

	// Tandai Pertemuan 1 SEBAGIAN -> tetap disarankan Pertemuan 1.
	mid1 := "mtg-bi-1"
	if _, err := uc.UpdateJournalAttendances(ctx, "guru-bi", "GURU", opened.Journal.ID, domain.UpdateJournalAttendancesRequest{
		MeetingID:      &mid1,
		MeetingNumber:  1,
		DeliveryStatus: domain.DeliveryStatusSebagian,
	}); err != nil {
		t.Fatalf("update SEBAGIAN failed: %v", err)
	}
	sugPartial, _ := uc.GetSuggestedMeetings(ctx, "IX-A", "BIND", "Bahasa Indonesia", "2026/2027", "GANJIL", "guru-bi")
	if sugPartial.Suggested == nil || sugPartial.Suggested.MeetingNumber != 1 {
		t.Fatalf("expected IX-A to keep suggesting Pertemuan 1 after SEBAGIAN, got %+v", sugPartial.Suggested)
	}

	// Tandai Pertemuan 1 SELESAI -> maju ke Pertemuan 2.
	if _, err := uc.UpdateJournalAttendances(ctx, "guru-bi", "GURU", opened.Journal.ID, domain.UpdateJournalAttendancesRequest{
		MeetingID:      &mid1,
		MeetingNumber:  1,
		DeliveryStatus: domain.DeliveryStatusSelesai,
	}); err != nil {
		t.Fatalf("update SELESAI failed: %v", err)
	}
	sugDone, _ := uc.GetSuggestedMeetings(ctx, "IX-A", "BIND", "Bahasa Indonesia", "2026/2027", "GANJIL", "guru-bi")
	if sugDone.Suggested == nil || sugDone.Suggested.MeetingNumber != 2 {
		t.Fatalf("expected IX-A to advance to Pertemuan 2 after SELESAI, got %+v", sugDone.Suggested)
	}
}
