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

type stubModulSectionAI struct {
	stubPhase4AI
}

func (s *stubModulSectionAI) GenerateModulSection(_ context.Context, in domain.GenerateModulSectionInput) (domain.GenerateModulSectionOutput, domain.TokenUsage, bool, string, error) {
	out := domain.GenerateModulSectionOutput{Section: in.Section}
	switch in.Section {
	case domain.ModulSectionKomponenUtama:
		out.Komponen = &domain.DraftKomponen{
			ProfilLulusan:      []string{"Penalaran kritis", "Kolaborasi"},
			Model:              "PBL",
			Metode:             "Diskusi",
			Pendekatan:         "Pembelajaran Mendalam",
			Mitra:              "Teman sebaya",
			Lingkungan:         "Kelas",
			Sarana:             "Buku dan LKPD",
			PertanyaanPemantik: "Bagaimana cara menganalisis teks dengan baik?",
			MateriEsensial:     "Struktur dan kaidah kebahasaan",
		}
	case domain.ModulSectionLangkahPertemuan:
		no := in.MeetingNumber
		if no <= 0 {
			no = 1
		}
		out.Pertemuan = []domain.DraftPertemuan{
			{
				Nomor:            no,
				Fokus:            "Fokus khusus pertemuan " + string(rune('0'+no)),
				Tujuan:           "Tujuan pertemuan",
				Materi:           "Materi pertemuan",
				Pendahuluan:      "Salam dan apersepsi",
				IntiMemahami:     "Membaca teks contoh",
				IntiMengaplikasi: "Berdiskusi kelompok",
				IntiMerefleksi:   "Menyampaikan refleksi",
				Penutup:          "Doa penutup",
				Asesmen:          "Observasi",
			},
		}
	case domain.ModulSectionPenilaianRefleksi:
		out.Asesmen = &domain.DraftAsesmen{
			Diagnostik:    "Kuis awal",
			Formatif:      "Observasi diskusi",
			Sumatif:       "Tes akhir",
			RefleksiGuru:  "Apakah semua siswa terlibat?",
			RefleksiSiswa: "Bagian mana yang paling menarik?",
		}
	case domain.ModulSectionLampiranLKPD:
		out.LKPDList = []domain.DraftLKPDItem{
			{PertemuanKe: 1, Judul: "LKPD 1", Petunjuk: "Baca dengan teliti", Tugas: "Jawab 3 soal"},
		}
	case domain.ModulSectionLampiranRubrik:
		out.RubrikList = []domain.DraftRubrikItem{
			{Aspek: "Pemahaman", SangatBaik: "4", Baik: "3", Cukup: "2", PerluBimbingan: "1"},
		}
	}
	return out, domain.TokenUsage{TotalTokens: 30}, true, "", nil
}

