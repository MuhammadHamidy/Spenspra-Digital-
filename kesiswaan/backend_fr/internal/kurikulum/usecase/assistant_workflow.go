package usecase

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
	"github.com/spenspra/kesiswaan-be/internal/kurikulum/exporter"
	"github.com/spenspra/kesiswaan-be/internal/middleware"
)

func isLockedStage(stage string) bool {
	s := strings.ToLower(strings.TrimSpace(stage))
	return s == domain.AssistantStageFinal || s == domain.AssistantStageTersimpan
}

func newSignatureCode() string {
	b := make([]byte, 4)
	if _, err := rand.Read(b); err != nil {
		return fmt.Sprintf("TTD-KS-SPENSPRA-%d", time.Now().Unix()%1000000)
	}
	return "TTD-KS-SPENSPRA-" + strings.ToUpper(hex.EncodeToString(b))
}

func (u *useCase) ensureLinkedDocument(ctx context.Context, sess *domain.AISession, draft domain.DraftRancangan) (*domain.TeachingDocument, error) {
	if err := u.syncDraftToDocument(ctx, sess, draft, false, 0); err != nil {
		return nil, err
	}
	if sess.DocumentID == nil || strings.TrimSpace(*sess.DocumentID) == "" {
		return nil, errors.New("gagal membuat catatan dokumen perangkat ajar")
	}
	doc, err := u.repo.GetByID(ctx, *sess.DocumentID)
	if err != nil {
		return nil, err
	}
	if doc == nil {
		return nil, errors.New("dokumen perangkat ajar tidak ditemukan")
	}
	return doc, nil
}

// ApproveAssistantSession memvalidasi kelengkapan bagian wajib di server sebelum status pindah ke 'disetujui'.
func (u *useCase) ApproveAssistantSession(ctx context.Context, actorID, actorRole, sessionID string) (*domain.AssistantSessionResponse, error) {
	sess, err := u.GetAISession(ctx, actorID, actorRole, sessionID)
	if err != nil {
		return nil, err
	}
	stage := strings.ToLower(strings.TrimSpace(sess.Stage))
	if stage != domain.AssistantStageObrolan && stage != domain.AssistantStageDraf && stage != domain.AssistantStagePerluDibuatUlang && stage != domain.SessionStageBrainstorm && stage != "" {
		return nil, fmt.Errorf("%w: hanya rancangan berstatus obrolan, draf, atau perlu dibuat ulang yang dapat disetujui (saat ini: %s)", domain.ErrInvalidTransition, stage)
	}

	draft := parseAssistantDraft(sess.DraftValuesJSON)
	u.applyOfficialCPFromDB(ctx, &draft)
	if draft.CPNeedsReview || draft.CP.Status != "found" {
		return nil, errors.New("CP belum tersedia atau perlu diperiksa; dokumen belum dapat disetujui sebelum CP resmi diverifikasi admin")
	}
	if strings.EqualFold(strings.TrimSpace(draft.DocType), domain.DocTypePaket) && draft.EffectiveWeeks <= 0 {
		return nil, errors.New("kalender pendidikan semester ini belum diatur oleh admin (minggu efektif = 0); pembuatan dokumen dinonaktifkan sementara")
	}
	if draft.ATPLink != nil {
		siblingJP := u.sumSiblingModulesJP(ctx, sess.GuruID, draft.ATPLink.PackageSessionID, draft.ATPLink.ATPRowID, sess.ID)
		if val := domain.BuildModulValidation(draft, siblingJP); val != nil && !val.Valid {
			return nil, fmt.Errorf("validasi JP/menit modul ajar belum lolos: %s", strings.Join(val.Errors, "; "))
		}
	}
	missing := domain.ComputeMissingRequiredSections(draft)
	if len(missing) > 0 {
		return nil, fmt.Errorf("belum dapat disetujui; lengkapi bagian wajib berikut: %s", strings.Join(missing, ", "))
	}

	doc, err := u.ensureLinkedDocument(ctx, sess, draft)
	if err != nil {
		return nil, err
	}

	now := time.Now()
	doc.WorkflowStage = domain.AssistantStageDisetujui
	doc.TeacherApprovedAt = &now
	doc.UpdatedAt = now
	if err := u.repo.Update(ctx, doc); err != nil {
		return nil, err
	}

	draftBytes, _ := json.Marshal(draft)
	sess.DraftValuesJSON = draftBytes
	sess.Stage = domain.AssistantStageDisetujui
	sess.UpdatedAt = now
	if err := u.repo.UpdateAISession(ctx, sess); err != nil {
		return nil, err
	}
	u.syncSessionMeetings(ctx, sess.ID, doc.ID, draft)

	quota, _ := u.GetAIQuota(ctx, actorID)
	return u.buildAssistantResponse(ctx, sess, quota), nil
}

