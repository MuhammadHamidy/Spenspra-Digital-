package domain

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestDraftRowAliasUnmarshal(t *testing.T) {
	canonicalSKL := `{"id":"skl-1","elemen":"Menyimak","materi":"Teks Deskripsi","tp":"Memahami isi teks","iktp":"Menyebutkan ciri teks","penilaian":"Tes tulis","profil_lulusan":["Penalaran kritis","Kolaborasi"]}`
	var skl1 DraftSKLRow
	if err := json.Unmarshal([]byte(canonicalSKL), &skl1); err != nil {
		t.Fatalf("unmarshal canonical skl failed: %v", err)
	}
	if skl1.ID != "skl-1" || skl1.Elemen != "Menyimak" || skl1.Materi != "Teks Deskripsi" ||
		skl1.TP != "Memahami isi teks" || skl1.IKTP != "Menyebutkan ciri teks" ||
		skl1.Penilaian != "Tes tulis" || len(skl1.ProfilLulusan) != 2 {
		t.Fatalf("unexpected canonical skl: %+v", skl1)
	}

	aliasSKL := `{"elemen_cp":"Membaca dan Memirsa","materi_pokok":"Teks Narasi","tujuan_pembelajaran":"Menganalisis alur","indikator":"Menentukan konflik","asesmen":"Observasi","dimensi":"Kreativitas, Komunikasi"}`
	var skl2 DraftSKLRow
	if err := json.Unmarshal([]byte(aliasSKL), &skl2); err != nil {
		t.Fatalf("unmarshal alias skl failed: %v", err)
	}
	if skl2.Elemen != "Membaca dan Memirsa" || skl2.Materi != "Teks Narasi" ||
		skl2.TP != "Menganalisis alur" || skl2.IKTP != "Menentukan konflik" ||
		skl2.Penilaian != "Observasi" || len(skl2.ProfilLulusan) != 2 {
		t.Fatalf("unexpected alias skl: %+v", skl2)
	}

	aliasATP := `{"no":"2","elemen_cp":"Menulis","materi_pokok":"Puisi Rakyat","tujuan_pembelajaran":["Menulis pantun","Menyunting rima"],"indikator_ketercapaian":"Menulis 2 bait pantun","teknik_penilaian":"Unjuk kerja","alokasi_jp":"16 JP","jp_sumatif":"2 JP","semester":"Ganjil"}`
	var atp DraftATPRow
	if err := json.Unmarshal([]byte(aliasATP), &atp); err != nil {
		t.Fatalf("unmarshal alias atp failed: %v", err)
	}
	if atp.Urutan != 2 || atp.Elemen != "Menulis" || atp.Materi != "Puisi Rakyat" ||
		atp.TP != "Menulis pantun; Menyunting rima" || atp.IKTP != "Menulis 2 bait pantun" ||
		atp.Penilaian != "Unjuk kerja" || atp.TotalJP != 16 || atp.SummativeJP != 2 ||
		atp.Semester != "Ganjil" {
		t.Fatalf("unexpected alias atp: %+v", atp)
	}
}

func TestApplyDraftPatchIgnoresBlankRows(t *testing.T) {
	blankPatch := &DraftRancanganPatch{
		SKLRows: []DraftSKLRow{{ID: "skl-1"}, {ID: "skl-2"}},
		ATPRows: []DraftATPRow{{ID: "atp-1", Urutan: 1}},
	}
	if HasProposal(blankPatch) {
		t.Fatalf("expected HasProposal=false for blank SKL/ATP rows")
	}

	existing := DraftRancangan{
		DocType: DocTypePaket,
		SKLRows: []DraftSKLRow{{ID: "skl-old", Elemen: "Menyimak", Materi: "Materi Lama"}},
		ATPRows: []DraftATPRow{{ID: "atp-old", Urutan: 1, Materi: "Materi Lama", TotalJP: 12}},
	}
	next, changed := ApplyDraftPatch(existing, blankPatch)
	if len(changed) != 0 {
		t.Fatalf("expected no changed sections, got %v", changed)
	}
	if len(next.SKLRows) != 1 || next.SKLRows[0].ID != "skl-old" {
		t.Fatalf("existing SKLRows should remain untouched, got %+v", next.SKLRows)
	}
	if len(next.ATPRows) != 1 || next.ATPRows[0].ID != "atp-old" {
		t.Fatalf("existing ATPRows should remain untouched, got %+v", next.ATPRows)
	}
}

