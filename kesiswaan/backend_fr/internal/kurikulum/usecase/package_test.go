package usecase

import (
	"archive/zip"
	"bytes"
	"context"
	"io"
	"os"
	"strings"
	"testing"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
)

func assertCleanZipEntries(t *testing.T, zipBytes []byte, expectedCount int) {
	t.Helper()
	zr, err := zip.NewReader(bytes.NewReader(zipBytes), int64(len(zipBytes)))
	if err != nil {
		t.Fatalf("invalid package zip: %v", err)
	}
	if len(zr.File) != expectedCount {
		t.Fatalf("expected %d files in package zip, got %d", expectedCount, len(zr.File))
	}
	for _, f := range zr.File {
		rc, err := f.Open()
		if err != nil {
			t.Fatalf("open %s: %v", f.Name, err)
		}
		raw, _ := io.ReadAll(rc)
		_ = rc.Close()

		innerZip, err := zip.NewReader(bytes.NewReader(raw), int64(len(raw)))
		if err != nil {
			t.Fatalf("file %s is not a valid OOXML zip: %v", f.Name, err)
		}
		for _, inf := range innerZip.File {
			if !strings.HasSuffix(inf.Name, ".xml") {
				continue
			}
			irc, _ := inf.Open()
			xmlRaw, _ := io.ReadAll(irc)
			_ = irc.Close()
			if bytes.Contains(xmlRaw, []byte("{{")) || bytes.Contains(xmlRaw, []byte("}}")) {
				t.Fatalf("file %s (%s) still has unreplaced placeholder!", f.Name, inf.Name)
			}
		}
	}
}