// FinalizeAssistantSession hanya boleh dipanggil setelah guru menekan Setujui (stage == 'disetujui').
func (u *useCase) FinalizeAssistantSession(ctx context.Context, actorID, actorRole, sessionID string) (*domain.AssistantSessionResponse, error) {
	sess, err := u.GetAISession(ctx, actorID, actorRole, sessionID)
	if err != nil {
		return nil, err
	}
	if strings.ToLower(strings.TrimSpace(sess.Stage)) != domain.AssistantStageDisetujui {
		return nil, fmt.Errorf("%w: tekan tombol Setujui Rancangan terlebih dahulu sebelum membuat dokumen final", domain.ErrInvalidTransition)
	}

	draft := parseAssistantDraft(sess.DraftValuesJSON)
	u.applyOfficialCPFromDB(ctx, &draft)
	if draft.CPNeedsReview || draft.CP.Status != "found" {
		return nil, errors.New("CP belum tersedia atau perlu diperiksa; dokumen belum dapat dibuat sebelum CP resmi diverifikasi admin")
	}
	if missing := domain.ComputeMissingRequiredSections(draft); len(missing) > 0 {
		return nil, fmt.Errorf("bagian wajib belum lengkap: %s", strings.Join(missing, ", "))
	}

	doc, err := u.ensureLinkedDocument(ctx, sess, draft)
	if err != nil {
		return nil, err
	}

	now := time.Now()
	doc.WorkflowStage = domain.AssistantStageFinal
	doc.UpdatedAt = now
	if err := u.repo.Update(ctx, doc); err != nil {
		return nil, err
	}

	sess.Stage = domain.AssistantStageFinal
	sess.UpdatedAt = now
	if err := u.repo.UpdateAISession(ctx, sess); err != nil {
		return nil, err
	}

	quota, _ := u.GetAIQuota(ctx, actorID)
	return u.buildAssistantResponse(ctx, sess, quota), nil
}

