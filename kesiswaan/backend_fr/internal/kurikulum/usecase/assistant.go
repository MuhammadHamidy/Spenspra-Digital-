package usecase

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
)

func (u *useCase) assistantRepo() domain.AssistantRepository {
	if ar, ok := u.repo.(domain.AssistantRepository); ok {
		return ar
	}
	return nil
}

func (u *useCase) assistantAI() domain.AssistantAIProvider {
	if ai, ok := u.aiProvider.(domain.AssistantAIProvider); ok {
		return ai
	}
	return nil
}

func parseAssistantMessages(raw json.RawMessage) []domain.AssistantChatMessage {
	if len(raw) == 0 {
		return []domain.AssistantChatMessage{}
	}
	var out []domain.AssistantChatMessage
	if err := json.Unmarshal(raw, &out); err != nil {
		return []domain.AssistantChatMessage{}
	}
	return out
}

func parseAssistantDraft(raw json.RawMessage) domain.DraftRancangan {
	var d domain.DraftRancangan
	if len(raw) > 0 {
		_ = json.Unmarshal(raw, &d)
	}
	if d.Pertemuan == nil {
		d.Pertemuan = []domain.DraftPertemuan{}
	}
	if d.DocType == "" {
		d.DocType = domain.DocTypeModulAjar
	}
	if d.Version <= 0 {
		d.Version = 1
	}
	return d
}

func countUserTurns(messages []domain.AssistantChatMessage) int {
	n := 0
	for _, m := range messages {
		if strings.EqualFold(m.Role, "guru") || strings.EqualFold(m.Role, "user") {
			n++
		}
	}
	return n
}

func extractJPNumber(raw string) int {
	var digits strings.Builder
	for _, r := range raw {
		if r >= '0' && r <= '9' {
			digits.WriteRune(r)
		} else if digits.Len() > 0 {
			break
		}
	}
	if n, err := strconv.Atoi(digits.String()); err == nil && n > 0 {
		return n
	}
	return 2
}

func (u *useCase) applyOfficialCPFromDB(ctx context.Context, draft *domain.DraftRancangan) {
	if draft == nil {
		return
	}
	mapel := strings.TrimSpace(draft.Identitas.Mapel)
	if mapel == "" {
		draft.CP = domain.DraftCP{Status: "empty"}
		return
	}
	ar := u.assistantRepo()
	if ar == nil {
		draft.CP = domain.DraftCP{Status: "missing"}
		return
	}
	fase := strings.TrimSpace(draft.Identitas.Fase)
	if fase == "" {
		fase = "D"
	}
	refs, err := ar.ListCPReferences(ctx, draft.Identitas.MapelKode, mapel, fase)
	if err != nil || len(refs) == 0 {
		hadOldCP := draft.CP.Status == "found" || strings.TrimSpace(draft.CP.Text) != ""
		if hadOldCP {
			draft.CPNeedsReview = true
			draft.DerivativesNeedRebuild = true
			draft.ReviewNote = "CP lama belum diverifikasi. Perlu diperiksa dan menunggu CP resmi terverifikasi sebelum membuat dokumen."
		}
		draft.CP = domain.DraftCP{
			Status: "missing",
			Ref:    "",
			Text:   "",
			Elemen: "",
		}
		return
	}
	elems := make([]string, 0, len(refs))
	var combined strings.Builder
	for i, r := range refs {
		if strings.TrimSpace(r.Elemen) != "" {
			elems = append(elems, r.Elemen)
			combined.WriteString(r.Elemen + ": ")
		}
		combined.WriteString(strings.TrimSpace(r.CPText))
		if i < len(refs)-1 {
			combined.WriteString("\n")
		}
	}
	refLabel := strings.TrimSpace(refs[0].SourceRef)
	if p := strings.TrimSpace(refs[0].SourcePage); p != "" {
		refLabel += ", hal. " + p
	}
	draft.CP = domain.DraftCP{
		Status: "found",
		Ref:    refLabel,
		Text:   combined.String(),
		Elemen: strings.Join(elems, ", "),
	}
	draft.CPNeedsReview = false
	if draft.Identitas.MapelKode == "" {
		draft.Identitas.MapelKode = refs[0].SubjectCode
	}
}

func (u *useCase) syncSessionMeetings(ctx context.Context, sessionID, docID string, draft domain.DraftRancangan) {
	ar := u.assistantRepo()
	if ar == nil {
		return
	}
	now := time.Now()
	var sidPtr, didPtr *string
	if strings.TrimSpace(sessionID) != "" {
		s := strings.TrimSpace(sessionID)
		sidPtr = &s
	}
	if strings.TrimSpace(docID) != "" {
		d := strings.TrimSpace(docID)
		didPtr = &d
	}
	rows := make([]domain.DocumentMeeting, 0, len(draft.Pertemuan))
	for i, m := range draft.Pertemuan {
		no := m.Nomor
		if no <= 0 {
			no = i + 1
		}
		jp := domain.ParseMeetingJP(m)
		if jp <= 0 {
			jp = extractJPNumber(m.JP)
		}
		material := strings.TrimSpace(m.Materi)
		if material == "" && draft.ATPLink != nil {
			material = strings.TrimSpace(draft.ATPLink.ATPMateri)
		}
		if material == "" {
			material = strings.TrimSpace(draft.Identitas.Topik)
		}
		rows = append(rows, domain.DocumentMeeting{
			ID:            fmt.Sprintf("mtg-%s-%d", sessionID, no),
			SessionID:     sidPtr,
			DocumentID:    didPtr,
			MeetingNumber: no,
			JP:            jp,
			Focus:         strings.TrimSpace(m.Fokus),
			Objective:     strings.TrimSpace(m.Tujuan),
			Material:      material,
			Activities:    domain.ComposeMeetingActivities(m),
			Assessment:    strings.TrimSpace(m.Asesmen),
			CreatedAt:     now,
			UpdatedAt:     now,
		})
	}
	_ = ar.ReplaceSessionMeetings(ctx, sessionID, docID, rows)
}