func TestCreateModulFromATP_RequiresApprovedPackageAndEnforcesATPCap(t *testing.T) {
	t.Setenv("KURIKULUM_EXPORT_DIR", t.TempDir())
	repo := newStubAssistantVersionRepo()
	repo.seedVerifiedCP("BI", "Bahasa Indonesia", "D")
	repo.seedVerifiedCalendar("2026/2027", "GANJIL", "2026-07-06", "2026-07-31") // 4 minggu efektif
	uc := NewUseCase(repo, &stubModulSectionAI{}, nil, nil, nil)
	ctx := context.Background()

	pkgSess, err := uc.CreateAssistantSession(ctx, "guru-1", "Guru A", domain.CreateAssistantSessionRequest{
		DocType: domain.DocTypePaket, Mapel: "Bahasa Indonesia", Tingkat: "9",
	})
	if err != nil {
		t.Fatalf("CreateAssistantSession failed: %v", err)
	}
	d := pkgSess.Draft
	d.EffectiveWeeks = 4
	d.JPPerWeek = 5
	d.SKLRows = []domain.DraftSKLRow{{ID: "s1", TP: "TP 1", Materi: "Teks Laporan"}}
	d.ATPRows = []domain.DraftATPRow{{ID: "atp-1", Urutan: 1, TP: "TP 1", Materi: "Teks Laporan", TotalJP: 20, SummativeJP: 2, Semester: "Ganjil"}}
	_, _ = uc.SaveAssistantDraft(ctx, "guru-1", "GURU", pkgSess.SessionID, domain.SaveAssistantDraftRequest{Draft: d})

	// Paket masih draf -> ditolak
	if _, err := uc.CreateModulSessionFromATP(ctx, "guru-1", "Guru A", domain.CreateModulFromATPRequest{
		PackageSessionID: pkgSess.SessionID, ATPRowID: "atp-1", ModuleJP: 8, MeetingCount: 4, JPPerMeeting: 2,
	}); err == nil {
		t.Fatalf("expected error when creating modul from unapproved package")
	}

	// Setujui paket -> buat Modul 1 (8 JP = 4 x 2 JP @ 40 menit)
	if _, err := uc.ApproveAssistantSession(ctx, "guru-1", "GURU", pkgSess.SessionID); err != nil {
		t.Fatalf("ApproveAssistantSession package failed: %v", err)
	}
	m1, err := uc.CreateModulSessionFromATP(ctx, "guru-1", "Guru A", domain.CreateModulFromATPRequest{
		PackageSessionID: pkgSess.SessionID, ATPRowID: "atp-1", ModuleJP: 8, MeetingCount: 4, JPPerMeeting: 2,
	})
	if err != nil {
		t.Fatalf("create modul 1 failed: %v", err)
	}
	if len(m1.Draft.Pertemuan) != 4 || m1.Draft.Pertemuan[0].Menit != 80 || m1.ModulValidation == nil || !m1.ModulValidation.Valid {
		t.Fatalf("unexpected modul 1 structure/validation: mtgs=%+v val=%+v", m1.Draft.Pertemuan, m1.ModulValidation)
	}

	// Modul 2 (14 JP) -> 8 + 14 = 22 > 20 JP di ATP -> DITOLAK
	if _, err := uc.CreateModulSessionFromATP(ctx, "guru-1", "Guru A", domain.CreateModulFromATPRequest{
		PackageSessionID: pkgSess.SessionID, ATPRowID: "atp-1", ModuleJP: 14, MeetingCount: 7, JPPerMeeting: 2,
	}); err == nil {
		t.Fatalf("expected error when sibling modules exceed ATP max JP")
	}

	// Modul 2 (12 JP) -> 8 + 12 = 20 <= 20 JP -> BERHASIL
	if _, err := uc.CreateModulSessionFromATP(ctx, "guru-1", "Guru A", domain.CreateModulFromATPRequest{
		PackageSessionID: pkgSess.SessionID, ATPRowID: "atp-1", ModuleJP: 12, MeetingCount: 6, JPPerMeeting: 2,
	}); err != nil {
		t.Fatalf("create modul 2 (12 JP) failed: %v", err)
	}
}