// SaveAssistantSession menyimpan dokumen final ke folder sekolah & menandai Modul Ajar menunggu TTD Kepala Sekolah.
func (u *useCase) SaveAssistantSession(ctx context.Context, actorID, actorRole, sessionID string) (*domain.AssistantSessionResponse, error) {
	sess, err := u.GetAISession(ctx, actorID, actorRole, sessionID)
	if err != nil {
		return nil, err
	}
	if strings.ToLower(strings.TrimSpace(sess.Stage)) != domain.AssistantStageFinal {
		return nil, fmt.Errorf("%w: buat dokumen final terlebih dahulu sebelum menyimpan ke folder", domain.ErrInvalidTransition)
	}

	draft := parseAssistantDraft(sess.DraftValuesJSON)
	doc, err := u.ensureLinkedDocument(ctx, sess, draft)
	if err != nil {
		return nil, err
	}

	now := time.Now()
	doc.WorkflowStage = domain.AssistantStageTersimpan
	doc.Status = domain.StatusPublished
	if strings.EqualFold(draft.DocType, domain.DocTypeLKPD) {
		doc.PrincipalApprovalStatus = domain.PrincipalApprovalNotRequired
		draft.Pengesahan.StatusCode = domain.PrincipalApprovalNotRequired
		draft.Pengesahan.StatusKepsek = "LKPD tersimpan (tidak memerlukan TTD Kepala Sekolah)"
	} else {
		doc.PrincipalApprovalStatus = domain.PrincipalApprovalPending
		draft.Pengesahan.StatusCode = domain.PrincipalApprovalPending
		draft.Pengesahan.StatusKepsek = "Menunggu persetujuan & TTD Kepala Sekolah sebelum tampil di Jurnal Presensi"
	}
	doc.ExportedFilePath = domain.BuildDocumentFolderPath(draft)
	doc.UpdatedAt = now

	var savedFiles exporter.SavedDraftFiles
	var saveErr error
	if strings.EqualFold(draft.DocType, domain.DocTypeModulAjar) {
		subjCode := strings.TrimSpace(draft.Identitas.MapelKode)
		if subjCode == "" {
			subjCode = domain.CanonicalCPSubjectCode(draft.Identitas.Mapel)
		}
		tpl, _ := u.ResolveTemplate(ctx, domain.DocTypeModulAjar, subjCode)
		savedFiles, saveErr = exporter.SaveModulAjarDocxWithTemplate(draft, tpl, configuredMinutesPerJP())
	} else {
		savedFiles, saveErr = exporter.SaveDraftFilesToFolder(draft)
	}
	if saveErr != nil {
		return nil, saveErr
	}
	doc.ExportedFilePath = savedFiles.DocxPath

	draftBytes, _ := json.Marshal(draft)
	doc.TemplateValuesJSON = draftBytes
	if err := u.repo.Update(ctx, doc); err != nil {
		return nil, err
	}

	if ar := u.assistantRepo(); ar != nil {
		sid := sess.ID
		_ = ar.UpsertDocumentVersion(ctx, &domain.DocumentVersion{
			ID:            fmt.Sprintf("ver-%s-v%d", doc.ID, doc.Version),
			DocumentID:    doc.ID,
			SessionID:     &sid,
			Version:       doc.Version,
			FolderPath:    savedFiles.FolderPath,
			DocxPath:      savedFiles.DocxPath,
			PdfPath:       savedFiles.PdfPath,
			DocxSizeBytes: savedFiles.DocxSize,
			PdfSizeBytes:  savedFiles.PdfSize,
			CreatedAt:     now,
		})
	}

	sess.DraftValuesJSON = draftBytes
	sess.Stage = domain.AssistantStageTersimpan
	sess.UpdatedAt = now
	if err := u.repo.UpdateAISession(ctx, sess); err != nil {
		return nil, err
	}
	u.syncSessionMeetings(ctx, sess.ID, doc.ID, draft)

	quota, _ := u.GetAIQuota(ctx, actorID)
	return u.buildAssistantResponse(ctx, sess, quota), nil
}