func (u *useCase) syncDraftToDocument(ctx context.Context, sess *domain.AISession, draft domain.DraftRancangan, fromAI bool, tokens int) error {
	if sess == nil {
		return nil
	}
	if strings.TrimSpace(draft.Identitas.Mapel) == "" && strings.TrimSpace(draft.Identitas.Topik) == "" {
		return nil
	}
	subjCode := strings.ToUpper(strings.TrimSpace(draft.Identitas.MapelKode))
	if subjCode == "" {
		subjCode = domain.NormalizeCode(draft.Identitas.Mapel)
	}
	if subjCode == "" {
		subjCode = "UMUM"
	}
	grade := strings.TrimSpace(draft.Identitas.Tingkat)
	if grade == "" {
		grade = "7"
	}
	title := strings.TrimSpace(draft.Title)
	if title == "" {
		title = fmt.Sprintf("%s %s Kelas %s", draft.DocType, draft.Identitas.Mapel, grade)
	}
	draftBytes, _ := json.Marshal(draft)
	sem := "GANJIL"
	if strings.EqualFold(draft.Identitas.Semester, "genap") {
		sem = "GENAP"
	}
	ay := strings.ReplaceAll(strings.TrimSpace(draft.Identitas.Tahun), "-", "/")
	if ay == "" {
		ay = normalizeYear("")
	}

	if sess.DocumentID != nil && strings.TrimSpace(*sess.DocumentID) != "" {
		doc, err := u.repo.GetByID(ctx, *sess.DocumentID)
		if err == nil && doc != nil && strings.EqualFold(doc.TeacherSsoID, sess.GuruID) {
			doc.Title = title
			doc.SubjectCode = subjCode
			doc.SubjectName = draft.Identitas.Mapel
			doc.GradeLevel = grade
			doc.AcademicYear = ay
			doc.Semester = sem
			doc.DocType = domain.NormalizeAssistantDocType(draft.DocType)
			doc.TemplateValuesJSON = draftBytes
			if fromAI {
				doc.AIGenerated = true
				doc.AITokensUsed += tokens
			}
			doc.UpdatedAt = time.Now()
			return u.repo.Update(ctx, doc)
		}
	}

	now := time.Now()
	newDoc := &domain.TeachingDocument{
		ID:                 newID("doc"),
		AcademicYear:       ay,
		Semester:           sem,
		SubjectCode:        subjCode,
		SubjectName:        draft.Identitas.Mapel,
		GradeLevel:         grade,
		TeacherSsoID:       sess.GuruID,
		TeacherName:        sess.GuruName,
		DocType:            domain.NormalizeAssistantDocType(draft.DocType),
		Title:              title,
		ContentJSON:        json.RawMessage(`{}`),
		TemplateValuesJSON: draftBytes,
		Status:             domain.StatusDraft,
		IsSharedReference:  false,
		AIGenerated:        fromAI,
		AITokensUsed:       tokens,
		Version:            1,
		CreatedAt:          now,
		UpdatedAt:          now,
	}
	if err := u.repo.Create(ctx, newDoc); err != nil {
		return err
	}
	sess.DocumentID = &newDoc.ID
	return nil
}

