package usecase

import (
	"context"
	"strings"
	"testing"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
)

func TestCPVerificationLifecycle_UnverifiedAndPendingBlockDocumentsButAllowChat(t *testing.T) {
	t.Setenv("KURIKULUM_EXPORT_DIR", t.TempDir())
	repo := newStubAssistantVersionRepo()
	repo.seedVerifiedCalendar("2026/2027", "GANJIL", "2026-07-06", "2026-07-31") // 4 minggu efektif
	// Seed CP lama buatan AI: belum_diverifikasi & nonaktif.
	repo.cpRefs["cp-bind-d-1"] = domain.CPReference{
		ID:                 "cp-bind-d-1",
		SubjectCode:        "BI",
		SubjectName:        "Bahasa Indonesia",
		Fase:               "D",
		Elemen:             "Menyimak",
		CPText:             "Ringkasan lama buatan AI",
		SourceRef:          "Kepka BSKAP 046/H/KR/2025",
		VerificationStatus: domain.CPStatusBelumDiverifikasi,
		IsActive:           false,
	}

	aiMock := &stubPhase4AI{reply: domain.AssistantChatReply{Balasan: "Anda bisa mulai dari observasi teks di lingkungan sekolah."}}
	uc := NewUseCase(repo, aiMock, nil, nil, nil)
	ctx := context.Background()

	// 1. Sesi baru guru melihat CP "missing" (CP belum tersedia), bukan ringkasan AI.
	sess, err := uc.CreateAssistantSession(ctx, "guru-1", "Guru BI", domain.CreateAssistantSessionRequest{
		DocType: domain.DocTypePaket,
		Mapel:   "Bahasa Indonesia",
		Tingkat: "9",
	})
	if err != nil {
		t.Fatalf("CreateAssistantSession failed: %v", err)
	}
	if sess.Draft.CP.Status != "missing" || sess.Draft.CP.Text != "" {
		t.Fatalf("expected CP missing when only unverified seed exists, got %+v", sess.Draft.CP)
	}

	// 2. Guru tetap boleh ngobrol saat CP belum tersedia.
	chatRes, err := uc.SendAssistantChat(ctx, "guru-1", "GURU", sess.SessionID, domain.AssistantChatRequest{
		Message: "Beri ide proyek teks laporan untuk kelas IX.",
	})
	if err != nil || strings.TrimSpace(chatRes.Balasan) == "" {
		t.Fatalf("expected chat allowed even when CP missing, err=%v res=%+v", err, chatRes)
	}

	// 3. Lengkapi rancangan dengan JP cocok (4 x 5 = 20 JP), tetapi CP belum tersedia -> Approve wajib ditolak.
	d := sess.Draft
	d.EffectiveWeeks = 4
	d.JPPerWeek = 5
	d.SKLRows = []domain.DraftSKLRow{{ID: "s1", TP: "TP 1", Materi: "Teks Laporan"}}
	d.ATPRows = []domain.DraftATPRow{{ID: "a1", Urutan: 1, TP: "TP 1", Materi: "Teks Laporan", TotalJP: 20, SummativeJP: 2, Semester: "Ganjil"}}
	_, _ = uc.SaveAssistantDraft(ctx, "guru-1", "GURU", sess.SessionID, domain.SaveAssistantDraftRequest{Draft: d})
	if _, err := uc.ApproveAssistantSession(ctx, "guru-1", "GURU", sess.SessionID); err == nil {
		t.Fatalf("expected ApproveAssistantSession blocked while CP unavailable")
	}

	// 4. Admin mengimpor CP resmi -> otomatis berstatus "menunggu_verifikasi" & nonaktif!
	imported, err := uc.ImportCPReferences(ctx, "ADMIN", domain.ImportCPReferencesRequest{
		Items: []domain.ImportCPReferenceItem{
			{
				ID:          "cp-bi-d-official-1",
				SubjectCode: "BI",
				SubjectName: "Bahasa Indonesia",
				Fase:        "D",
				Elemen:      "Menyimak",
				CPText:      "Teks resmi persis dari PDF lampiran Kepka 046/H/KR/2025.",
				SourceRef:   "Kepka BSKAP 046/H/KR/2025",
				SourcePage:  "42",
			},
		},
	})
	if err != nil {
		t.Fatalf("ImportCPReferences failed: %v", err)
	}
	if len(imported) != 1 || imported[0].VerificationStatus != domain.CPStatusMenungguVerifikasi || imported[0].IsActive {
		t.Fatalf("expected imported CP to be menunggu_verifikasi and inactive, got %+v", imported)
	}

	// Saat masih menunggu_verifikasi, guru tetap belum melihat CP aktif dan Approve tetap ditolak.
	if _, err := uc.ApproveAssistantSession(ctx, "guru-1", "GURU", sess.SessionID); err == nil {
		t.Fatalf("expected ApproveAssistantSession blocked while CP is menunggu_verifikasi")
	}

	// 5. Guru biasa dilarang memverifikasi CP; Admin bisa melihat semua status dan memverifikasi.
	if _, err := uc.VerifyCPReferences(ctx, "guru-1", "GURU", "Guru BI", domain.VerifyCPReferencesRequest{IDs: []string{"cp-bi-d-official-1"}}); err == nil {
		t.Fatalf("expected non-admin VerifyCPReferences forbidden")
	}
	allAdmin, err := uc.ListAdminCPReferences(ctx, "ADMIN", "BI", "", "D", domain.CPStatusMenungguVerifikasi)
	if err != nil || len(allAdmin) != 1 {
		t.Fatalf("expected 1 pending CP for admin, got %+v err=%v", allAdmin, err)
	}
	verified, err := uc.VerifyCPReferences(ctx, "adm-1", "ADMIN", "Admin Kurikulum", domain.VerifyCPReferencesRequest{IDs: []string{"cp-bi-d-official-1"}})
	if err != nil || len(verified) != 1 || verified[0].VerificationStatus != domain.CPStatusTerverifikasi || !verified[0].IsActive {
		t.Fatalf("expected verified & active CP, got %+v err=%v", verified, err)
	}

	// 6. Setelah terverifikasi, sesi otomatis mendapat CP resmi + nomor halaman dan Approve berhasil!
	refreshed, err := uc.GetAssistantSession(ctx, "guru-1", "GURU", sess.SessionID)
	if err != nil || refreshed.Draft.CP.Status != "found" || !strings.Contains(refreshed.Draft.CP.Ref, "hal. 42") {
		t.Fatalf("expected verified CP with page ref loaded, got %+v err=%v", refreshed.Draft.CP, err)
	}
	if _, err := uc.ApproveAssistantSession(ctx, "guru-1", "GURU", sess.SessionID); err != nil {
		t.Fatalf("expected ApproveAssistantSession to succeed after CP verified, got %v", err)
	}
}