func TestGuardAssistantReplyCatchesFalseCPAndDraftClaims(t *testing.T) {
	draftMissing := DraftRancangan{
		DocType: DocTypePaket,
		CP:      DraftCP{Status: "missing"},
	}
	reply1 := AssistantChatReply{
		Balasan: "Karena CP resmi sudah tersedia, saya telah menyusun kerangka 9 dokumen.",
		UsulanPerubahan: &DraftRancanganPatch{
			ATPRows: []DraftATPRow{{Materi: "Teks Deskripsi", TotalJP: 12}},
		},
	}
	GuardAssistantReply(&reply1, draftMissing)
	if !strings.Contains(reply1.Balasan, "BELUM masuk ke rancangan") {
		t.Fatalf("expected pending-proposal warning in reply: %s", reply1.Balasan)
	}
	if !strings.Contains(reply1.Balasan, "CP resmi untuk mata pelajaran ini belum tersedia") {
		t.Fatalf("expected CP warning in reply: %s", reply1.Balasan)
	}

	replyNegated := AssistantChatReply{
		Balasan: "CP resmi belum tersedia di sistem saat ini. Jika CP tersedia nanti, kita bisa langsung menyesuaikan.",
	}
	GuardAssistantReply(&replyNegated, draftMissing)
	if strings.Contains(replyNegated.Balasan, "Catatan sistem: CP resmi") {
		t.Fatalf("did not expect false-positive CP warning for negated/conditional text: %s", replyNegated.Balasan)
	}

	draftNeedsReview := DraftRancangan{
		DocType:       DocTypePaket,
		CP:            DraftCP{Status: "found"},
		CPNeedsReview: true,
	}
	replyReview := AssistantChatReply{
		Balasan: "CP resmi sudah tersedia untuk Anda gunakan.",
	}
	GuardAssistantReply(&replyReview, draftNeedsReview)
	if !strings.Contains(replyReview.Balasan, "CP resmi untuk mata pelajaran ini belum tersedia") {
		t.Fatalf("expected CP warning when CPNeedsReview=true: %s", replyReview.Balasan)
	}
}

func TestValidateProposalCompleteness_FlagsMissingATPSKLColumns(t *testing.T) {
	patch := &DraftRancanganPatch{
		ATPRows: []DraftATPRow{{Materi: "Teks Deskripsi"}},
		SKLRows: []DraftSKLRow{{Materi: "Teks Deskripsi", Elemen: "Menyimak"}},
	}
	issues := ValidateProposalCompleteness(patch, DocTypePaket)
	if len(issues) != 2 {
		t.Fatalf("expected 2 completeness issues, got %v", issues)
	}
	if !strings.Contains(issues[0], "Baris ATP #1") || !strings.Contains(issues[0], "Elemen CP") || !strings.Contains(issues[0], "Total JP") {
		t.Fatalf("unexpected ATP issue: %s", issues[0])
	}
	if !strings.Contains(issues[1], "Baris SKL #1") || !strings.Contains(issues[1], "Dimensi Profil Lulusan") {
		t.Fatalf("unexpected SKL issue: %s", issues[1])
	}
}

func TestApplyDraftPatch_PopulatesSKLFromATPWhenEmpty(t *testing.T) {
	base := DraftRancangan{DocType: DocTypePaket}
	patch := &DraftRancanganPatch{
		ATPRows: []DraftATPRow{
			{
				ID:          "atp-1",
				Urutan:      1,
				Elemen:      "Menyimak",
				Materi:      "Teks Deskripsi",
				TP:          "Menganalisis isi teks deskripsi dalam diskusi kelompok",
				IKTP:        "Mengidentifikasi informasi utama teks deskripsi",
				Penilaian:   "Observasi dan tes tulis",
				TotalJP:     16,
				SummativeJP: 2,
				Semester:    "Ganjil",
			},
		},
		SKLRows: []DraftSKLRow{{ID: "skl-1"}, {ID: "skl-2"}},
	}
	merged, changed := ApplyDraftPatch(base, patch)
	if len(merged.ATPRows) != 1 || len(merged.SKLRows) != 1 {
		t.Fatalf("expected 1 ATP and 1 derived SKL row, got atp=%d skl=%d", len(merged.ATPRows), len(merged.SKLRows))
	}
	skl := merged.SKLRows[0]
	if skl.Elemen != "Menyimak" || skl.Materi != "Teks Deskripsi" || skl.TP != merged.ATPRows[0].TP ||
		skl.IKTP != merged.ATPRows[0].IKTP || skl.Penilaian != merged.ATPRows[0].Penilaian || len(skl.ProfilLulusan) == 0 {
		t.Fatalf("derived SKL should copy all ATP fields and infer profil_lulusan, got %+v", skl)
	}
	foundSKL := false
	for _, c := range changed {
		if c == "skl" {
			foundSKL = true
		}
	}
	if !foundSKL {
		t.Fatalf("expected changed to include skl, got %v", changed)
	}

	// Pastikan SKL manual yang sudah ada TIDAK tertimpa saat patch hanya berisi ATP.
	manualBase := DraftRancangan{
		DocType: DocTypePaket,
		SKLRows: []DraftSKLRow{{ID: "skl-manual", Elemen: "BK", Materi: "Materi Manual", TP: "TP Manual", IKTP: "IKTP", Penilaian: "Tes", ProfilLulusan: []string{"Penalaran kritis"}}},
	}
	atpOnly := &DraftRancanganPatch{
		ATPRows: []DraftATPRow{{ID: "atp-1", Elemen: "Menulis", Materi: "Teks Narasi", TP: "Menulis narasi", IKTP: "Menulis 2 paragraf", Penilaian: "Unjuk kerja", TotalJP: 12}},
	}
	mergedManual, _ := ApplyDraftPatch(manualBase, atpOnly)
	if len(mergedManual.SKLRows) != 1 || mergedManual.SKLRows[0].ID != "skl-manual" {
		t.Fatalf("existing manual SKL must not be overwritten by ATP-only patch, got %+v", mergedManual.SKLRows)
	}
}