func (u *useCase) buildAssistantResponse(ctx context.Context, sess *domain.AISession, quota *domain.AIQuotaInfo) *domain.AssistantSessionResponse {
	msgs := parseAssistantMessages(sess.MessagesJSON)
	draft := parseAssistantDraft(sess.DraftValuesJSON)
	docID := ""
	if sess.DocumentID != nil {
		docID = *sess.DocumentID
	}
	if ar := u.assistantRepo(); ar != nil && len(draft.Pertemuan) == 0 {
		if rows, err := ar.ListSessionMeetings(ctx, sess.ID, docID); err == nil && len(rows) > 0 {
			mtgs := make([]domain.DraftPertemuan, 0, len(rows))
			for _, r := range rows {
				mtgs = append(mtgs, domain.DraftPertemuan{
					Nomor:    r.MeetingNumber,
					JP:       fmt.Sprintf("%d JP", r.JP),
					Fokus:    r.Focus,
					Tujuan:   r.Objective,
					Materi:   r.Material,
					Kegiatan: r.Activities,
					Asesmen:  r.Assessment,
				})
			}
			draft.Pertemuan = mtgs
		}
	}
	stage := strings.TrimSpace(sess.Stage)
	if stage == "" || stage == domain.SessionStageBrainstorm {
		stage = domain.AssistantStageObrolan
	}
	if strings.TrimSpace(draft.Identitas.Mapel) != "" {
		u.applyOfficialCPFromDB(ctx, &draft)
		if draft.CPNeedsReview && (stage == domain.AssistantStageDisetujui || stage == domain.AssistantStageDibuat) {
			stage = domain.AssistantStagePerluDibuatUlang
		}
	}
	version := draft.Version
	if version <= 0 {
		version = 1
	}
	var principalStatus, principalSig, principalNote string
	if docID != "" {
		if doc, err := u.repo.GetByID(ctx, docID); err == nil && doc != nil {
			if doc.Version > 0 {
				version = doc.Version
				draft.Version = doc.Version
			}
			principalStatus = doc.PrincipalApprovalStatus
			principalSig = doc.PrincipalSignatureCode
			principalNote = doc.PrincipalNote
			if principalStatus != "" {
				draft.Pengesahan.StatusCode = principalStatus
			}
			if doc.PrincipalApprovedName != "" {
				draft.Pengesahan.KepsekNama = doc.PrincipalApprovedName
			}
			if doc.PrincipalApprovedNIP != "" {
				draft.Pengesahan.KepsekNIP = doc.PrincipalApprovedNIP
			}
			if principalSig != "" {
				draft.Pengesahan.SignatureCode = principalSig
				draft.Pengesahan.StatusKepsek = "Disetujui & ditandatangani Kepala Sekolah"
			}
			if doc.PrincipalApprovedAt != nil {
				draft.Pengesahan.ApprovedAt = doc.PrincipalApprovedAt.Format(time.RFC3339)
			}
			if principalNote != "" {
				draft.Pengesahan.Note = principalNote
			}
		}
	}
	var versions []domain.DocumentVersion
	if docID != "" {
		if doc, err := u.repo.GetByID(ctx, docID); err == nil && doc != nil {
			if vList, vErr := u.collectDocumentVersions(ctx, doc); vErr == nil {
				versions = vList
			}
		}
	}
	var packages []domain.DocumentPackage
	if ar := u.assistantRepo(); ar != nil {
		if pList, pErr := ar.ListSessionPackages(ctx, sess.ID); pErr == nil {
			packages = pList
		}
	}
	var modulVal *domain.ModulAjarValidationResult
	if draft.ATPLink != nil {
		siblingJP := u.sumSiblingModulesJP(ctx, sess.GuruID, draft.ATPLink.PackageSessionID, draft.ATPLink.ATPRowID, sess.ID)
		modulVal = domain.BuildModulValidation(draft, siblingJP)
	}
	return &domain.AssistantSessionResponse{
		SessionID:              sess.ID,
		DocumentID:             docID,
		DocType:                domain.NormalizeAssistantDocType(sess.DocType),
		Stage:                  stage,
		Version:                version,
		PrincipalStatus:        principalStatus,
		PrincipalSignatureCode: principalSig,
		PrincipalNote:          principalNote,
		FolderPath:             domain.BuildDocumentFolderPath(draft),
		Versions:               versions,
		Packages:               packages,
		Messages:               msgs,
		Draft:                  draft,
		Allocation:             domain.ComputeDraftAllocation(draft),
		ModulValidation:        modulVal,
		MissingRequired:        domain.ComputeMissingRequiredSections(draft),
		TurnsUsed:              countUserTurns(msgs),
		MaxTurns:               domain.MaxAssistantTurnsPerSession,
		Quota:                  quota,
		UpdatedAt:              sess.UpdatedAt,
	}
}

func (u *useCase) ListCPReferences(ctx context.Context, subjectCode, subjectName, fase string) ([]domain.CPReference, error) {
	ar := u.assistantRepo()
	if ar == nil {
		return []domain.CPReference{}, nil
	}
	return ar.ListCPReferences(ctx, subjectCode, subjectName, fase)
}

func (u *useCase) ListAdminCPReferences(ctx context.Context, actorRole, subjectCode, subjectName, fase, verificationStatus string) ([]domain.CPReference, error) {
	role := strings.ToUpper(strings.TrimSpace(actorRole))
	if role != "ADMIN" && role != "WAKA_KURIKULUM" && role != "SUPER_ADMIN" {
		return nil, domain.ErrCPImportForbidden
	}
	ar := u.assistantRepo()
	if ar == nil {
		return []domain.CPReference{}, nil
	}
	return ar.ListAllCPReferences(ctx, subjectCode, subjectName, fase, verificationStatus)
}

func (u *useCase) ImportCPReferences(ctx context.Context, actorRole string, req domain.ImportCPReferencesRequest) ([]domain.CPReference, error) {
	role := strings.ToUpper(strings.TrimSpace(actorRole))
	if role != "ADMIN" && role != "WAKA_KURIKULUM" && role != "SUPER_ADMIN" {
		return nil, domain.ErrCPImportForbidden
	}
	if len(req.Items) == 0 {
		return nil, errors.New("daftar CP yang diimpor tidak boleh kosong")
	}
	ar := u.assistantRepo()
	if ar == nil {
		return nil, errors.New("penyimpanan referensi CP tidak tersedia")
	}
	normalized := make([]domain.CPReference, 0, len(req.Items))
	for i, it := range req.Items {
		row, err := domain.NormalizeCPImportItem(i, it)
		if err != nil {
			return nil, err
		}
		normalized = append(normalized, row)
	}
	if err := ar.UpsertCPReferences(ctx, normalized); err != nil {
		return nil, err
	}
	return normalized, nil
}

func (u *useCase) VerifyCPReferences(ctx context.Context, actorID, actorRole, actorName string, req domain.VerifyCPReferencesRequest) ([]domain.CPReference, error) {
	role := strings.ToUpper(strings.TrimSpace(actorRole))
	if role != "ADMIN" && role != "WAKA_KURIKULUM" && role != "SUPER_ADMIN" {
		return nil, domain.ErrCPImportForbidden
	}
	if len(req.IDs) == 0 {
		return nil, errors.New("pilih minimal satu baris CP untuk diverifikasi")
	}
	ar := u.assistantRepo()
	if ar == nil {
		return nil, errors.New("penyimpanan referensi CP tidak tersedia")
	}
	return ar.VerifyCPReferences(ctx, req.IDs, actorID, actorName)
}

