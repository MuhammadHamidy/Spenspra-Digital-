package usecase

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
)

func (u *useCase) modulSectionAI() domain.ModulSectionAIProvider {
	if p, ok := u.aiProvider.(domain.ModulSectionAIProvider); ok {
		return p
	}
	return nil
}

func (u *useCase) sumSiblingModulesJP(ctx context.Context, guruID, packageSessionID, atpRowID, excludeSessionID string) int {
	if strings.TrimSpace(packageSessionID) == "" || strings.TrimSpace(atpRowID) == "" {
		return 0
	}
	sessions, err := u.repo.ListAISessions(ctx, guruID, "", "", 100)
	if err != nil {
		return 0
	}
	total := 0
	for _, s := range sessions {
		if s.ID == excludeSessionID {
			continue
		}
		if !strings.EqualFold(s.DocType, domain.DocTypeModulAjar) {
			continue
		}
		d := parseAssistantDraft(s.DraftValuesJSON)
		if d.ATPLink == nil {
			continue
		}
		if d.ATPLink.PackageSessionID == packageSessionID && d.ATPLink.ATPRowID == atpRowID {
			total += d.ATPLink.ModuleJP
		}
	}
	return total
}

func (u *useCase) CreateModulSessionFromATP(
	ctx context.Context,
	actorID, actorName string,
	req domain.CreateModulFromATPRequest,
) (*domain.AssistantSessionResponse, error) {
	pkgSessID := strings.TrimSpace(req.PackageSessionID)
	rowID := strings.TrimSpace(req.ATPRowID)
	if pkgSessID == "" || rowID == "" {
		return nil, errors.New("sesi paket dan baris ATP wajib dipilih")
	}

	pkgSess, err := u.repo.GetAISessionByID(ctx, pkgSessID)
	if err != nil || pkgSess == nil {
		return nil, errors.New("sesi paket perangkat ajar tidak ditemukan")
	}
	if !strings.EqualFold(pkgSess.GuruID, actorID) {
		return nil, errors.New("akses ditolak: sesi paket ini milik guru lain")
	}
	stage := strings.ToLower(strings.TrimSpace(pkgSess.Stage))
	if stage != domain.AssistantStageDisetujui && stage != domain.AssistantStageDibuat {
		return nil, errors.New("Modul Ajar hanya dapat dibuat setelah paket perangkat disetujui")
	}

	pkgDraft := parseAssistantDraft(pkgSess.DraftValuesJSON)
	var targetRow *domain.DraftATPRow
	for i := range pkgDraft.ATPRows {
		if pkgDraft.ATPRows[i].ID == rowID {
			targetRow = &pkgDraft.ATPRows[i]
			break
		}
	}
	if targetRow == nil {
		return nil, errors.New("baris ATP yang dipilih tidak ditemukan di dalam paket")
	}

	minutesPerJP := configuredMinutesPerJP()
	siblingJP := u.sumSiblingModulesJP(ctx, pkgSess.GuruID, pkgSessID, rowID, "")
	remaining := targetRow.TotalJP - siblingJP
	if targetRow.TotalJP > 0 && remaining <= 0 {
		return nil, fmt.Errorf("alokasi JP pada baris ATP '%s' (%d JP) sudah seluruhnya terpakai oleh modul lain", targetRow.Materi, targetRow.TotalJP)
	}

	moduleJP := req.ModuleJP
	if moduleJP <= 0 {
		if remaining > 0 && remaining < 8 {
			moduleJP = remaining
		} else if remaining > 0 {
			moduleJP = 8
		} else {
			moduleJP = 4
		}
	}
	if targetRow.TotalJP > 0 && siblingJP+moduleJP > targetRow.TotalJP {
		return nil, fmt.Errorf("total JP semua modul pada materi '%s' (%d + %d = %d JP) melebihi alokasi di ATP (%d JP)", targetRow.Materi, siblingJP, moduleJP, siblingJP+moduleJP, targetRow.TotalJP)
	}

	jpPerMeeting := req.JPPerMeeting
	if jpPerMeeting <= 0 {
		jpPerMeeting = 2
	}
	meetingCount := req.MeetingCount
	if meetingCount <= 0 {
		if moduleJP%jpPerMeeting == 0 {
			meetingCount = moduleJP / jpPerMeeting
		} else {
			meetingCount = 1
			jpPerMeeting = moduleJP
		}
	}

	meetings := make([]domain.DraftPertemuan, 0, meetingCount)
	assignedJP := 0
	for i := 1; i <= meetingCount; i++ {
		jp := jpPerMeeting
		if i == meetingCount && assignedJP+jp != moduleJP {
			jp = moduleJP - assignedJP
		}
		if jp <= 0 {
			return nil, errors.New("jumlah pertemuan tidak sesuai dengan JP modul ajar")
		}
		assignedJP += jp
		menit := jp * minutesPerJP
		intro := 15
		closing := 10
		if menit <= 40 {
			intro = 10
			closing = 5
		}
		core := menit - intro - closing
		meetings = append(meetings, domain.DraftPertemuan{
			Nomor:            i,
			JP:               fmt.Sprintf("%d JP", jp),
			JPNum:            jp,
			Menit:            menit,
			MenitPendahuluan: intro,
			MenitInti:        core,
			MenitPenutup:     closing,
			Fokus:            fmt.Sprintf("Pertemuan %d: %s", i, targetRow.Materi),
			Materi:           targetRow.Materi,
		})
	}

	topik := strings.TrimSpace(req.Topik)
	if topik == "" {
		topik = targetRow.Materi
	}

	ident := pkgDraft.Identitas
	ident.Topik = topik
	ident.JP = fmt.Sprintf("%d JP (%d Pertemuan)", moduleJP, len(meetings))
	if strings.TrimSpace(ident.Guru) == "" {
		ident.Guru = strings.TrimSpace(actorName)
	}

	draft := domain.DraftRancangan{
		DocType:        domain.DocTypeModulAjar,
		Title:          fmt.Sprintf("Modul Ajar - %s", topik),
		Version:        1,
		JPPerWeek:      pkgDraft.JPPerWeek,
		EffectiveWeeks: pkgDraft.EffectiveWeeks,
		Identitas:      ident,
		CP:             pkgDraft.CP,
		ATPLink: &domain.ModulATPLink{
			PackageSessionID: pkgSessID,
			ATPRowID:         targetRow.ID,
			ATPMateri:        targetRow.Materi,
			ATPTP:            targetRow.TP,
			ATPIKTP:          targetRow.IKTP,
			ATPMaxJP:         targetRow.TotalJP,
			ATPSummativeJP:   targetRow.SummativeJP,
			ModuleJP:         moduleJP,
			MinutesPerJP:     minutesPerJP,
		},
		Tujuan: targetRow.TP,
		Komponen: domain.DraftKomponen{
			ProfilLulusan: targetRow.ProfilLulusan,
		},
		Pertemuan:  meetings,
		LKPDList:   []domain.DraftLKPDItem{},
		RubrikList: []domain.DraftRubrikItem{},
		Pengesahan: pkgDraft.Pengesahan,
	}

	if val := domain.BuildModulValidation(draft, siblingJP); val != nil && !val.Valid {
		return nil, fmt.Errorf("validasi JP/menit modul ajar gagal: %s", strings.Join(val.Errors, "; "))
	}

	welcome := domain.AssistantChatMessage{
		ID:        newID("msg"),
		Role:      "ai",
		Text:      fmt.Sprintf("Modul Ajar untuk materi \"%s\" (%d JP, %d pertemuan) siap disusun per bagian. Gunakan tombol \"Susun Bagian Ini\" di panel kanan atau diskusikan idenya di sini.", topik, moduleJP, len(meetings)),
		CreatedAt: time.Now(),
	}
	msgsBytes, _ := json.Marshal([]domain.AssistantChatMessage{welcome})
	draftBytes, _ := json.Marshal(draft)
	now := time.Now()
	sess := &domain.AISession{
		ID:              newID("asst"),
		GuruID:          strings.TrimSpace(actorID),
		GuruName:        ident.Guru,
		DocType:         domain.DocTypeModulAjar,
		AcademicYear:    pkgSess.AcademicYear,
		Semester:        pkgSess.Semester,
		SubjectCode:     ident.MapelKode,
		SubjectName:     ident.Mapel,
		GradeLevel:      ident.Tingkat,
		Topic:           topik,
		Stage:           domain.AssistantStageDraf,
		MessagesJSON:    msgsBytes,
		DecisionsJSON:   json.RawMessage(`{}`),
		DraftValuesJSON: draftBytes,
		CreatedAt:       now,
		UpdatedAt:       now,
	}
	if err := u.repo.CreateAISession(ctx, sess); err != nil {
		return nil, err
	}
	u.syncSessionMeetings(ctx, sess.ID, "", draft)

	quota, _ := u.GetAIQuota(ctx, actorID)
	return u.buildAssistantResponse(ctx, sess, quota), nil
}