// CreateNewAssistantVersion membuat versi dokumen baru (v2, v3, ...) tanpa mengubah atau menghapus versi sebelumnya.
func (u *useCase) CreateNewAssistantVersion(ctx context.Context, actorID, actorRole, sessionID string) (*domain.AssistantSessionResponse, error) {
	sess, err := u.GetAISession(ctx, actorID, actorRole, sessionID)
	if err != nil {
		return nil, err
	}
	stage := strings.ToLower(strings.TrimSpace(sess.Stage))
	if stage != domain.AssistantStageDisetujui && stage != domain.AssistantStageDibuat && stage != domain.AssistantStagePerluDibuatUlang && stage != domain.AssistantStageFinal && stage != domain.AssistantStageTersimpan {
		return nil, fmt.Errorf("%w: dokumen masih berstatus draf, belum perlu membuat versi baru", domain.ErrInvalidTransition)
	}

	draft := parseAssistantDraft(sess.DraftValuesJSON)
	prevVer := draft.Version
	if prevVer <= 0 {
		prevVer = 1
	}

	var parentID *string
	if sess.DocumentID != nil && strings.TrimSpace(*sess.DocumentID) != "" {
		pid := strings.TrimSpace(*sess.DocumentID)
		parentID = &pid
		if prevDoc, gErr := u.repo.GetByID(ctx, pid); gErr == nil && prevDoc != nil && prevDoc.Version >= prevVer {
			prevVer = prevDoc.Version
		}
	}

	newVer := prevVer + 1
	draft.Version = newVer
	draft.Pengesahan.StatusCode = domain.PrincipalApprovalPending
	draft.Pengesahan.SignatureCode = ""
	draft.Pengesahan.ApprovedAt = ""
	draft.Pengesahan.Note = ""
	draft.Pengesahan.StatusKepsek = "Versi baru — menunggu persetujuan & TTD Kepala Sekolah setelah disimpan"

	draftBytes, _ := json.Marshal(draft)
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
	sem := "GANJIL"
	if strings.EqualFold(draft.Identitas.Semester, "genap") {
		sem = "GENAP"
	}
	ay := strings.ReplaceAll(strings.TrimSpace(draft.Identitas.Tahun), "-", "/")
	if ay == "" {
		ay = normalizeYear("")
	}

	now := time.Now()
	newDoc := &domain.TeachingDocument{
		ID:                      newID("doc"),
		AcademicYear:            ay,
		Semester:                sem,
		SubjectCode:             subjCode,
		SubjectName:             draft.Identitas.Mapel,
		GradeLevel:              grade,
		TeacherSsoID:            sess.GuruID,
		TeacherName:             sess.GuruName,
		DocType:                 domain.NormalizeAssistantDocType(draft.DocType),
		Title:                   draft.Title,
		ContentJSON:             json.RawMessage(`{}`),
		TemplateValuesJSON:      draftBytes,
		Status:                  domain.StatusDraft,
		WorkflowStage:           domain.AssistantStageDraf,
		PrincipalApprovalStatus: domain.PrincipalApprovalPending,
		Version:                 newVer,
		ParentDocID:             parentID,
		CreatedAt:               now,
		UpdatedAt:               now,
	}
	if err := u.repo.Create(ctx, newDoc); err != nil {
		return nil, err
	}

	sess.DocumentID = &newDoc.ID
	sess.DraftValuesJSON = draftBytes
	sess.Stage = domain.AssistantStageDraf
	sess.UpdatedAt = now
	if err := u.repo.UpdateAISession(ctx, sess); err != nil {
		return nil, err
	}
	u.syncSessionMeetings(ctx, sess.ID, newDoc.ID, draft)

	quota, _ := u.GetAIQuota(ctx, actorID)
	return u.buildAssistantResponse(ctx, sess, quota), nil
}

func (u *useCase) ListPrincipalApprovalDocuments(ctx context.Context, status string) ([]domain.TeachingDocument, error) {
	all, err := u.repo.ListDocuments(ctx, domain.DocumentFilter{})
	if err != nil {
		return nil, err
	}
	filterStatus := strings.ToUpper(strings.TrimSpace(status))
	out := make([]domain.TeachingDocument, 0)
	for _, doc := range all {
		dt := strings.ToUpper(strings.TrimSpace(doc.DocType))
		if dt != domain.DocTypeModulAjar && dt != domain.DocTypeRPP {
			continue
		}
		if strings.ToLower(strings.TrimSpace(doc.WorkflowStage)) != domain.AssistantStageTersimpan &&
			strings.ToUpper(strings.TrimSpace(doc.Status)) != domain.StatusPublished {
			continue
		}
		docStatus := strings.ToUpper(strings.TrimSpace(doc.PrincipalApprovalStatus))
		if docStatus == "" {
			docStatus = domain.PrincipalApprovalPending
		}
		if filterStatus != "" && docStatus != filterStatus {
			continue
		}
		out = append(out, doc)
	}
	return out, nil
}