func TestOldCPDraft_FlaggedNeedsReviewAndBlocked(t *testing.T) {
	repo := newStubAssistantVersionRepo()
	uc := NewUseCase(repo, &stubPhase4AI{}, nil, nil, nil)
	ctx := context.Background()

	sess, _ := uc.CreateAssistantSession(ctx, "guru-1", "Guru", domain.CreateAssistantSessionRequest{
		DocType: domain.DocTypePaket, Mapel: "Matematika", Tingkat: "8",
	})
	rawSess, _ := uc.GetAISession(ctx, "guru-1", "GURU", sess.SessionID)
	// Simulasikan sesi lama di DB yang sudah menyimpan CP buatan AI & berstatus disetujui
	rawSess.Stage = domain.AssistantStageDisetujui
	rawSess.DraftValuesJSON = []byte(`{"doc_type":"PAKET_PERANGKAT","identitas":{"mapel":"Matematika","tingkat":"8"},"cp":{"status":"found","ref":"Lama","text":"Teks CP lama belum diverifikasi"},"effective_weeks":18,"jp_per_week":5,"skl_rows":[{"id":"s1","tp":"t","materi":"m"}],"atp_rows":[{"id":"a1","tp":"t","materi":"m","total_jp":90,"summative_jp":0}]}`)
	_ = repo.UpdateAISession(ctx, rawSess)

	loaded, err := uc.GetAssistantSession(ctx, "guru-1", "GURU", sess.SessionID)
	if err != nil {
		t.Fatalf("GetAssistantSession failed: %v", err)
	}
	if !loaded.Draft.CPNeedsReview || loaded.Draft.CP.Status != "missing" || loaded.Stage != domain.AssistantStagePerluDibuatUlang {
		t.Fatalf("expected old CP flagged cp_needs_review=true, missing, perlu_dibuat_ulang; got stage=%s cp=%+v needsReview=%v",
			loaded.Stage, loaded.Draft.CP, loaded.Draft.CPNeedsReview)
	}
	if _, err := uc.GeneratePackageForSession(ctx, "guru-1", "GURU", sess.SessionID); err == nil {
		t.Fatalf("expected GeneratePackageForSession blocked for old unverified CP")
	}
}

