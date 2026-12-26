package usecase

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"strings"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
	"github.com/spenspra/kesiswaan-be/internal/kurikulum/exporter"
)

func synthesizeEffectiveWeeksForCount(ay, sem string, count int) domain.EffectiveWeeksResult {
	res := domain.EffectiveWeeksResult{
		AcademicYear:      ay,
		Semester:          strings.ToUpper(sem),
		SchoolDaysPerWeek: 5,
		TotalWeeks:        count,
		NonEffectiveWeeks: 0,
		EffectiveWeeks:    count,
		Monthly:           []domain.MonthlyWeekBreakdown{},
		Weeks:             make([]domain.CalendarWeekSlot, 0, count),
	}
	monthNo := 7
	if strings.EqualFold(sem, "GENAP") {
		monthNo = 1
	}
	for i := 1; i <= count; i++ {
		m := monthNo + ((i - 1) / 4)
		if m > 12 {
			m = ((m - 1) % 12) + 1
		}
		res.Weeks = append(res.Weeks, domain.CalendarWeekSlot{
			WeekIndex:   i,
			Month:       m,
			MonthName:   domain.IndonesianMonthName(m),
			WeekOfMonth: ((i - 1) % 4) + 1,
			IsEffective: true,
		})
	}
	return res
}

func (u *useCase) GeneratePackageForSession(
	ctx context.Context,
	actorID, actorRole, sessionID string,
) (*domain.AssistantSessionResponse, error) {
	sess, err := u.GetAISession(ctx, actorID, actorRole, sessionID)
	if err != nil {
		return nil, err
	}
	stage := strings.ToLower(strings.TrimSpace(sess.Stage))
	if stage != domain.AssistantStageDisetujui {
		return nil, fmt.Errorf("%w: tekan Setujui Rancangan terlebih dahulu sebelum membuat paket 9 dokumen", domain.ErrInvalidTransition)
	}

	draft := parseAssistantDraft(sess.DraftValuesJSON)
	u.applyOfficialCPFromDB(ctx, &draft)
	if draft.CPNeedsReview || draft.CP.Status != "found" {
		return nil, errors.New("CP belum tersedia atau perlu diperiksa; paket belum dapat dibuat sebelum CP resmi diverifikasi admin")
	}
	if draft.EffectiveWeeks <= 0 {
		return nil, errors.New("kalender pendidikan semester ini belum diatur oleh admin (minggu efektif = 0); pembuatan dokumen dinonaktifkan sementara")
	}
	if missing := domain.ComputeMissingRequiredSections(draft); len(missing) > 0 {
		return nil, fmt.Errorf("paket belum dapat dibuat; lengkapi bagian berikut: %s", strings.Join(missing, ", "))
	}

	ar := u.assistantRepo()
	if ar == nil {
		return nil, errors.New("penyimpanan paket dokumen tidak tersedia")
	}

	ay := strings.ReplaceAll(strings.TrimSpace(draft.Identitas.Tahun), "-", "/")
	if ay == "" {
		ay = normalizeYear(sess.AcademicYear)
	}
	sem := strings.ToUpper(strings.TrimSpace(draft.Identitas.Semester))
	if sem == "" {
		sem = normalizeSemester(sess.Semester)
	}

	// Ambil rincian minggu efektif dari kalender terverifikasi/SSO bila cocok dengan draft.EffectiveWeeks
	var ewResult domain.EffectiveWeeksResult
	var calRaw []byte
	var calName string
	if cal, cErr := ar.GetAcademicCalendar(ctx, ay, sem); cErr == nil && cal != nil && strings.EqualFold(cal.Status, domain.CalendarStatusVerified) {
		calRaw = cal.SourceFileBytes
		calName = cal.SourceFilename
	}
	if ewResp, ewErr := u.GetEffectiveWeeks(ctx, ay, sem); ewErr == nil && ewResp != nil && ewResp.Result.EffectiveWeeks > 0 {
		ewResult = ewResp.Result
		if draft.EffectiveWeeks <= 0 {
			draft.EffectiveWeeks = ewResult.EffectiveWeeks
		}
	}
	if ewResult.EffectiveWeeks != draft.EffectiveWeeks && draft.EffectiveWeeks > 0 {
		ewResult = synthesizeEffectiveWeeksForCount(ay, sem, draft.EffectiveWeeks)
	}

	mats := make([]domain.MaterialAllocationInput, 0, len(draft.ATPRows))
	for _, r := range draft.ATPRows {
		mats = append(mats, domain.MaterialAllocationInput{
			ID:          r.ID,
			TP:          r.TP,
			Title:       r.Materi,
			TotalJP:     r.TotalJP,
			SummativeJP: r.SummativeJP,
		})
	}
	minutesPerJP := configuredMinutesPerJP()
	alloc := domain.CalculateJPAllocation(domain.JPAllocationInput{
		EffectiveWeeks: draft.EffectiveWeeks,
		JPPerWeek:      draft.JPPerWeek,
		MinutesPerJP:   minutesPerJP,
		Materials:      mats,
		ReserveJP:      draft.ReserveJP,
	})
	if !alloc.CanGenerateDocuments {
		return nil, fmt.Errorf("paket belum dapat dibuat: %s", strings.Join(alloc.Errors, "; "))
	}

	promes, err := domain.DistributePromesWeekly(ewResult, alloc)
	if err != nil {
		return nil, err
	}

	// Resolusi template (khusus mapel terlebih dulu, lalu template umum)
	subjCode := strings.TrimSpace(draft.Identitas.MapelKode)
	if subjCode == "" {
		subjCode = domain.CanonicalCPSubjectCode(draft.Identitas.Mapel)
	}
	resolvedTemplates := make(map[string]*domain.DocumentTemplate)
	for _, spec := range domain.CanonicalPackageDocSpecs() {
		if tpl, tErr := u.ResolveTemplate(ctx, spec.DocType, subjCode); tErr == nil && tpl != nil {
			resolvedTemplates[strings.ToUpper(spec.DocType)] = tpl
		}
	}

	cpRefs, _ := ar.ListCPReferences(ctx, subjCode, draft.Identitas.Mapel, draft.Identitas.Fase)

	// Hitung versi paket berikutnya tanpa menimpa versi sebelumnya
	existingPkgs, _ := ar.ListSessionPackages(ctx, sess.ID)
	nextVer := 1
	for _, p := range existingPkgs {
		if p.Version >= nextVer {
			nextVer = p.Version + 1
		}
	}

	schoolAddr := strings.TrimSpace(os.Getenv("SCHOOL_ADDRESS"))
	kotaSekolah := strings.TrimSpace(os.Getenv("SCHOOL_CITY"))
	if kotaSekolah == "" {
		kotaSekolah = "Prambon"
	}

	draft.Version = nextVer
	folderDisplay, files, err := exporter.GeneratePackageToFolder(exporter.PackageRenderInput{
		Draft:                draft,
		Version:              nextVer,
		MinutesPerJP:         minutesPerJP,
		SchoolAddress:        schoolAddr,
		KotaSekolah:          kotaSekolah,
		EffectiveWeeks:       ewResult,
		Allocation:           alloc,
		Promes:               *promes,
		CPReferences:         cpRefs,
		VerifiedCalendarRaw:  calRaw,
		VerifiedCalendarName: calName,
	}, resolvedTemplates)
	if err != nil {
		return nil, err
	}

	filesJSON, _ := json.Marshal(files)
	snapshotJSON, _ := json.Marshal(draft)
	now := time.Now()
	pkg := &domain.DocumentPackage{
		ID:           newID("pkg"),
		SessionID:    sess.ID,
		DocumentID:   sess.DocumentID,
		Version:      nextVer,
		AcademicYear: ay,
		Semester:     sem,
		SubjectCode:  subjCode,
		SubjectName:  draft.Identitas.Mapel,
		GradeLevel:   draft.Identitas.Tingkat,
		TeacherID:    sess.GuruID,
		TeacherName:  sess.GuruName,
		FolderPath:   folderDisplay,
		Status:       domain.AssistantStageDibuat,
		FilesJSON:    filesJSON,
		SnapshotJSON: snapshotJSON,
		Files:        files,
		CreatedAt:    now,
		UpdatedAt:    now,
	}
	if err := ar.CreateDocumentPackage(ctx, pkg); err != nil {
		return nil, err
	}

	draft.SKLNeedsReview = false
	draft.ATPNeedsReview = false
	draft.DerivativesNeedRebuild = false
	draft.ReviewNote = ""
	draftBytes, _ := json.Marshal(draft)
	sess.DraftValuesJSON = draftBytes
	sess.Stage = domain.AssistantStageDibuat
	sess.UpdatedAt = now
	if err := u.repo.UpdateAISession(ctx, sess); err != nil {
		return nil, err
	}

	quota, _ := u.GetAIQuota(ctx, actorID)
	return u.buildAssistantResponse(ctx, sess, quota), nil
}