func (u *useCase) ReviewPrincipalApproval(
	ctx context.Context,
	actorID, actorRole, actorName, docID string,
	req domain.PrincipalApprovalRequest,
) (*domain.TeachingDocument, error) {
	role := strings.ToUpper(strings.TrimSpace(actorRole))
	if !middleware.IsPrincipalRole(role) && role != "ADMIN" && role != "SUPER_ADMIN" {
		return nil, errors.New("hanya Kepala Sekolah atau Admin yang dapat menyetujui & menandatangani Modul Ajar")
	}

	doc, err := u.repo.GetByID(ctx, strings.TrimSpace(docID))
	if err != nil {
		return nil, err
	}
	if doc == nil {
		return nil, errors.New("dokumen perangkat ajar tidak ditemukan")
	}
	if strings.ToLower(strings.TrimSpace(doc.WorkflowStage)) != domain.AssistantStageTersimpan &&
		strings.ToUpper(strings.TrimSpace(doc.Status)) != domain.StatusPublished {
		return nil, fmt.Errorf("%w: dokumen belum disimpan guru sehingga belum dapat ditandatangani Kepala Sekolah", domain.ErrInvalidTransition)
	}

	decision := strings.ToUpper(strings.TrimSpace(req.Decision))
	note := strings.TrimSpace(req.Note)
	now := time.Now()

	switch decision {
	case domain.PrincipalApprovalApproved, "APPROVE", "SETUJU":
		doc.PrincipalApprovalStatus = domain.PrincipalApprovalApproved
		doc.PrincipalApprovedBy = strings.TrimSpace(actorID)
		if strings.TrimSpace(actorName) != "" {
			doc.PrincipalApprovedName = strings.TrimSpace(actorName)
		} else if profile := u.resolveSchoolProfile(ctx, ""); strings.TrimSpace(profile.PrincipalName) != "" {
			doc.PrincipalApprovedName = profile.PrincipalName
		}
		if strings.TrimSpace(doc.PrincipalApprovedNIP) == "" {
			if profile := u.resolveSchoolProfile(ctx, ""); strings.TrimSpace(profile.PrincipalNIP) != "" {
				doc.PrincipalApprovedNIP = profile.PrincipalNIP
			}
		}
		doc.PrincipalApprovedAt = &now
		doc.PrincipalSignatureCode = newSignatureCode()
		doc.PrincipalNote = note

		draft := parseAssistantDraft(doc.TemplateValuesJSON)
		if doc.Version > 0 {
			draft.Version = doc.Version
		}
		if strings.TrimSpace(draft.DocType) == "" {
			draft.DocType = domain.NormalizeAssistantDocType(doc.DocType)
		}
		if strings.TrimSpace(draft.Title) == "" {
			draft.Title = doc.Title
		}
		if strings.TrimSpace(draft.Identitas.Mapel) == "" {
			draft.Identitas.Mapel = doc.SubjectName
		}
		if strings.TrimSpace(draft.Identitas.Tingkat) == "" {
			draft.Identitas.Tingkat = doc.GradeLevel
		}
		if strings.TrimSpace(draft.Identitas.Guru) == "" {
			draft.Identitas.Guru = doc.TeacherName
		}
		draft.Pengesahan.KepsekNama = doc.PrincipalApprovedName
		draft.Pengesahan.KepsekNIP = doc.PrincipalApprovedNIP
		draft.Pengesahan.StatusCode = domain.PrincipalApprovalApproved
		draft.Pengesahan.StatusKepsek = "Disetujui & ditandatangani Kepala Sekolah"
		draft.Pengesahan.SignatureCode = doc.PrincipalSignatureCode
		draft.Pengesahan.ApprovedAt = now.Format(time.RFC3339)
		draft.Pengesahan.Note = note
		if updatedJSON, mErr := json.Marshal(draft); mErr == nil {
			doc.TemplateValuesJSON = updatedJSON
		}
		if savedFiles, sErr := exporter.SaveDraftFilesToFolder(draft); sErr == nil {
			doc.ExportedFilePath = savedFiles.DocxPath
			if ar := u.assistantRepo(); ar != nil {
				ver := doc.Version
				if ver <= 0 {
					ver = 1
				}
				_ = ar.UpsertDocumentVersion(ctx, &domain.DocumentVersion{
					ID:            fmt.Sprintf("ver-%s-v%d", doc.ID, ver),
					DocumentID:    doc.ID,
					Version:       ver,
					FolderPath:    savedFiles.FolderPath,
					DocxPath:      savedFiles.DocxPath,
					PdfPath:       savedFiles.PdfPath,
					DocxSizeBytes: savedFiles.DocxSize,
					PdfSizeBytes:  savedFiles.PdfSize,
					CreatedAt:     now,
				})
			}
		}
	case domain.PrincipalApprovalRevision, "REVISION", "REVISI":
		if note == "" {
			return nil, errors.New("catatan revisi wajib diisi saat mengembalikan dokumen ke guru")
		}
		doc.PrincipalApprovalStatus = domain.PrincipalApprovalRevision
		doc.PrincipalNote = note
		doc.PrincipalSignatureCode = ""
	default:
		return nil, errors.New("keputusan persetujuan tidak valid (gunakan APPROVED atau REVISION_REQUESTED)")
	}

	doc.UpdatedAt = now
	if err := u.repo.Update(ctx, doc); err != nil {
		return nil, err
	}
	return doc, nil
}