func TestBuildApplyProposalReport_NamesFilledAndEmptyFields(t *testing.T) {
	partial := DraftRancangan{
		DocType:        DocTypePaket,
		Identitas:      DraftIdentitas{Mapel: "Bahasa Indonesia", Tingkat: "7"},
		CP:             DraftCP{Status: "missing"},
		EffectiveWeeks: 18,
		JPPerWeek:      4,
		ATPRows:        []DraftATPRow{{ID: "atp-1", Materi: "Teks Deskripsi"}},
	}
	repPartial := BuildApplyProposalReport(partial, []string{"atp"})
	if !repPartial.Partial {
		t.Fatalf("expected partial=true for incomplete draft: %+v", repPartial)
	}
	if !strings.Contains(repPartial.SummaryMessage, "Terisi:") ||
		!strings.Contains(repPartial.SummaryMessage, "ATP (1 baris: materi)") ||
		!strings.Contains(repPartial.SummaryMessage, "Masih kosong") ||
		!strings.Contains(repPartial.SummaryMessage, "Baris Analisis SKL") {
		t.Fatalf("unexpected partial report message: %s", repPartial.SummaryMessage)
	}

	complete := DraftRancangan{
		DocType:        DocTypePaket,
		Identitas:      DraftIdentitas{Mapel: "Bahasa Indonesia", Tingkat: "7"},
		CP:             DraftCP{Status: "found"},
		EffectiveWeeks: 4,
		JPPerWeek:      4,
		ATPRows: []DraftATPRow{{
			ID: "atp-1", Elemen: "Menyimak", Materi: "Teks Deskripsi",
			TP: "TP 1", IKTP: "IKTP 1", Penilaian: "Tes", TotalJP: 16, SummativeJP: 2,
		}},
		SKLRows: []DraftSKLRow{{
			ID: "skl-1", Elemen: "Menyimak", Materi: "Teks Deskripsi",
			TP: "TP 1", IKTP: "IKTP 1", Penilaian: "Tes", ProfilLulusan: []string{"Penalaran kritis"},
		}},
	}
	repComplete := BuildApplyProposalReport(complete, []string{"atp", "skl"})
	if repComplete.Partial || !strings.Contains(repComplete.SummaryMessage, "Diterapkan lengkap") {
		t.Fatalf("expected complete report, got %+v", repComplete)
	}
}

func TestGuardAssistantReplyWithStage_RewritesFalseCPAndCatchesFalseDocCreated(t *testing.T) {
	draftMissing := DraftRancangan{
		DocType: DocTypePaket,
		CP:      DraftCP{Status: "missing"},
	}
	reply := AssistantChatReply{
		Balasan: "Karena CP resmi sudah tersedia, paket 9 dokumen sudah dibuat untuk Anda.",
	}
	GuardAssistantReplyWithStage(&reply, draftMissing, AssistantStageDraf)
	if strings.Contains(strings.ToLower(reply.Balasan), "cp resmi sudah tersedia") {
		t.Fatalf("false CP claim should be rewritten, got: %s", reply.Balasan)
	}
	if !strings.Contains(reply.Balasan, "CP resmi belum tersedia") {
		t.Fatalf("expected corrected CP phrasing, got: %s", reply.Balasan)
	}
	if !strings.Contains(reply.Balasan, "dokumen belum dibuat atau disimpan") {
		t.Fatalf("expected false document-created warning, got: %s", reply.Balasan)
	}
}

func TestShouldUseWebSearch_RulesAndSchoolDataLock(t *testing.T) {
	if !ShouldUseWebSearch("Cari berita terbaru kurikulum 2026", false, false) {
		t.Fatalf("expected latest news query to trigger web search")
	}
	if !ShouldUseWebSearch("Harga beras hari ini di Surabaya", false, false) {
		t.Fatalf("expected current price query to trigger web search")
	}
	if ShouldUseWebSearch("Jelaskan perbedaan teks deskripsi dan narasi", false, false) {
		t.Fatalf("expected general static question not to auto-trigger web search")
	}
	if !ShouldUseWebSearch("Jelaskan perbedaan teks deskripsi dan narasi", false, true) {
		t.Fatalf("expected explicit toggle to enable web search for general question")
	}
	// CP, JP, dan kalender sekolah WAJIB dikunci ke database walaupun explicit=true.
	for _, locked := range []string{
		"Apa teks CP resmi Bahasa Indonesia Fase D?",
		"Berapa minggu efektif kalender sekolah semester ini?",
		"Hitung alokasi JP efektif kelas 7",
	} {
		if ShouldUseWebSearch(locked, false, true) {
			t.Fatalf("expected web search disabled for school source-of-truth query: %q", locked)
		}
	}
}
