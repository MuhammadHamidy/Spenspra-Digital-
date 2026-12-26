package usecase

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
)

type stubAssistantVersionRepo struct {
	*stubSessionRepo
	versions  map[string]domain.DocumentVersion
	calendars map[string]*domain.AcademicCalendarConfig
	packages  map[string]*domain.DocumentPackage
	meetings  map[string][]domain.DocumentMeeting
	cpRefs    map[string]domain.CPReference
}

func newStubAssistantVersionRepo() *stubAssistantVersionRepo {
	return &stubAssistantVersionRepo{
		stubSessionRepo: newStubSessionRepo(),
		versions:        make(map[string]domain.DocumentVersion),
		calendars:       make(map[string]*domain.AcademicCalendarConfig),
		packages:        make(map[string]*domain.DocumentPackage),
		meetings:        make(map[string][]domain.DocumentMeeting),
		cpRefs:          make(map[string]domain.CPReference),
	}
}

func (r *stubAssistantVersionRepo) seedVerifiedCP(code, name, fase string) {
	if r.cpRefs == nil {
		r.cpRefs = make(map[string]domain.CPReference)
	}
	id := "cp-test-" + strings.ToLower(domain.NormalizeCode(code)) + "-" + strings.ToLower(fase)
	r.cpRefs[id] = domain.CPReference{
		ID:                 id,
		SubjectCode:        strings.ToUpper(strings.TrimSpace(code)),
		SubjectName:        strings.TrimSpace(name),
		Fase:               strings.ToUpper(strings.TrimSpace(fase)),
		Elemen:             "Elemen Uji",
		CPText:             "Naskah CP resmi terverifikasi untuk pengujian " + name,
		SourceRef:          "Kepka BSKAP 046/H/KR/2025",
		SourcePage:         "12",
		VerificationStatus: domain.CPStatusTerverifikasi,
		IsActive:           true,
	}
}

func (r *stubAssistantVersionRepo) seedVerifiedCalendar(ay, sem, startDate, endDate string) {
	if r.calendars == nil {
		r.calendars = make(map[string]*domain.AcademicCalendarConfig)
	}
	key := ay + "|" + strings.ToUpper(strings.TrimSpace(sem))
	r.calendars[key] = &domain.AcademicCalendarConfig{
		ID:                "cal-test-" + key,
		AcademicYear:      ay,
		Semester:          strings.ToUpper(strings.TrimSpace(sem)),
		StartDate:         startDate,
		EndDate:           endDate,
		SchoolDaysPerWeek: 5,
		EventsJSON:        []byte(`[]`),
		Status:            domain.CalendarStatusVerified,
	}
}

func (r *stubAssistantVersionRepo) ListCPReferences(_ context.Context, subjectCode, subjectName, fase string) ([]domain.CPReference, error) {
	cands := domain.CPSubjectCodeCandidates(subjectCode)
	sn := strings.ToLower(strings.TrimSpace(subjectName))
	f := strings.ToUpper(strings.TrimSpace(strings.TrimPrefix(strings.ToUpper(fase), "FASE ")))
	out := make([]domain.CPReference, 0)
	for _, cp := range r.cpRefs {
		if !cp.IsActive || cp.VerificationStatus != domain.CPStatusTerverifikasi {
			continue
		}
		if f != "" && strings.ToUpper(cp.Fase) != f {
			continue
		}
		match := false
		for _, c := range cands {
			if strings.EqualFold(cp.SubjectCode, c) {
				match = true
				break
			}
		}
		if !match && sn != "" && strings.Contains(strings.ToLower(cp.SubjectName), sn) {
			match = true
		}
		if match || (len(cands) == 0 && sn == "") {
			out = append(out, cp)
		}
	}
	return out, nil
}

func (r *stubAssistantVersionRepo) ListAllCPReferences(_ context.Context, subjectCode, subjectName, fase, status string) ([]domain.CPReference, error) {
	st := strings.ToLower(strings.TrimSpace(status))
	out := make([]domain.CPReference, 0)
	for _, cp := range r.cpRefs {
		if st != "" && strings.ToLower(cp.VerificationStatus) != st {
			continue
		}
		if subjectCode != "" && !strings.EqualFold(cp.SubjectCode, subjectCode) {
			continue
		}
		if subjectName != "" && !strings.Contains(strings.ToLower(cp.SubjectName), strings.ToLower(subjectName)) {
			continue
		}
		if fase != "" && !strings.EqualFold(cp.Fase, fase) {
			continue
		}
		out = append(out, cp)
	}
	return out, nil
}