func (u *useCase) canAccessDocument(doc *domain.TeachingDocument, actorID, actorRole string) bool {
	if doc == nil {
		return false
	}
	role := strings.ToUpper(strings.TrimSpace(actorRole))
	if middleware.IsPrincipalRole(role) || role == "ADMIN" || role == "SUPER_ADMIN" || role == "WAKA_KURIKULUM" || role == "KESISWAAN" {
		return true
	}
	if strings.EqualFold(strings.TrimSpace(doc.TeacherSsoID), strings.TrimSpace(actorID)) {
		return true
	}
	return strings.EqualFold(doc.Status, domain.StatusPublished) && doc.IsSharedReference
}

func (u *useCase) collectDocumentVersions(ctx context.Context, doc *domain.TeachingDocument) ([]domain.DocumentVersion, error) {
	if doc == nil {
		return []domain.DocumentVersion{}, nil
	}
	ar := u.assistantRepo()
	if ar == nil {
		return []domain.DocumentVersion{}, nil
	}
	items, err := ar.ListDocumentVersions(ctx, doc.ID)
	if err != nil {
		return nil, err
	}
	// Sertakan juga riwayat versi dari rantai parent_doc_id (v1, v2, ...) agar semua versi tampil di satu tempat.
	seen := make(map[int]bool, len(items))
	for _, it := range items {
		seen[it.Version] = true
	}
	cur := doc
	for hop := 0; hop < 10 && cur.ParentDocID != nil && strings.TrimSpace(*cur.ParentDocID) != ""; hop++ {
		parent, pErr := u.repo.GetByID(ctx, strings.TrimSpace(*cur.ParentDocID))
		if pErr != nil || parent == nil {
			break
		}
		if pVers, err := ar.ListDocumentVersions(ctx, parent.ID); err == nil {
			for _, pv := range pVers {
				if !seen[pv.Version] {
					seen[pv.Version] = true
					items = append(items, pv)
				}
			}
		}
		cur = parent
	}
	return items, nil
}

func (u *useCase) ListDocumentVersions(ctx context.Context, actorID, actorRole, docID string) ([]domain.DocumentVersion, error) {
	did := strings.TrimSpace(docID)
	doc, err := u.repo.GetByID(ctx, did)
	if err != nil {
		return nil, err
	}
	if doc == nil {
		return nil, errors.New("dokumen perangkat ajar tidak ditemukan")
	}
	if !u.canAccessDocument(doc, actorID, actorRole) {
		return nil, errors.New("anda tidak memiliki akses ke riwayat versi dokumen ini")
	}
	return u.collectDocumentVersions(ctx, doc)
}

