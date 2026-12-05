package usecase

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"strconv"
	"strings"
	"time"

	"github.com/sso/sso-be/sso/module/class_promotion/domain"
	"github.com/xuri/excelize/v2"
)

type useCase struct {
	repo domain.Repository
}

func NewUseCase(repo domain.Repository) domain.UseCase {
	return &useCase{repo: repo}
}

var validActions = map[string]bool{
	"PROMOTED":        true,
	"RETAINED":        true,
	"GRADUATED":       true,
	"TRANSFERRED_OUT": true,
}

func normalizeAction(action string) string {
	a := strings.ToUpper(strings.TrimSpace(action))
	switch a {
	case "NAIK", "NAIK_KELAS", "PROMOTED":
		return "PROMOTED"
	case "TINGGAL", "TINGGAL_KELAS", "RETAINED":
		return "RETAINED"
	case "LULUS", "ALUMNI", "GRADUATED":
		return "GRADUATED"
	case "MUTASI", "PINDAH", "KELUAR", "TRANSFERRED_OUT":
		return "TRANSFERRED_OUT"
	default:
		return ""
	}
}

func targetStatusForAction(action string) string {
	switch action {
	case "GRADUATED":
		return "GRADUATED"
	case "TRANSFERRED_OUT":
		return "TRANSFERRED_OUT"
	default:
		return "ACTIVE"
	}
}

func (u *useCase) BuildAutoMap(ctx context.Context, req domain.AutoMapRequest) ([]domain.PromotionMappingItem, error) {
	students, err := u.repo.ListActiveStudents(ctx, req.SourceClass)
	if err != nil {
		return nil, err
	}
	gradYear := extractEndYear(req.FromAcademicYear)
	out := make([]domain.PromotionMappingItem, 0, len(students))
	for _, s := range students {
		nextClass, action := domain.ComputeNextClassCode(s.ClassName)
		item := domain.PromotionMappingItem{
			StudentSSOID:  s.ID,
			StudentNISN:   s.NISN,
			StudentName:   s.FullName,
			FromClassName: s.ClassName,
			ToClassName:   nextClass,
			Action:        action,
			FromStatus:    s.StudentStatus,
			TargetStatus:  targetStatusForAction(action),
		}
		if action == "GRADUATED" && gradYear > 0 {
			y := gradYear
			item.GraduationYear = &y
		}
		out = append(out, item)
	}
	return out, nil
}

func extractEndYear(acadYear string) int {
	parts := strings.Split(strings.TrimSpace(acadYear), "/")
	if len(parts) == 2 {
		if y, err := strconv.Atoi(strings.TrimSpace(parts[1])); err == nil && y > 2000 {
			return y
		}
	}
	if len(parts) == 1 {
		if y, err := strconv.Atoi(strings.TrimSpace(parts[0])); err == nil && y > 2000 {
			return y
		}
	}
	return time.Now().Year()
}