func TestGeneratePackage_NineConsistentFilesAndVersioning(t *testing.T) {
	t.Setenv("KURIKULUM_EXPORT_DIR", t.TempDir())
	repo := newStubAssistantVersionRepo()
	repo.seedVerifiedCP("BI", "Bahasa Indonesia", "D")
	repo.seedVerifiedCalendar("2026/2027", "GANJIL", "2026-07-06", "2026-07-31") // 4 minggu efektif
	uc := NewUseCase(repo, &stubPhase4AI{}, nil, nil, nil)
	ctx := context.Background()

	sess, err := uc.CreateAssistantSession(ctx, "guru-1", "Guru Bahasa", domain.CreateAssistantSessionRequest{
		DocType:      domain.DocTypePaket,
		AcademicYear: "2026/2027",
		Semester:     "GANJIL",
		Mapel:        "Bahasa Indonesia",
		Tingkat:      "9",
	})
	if err != nil {
		t.Fatalf("CreateAssistantSession failed: %v", err)
	}

	d := sess.Draft
	d.EffectiveWeeks = 4
	d.JPPerWeek = 5
	d.ReserveJP = 0
	d.SKLRows = []domain.DraftSKLRow{
		{ID: "skl-1", Elemen: "Menulis", ProfilLulusan: []string{"Penalaran kritis"}, TP: "TP 1", IKTP: "IKTP 1", Materi: "Materi A", Penilaian: "Tes"},
	}
	d.ATPRows = []domain.DraftATPRow{
		{ID: "atp-1", Urutan: 1, Elemen: "Menulis", TP: "TP 1", IKTP: "IKTP 1", Materi: "Materi A", TotalJP: 10, SummativeJP: 2, Semester: "Ganjil"},
		{ID: "atp-2", Urutan: 2, Elemen: "Menyimak", TP: "TP 2", IKTP: "IKTP 2", Materi: "Materi B", TotalJP: 10, SummativeJP: 2, Semester: "Ganjil"},
	}
	if _, err := uc.SaveAssistantDraft(ctx, "guru-1", "GURU", sess.SessionID, domain.SaveAssistantDraftRequest{Draft: d}); err != nil {
		t.Fatalf("SaveAssistantDraft failed: %v", err)
	}
	if _, err := uc.ApproveAssistantSession(ctx, "guru-1", "GURU", sess.SessionID); err != nil {
		t.Fatalf("ApproveAssistantSession failed: %v", err)
	}
	genV1, err := uc.GeneratePackageForSession(ctx, "guru-1", "GURU", sess.SessionID)
	if err != nil {
		t.Fatalf("GeneratePackageForSession v1 failed: %v", err)
	}
	if genV1.Stage != domain.AssistantStageDibuat || len(genV1.Packages) != 1 || len(genV1.Packages[0].Files) != 9 {
		t.Fatalf("expected 1 package v1 with 9 files, got stage=%s pkgs=%+v", genV1.Stage, genV1.Packages)
	}
	v1Pkg := genV1.Packages[0]

	_, ct, zipBytes, err := uc.DownloadPackageFile(ctx, "guru-1", "GURU", v1Pkg.ID, "ZIP")
	if err != nil || ct != "application/zip" {
		t.Fatalf("DownloadPackageFile ZIP failed: ct=%s err=%v", ct, err)
	}
	assertCleanZipEntries(t, zipBytes, 9)

	// Ubah materi ATP -> v1 ditandai perlu_dibuat_ulang & stage menjadi perlu_dibuat_ulang
	d2 := genV1.Draft
	d2.ATPRows[0].Materi = "Materi A Revisi"
	afterEdit, err := uc.SaveAssistantDraft(ctx, "guru-1", "GURU", sess.SessionID, domain.SaveAssistantDraftRequest{Draft: d2})
	if err != nil {
		t.Fatalf("SaveAssistantDraft v2 edit failed: %v", err)
	}
	if afterEdit.Stage != domain.AssistantStagePerluDibuatUlang || afterEdit.Packages[0].Status != domain.AssistantStagePerluDibuatUlang {
		t.Fatalf("expected perlu_dibuat_ulang after ATP edit, got stage=%s pkgStatus=%s", afterEdit.Stage, afterEdit.Packages[0].Status)
	}

	// Setujui ulang & generate v2 -> v1 tetap ada di disk!
	if _, err := uc.ApproveAssistantSession(ctx, "guru-1", "GURU", sess.SessionID); err != nil {
		t.Fatalf("ApproveAssistantSession v2 failed: %v", err)
	}
	genV2, err := uc.GeneratePackageForSession(ctx, "guru-1", "GURU", sess.SessionID)
	if err != nil {
		t.Fatalf("GeneratePackageForSession v2 failed: %v", err)
	}
	if len(genV2.Packages) != 2 || genV2.Packages[0].Version != 2 || genV2.Packages[1].Version != 1 {
		t.Fatalf("expected versions v2 and v1 preserved, got %+v", genV2.Packages)
	}
	for _, oldFile := range v1Pkg.Files {
		if _, statErr := os.Stat(oldFile.FilePath); statErr != nil {
			t.Fatalf("v1 file must remain preserved on disk: %s (%v)", oldFile.FilePath, statErr)
		}
	}
}

func TestGeneratePackage_BlocksUnbalancedJP(t *testing.T) {
	t.Setenv("KURIKULUM_EXPORT_DIR", t.TempDir())
	repo := newStubAssistantVersionRepo()
	uc := NewUseCase(repo, &stubPhase4AI{}, nil, nil, nil)
	ctx := context.Background()

	sess, _ := uc.CreateAssistantSession(ctx, "guru-1", "Guru A", domain.CreateAssistantSessionRequest{
		DocType: domain.DocTypePaket, Mapel: "Matematika", Tingkat: "8",
	})
	d := sess.Draft
	d.EffectiveWeeks = 4
	d.JPPerWeek = 4 // target 16 JP
	d.SKLRows = []domain.DraftSKLRow{{ID: "s1", TP: "TP 1", Materi: "Aljabar"}}
	d.ATPRows = []domain.DraftATPRow{{ID: "a1", TP: "TP 1", Materi: "Aljabar", TotalJP: 12, SummativeJP: 2}}
	_, _ = uc.SaveAssistantDraft(ctx, "guru-1", "GURU", sess.SessionID, domain.SaveAssistantDraftRequest{Draft: d})

	if _, err := uc.ApproveAssistantSession(ctx, "guru-1", "GURU", sess.SessionID); err == nil {
		t.Fatalf("expected ApproveAssistantSession blocked when JP does not match")
	}
}