func (u *useCase) ListAssistantSessions(ctx context.Context, actorID, documentID string) ([]domain.AssistantSessionResponse, error) {
	list, err := u.repo.ListAISessions(ctx, actorID, documentID, "", 20)
	if err != nil {
		return nil, err
	}
	out := make([]domain.AssistantSessionResponse, 0, len(list))
	for i := range list {
		out = append(out, *u.buildAssistantResponse(ctx, &list[i], nil))
	}
	return out, nil
}

func (u *useCase) CreateAssistantSession(ctx context.Context, actorID, actorName string, req domain.CreateAssistantSessionRequest) (*domain.AssistantSessionResponse, error) {
	tc, _ := u.GetTeachingContext(ctx, actorID, actorName, req.AcademicYear, req.Semester)
	docType := domain.NormalizeAssistantDocType(req.DocType)

	ay := strings.ReplaceAll(normalizeYear(req.AcademicYear), "/", "-")
	semLabel := "Ganjil"
	if strings.EqualFold(normalizeSemester(req.Semester), "GENAP") {
		semLabel = "Genap"
	}
	sekolah := "SMP Negeri 1 Prambon"
	guru := strings.TrimSpace(actorName)
	nip := ""
	kepsekNama := ""
	kepsekNip := ""
	effWeeks := 0
	if tc != nil {
		if strings.TrimSpace(tc.SchoolName) != "" {
			sekolah = tc.SchoolName
		}
		if strings.TrimSpace(tc.TeacherName) != "" {
			guru = tc.TeacherName
		}
		if v := strings.TrimSpace(tc.MasterDefaults["master:nip_guru"]); v != "" {
			nip = v
		}
		kepsekNama = strings.TrimSpace(tc.PrincipalName)
		if kepsekNama == "" {
			kepsekNama = strings.TrimSpace(tc.MasterDefaults["master:kepala_sekolah"])
		}
		kepsekNip = strings.TrimSpace(tc.PrincipalNIP)
		if kepsekNip == "" {
			kepsekNip = strings.TrimSpace(tc.MasterDefaults["master:nip_kepala_sekolah"])
		}
		effWeeks = tc.Calendar.EffectiveWeeksEstimate
	}
	if guru == "" {
		guru = "Bapak/Ibu Guru"
	}

	reqMapel := strings.TrimSpace(req.Mapel)
	reqMapelKode := strings.ToUpper(strings.TrimSpace(req.MapelKode))
	reqTingkat := strings.TrimSpace(req.Tingkat)
	reqRombel := strings.TrimSpace(req.Rombel)
	jpPerWeek := 0
	if tc != nil && len(tc.MyTeaching) > 0 {
		var matched *domain.TeachingScheduleSummary
		for i := range tc.MyTeaching {
			mt := &tc.MyTeaching[i]
			codeMatch := reqMapelKode != "" && strings.EqualFold(mt.SubjectCode, reqMapelKode)
			nameMatch := reqMapel != "" && strings.EqualFold(strings.TrimSpace(mt.SubjectName), reqMapel)
			if (codeMatch || nameMatch) && (reqTingkat == "" || mt.GradeLevel == reqTingkat) {
				matched = mt
				break
			}
		}
		if matched == nil && reqMapel == "" && reqMapelKode == "" {
			matched = &tc.MyTeaching[0]
		}
		if matched != nil {
			reqMapelKode = matched.SubjectCode
			reqMapel = matched.SubjectName
			reqTingkat = matched.GradeLevel
			jpPerWeek = matched.WeeklyJP
			if reqRombel == "" && len(matched.ClassNames) > 0 {
				reqRombel = strings.Join(matched.ClassNames, ", ")
			}
		}
	} else if tc != nil && reqMapel != "" {
		jpPerWeek, _ = lookupMasterSubjectJP(tc.AllSubjects, reqMapelKode, reqMapel, reqTingkat)
	}

	titleLabel := map[string]string{
		domain.DocTypeLKPD:      "LKPD",
		domain.DocTypePaket:     "Paket 9 Dokumen",
		domain.DocTypeModulAjar: "Modul Ajar",
	}[docType]

	draft := domain.DraftRancangan{
		DocType:        docType,
		Title:          fmt.Sprintf("%s Baru", titleLabel),
		Version:        1,
		JPPerWeek:      jpPerWeek,
		EffectiveWeeks: effWeeks,
		Identitas: domain.DraftIdentitas{
			Sekolah:     sekolah,
			Guru:        guru,
			NIP:         nip,
			Mapel:       reqMapel,
			MapelKode:   reqMapelKode,
			Tingkat:     reqTingkat,
			Rombel:      reqRombel,
			Fase:        "Fase D",
			Tahun:       ay,
			Semester:    semLabel,
			TargetSiswa: "Peserta Didik Reguler/Tipikal",
		},
		CP:        domain.DraftCP{Status: "empty"},
		SKLRows:   []domain.DraftSKLRow{},
		ATPRows:   []domain.DraftATPRow{},
		Pertemuan: []domain.DraftPertemuan{},
		Pengesahan: domain.DraftPengesahan{
			KepsekNama:   kepsekNama,
			KepsekNIP:    kepsekNip,
			StatusKepsek: "Menunggu persetujuan & TTD Kepala Sekolah sebelum tampil di Jurnal Presensi",
		},
	}

	if draft.Identitas.Mapel != "" {
		u.applyOfficialCPFromDB(ctx, &draft)
	}

	shortName := strings.TrimSpace(strings.Split(guru, ",")[0])
	if shortName == "" {
		shortName = "Bapak/Ibu Guru"
	}
	welcomeText := fmt.Sprintf("Halo %s. Saya asisten AI umum yang juga bisa mencari informasi terbaru dari web dan membantu menyusun %s. Tanyakan apa saja — rancangan di panel kanan hanya berubah jika Anda menekan \"Pakai usulan ini\" atau mengeditnya langsung.", shortName, titleLabel)
	if draft.Identitas.Mapel != "" && draft.Identitas.Tingkat != "" {
		cpNote := ""
		if draft.CP.Status == "found" {
			cpNote = fmt.Sprintf(" CP resmi terverifikasi dari %s.", draft.CP.Ref)
		} else {
			cpNote = " Status CP mapel ini: belum tersedia atau belum diverifikasi admin."
		}
		jpNote := ""
		if effWeeks <= 0 {
			jpNote = " Kalender pendidikan semester ini belum diatur admin (minggu efektif = 0)."
		} else if jpPerWeek > 0 {
			jpNote = fmt.Sprintf(" Data sistem: %d minggu efektif × %d JP/minggu.", effWeeks, jpPerWeek)
		}
		welcomeText = fmt.Sprintf("Halo %s. Tanyakan apa saja (termasuk info terbaru dari web) — saya siap membantu dengan bahasa biasa, dan juga bisa membantu menyusun %s %s Kelas %s bila Anda perlukan.%s%s", shortName, titleLabel, draft.Identitas.Mapel, draft.Identitas.Tingkat, cpNote, jpNote)
	}

	welcome := domain.AssistantChatMessage{
		ID:        newID("msg"),
		Role:      "ai",
		Text:      welcomeText,
		CreatedAt: time.Now(),
	}
	msgsBytes, _ := json.Marshal([]domain.AssistantChatMessage{welcome})
	draftBytes, _ := json.Marshal(draft)

	var docIDPtr *string
	if strings.TrimSpace(req.DocumentID) != "" {
		d := strings.TrimSpace(req.DocumentID)
		docIDPtr = &d
	}

	now := time.Now()
	sess := &domain.AISession{
		ID:              newID("asst"),
		GuruID:          strings.TrimSpace(actorID),
		GuruName:        guru,
		DocumentID:      docIDPtr,
		DocType:         docType,
		AcademicYear:    strings.ReplaceAll(ay, "-", "/"),
		Semester:        strings.ToUpper(semLabel),
		SubjectCode:     draft.Identitas.MapelKode,
		SubjectName:     draft.Identitas.Mapel,
		GradeLevel:      draft.Identitas.Tingkat,
		ClassTargets:    reqRombel,
		Topic:           draft.Identitas.Topik,
		Stage:           domain.AssistantStageObrolan,
		MessagesJSON:    msgsBytes,
		DecisionsJSON:   json.RawMessage(`{}`),
		DraftValuesJSON: draftBytes,
		CreatedAt:       now,
		UpdatedAt:       now,
	}
	if err := u.repo.CreateAISession(ctx, sess); err != nil {
		return nil, err
	}

	quota, _ := u.GetAIQuota(ctx, actorID)
	return u.buildAssistantResponse(ctx, sess, quota), nil
}