func (u *useCase) DownloadDocumentVersion(
	ctx context.Context,
	actorID, actorRole, docID string,
	version int,
	format string,
) (fileName, contentType string, payload []byte, err error) {
	did := strings.TrimSpace(docID)
	doc, err := u.repo.GetByID(ctx, did)
	if err != nil {
		return "", "", nil, err
	}
	if doc == nil {
		return "", "", nil, errors.New("dokumen perangkat ajar tidak ditemukan")
	}
	if !u.canAccessDocument(doc, actorID, actorRole) {
		return "", "", nil, errors.New("anda tidak memiliki akses untuk mengunduh dokumen ini")
	}

	targetDoc := doc
	if version > 0 && doc.Version != version {
		cur := doc
		for hop := 0; hop < 10 && cur.ParentDocID != nil && strings.TrimSpace(*cur.ParentDocID) != ""; hop++ {
			parent, pErr := u.repo.GetByID(ctx, strings.TrimSpace(*cur.ParentDocID))
			if pErr != nil || parent == nil {
				break
			}
			if parent.Version == version {
				targetDoc = parent
				break
			}
			cur = parent
		}
	}
	if version <= 0 {
		version = targetDoc.Version
		if version <= 0 {
			version = 1
		}
	}

	isPDF := strings.EqualFold(strings.TrimSpace(format), "pdf")
	ext := "docx"
	contentType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
	if isPDF {
		ext = "pdf"
		contentType = "application/pdf"
	}

	draft := parseAssistantDraft(targetDoc.TemplateValuesJSON)
	draft.Version = version
	if strings.TrimSpace(draft.DocType) == "" {
		draft.DocType = domain.NormalizeAssistantDocType(targetDoc.DocType)
	}
	if strings.TrimSpace(draft.Title) == "" {
		draft.Title = targetDoc.Title
	}
	if strings.TrimSpace(draft.Identitas.Mapel) == "" {
		draft.Identitas.Mapel = targetDoc.SubjectName
	}
	if strings.TrimSpace(draft.Identitas.Tingkat) == "" {
		draft.Identitas.Tingkat = targetDoc.GradeLevel
	}
	if strings.TrimSpace(draft.Identitas.Guru) == "" {
		draft.Identitas.Guru = targetDoc.TeacherName
	}
	if targetDoc.PrincipalApprovedName != "" {
		draft.Pengesahan.KepsekNama = targetDoc.PrincipalApprovedName
	}
	if targetDoc.PrincipalApprovedNIP != "" {
		draft.Pengesahan.KepsekNIP = targetDoc.PrincipalApprovedNIP
	}
	if targetDoc.PrincipalSignatureCode != "" {
		draft.Pengesahan.SignatureCode = targetDoc.PrincipalSignatureCode
	}

	_, baseName := domain.DocumentFolderParts(draft)
	fileName = baseName + "." + ext

	// Coba baca dari arsip disk berversi terlebih dahulu
	if ar := u.assistantRepo(); ar != nil {
		if verRow, gErr := ar.GetDocumentVersion(ctx, targetDoc.ID, version); gErr == nil && verRow != nil {
			diskPath := verRow.DocxPath
			if isPDF {
				diskPath = verRow.PdfPath
			}
			if diskPath != "" {
				if data, rErr := os.ReadFile(diskPath); rErr == nil && len(data) > 0 {
					return filepath.Base(diskPath), contentType, data, nil
				}
			}
		}
	}

	// Fallback: buat ulang berkas di memori bila file di disk tidak ditemukan atau belum disimpan
	if isPDF {
		payload, err = exporter.BuildDraftPDFBytes(draft)
	} else {
		payload, err = exporter.BuildDraftDocxBytes(draft)
	}
	if err != nil {
		return "", "", nil, err
	}
	return fileName, contentType, payload, nil
}

func (u *useCase) ListApprovedModuleMeetings(ctx context.Context, filter domain.ApprovedMeetingFilter) ([]domain.ApprovedModuleMeeting, error) {
	ar := u.assistantRepo()
	if ar == nil {
		return []domain.ApprovedModuleMeeting{}, nil
	}
	return ar.ListApprovedModuleMeetings(ctx, filter)
}
