package usecase

import (
	"context"
	"testing"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
)

type stubPhase4AI struct {
	stubAIProvider
	reply domain.AssistantChatReply
}

func (s *stubPhase4AI) AssistantChat(_ context.Context, _ domain.AssistantChatInput) (domain.AssistantChatReply, domain.TokenUsage, bool, string, error) {
	return s.reply, domain.TokenUsage{TotalTokens: 42}, true, "", nil
}

func TestAssistantChat_ProposalNotAutoApplied_AndSKLATPSeparate(t *testing.T) {
	repo := newStubAssistantVersionRepo()
	repo.seedVerifiedCalendar("2026/2027", "GANJIL", "2026-07-06", "2026-09-11") // 10 minggu efektif (Senin-Jumat)
	aiMock := &stubPhase4AI{}
	uc := NewUseCase(repo, aiMock, nil, nil, nil)
	ctx := context.Background()

	sess, err := uc.CreateAssistantSession(ctx, "guru-1", "Guru A", domain.CreateAssistantSessionRequest{
		DocType:      domain.DocTypePaket,
		AcademicYear: "2026/2027",
		Semester:     "GANJIL",
		Mapel:        "Informatika",
		Tingkat:      "7",
	})
	if err != nil {
		t.Fatalf("CreateAssistantSession failed: %v", err)
	}

	// 1. Set manual SKL awal
	sklDraft := sess.Draft
	sklDraft.EffectiveWeeks = 10
	sklDraft.JPPerWeek = 2
	sklDraft.SKLRows = []domain.DraftSKLRow{
		{ID: "skl-1", Elemen: "BK", ProfilLulusan: []string{"Penalaran kritis"}, TP: "TP Awal", IKTP: "IKTP 1", Materi: "Pola", Penilaian: "Tes"},
	}
	afterSKL, err := uc.SaveAssistantDraft(ctx, "guru-1", "GURU", sess.SessionID, domain.SaveAssistantDraftRequest{Draft: sklDraft})
	if err != nil {
		t.Fatalf("SaveAssistantDraft SKL failed: %v", err)
	}

	// 2. AI mengirim usulan perubahan ATP saja -> rancangan TIDAK boleh berubah sebelum tombol "Pakai usulan ini"
	aiMock.reply = domain.AssistantChatReply{
		Balasan: "Ini usulan baris ATP untuk Anda tinjau.",
		UsulanPerubahan: &domain.DraftRancanganPatch{
			ATPRows: []domain.DraftATPRow{
				{ID: "atp-1", Urutan: 1, Elemen: "BK", TP: "TP Awal", Materi: "Pola", TotalJP: 20, SummativeJP: 2, Semester: "Ganjil"},
			},
		},
	}
	chatResp, err := uc.SendAssistantChat(ctx, "guru-1", "GURU", sess.SessionID, domain.AssistantChatRequest{
		Message: "Boleh usulkan ATP?",
	})
	if err != nil {
		t.Fatalf("SendAssistantChat failed: %v", err)
	}
	if len(chatResp.Draft.ATPRows) != 0 {
		t.Fatalf("draft ATP must NOT change before teacher clicks 'Pakai usulan ini', got %+v", chatResp.Draft.ATPRows)
	}
	if chatResp.ProposalMessageID == "" || chatResp.PendingProposal == nil {
		t.Fatalf("expected pending proposal returned in chat response")
	}

	// 3. Guru menekan "Pakai usulan ini" -> ATP terisi, SKL tidak tertimpa!
	applied, err := uc.ApplyAssistantProposal(ctx, "guru-1", "GURU", sess.SessionID, chatResp.ProposalMessageID)
	if err != nil {
		t.Fatalf("ApplyAssistantProposal failed: %v", err)
	}
	if len(applied.Draft.ATPRows) != 1 || applied.Draft.ATPRows[0].TotalJP != 20 {
		t.Fatalf("expected 1 applied ATP row, got %+v", applied.Draft.ATPRows)
	}
	if len(applied.Draft.SKLRows) != 1 || applied.Draft.SKLRows[0].TP != "TP Awal" {
		t.Fatalf("SKL rows must remain intact when ATP proposal is applied, got %+v", applied.Draft.SKLRows)
	}
	if applied.Allocation == nil || !applied.Allocation.CanGenerateDocuments {
		t.Fatalf("expected balanced 10x2=20 JP allocation after apply, got %+v", applied.Allocation)
	}

	// 4. Mengubah TP/materi di ATP -> menandai SKL, ATP, dan dokumen turunan perlu diperiksa
	changedDraft := applied.Draft
	changedDraft.ATPRows[0].Materi = "Pola Lanjutan"
	afterChange, err := uc.SaveAssistantDraft(ctx, "guru-1", "GURU", sess.SessionID, domain.SaveAssistantDraftRequest{Draft: changedDraft})
	if err != nil {
		t.Fatalf("SaveAssistantDraft after change failed: %v", err)
	}
	if !afterChange.Draft.SKLNeedsReview || !afterChange.Draft.ATPNeedsReview || !afterChange.Draft.DerivativesNeedRebuild {
		t.Fatalf("changing TP/materi must flag SKL, ATP, and derivatives for review: %+v", afterChange.Draft)
	}

	// 5. Usulan kedua diabaikan -> rancangan tetap tidak berubah
	aiMock.reply = domain.AssistantChatReply{
		Balasan: "Usulan cadangan.",
		UsulanPerubahan: &domain.DraftRancanganPatch{
			ATPRows: []domain.DraftATPRow{{ID: "atp-x", TP: "TP Lain", Materi: "Materi Lain", TotalJP: 10}},
		},
	}
	chat2, err := uc.SendAssistantChat(ctx, "guru-1", "GURU", sess.SessionID, domain.AssistantChatRequest{Message: "Coba ide lain"})
	if err != nil {
		t.Fatalf("SendAssistantChat 2 failed: %v", err)
	}
	dismissed, err := uc.DismissAssistantProposal(ctx, "guru-1", "GURU", sess.SessionID, chat2.ProposalMessageID)
	if err != nil {
		t.Fatalf("DismissAssistantProposal failed: %v", err)
	}
	if dismissed.Draft.ATPRows[0].Materi != "Pola Lanjutan" {
		t.Fatalf("dismissed proposal must not touch draft: %+v", dismissed.Draft.ATPRows)
	}
	_ = afterSKL
}