func (u *useCase) GetAssistantSession(ctx context.Context, actorID, actorRole, id string) (*domain.AssistantSessionResponse, error) {
	sess, err := u.GetAISession(ctx, actorID, actorRole, id)
	if err != nil {
		return nil, err
	}
	quota, _ := u.GetAIQuota(ctx, actorID)
	return u.buildAssistantResponse(ctx, sess, quota), nil
}

func (u *useCase) SendAssistantChat(
	ctx context.Context,
	actorID, actorRole, sessionID string,
	req domain.AssistantChatRequest,
) (*domain.AssistantChatResponse, error) {
	sess, err := u.GetAISession(ctx, actorID, actorRole, sessionID)
	if err != nil {
		return nil, err
	}
	if isLockedStage(sess.Stage) {
		return nil, domain.ErrStageLocked
	}

	msgText := strings.TrimSpace(req.Message)
	if msgText == "" && req.GenerateDraft {
		msgText = "Tolong susun rancangan lengkap berdasarkan obrolan kita."
	}
	if msgText == "" {
		return nil, errors.New("pesan obrolan tidak boleh kosong")
	}

	messages := parseAssistantMessages(sess.MessagesJSON)
	turnsUsed := countUserTurns(messages)
	if turnsUsed >= domain.MaxAssistantTurnsPerSession {
		return nil, fmt.Errorf("batas obrolan pada sesi ini (%d pesan) sudah tercapai; Anda tetap dapat menyunting rancangan secara manual", domain.MaxAssistantTurnsPerSession)
	}

	draft := parseAssistantDraft(sess.DraftValuesJSON)
	tc, _ := u.GetTeachingContext(ctx, actorID, sess.GuruName, sess.AcademicYear, sess.Semester)

	// Segarkan fakta server terbaru (CP resmi terverifikasi, minggu efektif kalender, dan JP master mapel) sebelum dikirim ke AI.
	if strings.TrimSpace(draft.Identitas.Mapel) != "" {
		u.applyOfficialCPFromDB(ctx, &draft)
	}
	if tc != nil {
		draft.EffectiveWeeks = tc.Calendar.EffectiveWeeksEstimate
		if len(tc.MyTeaching) > 0 {
			for i := range tc.MyTeaching {
				mt := &tc.MyTeaching[i]
				codeMatch := draft.Identitas.MapelKode != "" && strings.EqualFold(mt.SubjectCode, draft.Identitas.MapelKode)
				nameMatch := draft.Identitas.Mapel != "" && strings.EqualFold(strings.TrimSpace(mt.SubjectName), strings.TrimSpace(draft.Identitas.Mapel))
				if (codeMatch || nameMatch) && (draft.Identitas.Tingkat == "" || mt.GradeLevel == draft.Identitas.Tingkat) {
					draft.JPPerWeek = mt.WeeklyJP
					break
				}
			}
		} else if draft.Identitas.Mapel != "" {
			if jp, _ := lookupMasterSubjectJP(tc.AllSubjects, draft.Identitas.MapelKode, draft.Identitas.Mapel, draft.Identitas.Tingkat); jp > 0 {
				draft.JPPerWeek = jp
			}
		}
	}

	action := domain.AIActionChatRingan
	if req.GenerateDraft {
		action = domain.AIActionIsiTemplate
	}

	aiProvider := u.assistantAI()
	if aiProvider == nil {
		return nil, errors.New("layanan asisten AI tidak tersedia")
	}

	sesiIDCopy := sess.ID
	var reply domain.AssistantChatReply
	var notice string
	_, _, fromAI, _, quota, execErr := u.reserveAndExecuteAI(
		ctx,
		actorID,
		&sesiIDCopy,
		action,
		func(callCtx context.Context, _ string) (domain.TokenUsage, bool, error) {
			var innerUsage domain.TokenUsage
			var innerFromAI bool
			var innerErr error
			reply, innerUsage, innerFromAI, notice, innerErr = aiProvider.AssistantChat(callCtx, domain.AssistantChatInput{
				Session:         sess,
				TeachingContext: tc,
				Draft:           draft,
				History:         messages,
				Message:         msgText,
				AttachmentName:  strings.TrimSpace(req.AttachmentName),
				AttachmentText:  strings.TrimSpace(req.AttachmentText),
				GenerateDraft:   req.GenerateDraft,
				UseWebSearch:    req.UseWebSearch,
			})
			return innerUsage, innerFromAI, innerErr
		},
	)
	if execErr != nil {
		return nil, execErr
	}

	// Validasi anti-halusinasi: AI tidak boleh mengklaim CP tersedia, dokumen sudah dibuat,
	// atau perubahan sudah diterapkan jika fakta server menyatakan sebaliknya.
	domain.GuardAssistantReplyWithStage(&reply, draft, sess.Stage)

	// Jangan pernah auto-apply usulan AI ke rancangan.
	// Usulan disimpan sebagai pending proposal pada pesan AI sampai guru menekan "Pakai usulan ini".
	proposal := reply.EffectiveProposal()
	if missingCols := domain.ValidateProposalCompleteness(proposal, draft.DocType); len(missingCols) > 0 &&
		!strings.Contains(strings.ToLower(reply.Balasan), "belum lengkap") {
		reply.Balasan = strings.TrimSpace(reply.Balasan) + "\n\nCatatan sistem: usulan ini belum lengkap (" + strings.Join(missingCols, "; ") + "). Minta asisten melengkapinya atau sunting langsung di panel kanan."
	}
	proposalSummary := domain.SummarizeDraftPatch(proposal)
	proposalStatus := ""
	proposalMsgID := ""
	if domain.HasProposal(proposal) {
		proposalStatus = domain.ProposalStatusPending
	} else {
		proposal = nil
	}

	now := time.Now()
	messages = append(messages, domain.AssistantChatMessage{
		ID:             newID("msg"),
		Role:           "guru",
		Text:           msgText,
		AttachmentName: strings.TrimSpace(req.AttachmentName),
		CreatedAt:      now,
	})
	aiMsg := domain.AssistantChatMessage{
		ID:              newID("msg"),
		Role:            "ai",
		Text:            reply.Balasan,
		PilihanCepat:    reply.PilihanCepat,
		Sources:         reply.Sources,
		UsedWebSearch:   reply.UsedWebSearch,
		UsulanPerubahan: proposal,
		ProposalSummary: proposalSummary,
		ProposalStatus:  proposalStatus,
		CreatedAt:       time.Now(),
	}
	if proposal != nil {
		proposalMsgID = aiMsg.ID
	}
	messages = append(messages, aiMsg)

	stage := sess.Stage
	if stage == "" || stage == domain.SessionStageBrainstorm {
		stage = domain.AssistantStageObrolan
	}

	msgsBytes, _ := json.Marshal(messages)
	refreshedDraftBytes, _ := json.Marshal(draft)
	sess.MessagesJSON = msgsBytes
	sess.DraftValuesJSON = refreshedDraftBytes
	sess.Stage = stage
	sess.UpdatedAt = time.Now()

	if err := u.repo.UpdateAISession(ctx, sess); err != nil {
		return nil, err
	}

	docID := ""
	if sess.DocumentID != nil {
		docID = *sess.DocumentID
	}

	if quota == nil {
		quota, _ = u.GetAIQuota(ctx, actorID)
	}
	return &domain.AssistantChatResponse{
		SessionID:         sess.ID,
		DocumentID:        docID,
		Stage:             stage,
		Balasan:           reply.Balasan,
		PilihanCepat:      reply.PilihanCepat,
		Sources:           reply.Sources,
		UsedWebSearch:     reply.UsedWebSearch,
		ChangedSections:   []string{},
		Messages:          messages,
		Draft:             draft,
		Allocation:        domain.ComputeDraftAllocation(draft),
		PendingProposal:   proposal,
		ProposalMessageID: proposalMsgID,
		ProposalSummary:   proposalSummary,
		MissingRequired:   domain.ComputeMissingRequiredSections(draft),
		TurnsUsed:         countUserTurns(messages),
		MaxTurns:          domain.MaxAssistantTurnsPerSession,
		FromAI:            fromAI,
		Notice:            notice,
		Quota:             quota,
	}, nil
}