func (u *useCase) ListSessionPackages(ctx context.Context, actorID, actorRole, sessionID string) ([]domain.DocumentPackage, error) {
	if _, err := u.GetAISession(ctx, actorID, actorRole, sessionID); err != nil {
		return nil, err
	}
	ar := u.assistantRepo()
	if ar == nil {
		return []domain.DocumentPackage{}, nil
	}
	return ar.ListSessionPackages(ctx, sessionID)
}

func (u *useCase) DownloadPackageFile(ctx context.Context, actorID, actorRole, packageID, docType string) (string, string, []byte, error) {
	ar := u.assistantRepo()
	if ar == nil {
		return "", "", nil, errors.New("penyimpanan paket dokumen tidak tersedia")
	}
	pkg, err := ar.GetDocumentPackageByID(ctx, packageID)
	if err != nil {
		return "", "", nil, err
	}
	if pkg == nil {
		return "", "", nil, errors.New("paket dokumen tidak ditemukan")
	}
	if !strings.EqualFold(pkg.TeacherID, actorID) && !isAdminRole(actorRole) {
		return "", "", nil, errors.New("akses ditolak: paket ini milik guru lain")
	}

	target := strings.ToUpper(strings.TrimSpace(docType))
	if target == "" || target == "ZIP" || target == "ALL" {
		zipBytes, zErr := exporter.BuildPackageZipBytes(pkg.Files)
		if zErr != nil {
			return "", "", nil, zErr
		}
		safeMapel := strings.ReplaceAll(strings.TrimSpace(pkg.SubjectName), " ", "_")
		if safeMapel == "" {
			safeMapel = pkg.SubjectCode
		}
		fileName := fmt.Sprintf("Paket_Perangkat_Ajar_%s_Kls%s_v%d.zip", safeMapel, pkg.GradeLevel, pkg.Version)
		return fileName, "application/zip", zipBytes, nil
	}

	for _, f := range pkg.Files {
		if strings.EqualFold(f.DocType, target) {
			raw, rErr := os.ReadFile(f.FilePath)
			if rErr != nil {
				return "", "", nil, fmt.Errorf("berkas %s tidak ditemukan di folder: %w", f.FileName, rErr)
			}
			return f.FileName, f.ContentType, raw, nil
		}
	}
	return "", "", nil, fmt.Errorf("dokumen '%s' tidak ditemukan di dalam paket ini", docType)
}