func (r *stubAssistantVersionRepo) UpsertCPReferences(_ context.Context, items []domain.CPReference) error {
	if r.cpRefs == nil {
		r.cpRefs = make(map[string]domain.CPReference)
	}
	for _, it := range items {
		r.cpRefs[it.ID] = it
	}
	return nil
}

func (r *stubAssistantVersionRepo) VerifyCPReferences(_ context.Context, ids []string, verifierID, verifierName string) ([]domain.CPReference, error) {
	now := time.Now()
	out := make([]domain.CPReference, 0, len(ids))
	for _, id := range ids {
		cp, ok := r.cpRefs[id]
		if !ok {
			continue
		}
		cp.VerificationStatus = domain.CPStatusTerverifikasi
		cp.IsActive = true
		cp.VerifiedByID = verifierID
		cp.VerifiedByName = verifierName
		cp.VerifiedAt = &now
		r.cpRefs[id] = cp
		out = append(out, cp)
	}
	return out, nil
}

func (r *stubAssistantVersionRepo) GetAcademicCalendar(_ context.Context, academicYear, semester string) (*domain.AcademicCalendarConfig, error) {
	if r.calendars == nil {
		return nil, nil
	}
	key := academicYear + "|" + semester
	if c, ok := r.calendars[key]; ok {
		cp := *c
		return &cp, nil
	}
	return nil, nil
}

func (r *stubAssistantVersionRepo) UpsertAcademicCalendar(_ context.Context, cal *domain.AcademicCalendarConfig) error {
	if cal == nil {
		return nil
	}
	if r.calendars == nil {
		r.calendars = make(map[string]*domain.AcademicCalendarConfig)
	}
	cp := *cal
	r.calendars[cal.AcademicYear+"|"+cal.Semester] = &cp
	return nil
}

func (r *stubAssistantVersionRepo) CreateDocumentPackage(_ context.Context, pkg *domain.DocumentPackage) error {
	if pkg == nil {
		return nil
	}
	if r.packages == nil {
		r.packages = make(map[string]*domain.DocumentPackage)
	}
	cp := *pkg
	r.packages[pkg.ID] = &cp
	return nil
}

func (r *stubAssistantVersionRepo) ListSessionPackages(_ context.Context, sessionID string) ([]domain.DocumentPackage, error) {
	out := make([]domain.DocumentPackage, 0)
	for _, p := range r.packages {
		if p.SessionID == sessionID {
			out = append(out, *p)
		}
	}
	// urutkan version DESC
	for i := 0; i < len(out); i++ {
		for j := i + 1; j < len(out); j++ {
			if out[j].Version > out[i].Version {
				out[i], out[j] = out[j], out[i]
			}
		}
	}
	return out, nil
}

func (r *stubAssistantVersionRepo) GetDocumentPackageByID(_ context.Context, id string) (*domain.DocumentPackage, error) {
	if p, ok := r.packages[id]; ok {
		cp := *p
		return &cp, nil
	}
	return nil, nil
}

func (r *stubAssistantVersionRepo) MarkSessionPackagesNeedRebuild(_ context.Context, sessionID string) error {
	for id, p := range r.packages {
		if p.SessionID == sessionID && p.Status == domain.AssistantStageDibuat {
			p.Status = domain.AssistantStagePerluDibuatUlang
			r.packages[id] = p
		}
	}
	return nil
}

func (r *stubAssistantVersionRepo) ReplaceSessionMeetings(_ context.Context, sessionID, documentID string, rows []domain.DocumentMeeting) error {
	cp := make([]domain.DocumentMeeting, len(rows))
	copy(cp, rows)
	if sessionID != "" {
		r.meetings["sess:"+sessionID] = cp
	}
	if documentID != "" {
		r.meetings["doc:"+documentID] = cp
	}
	return nil
}