func TestGenerateModulSection_UpdatesOnlyRequestedSectionAndExportsDocx(t *testing.T) {
	t.Setenv("KURIKULUM_EXPORT_DIR", t.TempDir())
	repo := newStubAssistantVersionRepo()
	repo.seedVerifiedCP("INF", "Informatika", "D")
	repo.seedVerifiedCalendar("2026/2027", "GANJIL", "2026-07-06", "2026-07-31") // 4 minggu efektif
	uc := NewUseCase(repo, &stubModulSectionAI{}, nil, nil, nil)
	ctx := context.Background()

	pkgSess, _ := uc.CreateAssistantSession(ctx, "guru-1", "Guru A", domain.CreateAssistantSessionRequest{
		DocType: domain.DocTypePaket, Mapel: "Informatika", Tingkat: "7",
	})
	d := pkgSess.Draft
	d.EffectiveWeeks = 4
	d.JPPerWeek = 2
	d.SKLRows = []domain.DraftSKLRow{{ID: "s1", TP: "TP 1", Materi: "Berpikir Komputasional"}}
	d.ATPRows = []domain.DraftATPRow{{ID: "atp-1", Urutan: 1, TP: "TP 1", Materi: "Berpikir Komputasional", TotalJP: 8, SummativeJP: 0, Semester: "Ganjil"}}
	_, _ = uc.SaveAssistantDraft(ctx, "guru-1", "GURU", pkgSess.SessionID, domain.SaveAssistantDraftRequest{Draft: d})
	_, _ = uc.ApproveAssistantSession(ctx, "guru-1", "GURU", pkgSess.SessionID)

	mod, err := uc.CreateModulSessionFromATP(ctx, "guru-1", "Guru A", domain.CreateModulFromATPRequest{
		PackageSessionID: pkgSess.SessionID, ATPRowID: "atp-1", ModuleJP: 4, MeetingCount: 2, JPPerMeeting: 2,
	})
	if err != nil {
		t.Fatalf("CreateModulSessionFromATP failed: %v", err)
	}

	// Generate per bagian satu per satu
	s1, err := uc.GenerateModulSection(ctx, "guru-1", "GURU", mod.SessionID, domain.GenerateModulSectionRequest{Section: domain.ModulSectionKomponenUtama})
	if err != nil || s1.Draft.Komponen.Model != "PBL" {
		t.Fatalf("komponen_utama failed: %v", err)
	}
	s2, err := uc.GenerateModulSection(ctx, "guru-1", "GURU", mod.SessionID, domain.GenerateModulSectionRequest{Section: domain.ModulSectionLangkahPertemuan, MeetingNumber: 1})
	if err != nil {
		t.Fatalf("langkah_pertemuan 1 failed: %v", err)
	}
	// JP/menit pertemuan 1 tidak berubah & pertemuan 2 tidak tertimpa!
	if s2.Draft.Pertemuan[0].JPNum != 2 || s2.Draft.Pertemuan[0].Menit != 80 || s2.Draft.Pertemuan[0].IntiMemahami == "" || s2.Draft.Pertemuan[1].IntiMemahami != "" {
		t.Fatalf("meeting 1 update must preserve JP/minutes and leave meeting 2 untouched: %+v", s2.Draft.Pertemuan)
	}
	_, _ = uc.GenerateModulSection(ctx, "guru-1", "GURU", mod.SessionID, domain.GenerateModulSectionRequest{Section: domain.ModulSectionPenilaianRefleksi})
	_, _ = uc.GenerateModulSection(ctx, "guru-1", "GURU", mod.SessionID, domain.GenerateModulSectionRequest{Section: domain.ModulSectionLampiranLKPD})
	s5, err := uc.GenerateModulSection(ctx, "guru-1", "GURU", mod.SessionID, domain.GenerateModulSectionRequest{Section: domain.ModulSectionLampiranRubrik})
	if err != nil || len(s5.Draft.RubrikList) != 1 || s5.Draft.Komponen.Model != "PBL" || len(s5.Draft.LKPDList) != 1 {
		t.Fatalf("rubrik update must not wipe other sections: %+v err=%v", s5.Draft, err)
	}

	// Setujui -> Final -> Simpan -> cek DOCX template bersih tanpa {{...}}
	if _, err := uc.ApproveAssistantSession(ctx, "guru-1", "GURU", mod.SessionID); err != nil {
		t.Fatalf("approve modul failed: %v", err)
	}
	if _, err := uc.FinalizeAssistantSession(ctx, "guru-1", "GURU", mod.SessionID); err != nil {
		t.Fatalf("finalize modul failed: %v", err)
	}
	saved, err := uc.SaveAssistantSession(ctx, "guru-1", "GURU", mod.SessionID)
	if err != nil || len(saved.Versions) == 0 {
		t.Fatalf("save modul failed: err=%v versions=%+v", err, saved.Versions)
	}
	docxRaw, err := os.ReadFile(saved.Versions[0].DocxPath)
	if err != nil {
		t.Fatalf("read exported docx: %v", err)
	}
	zr, err := zip.NewReader(bytes.NewReader(docxRaw), int64(len(docxRaw)))
	if err != nil {
		t.Fatalf("exported docx is not valid zip: %v", err)
	}
	for _, f := range zr.File {
		if !strings.HasSuffix(f.Name, ".xml") {
			continue
		}
		rc, _ := f.Open()
		b, _ := io.ReadAll(rc)
		_ = rc.Close()
		if bytes.Contains(b, []byte("{{")) || bytes.Contains(b, []byte("}}")) {
			t.Fatalf("exported modul docx (%s) still contains placeholder!", f.Name)
		}
	}
}

