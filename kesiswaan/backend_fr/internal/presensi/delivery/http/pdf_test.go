package http

import (
	"strings"
	"testing"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/jurnalnilai"
	"github.com/spenspra/kesiswaan-be/internal/presensi/domain"
	"github.com/spenspra/kesiswaan-be/internal/sikap"
	"github.com/spenspra/kesiswaan-be/internal/ssoclient"
)

func TestBuildLessonJournalPDF(t *testing.T) {
	emptyBytes, err := BuildLessonJournalPDF(LessonJournalPDFRequest{
		SchoolName: "SMP Negeri 1 Prambon",
		PrintedBy:  "Pak Hamid",
	})
	if err != nil {
		t.Fatalf("empty lesson pdf error: %v", err)
	}
	if !strings.HasPrefix(string(emptyBytes), "%PDF-1.4") || !strings.Contains(string(emptyBytes), "%%EOF") {
		t.Fatalf("invalid empty lesson pdf")
	}

	filledBytes, err := BuildLessonJournalPDF(LessonJournalPDFRequest{
		SchoolName:   "SMP Negeri 1 Prambon",
		AcademicYear: "2026/2027",
		Semester:     "GANJIL",
		ClassName:    "VII-A",
		SubjectName:  "Bahasa Indonesia",
		PrintedBy:    "Pak Hamid",
		PrintedAt:    time.Now(),
		Rows: []LessonJournalPDFRow{
			{
				Journal: domain.LessonJournal{
					SessionDate:           "2026-12-26",
					PeriodNumber:          1,
					ClassName:             "VII-A",
					SubjectName:           "Bahasa Indonesia",
					TopicSummary:          "Teks Diskusi — Identifikasi Argumen",
					CpTpRef:               "TP 1.1",
					Status:                "CLOSED",
					RecordedByTeacherName: "Pak Hamid",
				},
				Hadir: 28,
				Sakit: 1,
				Izin:  1,
				Alpha: 0,
			},
		},
	})
	if err != nil {
		t.Fatalf("filled lesson pdf error: %v", err)
	}
	if !strings.HasPrefix(string(filledBytes), "%PDF-1.4") || !strings.Contains(string(filledBytes), "%%EOF") || len(filledBytes) < 1000 {
		t.Fatalf("invalid filled lesson pdf, len=%d", len(filledBytes))
	}
}

func TestBuildCombinedTeacherJournalPDF(t *testing.T) {
	scoreA := 90.0
	scoreB := 84.5
	avgAni := 88.5
	pdfBytes, err := BuildCombinedTeacherJournalPDF(CombinedJournalPDFRequest{
		SchoolName:   "SMP Negeri 1 Prambon",
		AcademicYear: "2026/2027",
		Semester:     "GANJIL",
		ClassName:    "VII-A",
		SubjectCode:  "BI",
		SubjectName:  "Bahasa Indonesia",
		PrintedBy:    "Pak Hamid",
		PrintedAt:    time.Now(),
		LessonRows: []LessonJournalPDFRow{
			{
				Journal: domain.LessonJournal{
					SessionDate:           "2026-12-26",
					PeriodNumber:          2,
					ClassName:             "VII-A",
					SubjectName:           "Bahasa Indonesia",
					TopicSummary:          "Menulis paragraf argumen",
					CpTpRef:               "Teks Diskusi",
					Status:                "CLOSED",
					RecordedByTeacherName: "Pak Hamid",
				},
				Hadir: 29,
			},
		},
		AttitudeEntries: []sikap.StudentAttitudeJournal{
			{
				JournalDate:    "2026-12-26",
				LessonTime:     "JP 2",
				StudentName:    "Ani Putri",
				StudentNISN:    "0011223344",
				ClassName:      "VII-A",
				SubjectName:    "Bahasa Indonesia",
				Aspect:         sikap.AspectSosial,
				AttitudeTrait:  "Gotong Royong",
				Predicate:      sikap.PredicateSangatBaik,
				BehaviorNote:   "Membantu teman menyusun ide diskusi.",
				FollowUp:       "Apresiasi lisan",
				RecordedByName: "Pak Hamid",
			},
		},
		AttitudeSummary: sikap.AttitudeSummary{Total: 1, SangatBaik: 1, Sosial: 1},
		DailyGrades: &jurnalnilai.DailyGradeGridResponse{
			Columns: []jurnalnilai.DailyGradeColumn{
				{ID: "c1", Title: "Tugas 1", Category: "TUGAS", AssessmentDate: "2026-12-26"},
				{ID: "c2", Title: "Praktik", Category: "PRAKTIK", AssessmentDate: "2026-12-26"},
			},
			Rows: []jurnalnilai.StudentDailyGradeRow{
				{
					StudentName: "Ani Putri",
					StudentNISN: "0011223344",
					Scores:      map[string]*float64{"c1": &scoreA, "c2": &scoreB},
					Average:     &avgAni,
				},
			},
		},
		GradeGrid: &ssoclient.RaporGradeGridData{
			KKM: 75,
			Configs: []ssoclient.RaporGradeConfig{
				{ComponentCode: "TUGAS", ComponentLabel: "Tugas", WeightPct: 30},
				{ComponentCode: "UH", ComponentLabel: "UH", WeightPct: 70},
			},
			Rows: []ssoclient.RaporGradeGridRow{
				{
					StudentName: "Ani Putri",
					NISN:        "0011223344",
					ComponentScores: map[string]*float64{
						"TUGAS": &scoreA,
						"UH":    &scoreB,
					},
					FinalScore: &scoreB,
					Predicate:  "B",
					IsPassed:   true,
				},
			},
		},
	})
	if err != nil {
		t.Fatalf("combined pdf error: %v", err)
	}
	if !strings.HasPrefix(string(pdfBytes), "%PDF-1.4") || !strings.Contains(string(pdfBytes), "%%EOF") || len(pdfBytes) < 1500 {
		t.Fatalf("invalid combined pdf, len=%d", len(pdfBytes))
	}

	// Fallback note when GradeGrid is nil
	fallbackBytes, err := BuildCombinedTeacherJournalPDF(CombinedJournalPDFRequest{
		SchoolName:           "SMP Negeri 1 Prambon",
		PrintedBy:            "Pak Hamid",
		GradeUnavailableNote: "Pilih filter kelas & mapel untuk menyertakan daftar nilai.",
	})
	if err != nil || !strings.HasPrefix(string(fallbackBytes), "%PDF-1.4") {
		t.Fatalf("fallback combined pdf error: %v", err)
	}
}