func (u *useCase) GenerateModulSection(
	ctx context.Context,
	actorID, actorRole, sessionID string,
	req domain.GenerateModulSectionRequest,
) (*domain.AssistantSessionResponse, error) {
	sess, err := u.GetAISession(ctx, actorID, actorRole, sessionID)
	if err != nil {
		return nil, err
	}
	if isLockedStage(sess.Stage) {
		return nil, domain.ErrStageLocked
	}
	section, err := domain.NormalizeModulSection(req.Section)
	if err != nil {
		return nil, err
	}
	prov := u.modulSectionAI()
	if prov == nil {
		return nil, errors.New("layanan penyusun bagian modul tidak tersedia")
	}

	draft := parseAssistantDraft(sess.DraftValuesJSON)
	minutesPerJP := configuredMinutesPerJP()
	if draft.ATPLink != nil && draft.ATPLink.MinutesPerJP > 0 {
		minutesPerJP = draft.ATPLink.MinutesPerJP
	}

	sesiCopy := sess.ID
	var out domain.GenerateModulSectionOutput
	_, _, _, _, quota, execErr := u.reserveAndExecuteAI(
		ctx,
		actorID,
		&sesiCopy,
		domain.AIActionIsiTemplate,
		func(callCtx context.Context, _ string) (domain.TokenUsage, bool, error) {
			res, usage, okAI, _, gErr := prov.GenerateModulSection(callCtx, domain.GenerateModulSectionInput{
				Section:       section,
				MeetingNumber: req.MeetingNumber,
				Instruction:   strings.TrimSpace(req.Instruction),
				Draft:         draft,
				MinutesPerJP:  minutesPerJP,
			})
			out = res
			return usage, okAI, gErr
		},
	)
	if execErr != nil {
		return nil, execErr
	}

	// Terapkan HANYA bagian yang diminta — tidak pernah menimpa bagian lain atau mengubah JP/menit!
	switch section {
	case domain.ModulSectionKomponenUtama:
		if out.Komponen != nil {
			draft.Komponen = *out.Komponen
		}
	case domain.ModulSectionLangkahPertemuan:
		if len(out.Pertemuan) > 0 {
			byNo := make(map[int]domain.DraftPertemuan, len(out.Pertemuan))
			for _, m := range out.Pertemuan {
				byNo[m.Nomor] = m
			}
			for i := range draft.Pertemuan {
				no := draft.Pertemuan[i].Nomor
				if req.MeetingNumber > 0 && no != req.MeetingNumber {
					continue
				}
				upd, ok := byNo[no]
				if !ok {
					continue
				}
				// Pertahankan JP, JPNum, Menit, dan pembagian menit yang divalidasi kode!
				draft.Pertemuan[i].Fokus = upd.Fokus
				draft.Pertemuan[i].Tujuan = upd.Tujuan
				draft.Pertemuan[i].Materi = upd.Materi
				draft.Pertemuan[i].Pendahuluan = upd.Pendahuluan
				draft.Pertemuan[i].IntiMemahami = upd.IntiMemahami
				draft.Pertemuan[i].IntiMengaplikasi = upd.IntiMengaplikasi
				draft.Pertemuan[i].IntiMerefleksi = upd.IntiMerefleksi
				draft.Pertemuan[i].Penutup = upd.Penutup
				if strings.TrimSpace(upd.Kegiatan) != "" {
					draft.Pertemuan[i].Kegiatan = upd.Kegiatan
				} else {
					draft.Pertemuan[i].Kegiatan = fmt.Sprintf("Pendahuluan: %s | Inti: %s; %s; %s | Penutup: %s",
						upd.Pendahuluan, upd.IntiMemahami, upd.IntiMengaplikasi, upd.IntiMerefleksi, upd.Penutup)
				}
				if strings.TrimSpace(upd.Asesmen) != "" {
					draft.Pertemuan[i].Asesmen = upd.Asesmen
				}
			}
		}
	case domain.ModulSectionPenilaianRefleksi:
		if out.Asesmen != nil {
			draft.Asesmen.Diagnostik = out.Asesmen.Diagnostik
			draft.Asesmen.Formatif = out.Asesmen.Formatif
			draft.Asesmen.Sumatif = out.Asesmen.Sumatif
			draft.Asesmen.RefleksiGuru = out.Asesmen.RefleksiGuru
			draft.Asesmen.RefleksiSiswa = out.Asesmen.RefleksiSiswa
		}
	case domain.ModulSectionLampiranLKPD:
		if len(out.LKPDList) > 0 {
			draft.LKPDList = out.LKPDList
			first := out.LKPDList[0]
			draft.LKPD = domain.DraftLKPD{
				Judul:    first.Judul,
				Bacaan:   first.Bacaan,
				Petunjuk: first.Petunjuk,
				Tugas:    first.Tugas,
			}
		}
	case domain.ModulSectionLampiranRubrik:
		if len(out.RubrikList) > 0 {
			draft.RubrikList = out.RubrikList
		}
	}

	draftBytes, _ := json.Marshal(draft)
	sess.DraftValuesJSON = draftBytes
	if sess.Stage == "" || sess.Stage == domain.AssistantStageObrolan {
		sess.Stage = domain.AssistantStageDraf
	}
	sess.UpdatedAt = time.Now()
	if err := u.repo.UpdateAISession(ctx, sess); err != nil {
		return nil, err
	}
	docID := ""
	if sess.DocumentID != nil {
		docID = *sess.DocumentID
	}
	u.syncSessionMeetings(ctx, sess.ID, docID, draft)

	if quota == nil {
		quota, _ = u.GetAIQuota(ctx, actorID)
	}
	return u.buildAssistantResponse(ctx, sess, quota), nil
}