func TestGeneratePackage_TwoDifferentSubjectsSameTemplates(t *testing.T) {
	t.Setenv("KURIKULUM_EXPORT_DIR", t.TempDir())
	repo := newStubAssistantVersionRepo()
	repo.seedVerifiedCP("BI", "Bahasa Indonesia", "D")
	repo.seedVerifiedCP("INF", "Informatika", "D")
	uc := NewUseCase(repo, &stubPhase4AI{}, nil, nil, nil)
	ctx := context.Background()

	cases := []struct {
		mapel   string
		tingkat string
		weeks   int
		jp      int
		rows    []domain.DraftATPRow
	}{
		{
			"Bahasa Indonesia", "9", 4, 5,
			[]domain.DraftATPRow{
				{ID: "a1", Urutan: 1, TP: "TP 1", Materi: "Teks A", TotalJP: 10, SummativeJP: 2, Semester: "Ganjil"},
				{ID: "a2", Urutan: 2, TP: "TP 2", Materi: "Teks B", TotalJP: 10, SummativeJP: 2, Semester: "Ganjil"},
			},
		},
		{
			"Informatika", "7", 6, 2,
			[]domain.DraftATPRow{
				{ID: "b1", Urutan: 1, TP: "TP 1", Materi: "BK", TotalJP: 4, SummativeJP: 1, Semester: "Ganjil"},
				{ID: "b2", Urutan: 2, TP: "TP 2", Materi: "LD", TotalJP: 4, SummativeJP: 1, Semester: "Ganjil"},
				{ID: "b3", Urutan: 3, TP: "TP 3", Materi: "AD", TotalJP: 4, SummativeJP: 1, Semester: "Ganjil"},
			},
		},
	}

	for _, tc := range cases {
		if tc.weeks == 4 {
			repo.seedVerifiedCalendar("2026/2027", "GANJIL", "2026-07-06", "2026-07-31") // 4 minggu efektif
		} else {
			repo.seedVerifiedCalendar("2026/2027", "GANJIL", "2026-07-06", "2026-08-14") // 6 minggu efektif
		}
		sess, _ := uc.CreateAssistantSession(ctx, "guru-1", "Guru", domain.CreateAssistantSessionRequest{
			DocType: domain.DocTypePaket, Mapel: tc.mapel, Tingkat: tc.tingkat,
		})
		d := sess.Draft
		d.EffectiveWeeks = tc.weeks
		d.JPPerWeek = tc.jp
		d.SKLRows = []domain.DraftSKLRow{{ID: "s1", TP: "TP 1", Materi: tc.rows[0].Materi, ProfilLulusan: []string{"Kolaborasi"}}}
		d.ATPRows = tc.rows
		_, _ = uc.SaveAssistantDraft(ctx, "guru-1", "GURU", sess.SessionID, domain.SaveAssistantDraftRequest{Draft: d})
		if _, err := uc.ApproveAssistantSession(ctx, "guru-1", "GURU", sess.SessionID); err != nil {
			t.Fatalf("%s approve failed: %v", tc.mapel, err)
		}
		res, err := uc.GeneratePackageForSession(ctx, "guru-1", "GURU", sess.SessionID)
		if err != nil || len(res.Packages) != 1 || len(res.Packages[0].Files) != 9 {
			t.Fatalf("%s generate failed: err=%v pkgs=%+v", tc.mapel, err, res.Packages)
		}
	}
}