func (u *useCase) ApplyAssistantProposal(
	ctx context.Context,
	actorID, actorRole, sessionID, messageID string,
) (*domain.AssistantSessionResponse, error) {
	sess, err := u.GetAISession(ctx, actorID, actorRole, sessionID)
	if err != nil {
		return nil, err
	}
	if isLockedStage(sess.Stage) {
		return nil, domain.ErrStageLocked
	}
	messages := parseAssistantMessages(sess.MessagesJSON)
	targetIdx := -1
	for i := range messages {
		if messages[i].ID == messageID && messages[i].Role == "ai" {
			targetIdx = i
			break
		}
	}
	if targetIdx < 0 || !domain.HasProposal(messages[targetIdx].UsulanPerubahan) {
		return nil, errors.New("usulan perubahan tidak ditemukan pada pesan ini")
	}
	if messages[targetIdx].ProposalStatus == domain.ProposalStatusApplied {
		quota, _ := u.GetAIQuota(ctx, actorID)
		return u.buildAssistantResponse(ctx, sess, quota), nil
	}

	existing := parseAssistantDraft(sess.DraftValuesJSON)
	prevMapel := existing.Identitas.Mapel
	merged, changed := domain.ApplyDraftPatch(existing, messages[targetIdx].UsulanPerubahan)

	if merged.Identitas.Mapel != "" && (merged.Identitas.Mapel != prevMapel || merged.CP.Status == "empty") {
		u.applyOfficialCPFromDB(ctx, &merged)
		if tc, tcErr := u.GetTeachingContext(ctx, actorID, sess.GuruName, sess.AcademicYear, sess.Semester); tcErr == nil && tc != nil {
			if merged.EffectiveWeeks <= 0 {
				merged.EffectiveWeeks = tc.Calendar.EffectiveWeeksEstimate
			}
			if jp, _ := lookupMasterSubjectJP(tc.AllSubjects, merged.Identitas.MapelKode, merged.Identitas.Mapel, merged.Identitas.Tingkat); jp > 0 {
				merged.JPPerWeek = jp
			}
		}
	}

	report := domain.BuildApplyProposalReport(merged, changed)

	stage := sess.Stage
	if domain.DetectTPOrMaterialChange(existing, merged) {
		merged.SKLNeedsReview = true
		merged.ATPNeedsReview = true
		merged.DerivativesNeedRebuild = true
		merged.ReviewNote = "TP atau materi berubah; periksa kembali SKL, ATP, dan dokumen turunannya."
		if stage == domain.AssistantStageDisetujui || stage == domain.AssistantStageDibuat {
			stage = domain.AssistantStagePerluDibuatUlang
		}
		if ar := u.assistantRepo(); ar != nil {
			_ = ar.MarkSessionPackagesNeedRebuild(ctx, sess.ID)
		}
	} else if stage == "" || stage == domain.AssistantStageObrolan || stage == domain.SessionStageBrainstorm {
		stage = domain.AssistantStageDraf
	}

	messages[targetIdx].ProposalStatus = domain.ProposalStatusApplied
	messages[targetIdx].AppliedSummary = report.SummaryMessage
	msgsBytes, _ := json.Marshal(messages)
	draftBytes, _ := json.Marshal(merged)
	sess.MessagesJSON = msgsBytes
	sess.DraftValuesJSON = draftBytes
	sess.Stage = stage
	sess.SubjectCode = merged.Identitas.MapelKode
	sess.SubjectName = merged.Identitas.Mapel
	sess.GradeLevel = merged.Identitas.Tingkat
	sess.Topic = merged.Identitas.Topik
	sess.UpdatedAt = time.Now()

	_ = u.syncDraftToDocument(ctx, sess, merged, true, 0)
	if err := u.repo.UpdateAISession(ctx, sess); err != nil {
		return nil, err
	}
	docID := ""
	if sess.DocumentID != nil {
		docID = *sess.DocumentID
	}
	u.syncSessionMeetings(ctx, sess.ID, docID, merged)

	quota, _ := u.GetAIQuota(ctx, actorID)
	resp := u.buildAssistantResponse(ctx, sess, quota)
	resp.ApplyReport = &report
	return resp, nil
}