func (r *stubAssistantVersionRepo) ListSessionMeetings(_ context.Context, sessionID, documentID string) ([]domain.DocumentMeeting, error) {
	if sessionID != "" {
		if rows, ok := r.meetings["sess:"+sessionID]; ok {
			return rows, nil
		}
	}
	if documentID != "" {
		if rows, ok := r.meetings["doc:"+documentID]; ok {
			return rows, nil
		}
	}
	return []domain.DocumentMeeting{}, nil
}

func (r *stubAssistantVersionRepo) UpsertDocumentVersion(_ context.Context, v *domain.DocumentVersion) error {
	if v == nil {
		return nil
	}
	r.versions[v.ID] = *v
	return nil
}

func (r *stubAssistantVersionRepo) ListDocumentVersions(_ context.Context, documentID string) ([]domain.DocumentVersion, error) {
	var out []domain.DocumentVersion
	for _, v := range r.versions {
		if v.DocumentID == documentID {
			out = append(out, v)
		}
	}
	return out, nil
}

func (r *stubAssistantVersionRepo) GetDocumentVersion(_ context.Context, documentID string, version int) (*domain.DocumentVersion, error) {
	for _, v := range r.versions {
		if v.DocumentID == documentID && v.Version == version {
			cp := v
			return &cp, nil
		}
	}
	return nil, nil
}

func (r *stubAssistantVersionRepo) ListApprovedModuleMeetings(_ context.Context, _ domain.ApprovedMeetingFilter) ([]domain.ApprovedModuleMeeting, error) {
	var out []domain.ApprovedModuleMeeting
	for _, doc := range r.docs {
		if doc.PrincipalApprovalStatus != domain.PrincipalApprovalApproved {
			continue
		}
		if doc.DocType != domain.DocTypeModulAjar && doc.DocType != domain.DocTypeRPP {
			continue
		}
		var draft domain.DraftRancangan
		_ = json.Unmarshal(doc.TemplateValuesJSON, &draft)
		for i, m := range draft.Pertemuan {
			out = append(out, domain.ApprovedModuleMeeting{
				DocumentID:             doc.ID,
				DocumentTitle:          doc.Title,
				DocType:                doc.DocType,
				Version:                doc.Version,
				SubjectCode:            doc.SubjectCode,
				SubjectName:            doc.SubjectName,
				GradeLevel:             doc.GradeLevel,
				PrincipalSignatureCode: doc.PrincipalSignatureCode,
				MeetingID:              "mtg-" + doc.ID + "-" + string(rune('1'+i)),
				MeetingNumber:          i + 1,
				JP:                     2,
				Focus:                  m.Fokus,
			})
		}
	}
	return out, nil
}

func buildCompleteDraft(docType string) domain.DraftRancangan {
	return domain.DraftRancangan{
		DocType: docType,
		Title:   "Modul Ajar Informatika Kelas 7 - Ancaman Siber",
		Version: 1,
		Identitas: domain.DraftIdentitas{
			Sekolah:  "SMP Negeri 1 Prambon",
			Guru:     "Hamid",
			Mapel:    "Informatika",
			Tingkat:  "7",
			Fase:     "D",
			Tahun:    "2026-2027",
			Semester: "Ganjil",
			JP:       "4 JP (2 Pertemuan × 2 JP)",
			Topik:    "Ancaman Siber",
		},
		Tujuan: "Peserta didik mampu mengenali ancaman siber dan melindungi data pribadi.",
		Komponen: domain.DraftKomponen{
			Model:  "Problem-Based Learning",
			Metode: "Diskusi kelompok",
		},
		Pertemuan: []domain.DraftPertemuan{
			{
				Nomor:    1,
				JP:       "2 JP",
				Fokus:    "Mengenali ancaman siber",
				Kegiatan: "Pendahuluan, Inti, Penutup",
			},
		},
		Asesmen: domain.DraftAsesmen{
			Formatif: "Observasi diskusi",
		},
		LKPD: domain.DraftLKPD{
			Judul:    "LKPD Ancaman Siber",
			Petunjuk: "Baca teks bersama kelompok",
			Tugas:    "Identifikasi 3 ancaman siber",
		},
	}
}