func TestEffectiveWeeksZero_BlocksPackageApprovalAndGeneration(t *testing.T) {
	repo := newStubAssistantVersionRepo()
	repo.seedVerifiedCP("MAT", "Matematika", "D")
	uc := NewUseCase(repo, &stubPhase4AI{}, nil, nil, nil)
	ctx := context.Background()

	sess, _ := uc.CreateAssistantSession(ctx, "guru-1", "Guru", domain.CreateAssistantSessionRequest{
		DocType: domain.DocTypePaket, Mapel: "Matematika", Tingkat: "8",
	})
	d := sess.Draft
	d.EffectiveWeeks = 0
	d.JPPerWeek = 5
	d.SKLRows = []domain.DraftSKLRow{{ID: "s1", TP: "TP 1", Materi: "Aljabar"}}
	d.ATPRows = []domain.DraftATPRow{{ID: "a1", Urutan: 1, TP: "TP 1", Materi: "Aljabar", TotalJP: 10, SummativeJP: 0}}
	_, _ = uc.SaveAssistantDraft(ctx, "guru-1", "GURU", sess.SessionID, domain.SaveAssistantDraftRequest{Draft: d})

	if _, err := uc.ApproveAssistantSession(ctx, "guru-1", "GURU", sess.SessionID); err == nil || !strings.Contains(strings.ToLower(err.Error()), "kalender") {
		t.Fatalf("expected explicit kalender error when effective_weeks=0, got %v", err)
	}
	folder := domain.BuildDocumentFolderPath(domain.DraftRancangan{
		DocType:   domain.DocTypePaket,
		Version:   2,
		Identitas: domain.DraftIdentitas{Tahun: "2026-2027", Semester: "Ganjil", Mapel: "Matematika", Tingkat: "8"},
	})
	if folder != "Perangkat Ajar / 2026-2027 / Ganjil / Matematika / Kelas VIII / v2" {
		t.Fatalf("unexpected Paket folder path: %q", folder)
	}
}

func TestGuardAssistantReply_PreventsFalseCompletionClaims(t *testing.T) {
	// 1. Rancangan kosong & tanpa usulan, tetapi AI mengklaim "sudah saya buat"
	emptyDraft := domain.DraftRancangan{
		DocType:        domain.DocTypePaket,
		CP:             domain.DraftCP{Status: "missing"},
		EffectiveWeeks: 0,
	}
	reply1 := domain.AssistantChatReply{
		Balasan: "Rancangan ATP sudah saya buat dan CP sudah tersedia serta kalender sudah siap.",
	}
	domain.GuardAssistantReply(&reply1, emptyDraft)
	for _, want := range []string{"masih kosong", "CP resmi", "kalender pendidikan"} {
		if !strings.Contains(strings.ToLower(reply1.Balasan), strings.ToLower(want)) {
			t.Fatalf("expected guard note containing %q, got %q", want, reply1.Balasan)
		}
	}

	// 2. Ada usulan_perubahan yang belum ditekan guru -> ingatkan tombol "Pakai usulan ini"
	title := "Paket Uji"
	reply2 := domain.AssistantChatReply{
		Balasan:         "Baris ATP sudah saya masukkan ke rancangan.",
		UsulanPerubahan: &domain.DraftRancanganPatch{Title: &title},
	}
	domain.GuardAssistantReply(&reply2, emptyDraft)
	if !strings.Contains(reply2.Balasan, "Pakai usulan ini") {
		t.Fatalf("expected reminder about Pakai usulan ini, got %q", reply2.Balasan)
	}
}