func (u *useCase) DismissAssistantProposal(
	ctx context.Context,
	actorID, actorRole, sessionID, messageID string,
) (*domain.AssistantSessionResponse, error) {
	sess, err := u.GetAISession(ctx, actorID, actorRole, sessionID)
	if err != nil {
		return nil, err
	}
	messages := parseAssistantMessages(sess.MessagesJSON)
	for i := range messages {
		if messages[i].ID == messageID && messages[i].Role == "ai" {
			messages[i].ProposalStatus = domain.ProposalStatusDismissed
			break
		}
	}
	msgsBytes, _ := json.Marshal(messages)
	sess.MessagesJSON = msgsBytes
	sess.UpdatedAt = time.Now()
	if err := u.repo.UpdateAISession(ctx, sess); err != nil {
		return nil, err
	}
	quota, _ := u.GetAIQuota(ctx, actorID)
	return u.buildAssistantResponse(ctx, sess, quota), nil
}

func (u *useCase) SaveAssistantDraft(
	ctx context.Context,
	actorID, actorRole, sessionID string,
	req domain.SaveAssistantDraftRequest,
) (*domain.AssistantSessionResponse, error) {
	sess, err := u.GetAISession(ctx, actorID, actorRole, sessionID)
	if err != nil {
		return nil, err
	}
	if isLockedStage(sess.Stage) {
		return nil, domain.ErrStageLocked
	}

	existing := parseAssistantDraft(sess.DraftValuesJSON)
	next := req.Draft
	// Pertahankan data identitas master & pengesahan yang dikelola server
	next.DocType = existing.DocType
	next.Version = existing.Version
	next.Identitas.Sekolah = existing.Identitas.Sekolah
	next.Identitas.Guru = existing.Identitas.Guru
	next.Identitas.NIP = existing.Identitas.NIP
	next.Identitas.Tahun = existing.Identitas.Tahun
	next.Identitas.Semester = existing.Identitas.Semester
	next.Pengesahan = existing.Pengesahan
	if next.Pertemuan == nil {
		next.Pertemuan = []domain.DraftPertemuan{}
	}
	for i := range next.Pertemuan {
		next.Pertemuan[i].Nomor = i + 1
	}

	// Sinkronkan pilihan mapel, kelas, rombel, JP, dan minggu efektif dari penugasan guru & kalender resmi.
	if tc, tcErr := u.GetTeachingContext(ctx, actorID, sess.GuruName, sess.AcademicYear, sess.Semester); tcErr == nil && tc != nil {
		next.EffectiveWeeks = tc.Calendar.EffectiveWeeksEstimate
		if len(tc.MyTeaching) > 0 {
			var matched *domain.TeachingScheduleSummary
			for i := range tc.MyTeaching {
				mt := &tc.MyTeaching[i]
				codeMatch := next.Identitas.MapelKode != "" && strings.EqualFold(mt.SubjectCode, next.Identitas.MapelKode)
				nameMatch := next.Identitas.Mapel != "" && strings.EqualFold(strings.TrimSpace(mt.SubjectName), strings.TrimSpace(next.Identitas.Mapel))
				if (codeMatch || nameMatch) && (next.Identitas.Tingkat == "" || mt.GradeLevel == next.Identitas.Tingkat) {
					matched = mt
					break
				}
			}
			if matched == nil && existing.Identitas.Mapel != "" {
				next.Identitas.Mapel = existing.Identitas.Mapel
				next.Identitas.MapelKode = existing.Identitas.MapelKode
				next.Identitas.Tingkat = existing.Identitas.Tingkat
				next.Identitas.Rombel = existing.Identitas.Rombel
				next.JPPerWeek = existing.JPPerWeek
			} else if matched != nil {
				next.Identitas.Mapel = matched.SubjectName
				next.Identitas.MapelKode = matched.SubjectCode
				next.Identitas.Tingkat = matched.GradeLevel
				next.JPPerWeek = matched.WeeklyJP
				if strings.TrimSpace(next.Identitas.Rombel) == "" && len(matched.ClassNames) > 0 {
					next.Identitas.Rombel = strings.Join(matched.ClassNames, ", ")
				}
			}
		} else if next.Identitas.Mapel != "" {
			if jp, _ := lookupMasterSubjectJP(tc.AllSubjects, next.Identitas.MapelKode, next.Identitas.Mapel, next.Identitas.Tingkat); jp > 0 {
				next.JPPerWeek = jp
			}
		}
	}

	if domain.DetectTPOrMaterialChange(existing, next) {
		next.SKLNeedsReview = true
		next.ATPNeedsReview = true
		next.DerivativesNeedRebuild = true
		next.ReviewNote = "TP atau materi berubah; periksa kembali SKL, ATP, dan dokumen turunannya."
		if sess.Stage == domain.AssistantStageDisetujui || sess.Stage == domain.AssistantStageDibuat {
			sess.Stage = domain.AssistantStagePerluDibuatUlang
		}
		if ar := u.assistantRepo(); ar != nil {
			_ = ar.MarkSessionPackagesNeedRebuild(ctx, sess.ID)
		}
	}

	u.applyOfficialCPFromDB(ctx, &next)
	if next.CPNeedsReview && (sess.Stage == domain.AssistantStageDisetujui || sess.Stage == domain.AssistantStageDibuat) {
		sess.Stage = domain.AssistantStagePerluDibuatUlang
	}

	draftBytes, _ := json.Marshal(next)
	sess.DraftValuesJSON = draftBytes
	sess.SubjectCode = next.Identitas.MapelKode
	sess.SubjectName = next.Identitas.Mapel
	sess.GradeLevel = next.Identitas.Tingkat
	sess.ClassTargets = next.Identitas.Rombel
	sess.Topic = next.Identitas.Topik
	sess.UpdatedAt = time.Now()

	_ = u.syncDraftToDocument(ctx, sess, next, false, 0)
	if err := u.repo.UpdateAISession(ctx, sess); err != nil {
		return nil, err
	}

	docID := ""
	if sess.DocumentID != nil {
		docID = *sess.DocumentID
	}
	u.syncSessionMeetings(ctx, sess.ID, docID, next)

	quota, _ := u.GetAIQuota(ctx, actorID)
	return u.buildAssistantResponse(ctx, sess, quota), nil
}