func TestSyncSessionMeetings_PreservesFase6JPAndDeepLearningActivities(t *testing.T) {
	t.Setenv("KURIKULUM_EXPORT_DIR", t.TempDir())
	repo := newStubAssistantVersionRepo()
	uc := NewUseCase(repo, &stubModulSectionAI{}, nil, nil, nil).(*useCase)
	ctx := context.Background()

	draft := domain.DraftRancangan{
		DocType: domain.DocTypeModulAjar,
		Title:   "Modul Ajar Bahasa Indonesia IX",
		ATPLink: &domain.ModulATPLink{
			ATPRowID:  "atp-bi-1",
			ATPMateri: "Teks Laporan Percobaan",
			ATPTP:     "Peserta didik mampu memahami struktur teks laporan percobaan",
		},
		Pertemuan: []domain.DraftPertemuan{
			{
				Nomor:            1,
				JPNum:            3,
				Menit:            120,
				Fokus:            "Identifikasi struktur teks",
				Tujuan:           "Mengenali tujuan dan struktur umum",
				Pendahuluan:      "Salam dan apersepsi singkat",
				IntiMemahami:     "Membaca contoh laporan",
				IntiMengaplikasi: "Diskusi kelompok memetakan struktur",
				IntiMerefleksi:   "Menulis simpulan mandiri",
				Penutup:          "Umpan balik dan doa",
				Asesmen:          "Observasi diskusi",
			},
		},
	}

	if got := domain.MeetingDurationMinutes(draft.Pertemuan[0]); got != 120 {
		t.Fatalf("expected duration 120 menit, got %d", got)
	}
	composed := domain.ComposeMeetingActivities(draft.Pertemuan[0])
	for _, want := range []string{"Pendahuluan:", "Inti - Memahami:", "Inti - Mengaplikasi:", "Inti - Merefleksi:", "Penutup:"} {
		if !strings.Contains(composed, want) {
			t.Fatalf("expected composed activities to include %q, got %q", want, composed)
		}
	}

	uc.syncSessionMeetings(ctx, "sess-f7", "doc-f7", draft)
	rows, err := repo.ListSessionMeetings(ctx, "sess-f7", "doc-f7")
	if err != nil {
		t.Fatalf("ListSessionMeetings failed: %v", err)
	}
	if len(rows) != 1 {
		t.Fatalf("expected 1 persisted meeting, got %d", len(rows))
	}
	if rows[0].JP != 3 {
		t.Fatalf("expected JP=3 from JPNum, got %d", rows[0].JP)
	}
	if rows[0].Material != "Teks Laporan Percobaan" {
		t.Fatalf("expected material fallback from ATPLink, got %q", rows[0].Material)
	}
	if !strings.Contains(rows[0].Activities, "Inti - Mengaplikasi: Diskusi kelompok memetakan struktur") {
		t.Fatalf("expected deep learning activities persisted, got %q", rows[0].Activities)
	}
}