func (u *useCase) GenerateTemplateExcel(ctx context.Context, fromYear, toYear string) ([]byte, error) {
	students, err := u.repo.ListActiveStudents(ctx, "")
	if err != nil {
		return nil, err
	}
	f := excelize.NewFile()
	defer f.Close()

	sheet := "Pemetaan_Kenaikan_Kelas"
	f.SetSheetName("Sheet1", sheet)

	headers := []string{
		"NISN (Wajib)",
		"Nama Lengkap",
		"Kelas Saat Ini",
		"Kode Kelas Baru",
		"Status (PROMOTED/RETAINED/GRADUATED/TRANSFERRED_OUT)",
	}
	for i, h := range headers {
		cell, _ := excelize.CoordinatesToCellName(i+1, 1)
		_ = f.SetCellValue(sheet, cell, h)
	}

	for idx, s := range students {
		row := idx + 2
		nextClass, action := domain.ComputeNextClassCode(s.ClassName)
		_ = f.SetCellStr(sheet, fmt.Sprintf("A%d", row), s.NISN)
		_ = f.SetCellStr(sheet, fmt.Sprintf("B%d", row), s.FullName)
		_ = f.SetCellStr(sheet, fmt.Sprintf("C%d", row), s.ClassName)
		_ = f.SetCellStr(sheet, fmt.Sprintf("D%d", row), nextClass)
		_ = f.SetCellStr(sheet, fmt.Sprintf("E%d", row), action)
	}

	var buf bytes.Buffer
	if err := f.Write(&buf); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

func (u *useCase) ParseExcelMapping(ctx context.Context, fileReader io.Reader) (*domain.ExcelParseResult, error) {
	f, err := excelize.OpenReader(fileReader)
	if err != nil {
		return nil, fmt.Errorf("gagal membaca file Excel pemetaan kelas: %w", err)
	}
	defer f.Close()

	sheets := f.GetSheetList()
	if len(sheets) == 0 {
		return nil, errors.New("file Excel tidak memiliki sheet")
	}
	rows, err := f.GetRows(sheets[0])
	if err != nil {
		return nil, err
	}
	if len(rows) <= 1 {
		return nil, errors.New("file Excel pemetaan kosong")
	}

	colNISN, colNewClass, colStatus := 0, 3, 4
	if len(rows[0]) <= 3 {
		colNewClass = 1
		colStatus = 2
	}
	for i, h := range rows[0] {
		n := strings.ToUpper(strings.NewReplacer(" ", "", "_", "", "-", "").Replace(h))
		switch {
		case strings.Contains(n, "NISN"):
			colNISN = i
		case strings.Contains(n, "KELASBARU") || strings.Contains(n, "TUJUAN") || strings.Contains(n, "TOCLASS"):
			colNewClass = i
		case strings.Contains(n, "STATUS") || strings.Contains(n, "AKSI"):
			colStatus = i
		}
	}

	type rawRow struct {
		nisn     string
		newClass string
		action   string
	}
	var rawRows []rawRow
	var nisns []string
	for idx, row := range rows {
		if idx == 0 {
			continue
		}
		getCell := func(c int) string {
			if c < 0 || c >= len(row) {
				return ""
			}
			return strings.TrimSpace(row[c])
		}
		nisn := getCell(colNISN)
		if nisn == "" {
			continue
		}
		rawRows = append(rawRows, rawRow{
			nisn:     nisn,
			newClass: getCell(colNewClass),
			action:   getCell(colStatus),
		})
		nisns = append(nisns, nisn)
	}

	students, err := u.repo.FindStudentsByIDsOrNISNs(ctx, nil, nisns)
	if err != nil {
		return nil, err
	}
	byNISN := make(map[string]domain.StudentCandidate, len(students))
	for _, s := range students {
		if s.NISN != "" {
			byNISN[strings.TrimSpace(s.NISN)] = s
		}
	}

	var items []domain.PromotionMappingItem
	var warnings []string
	for _, rr := range rawRows {
		cand, ok := byNISN[rr.nisn]
		if !ok {
			warnings = append(warnings, fmt.Sprintf("NISN %s tidak ditemukan pada data master siswa", rr.nisn))
			continue
		}
		act := normalizeAction(rr.action)
		if act == "" {
			if rr.newClass == "" {
				_, act = domain.ComputeNextClassCode(cand.ClassName)
			} else {
				act = "PROMOTED"
			}
		}
		toCls := strings.TrimSpace(rr.newClass)
		if act == "RETAINED" && toCls == "" {
			toCls = cand.ClassName
		}
		if act == "GRADUATED" || act == "TRANSFERRED_OUT" {
			toCls = ""
		}
		items = append(items, domain.PromotionMappingItem{
			StudentSSOID:  cand.ID,
			StudentNISN:   cand.NISN,
			StudentName:   cand.FullName,
			FromClassName: cand.ClassName,
			ToClassName:   toCls,
			Action:        act,
			FromStatus:    cand.StudentStatus,
			TargetStatus:  targetStatusForAction(act),
		})
	}

	return &domain.ExcelParseResult{
		Items:    items,
		Warnings: warnings,
	}, nil
}

func (u *useCase) DryRun(ctx context.Context, req domain.PromotionPlanRequest) (*domain.PromotionDryRunResult, error) {
	if strings.TrimSpace(req.FromAcademicYear) == "" || strings.TrimSpace(req.ToAcademicYear) == "" {
		return nil, errors.New("tahun ajaran asal dan tujuan wajib diisi")
	}
	if len(req.Items) == 0 {
		return nil, errors.New("daftar siswa yang akan dipetakan masih kosong")
	}

	res := &domain.PromotionDryRunResult{
		FromAcademicYear:  strings.TrimSpace(req.FromAcademicYear),
		ToAcademicYear:    strings.TrimSpace(req.ToAcademicYear),
		TotalStudents:     len(req.Items),
		TargetClassCounts: make(map[string]int),
		CanExecute:        true,
		Items:             make([]domain.PromotionMappingItem, 0, len(req.Items)),
	}

	defaultGradYear := extractEndYear(req.FromAcademicYear)
	if req.GraduationYear != nil && *req.GraduationYear > 2000 {
		defaultGradYear = *req.GraduationYear
	}

	seenStudent := make(map[string]bool, len(req.Items))
	for _, raw := range req.Items {
		item := raw
		act := normalizeAction(item.Action)
		if !validActions[act] {
			item.ValidationError = "Status pemetaan tidak valid"
			res.Errors = append(res.Errors, fmt.Sprintf("%s: status pemetaan '%s' tidak valid", item.StudentName, item.Action))
		} else {
			item.Action = act
		}

		if item.StudentSSOID == "" {
			item.ValidationError = "ID SSO siswa kosong"
			res.Errors = append(res.Errors, fmt.Sprintf("%s: student_sso_id kosong", item.StudentName))
		} else if seenStudent[item.StudentSSOID] {
			item.ValidationError = "Duplikat siswa dalam batch"
			res.Errors = append(res.Errors, fmt.Sprintf("Duplikat siswa: %s (%s)", item.StudentName, item.StudentNISN))
		} else {
			seenStudent[item.StudentSSOID] = true
		}

		item.TargetStatus = targetStatusForAction(item.Action)
		item.ToClassName = strings.TrimSpace(item.ToClassName)

		switch item.Action {
		case "PROMOTED":
			res.TotalPromoted++
			if item.ToClassName == "" {
				item.ValidationError = "Kode kelas baru wajib diisi"
				res.Errors = append(res.Errors, fmt.Sprintf("%s (%s): kode kelas tujuan masih kosong", item.StudentName, item.StudentNISN))
			} else {
				res.TargetClassCounts[item.ToClassName]++
			}
		case "RETAINED":
			res.TotalRetained++
			if item.ToClassName == "" {
				item.ToClassName = strings.TrimSpace(item.FromClassName)
			}
			if item.ToClassName == "" {
				item.ValidationError = "Kode kelas tinggal kelas kosong"
				res.Errors = append(res.Errors, fmt.Sprintf("%s: kode kelas untuk siswa tinggal kelas masih kosong", item.StudentName))
			} else {
				res.TargetClassCounts[item.ToClassName]++
			}
		case "GRADUATED":
			res.TotalGraduated++
			item.ToClassName = ""
			y := defaultGradYear
			item.GraduationYear = &y
		case "TRANSFERRED_OUT":
			res.TotalMutated++
			item.ToClassName = ""
		}

		res.Items = append(res.Items, item)
	}

	for clsName, cnt := range res.TargetClassCounts {
		if cnt > 36 {
			res.Warnings = append(res.Warnings, fmt.Sprintf("Rombel %s menampung %d siswa (melebihi kapasitas ideal 36 siswa).", clsName, cnt))
		}
	}
	if len(res.Errors) > 0 {
		res.CanExecute = false
	}
	return res, nil
}

func (u *useCase) Execute(ctx context.Context, actorID, actorName string, req domain.PromotionPlanRequest) (*domain.PromotionBatch, error) {
	preview, err := u.DryRun(ctx, req)
	if err != nil {
		return nil, err
	}
	if !preview.CanExecute {
		return nil, fmt.Errorf("validasi pratinjau gagal: %s", strings.Join(preview.Errors[:minInt(3, len(preview.Errors))], "; "))
	}

	batch := &domain.PromotionBatch{
		FromAcademicYear: preview.FromAcademicYear,
		ToAcademicYear:   preview.ToAcademicYear,
		ExecutedBySSOID:  strings.TrimSpace(actorID),
		ExecutedByName:   strings.TrimSpace(actorName),
		TotalPromoted:    preview.TotalPromoted,
		TotalRetained:    preview.TotalRetained,
		TotalGraduated:   preview.TotalGraduated,
		TotalMutated:     preview.TotalMutated,
		Status:           "APPLIED",
		Notes:            strings.TrimSpace(req.Notes),
	}

	now := time.Now()
	histories := make([]domain.StudentClassHistory, 0, len(preview.Items))
	for _, it := range preview.Items {
		fromStat := strings.TrimSpace(it.FromStatus)
		if fromStat == "" {
			fromStat = "ACTIVE"
		}
		histories = append(histories, domain.StudentClassHistory{
			StudentSSOID:      it.StudentSSOID,
			StudentNISN:       it.StudentNISN,
			StudentName:       it.StudentName,
			AcademicYear:      preview.ToAcademicYear,
			FromClassName:     it.FromClassName,
			ToClassName:       it.ToClassName,
			FromStudentStatus: fromStat,
			ToStudentStatus:   it.TargetStatus,
			Action:            it.Action,
			EffectiveDate:     now,
		})
	}

	if err := u.repo.ExecutePromotionBatch(ctx, batch, histories, preview.Items); err != nil {
		return nil, err
	}
	return batch, nil
}

func (u *useCase) Rollback(ctx context.Context, batchID, actorID string) (*domain.PromotionBatch, error) {
	if strings.TrimSpace(batchID) == "" {
		return nil, errors.New("id batch wajib diisi")
	}
	return u.repo.RollbackPromotionBatch(ctx, strings.TrimSpace(batchID), strings.TrimSpace(actorID))
}

func (u *useCase) ListBatches(ctx context.Context) ([]domain.PromotionBatch, error) {
	return u.repo.ListBatches(ctx)
}

func (u *useCase) GetBatchDetail(ctx context.Context, batchID string) (*domain.PromotionBatchDetail, error) {
	if strings.TrimSpace(batchID) == "" {
		return nil, errors.New("id batch wajib diisi")
	}
	return u.repo.GetBatchDetail(ctx, strings.TrimSpace(batchID))
}

func (u *useCase) GetStudentHistory(ctx context.Context, studentID string) ([]domain.StudentClassHistory, error) {
	if strings.TrimSpace(studentID) == "" {
		return nil, errors.New("id siswa wajib diisi")
	}
	return u.repo.GetStudentHistory(ctx, strings.TrimSpace(studentID))
}

func (u *useCase) CanManagePromotion(ctx context.Context, userID, roleName string) (bool, error) {
	r := strings.ToUpper(strings.TrimSpace(roleName))
	if r == "SUPER_ADMIN" || r == "ADMIN" {
		return true, nil
	}
	return u.repo.HasIdentityWritePermission(ctx, userID)
}

func minInt(a, b int) int {
	if a < b {
		return a
	}
	return b
}