func TestAssistantWorkflow_StrictTransitionsAndVersioning(t *testing.T) {
	t.Setenv("KURIKULUM_STORAGE_DIR", t.TempDir())
	ctx := context.Background()
	repo := newStubAssistantVersionRepo()
	repo.seedVerifiedCP("INF", "Informatika", "D")
	uc := NewUseCase(repo, &stubAIProvider{}, nil, nil, nil)

	// 1. Buat sesi kosong & pastikan Approve gagal jika bagian wajib belum lengkap
	sessRes, err := uc.CreateAssistantSession(ctx, "guru-1", "Hamid", domain.CreateAssistantSessionRequest{
		DocType: domain.DocTypeModulAjar,
	})
	if err != nil {
		t.Fatalf("CreateAssistantSession failed: %v", err)
	}
	if _, err := uc.ApproveAssistantSession(ctx, "guru-1", "GURU", sessRes.SessionID); err == nil {
		t.Fatalf("expected ApproveAssistantSession to fail on incomplete draft")
	}

	// 2. Simpan rancangan lengkap
	complete := buildCompleteDraft(domain.DocTypeModulAjar)
	if _, err := uc.SaveAssistantDraft(ctx, "guru-1", "GURU", sessRes.SessionID, domain.SaveAssistantDraftRequest{Draft: complete}); err != nil {
		t.Fatalf("SaveAssistantDraft failed: %v", err)
	}

	// 3. Finalize sebelum Approve harus ditolak
	if _, err := uc.FinalizeAssistantSession(ctx, "guru-1", "GURU", sessRes.SessionID); !errors.Is(err, domain.ErrInvalidTransition) {
		t.Fatalf("expected ErrInvalidTransition when finalizing before approve, got %v", err)
	}

	// 4. Approve -> Finalize -> Save
	approved, err := uc.ApproveAssistantSession(ctx, "guru-1", "GURU", sessRes.SessionID)
	if err != nil || approved.Stage != domain.AssistantStageDisetujui {
		t.Fatalf("expected stage disetujui, got %+v err=%v", approved, err)
	}

	finalized, err := uc.FinalizeAssistantSession(ctx, "guru-1", "GURU", sessRes.SessionID)
	if err != nil || finalized.Stage != domain.AssistantStageFinal {
		t.Fatalf("expected stage final, got %+v err=%v", finalized, err)
	}

	// Edit saat final harus terkunci (ErrStageLocked)
	if _, err := uc.SaveAssistantDraft(ctx, "guru-1", "GURU", sessRes.SessionID, domain.SaveAssistantDraftRequest{Draft: complete}); !errors.Is(err, domain.ErrStageLocked) {
		t.Fatalf("expected ErrStageLocked on final document, got %v", err)
	}

	saved, err := uc.SaveAssistantSession(ctx, "guru-1", "GURU", sessRes.SessionID)
	if err != nil || saved.Stage != domain.AssistantStageTersimpan {
		t.Fatalf("expected stage tersimpan, got %+v err=%v", saved, err)
	}
	if saved.PrincipalStatus != domain.PrincipalApprovalPending {
		t.Fatalf("expected Modul Ajar to await principal approval, got %q", saved.PrincipalStatus)
	}
	v1DocID := saved.DocumentID

	// 5. Guru biasa tidak boleh TTD Kepala Sekolah
	if _, err := uc.ReviewPrincipalApproval(ctx, "guru-1", "GURU", "Hamid", v1DocID, domain.PrincipalApprovalRequest{Decision: domain.PrincipalApprovalApproved}); err == nil {
		t.Fatalf("expected regular guru to be rejected from principal approval")
	}

	// 6. Kepala Sekolah menyetujui & TTD -> muncul kode tanda tangan
	signed, err := uc.ReviewPrincipalApproval(ctx, "ks-1", "KEPALA_SEKOLAH", "Yekti Eriani, S.Pd., M.Pd.", v1DocID, domain.PrincipalApprovalRequest{
		Decision: domain.PrincipalApprovalApproved,
		Note:     "Siap digunakan di kelas.",
	})
	if err != nil {
		t.Fatalf("principal approval failed: %v", err)
	}
	if signed.PrincipalApprovalStatus != domain.PrincipalApprovalApproved || !strings.HasPrefix(signed.PrincipalSignatureCode, "TTD-KS-SPENSPRA-") {
		t.Fatalf("expected signed status & signature code, got status=%q code=%q", signed.PrincipalApprovalStatus, signed.PrincipalSignatureCode)
	}

	// 7. Buat versi baru -> v2 dengan parent_doc_id = v1, v1 tetap tersimpan utuh
	v2, err := uc.CreateNewAssistantVersion(ctx, "guru-1", "GURU", sessRes.SessionID)
	if err != nil {
		t.Fatalf("CreateNewAssistantVersion failed: %v", err)
	}
	if v2.Version != 2 || v2.Stage != domain.AssistantStageDraf || v2.DocumentID == v1DocID {
		t.Fatalf("expected new v2 draf doc, got v=%d stage=%s doc=%s (v1=%s)", v2.Version, v2.Stage, v2.DocumentID, v1DocID)
	}

	v2Doc, _ := repo.GetByID(ctx, v2.DocumentID)
	if v2Doc == nil || v2Doc.ParentDocID == nil || *v2Doc.ParentDocID != v1DocID {
		t.Fatalf("expected v2 parent_doc_id=%s, got %+v", v1DocID, v2Doc)
	}
	v1Doc, _ := repo.GetByID(ctx, v1DocID)
	if v1Doc == nil || v1Doc.PrincipalApprovalStatus != domain.PrincipalApprovalApproved {
		t.Fatalf("expected v1 to remain approved and untouched, got %+v", v1Doc)
	}

	// Pastikan draft JSON tersimpan utuh
	var parsed domain.DraftRancangan
	if err := json.Unmarshal(v2Doc.TemplateValuesJSON, &parsed); err != nil || parsed.Version != 2 {
		t.Fatalf("expected v2 draft JSON version=2, err=%v got=%+v", err, parsed)
	}

	// 8. Verifikasi berkas DOCX & PDF v1 tersimpan & sudah diperbarui dengan TTD Kepala Sekolah
	vers, err := uc.ListDocumentVersions(ctx, "guru-1", "GURU", v1DocID)
	if err != nil || len(vers) != 1 {
		t.Fatalf("expected 1 saved version for v1, got %d err=%v", len(vers), err)
	}
	if _, err := os.Stat(vers[0].DocxPath); err != nil {
		t.Fatalf("expected v1 DOCX on disk: %v", err)
	}
	if _, err := os.Stat(vers[0].PdfPath); err != nil {
		t.Fatalf("expected v1 PDF on disk: %v", err)
	}

	pdfName, pdfCT, pdfBytes, err := uc.DownloadDocumentVersion(ctx, "guru-1", "GURU", v1DocID, 1, "pdf")
	if err != nil {
		t.Fatalf("DownloadDocumentVersion PDF failed: %v", err)
	}
	if pdfCT != "application/pdf" || !strings.HasSuffix(pdfName, ".pdf") || !bytes.Contains(pdfBytes, []byte(signed.PrincipalSignatureCode)) {
		t.Fatalf("expected signed PDF download, got name=%q ct=%q len=%d", pdfName, pdfCT, len(pdfBytes))
	}

	docxName, docxCT, docxBytes, err := uc.DownloadDocumentVersion(ctx, "guru-1", "GURU", v1DocID, 1, "docx")
	if err != nil {
		t.Fatalf("DownloadDocumentVersion DOCX failed: %v", err)
	}
	if !strings.HasSuffix(docxName, ".docx") || !strings.Contains(docxCT, "wordprocessingml") || !bytes.HasPrefix(docxBytes, []byte("PK")) {
		t.Fatalf("expected valid DOCX zip download, got name=%q ct=%q len=%d", docxName, docxCT, len(docxBytes))
	}

	// 9. Pastikan API internal hanya mengembalikan Modul Ajar yang sudah disetujui & TTD Kepsek.
	approvedMeetings, err := uc.ListApprovedModuleMeetings(ctx, domain.ApprovedMeetingFilter{
		SubjectCode: "INF",
		GradeLevel:  "7",
	})
	if err != nil {
		t.Fatalf("ListApprovedModuleMeetings failed: %v", err)
	}
	if len(approvedMeetings) != 1 || approvedMeetings[0].DocumentID != v1DocID {
		t.Fatalf("expected only signed v1 doc meeting, got %+v", approvedMeetings)
	}
}
