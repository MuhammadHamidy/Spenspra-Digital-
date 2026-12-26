package usecase

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"math"
	"sort"
	"strings"
	"time"

	"github.com/rapor/rapor-be/rapor/module/grade_components/domain"
	gradesDomain "github.com/rapor/rapor-be/rapor/module/grades/domain"
)

type useCase struct {
	repo domain.Repository
}

func NewUseCase(repo domain.Repository) domain.UseCase {
	return &useCase{repo: repo}
}

func newID(prefix string) string {
	b := make([]byte, 12)
	if _, err := rand.Read(b); err != nil {
		return fmt.Sprintf("%s-%d", prefix, time.Now().UnixNano())
	}
	return prefix + "-" + hex.EncodeToString(b)
}

func clampStr(s string, maxLen int) string {
	s = strings.TrimSpace(s)
	if maxLen > 0 && len(s) > maxLen {
		return s[:maxLen]
	}
	return s
}

func round2(v float64) float64 {
	return math.Round(v*100) / 100
}

func currentAcademicPeriodDefaults() (string, string) {
	now := time.Now()
	y := now.Year()
	if now.Month() >= time.July {
		return fmt.Sprintf("%d/%d", y, y+1), "GANJIL"
	}
	return fmt.Sprintf("%d/%d", y-1, y), "GENAP"
}

func normalizeScope(scope domain.ConfigScope) domain.ConfigScope {
	defYear, defSem := currentAcademicPeriodDefaults()
	scope.AcademicYear = strings.TrimSpace(scope.AcademicYear)
	if scope.AcademicYear == "" {
		scope.AcademicYear = defYear
	}
	scope.Semester = strings.ToUpper(strings.TrimSpace(scope.Semester))
	if scope.Semester == "" {
		scope.Semester = defSem
	}
	scope.SubjectCode = strings.ToUpper(strings.TrimSpace(scope.SubjectCode))
	scope.SubjectName = strings.TrimSpace(scope.SubjectName)
	scope.ClassName = strings.TrimSpace(scope.ClassName)
	return scope
}

func (u *useCase) resolveConfigs(ctx context.Context, scope domain.ConfigScope) ([]domain.GradeComponentConfig, bool, *string, float64, error) {
	saved, err := u.repo.GetConfigs(ctx, scope)
	if err != nil {
		return nil, false, nil, 0, err
	}

	var configs []domain.GradeComponentConfig
	isDefault := false
	if len(saved) == 0 {
		configs = domain.DefaultComponentConfigs(scope)
		isDefault = true
	} else {
		configs = saved
	}

	var sourceDocID *string
	total := 0.0
	for _, cfg := range configs {
		total += cfg.WeightPct
		if sourceDocID == nil && cfg.SourceDocID != nil && strings.TrimSpace(*cfg.SourceDocID) != "" {
			val := strings.TrimSpace(*cfg.SourceDocID)
			sourceDocID = &val
		}
	}

	return configs, isDefault, sourceDocID, round2(total), nil
}

func (u *useCase) GetConfigs(ctx context.Context, rawScope domain.ConfigScope) (*domain.ConfigResponse, error) {
	scope := normalizeScope(rawScope)
	if scope.SubjectCode == "" || scope.ClassName == "" {
		return nil, errors.New("subject_code dan class_name wajib diisi")
	}

	configs, isDefault, sourceDocID, totalWeight, err := u.resolveConfigs(ctx, scope)
	if err != nil {
		return nil, err
	}

	return &domain.ConfigResponse{
		Scope:           scope,
		IsDefaultConfig: isDefault,
		TotalWeight:     totalWeight,
		SourceDocID:     sourceDocID,
		Configs:         configs,
	}, nil
}

func (u *useCase) SaveConfigs(ctx context.Context, req domain.SaveConfigRequest, actorID string) (*domain.ConfigResponse, error) {
	scope := normalizeScope(domain.ConfigScope{
		AcademicYear: req.AcademicYear,
		Semester:     req.Semester,
		SubjectCode:  req.SubjectCode,
		SubjectName:  req.SubjectName,
		ClassName:    req.ClassName,
	})
	if scope.SubjectCode == "" || scope.ClassName == "" {
		return nil, errors.New("subject_code dan class_name wajib diisi")
	}

	if err := domain.ValidateComponentConfigs(req.Components); err != nil {
		return nil, err
	}

	teacherID := strings.TrimSpace(req.TeacherSsoID)
	if teacherID == "" {
		teacherID = strings.TrimSpace(actorID)
	}

	var docPtr *string
	if req.SourceDocID != nil && strings.TrimSpace(*req.SourceDocID) != "" {
		val := strings.TrimSpace(*req.SourceDocID)
		docPtr = &val
	}

	now := time.Now()
	configs := make([]domain.GradeComponentConfig, 0, len(req.Components))
	for idx, item := range req.Components {
		order := item.DisplayOrder
		if order <= 0 {
			order = idx + 1
		}
		configs = append(configs, domain.GradeComponentConfig{
			ID:             newID("gcfg"),
			AcademicYear:   scope.AcademicYear,
			Semester:       scope.Semester,
			SubjectCode:    scope.SubjectCode,
			SubjectName:    scope.SubjectName,
			ClassName:      scope.ClassName,
			TeacherSsoID:   teacherID,
			SourceDocID:    docPtr,
			ComponentCode:  domain.NormalizeComponentCode(item.ComponentCode),
			ComponentLabel: strings.TrimSpace(item.ComponentLabel),
			WeightPct:      round2(item.WeightPct),
			SourceType:     domain.NormalizeSourceType(item.SourceType),
			DisplayOrder:   order,
			CreatedAt:      now,
			UpdatedAt:      now,
		})
	}

	if err := u.repo.ReplaceConfigs(ctx, scope, configs); err != nil {
		return nil, err
	}

	return u.GetConfigs(ctx, scope)
}

func (u *useCase) GetGrid(ctx context.Context, rawScope domain.ConfigScope, kkm float64) (*domain.GridResponse, error) {
	scope := normalizeScope(rawScope)
	if scope.SubjectCode == "" || scope.ClassName == "" {
		return nil, errors.New("subject_code dan class_name wajib diisi")
	}
	if kkm <= 0 {
		kkm = domain.DefaultKKM
	}

	configs, isDefault, sourceDocID, totalWeight, err := u.resolveConfigs(ctx, scope)
	if err != nil {
		return nil, err
	}

	students, err := u.repo.ListClassStudents(ctx, scope.ClassName)
	if err != nil {
		return nil, err
	}

	details, err := u.repo.GetDetailsByScope(ctx, scope)
	if err != nil {
		return nil, err
	}

	studentMap := make(map[string]*domain.StudentAccountRef)
	for i := range students {
		s := students[i]
		studentMap[s.ID] = &s
	}

	detailsByStudent := make(map[string][]domain.GradeDetail)
	for _, d := range details {
		detailsByStudent[d.StudentID] = append(detailsByStudent[d.StudentID], d)
		if _, exists := studentMap[d.StudentID]; !exists {
			studentMap[d.StudentID] = &domain.StudentAccountRef{
				ID:        d.StudentID,
				NISN:      d.StudentNISN,
				FullName:  d.StudentName,
				ClassName: scope.ClassName,
			}
		}
	}

	allStudents := make([]domain.StudentAccountRef, 0, len(studentMap))
	for _, ref := range studentMap {
		allStudents = append(allStudents, *ref)
	}
	sort.Slice(allStudents, func(i, j int) bool {
		return strings.ToLower(allStudents[i].FullName) < strings.ToLower(allStudents[j].FullName)
	})

	rows := make([]domain.StudentGridRow, 0, len(allStudents))
	for _, st := range allStudents {
		stDetails := detailsByStudent[st.ID]
		finalScore, compAvgs, predicate, isPassed := domain.CalculateWeightedFinalScore(configs, stDetails, kkm)

		itemsByComp := make(map[string][]domain.GradeDetail)
		rawBuckets := make(map[string][]float64)
		convertedComps := make(map[string]bool)

		for _, d := range stDetails {
			code := domain.NormalizeComponentCode(d.ComponentCode)
			itemsByComp[code] = append(itemsByComp[code], d)
			if d.RawScore != nil && *d.RawScore >= 0 {
				rawBuckets[code] = append(rawBuckets[code], *d.RawScore)
			}
			if d.IsConverted {
				convertedComps[code] = true
			}
		}

		var rawCompScores map[string]*float64
		if len(rawBuckets) > 0 {
			rawCompScores = make(map[string]*float64, len(rawBuckets))
			for code, vals := range rawBuckets {
				sum := 0.0
				for _, v := range vals {
					sum += v
				}
				avg := round2(sum / float64(len(vals)))
				rawCompScores[code] = &avg
			}
		}
		if len(convertedComps) == 0 {
			convertedComps = nil
		}

		rows = append(rows, domain.StudentGridRow{
			StudentID:           st.ID,
			PersonID:            st.PersonID,
			NISN:                st.NISN,
			StudentName:         st.FullName,
			ClassName:           scope.ClassName,
			ComponentScores:     compAvgs,
			RawComponentScores:  rawCompScores,
			ConvertedComponents: convertedComps,
			ComponentItems:      itemsByComp,
			FinalScore:          finalScore,
			Predicate:           predicate,
			IsPassed:            isPassed,
		})
	}

	uasConvCfg, _ := u.repo.GetUASConversionConfig(ctx, scope)

	return &domain.GridResponse{
		Scope:           scope,
		IsDefaultConfig: isDefault,
		TotalWeight:     totalWeight,
		SourceDocID:     sourceDocID,
		KKM:             kkm,
		Configs:         configs,
		UASConversion:   uasConvCfg,
		Rows:            rows,
	}, nil
}

func (u *useCase) SaveBulkDetails(ctx context.Context, req domain.BulkSaveDetailsRequest, actorID, actorName string) (*domain.GridResponse, error) {
	scope := normalizeScope(domain.ConfigScope{
		AcademicYear: req.AcademicYear,
		Semester:     req.Semester,
		SubjectCode:  req.SubjectCode,
		SubjectName:  req.SubjectName,
		ClassName:    req.ClassName,
	})
	if scope.SubjectCode == "" || scope.ClassName == "" {
		return nil, errors.New("subject_code dan class_name wajib diisi")
	}

	kkm := req.KKM
	if kkm <= 0 {
		kkm = domain.DefaultKKM
	}

	configs, _, _, _, err := u.resolveConfigs(ctx, scope)
	if err != nil {
		return nil, err
	}

	existingDetails, err := u.repo.GetDetailsByScope(ctx, scope)
	if err != nil {
		return nil, err
	}

	existingByStudent := make(map[string][]domain.GradeDetail)
	for _, d := range existingDetails {
		existingByStudent[d.StudentID] = append(existingByStudent[d.StudentID], d)
	}

	teacherID := strings.TrimSpace(req.TeacherID)
	if teacherID == "" {
		teacherID = strings.TrimSpace(actorID)
	}
	teacherName := strings.TrimSpace(req.TeacherName)
	if teacherName == "" {
		teacherName = strings.TrimSpace(actorName)
	}

	now := time.Now()
	var toUpsert []domain.GradeDetail
	var toDelete []domain.DetailDeleteKey

	touchedStudents := make(map[string]domain.StudentAccountRef)
	pendingByStudent := make(map[string]map[string]*domain.GradeDetail)

	getStudentMergedMap := func(studentID string) map[string]*domain.GradeDetail {
		if m, ok := pendingByStudent[studentID]; ok {
			return m
		}
		m := make(map[string]*domain.GradeDetail)
		for _, d := range existingByStudent[studentID] {
			copyD := d
			key := domain.NormalizeComponentCode(d.ComponentCode) + "|" + d.ItemLabel
			m[key] = &copyD
		}
		pendingByStudent[studentID] = m
		return m
	}

	uasConvCfg, _ := u.repo.GetUASConversionConfig(ctx, scope)
	hasActiveUASConv := uasConvCfg != nil && uasConvCfg.IsActive
	uasTouched := false
	uasSusulanOrRawChanged := false

	for _, item := range req.Items {
		studentID := strings.TrimSpace(item.StudentID)
		compCode := domain.NormalizeComponentCode(item.ComponentCode)
		if studentID == "" || compCode == "" {
			continue
		}
		itemLabel := strings.TrimSpace(item.ItemLabel)
		if itemLabel == "" {
			itemLabel = domain.DefaultItemLabel
		}

		touchedStudents[studentID] = domain.StudentAccountRef{
			ID:        studentID,
			NISN:      strings.TrimSpace(item.StudentNISN),
			FullName:  strings.TrimSpace(item.StudentName),
			ClassName: scope.ClassName,
		}

		merged := getStudentMergedMap(studentID)
		key := compCode + "|" + itemLabel
		prevDetail := merged[key]

		if item.Score == nil || *item.Score < 0 {
			delete(merged, key)
			toDelete = append(toDelete, domain.DetailDeleteKey{
				AcademicYear:  scope.AcademicYear,
				Semester:      scope.Semester,
				SubjectCode:   scope.SubjectCode,
				ClassName:     scope.ClassName,
				StudentID:     studentID,
				ComponentCode: compCode,
				ItemLabel:     itemLabel,
			})
			if compCode == "UAS" {
				uasTouched = true
			}
			continue
		}

		scoreVal := round2(*item.Score)
		if scoreVal < 0 || scoreVal > 100 || math.IsNaN(scoreVal) {
			return nil, fmt.Errorf("nilai '%s' pada siswa '%s' harus berada di rentang 0-100", compCode, item.StudentName)
		}

		var rawScorePtr *float64
		isConverted := false
		if item.RawScore != nil {
			rVal := round2(*item.RawScore)
			rawScorePtr = &rVal
		}
		if item.IsConverted != nil {
			isConverted = *item.IsConverted
		}

		if compCode == "UAS" {
			uasTouched = true
			if hasActiveUASConv && item.RawScore == nil {
				if prevDetail != nil && prevDetail.IsConverted && round2(prevDetail.Score) == scoreVal {
					// Pertahankan nilai asli & status konversi bila nilai UAS tidak berubah
					rawScorePtr = prevDetail.RawScore
					isConverted = true
				} else if (prevDetail == nil || prevDetail.Score == 0) && scoreVal > 0 {
					// Susulan: siswa yang sebelumnya 0 / kosong mendapat nilai > 0 saat konversi aktif
					rVal := scoreVal
					rawScorePtr = &rVal
					uasSusulanOrRawChanged = true
				} else if scoreVal == 0 {
					zero := 0.0
					rawScorePtr = &zero
					isConverted = false
				}
			}
		} else if prevDetail != nil && prevDetail.IsConverted && round2(prevDetail.Score) == scoreVal {
			rawScorePtr = prevDetail.RawScore
			isConverted = true
		}

		detail := domain.GradeDetail{
			ID:            newID("gdt"),
			AcademicYear:  scope.AcademicYear,
			Semester:      scope.Semester,
			SubjectCode:   scope.SubjectCode,
			SubjectName:   scope.SubjectName,
			ClassName:     scope.ClassName,
			StudentID:     studentID,
			StudentNISN:   strings.TrimSpace(item.StudentNISN),
			StudentName:   strings.TrimSpace(item.StudentName),
			ComponentCode: compCode,
			ItemLabel:     itemLabel,
			Score:         scoreVal,
			RawScore:      rawScorePtr,
			IsConverted:   isConverted,
			SourceRefID:   strings.TrimSpace(item.SourceRefID),
			InputBy:       teacherID,
			CreatedAt:     now,
			UpdatedAt:     now,
		}
		merged[key] = &detail
		toUpsert = append(toUpsert, detail)
	}

	// Hitung ulang seluruh konversi UAS kelas otomatis jika ada susulan saat konversi UAS aktif
	if hasActiveUASConv && (uasSusulanOrRawChanged || (uasTouched && len(toDelete) > 0)) {
		students, err := u.repo.ListClassStudents(ctx, scope.ClassName)
		if err == nil {
			studentMap := make(map[string]domain.StudentAccountRef, len(students))
			for _, st := range students {
				studentMap[st.ID] = st
			}
			for sid, ref := range touchedStudents {
				if _, ok := studentMap[sid]; !ok {
					studentMap[sid] = ref
				}
			}
			for sid := range existingByStudent {
				if _, ok := studentMap[sid]; !ok {
					first := existingByStudent[sid][0]
					studentMap[sid] = domain.StudentAccountRef{
						ID:        sid,
						NISN:      first.StudentNISN,
						FullName:  first.StudentName,
						ClassName: scope.ClassName,
					}
				}
			}

			rawInputs := make([]domain.UASRawEntryInput, 0, len(studentMap))
			for sid, ref := range studentMap {
				merged := getStudentMergedMap(sid)
				touchedStudents[sid] = ref
				var rawPtr *float64
				if d, ok := merged["UAS|"+domain.DefaultItemLabel]; ok && d != nil {
					if d.RawScore != nil {
						v := round2(*d.RawScore)
						rawPtr = &v
					} else {
						v := round2(d.Score)
						rawPtr = &v
					}
				}
				rawInputs = append(rawInputs, domain.UASRawEntryInput{
					StudentID:   sid,
					StudentNISN: ref.NISN,
					StudentName: ref.FullName,
					RawScore:    rawPtr,
				})
			}

			convRows, ncMin, ncMax, _, _, convErr := domain.CalculateUASConversions(rawInputs, uasConvCfg.NHMin, uasConvCfg.NHMax)
			if convErr == nil {
				filteredUpsert := make([]domain.GradeDetail, 0, len(toUpsert))
				for _, d := range toUpsert {
					if d.ComponentCode == "UAS" && d.ItemLabel == domain.DefaultItemLabel {
						continue
					}
					filteredUpsert = append(filteredUpsert, d)
				}
				toUpsert = filteredUpsert

				for _, row := range convRows {
					if row.ConvertedScore == nil {
						continue
					}
					merged := getStudentMergedMap(row.StudentID)
					detail := domain.GradeDetail{
						ID:            newID("gdt"),
						AcademicYear:  scope.AcademicYear,
						Semester:      scope.Semester,
						SubjectCode:   scope.SubjectCode,
						SubjectName:   scope.SubjectName,
						ClassName:     scope.ClassName,
						StudentID:     row.StudentID,
						StudentNISN:   row.NISN,
						StudentName:   row.StudentName,
						ComponentCode: "UAS",
						ItemLabel:     domain.DefaultItemLabel,
						Score:         *row.ConvertedScore,
						RawScore:      row.RawScore,
						IsConverted:   row.IsConverted,
						SourceRefID:   "UAS_CONVERSION",
						InputBy:       teacherID,
						CreatedAt:     now,
						UpdatedAt:     now,
					}
					merged["UAS|"+domain.DefaultItemLabel] = &detail
					toUpsert = append(toUpsert, detail)
				}

				uasConvCfg.NCMin = ncMin
				uasConvCfg.NCMax = ncMax
				uasConvCfg.UpdatedBy = teacherID
				uasConvCfg.UpdatedAt = now
				_ = u.repo.UpsertUASConversionConfig(ctx, uasConvCfg)
			}
		}
	}

	var finalGrades []gradesDomain.StudentGrade
	for studentID, ref := range touchedStudents {
		merged := pendingByStudent[studentID]
		list := make([]domain.GradeDetail, 0, len(merged))
		for _, ptr := range merged {
			if ptr != nil {
				list = append(list, *ptr)
			}
		}
		finalScore, _, predicate, _ := domain.CalculateWeightedFinalScore(configs, list, kkm)
		if finalScore == nil {
			continue
		}
		studentName := ref.FullName
		if studentName == "" {
			studentName = "Siswa"
		}
		subjName := scope.SubjectName
		if subjName == "" {
			subjName = scope.SubjectCode
		}
		desc := fmt.Sprintf("Nilai Akhir berbobot (%s %s) pada mata pelajaran %s.", scope.AcademicYear, scope.Semester, subjName)
		finalGrades = append(finalGrades, gradesDomain.StudentGrade{
			ID:             newID("ga"),
			StudentID:      clampStr(studentID, 64),
			NISN:           clampStr(ref.NISN, 32),
			StudentName:    clampStr(studentName, 255),
			ClassName:      clampStr(scope.ClassName, 32),
			SubjectCode:    clampStr(scope.SubjectCode, 16),
			SubjectName:    clampStr(subjName, 255),
			AssessmentType: "AKHIR",
			AcademicYear:   clampStr(scope.AcademicYear, 16),
			Semester:       clampStr(scope.Semester, 8),
			Score:          *finalScore,
			Predicate:      predicate,
			Description:    desc,
			TeacherID:      clampStr(teacherID, 64),
			TeacherName:    clampStr(teacherName, 255),
			CreatedAt:      now,
			UpdatedAt:      now,
		})
	}

	if err := u.repo.UpsertDetailsAndSyncFinalGrades(ctx, toUpsert, toDelete, finalGrades); err != nil {
		return nil, err
	}

	return u.GetGrid(ctx, scope, kkm)
}

func computePeriodRecapData(
	details []domain.GradeDetail,
	legacyGrades []*gradesDomain.StudentGrade,
	classConfigs []domain.GradeComponentConfig,
	kkm float64,
) ([]domain.StudentSubjectRecap, []domain.TrendPoint, domain.StudentRecapSummary, *float64) {
	configsBySubject := make(map[string][]domain.GradeComponentConfig)
	for _, cfg := range classConfigs {
		code := strings.ToUpper(strings.TrimSpace(cfg.SubjectCode))
		configsBySubject[code] = append(configsBySubject[code], cfg)
	}

	detailsBySubject := make(map[string][]domain.GradeDetail)
	subjectNames := make(map[string]string)
	subjectMeta := make(map[string]domain.ConfigScope)

	ensureSubjectMeta := func(code, name, cls, yr, sem string) {
		c := strings.ToUpper(strings.TrimSpace(code))
		if c == "" {
			return
		}
		if name != "" && subjectNames[c] == "" {
			subjectNames[c] = name
		}
		meta := subjectMeta[c]
		if meta.SubjectCode == "" {
			meta.SubjectCode = c
		}
		if meta.SubjectName == "" && name != "" {
			meta.SubjectName = name
		}
		if meta.ClassName == "" && cls != "" {
			meta.ClassName = cls
		}
		if meta.AcademicYear == "" && yr != "" {
			meta.AcademicYear = yr
		}
		if meta.Semester == "" && sem != "" {
			meta.Semester = sem
		}
		subjectMeta[c] = meta
	}

	for _, d := range details {
		c := strings.ToUpper(strings.TrimSpace(d.SubjectCode))
		if c == "" {
			continue
		}
		ensureSubjectMeta(c, d.SubjectName, d.ClassName, d.AcademicYear, d.Semester)
		detailsBySubject[c] = append(detailsBySubject[c], d)
	}

	legacyBySubject := make(map[string][]*gradesDomain.StudentGrade)
	for _, g := range legacyGrades {
		c := strings.ToUpper(strings.TrimSpace(g.SubjectCode))
		if c == "" || g.Score < 0 {
			continue
		}
		ensureSubjectMeta(c, g.SubjectName, g.ClassName, g.AcademicYear, g.Semester)
		legacyBySubject[c] = append(legacyBySubject[c], g)
	}

	subjectCodes := make([]string, 0, len(subjectMeta))
	for c := range subjectMeta {
		subjectCodes = append(subjectCodes, c)
	}
	sort.Slice(subjectCodes, func(i, j int) bool {
		ni := subjectNames[subjectCodes[i]]
		nj := subjectNames[subjectCodes[j]]
		if ni == "" {
			ni = subjectCodes[i]
		}
		if nj == "" {
			nj = subjectCodes[j]
		}
		return strings.ToLower(ni) < strings.ToLower(nj)
	})

	subjects := make([]domain.StudentSubjectRecap, 0, len(subjectCodes))

	trendBuckets := map[string][]float64{
		"TUGAS":     {},
		"KEAKTIFAN": {},
		"UH":        {},
		"UTS":       {},
		"UAS":       {},
		"TKA":       {},
	}

	passedCount := 0
	remedialCount := 0
	gradedSubjectCount := 0
	finalSum := 0.0
	var highestScore *float64
	var lowestScore *float64

	for _, code := range subjectCodes {
		meta := subjectMeta[code]
		cfgs := configsBySubject[code]
		if len(cfgs) == 0 {
			cfgs = domain.DefaultComponentConfigs(meta)
		}

		subDetails := detailsBySubject[code]
		finalScore, compMap, predicate, isPassed := domain.CalculateWeightedFinalScore(cfgs, subDetails, kkm)

		var legacyFinal *float64
		var legacyFallbackScore *float64
		for _, lg := range legacyBySubject[code] {
			val := round2(lg.Score)
			switch strings.ToUpper(strings.TrimSpace(lg.AssessmentType)) {
			case "HARIAN", "UH":
				if compMap["UH"] == nil {
					v := val
					compMap["UH"] = &v
				}
			case "PTS", "UTS", "USTS":
				if compMap["UTS"] == nil {
					v := val
					compMap["UTS"] = &v
				}
			case "PAS", "UAS", "ASAS":
				if compMap["UAS"] == nil {
					v := val
					compMap["UAS"] = &v
				}
			case "TKA":
				if compMap["TKA"] == nil {
					v := val
					compMap["TKA"] = &v
				}
			case "AKHIR":
				v := val
				legacyFinal = &v
			}
			if legacyFallbackScore == nil {
				v := val
				legacyFallbackScore = &v
			}
		}

		if finalScore == nil && legacyFinal != nil {
			finalScore = legacyFinal
			predicate = domain.CalculatePredicate(*finalScore)
			isPassed = *finalScore >= kkm
		} else if finalScore == nil && (compMap["UTS"] != nil || compMap["UAS"] != nil || compMap["TKA"] != nil || compMap["UH"] != nil) {
			var synth []domain.GradeDetail
			for compCode, ptr := range compMap {
				if ptr != nil {
					synth = append(synth, domain.GradeDetail{ComponentCode: compCode, Score: *ptr})
				}
			}
			finalScore, _, predicate, isPassed = domain.CalculateWeightedFinalScore(cfgs, synth, kkm)
			if finalScore == nil && legacyFallbackScore != nil {
				finalScore = legacyFallbackScore
				predicate = domain.CalculatePredicate(*finalScore)
				isPassed = *finalScore >= kkm
			}
		}

		weights := make(map[string]float64, len(cfgs))
		for _, cfg := range cfgs {
			weights[domain.NormalizeComponentCode(cfg.ComponentCode)] = cfg.WeightPct
		}

		for _, key := range []string{"TUGAS", "KEAKTIFAN", "UH", "UTS", "UAS", "TKA"} {
			if ptr := compMap[key]; ptr != nil {
				trendBuckets[key] = append(trendBuckets[key], *ptr)
			}
		}

		if finalScore != nil {
			gradedSubjectCount++
			finalSum += *finalScore
			if isPassed {
				passedCount++
			} else {
				remedialCount++
			}
			if highestScore == nil || *finalScore > *highestScore {
				v := *finalScore
				highestScore = &v
			}
			if lowestScore == nil || *finalScore < *lowestScore {
				v := *finalScore
				lowestScore = &v
			}
		}

		subName := subjectNames[code]
		if subName == "" {
			subName = code
		}

		subjects = append(subjects, domain.StudentSubjectRecap{
			SubjectCode:  code,
			SubjectName:  subName,
			ClassName:    meta.ClassName,
			AcademicYear: meta.AcademicYear,
			Semester:     meta.Semester,
			Components:   compMap,
			Weights:      weights,
			FinalScore:   finalScore,
			Predicate:    predicate,
			IsPassed:     isPassed,
		})
	}

	trendOrder := []struct {
		Key   string
		Label string
	}{
		{Key: "TUGAS", Label: "Tugas"},
		{Key: "KEAKTIFAN", Label: "Keaktifan"},
		{Key: "UH", Label: "UH"},
		{Key: "UTS", Label: "UTS"},
		{Key: "UAS", Label: "UAS"},
		{Key: "TKA", Label: "TKA"},
	}

	trend := make([]domain.TrendPoint, 0, len(trendOrder))
	for _, t := range trendOrder {
		vals := trendBuckets[t.Key]
		var avgPtr *float64
		if len(vals) > 0 {
			s := 0.0
			for _, v := range vals {
				s += v
			}
			avg := round2(s / float64(len(vals)))
			avgPtr = &avg
		}
		trend = append(trend, domain.TrendPoint{
			Key:   t.Key,
			Label: t.Label,
			Score: avgPtr,
			Count: len(vals),
		})
	}

	var overallAvg *float64
	if gradedSubjectCount > 0 {
		v := round2(finalSum / float64(gradedSubjectCount))
		overallAvg = &v
	}

	summary := domain.StudentRecapSummary{
		SubjectCount:       len(subjects),
		GradedSubjectCount: gradedSubjectCount,
		PassedCount:        passedCount,
		RemedialCount:      remedialCount,
		OverallAverage:     overallAvg,
		HighestScore:       highestScore,
	}
	return subjects, trend, summary, lowestScore
}

func (u *useCase) resolveStudentForRecap(ctx context.Context, userID, nisn, className string) (*domain.StudentAccountRef, []string, string, string, string) {
	resolved, _ := u.repo.ResolveStudentIdentity(ctx, userID, nisn)

	studentIDs := make([]string, 0, 3)
	addID := func(v string) {
		v = strings.TrimSpace(v)
		if v == "" {
			return
		}
		for _, existing := range studentIDs {
			if existing == v {
				return
			}
		}
		studentIDs = append(studentIDs, v)
	}

	addID(userID)
	resolvedNISN := strings.TrimSpace(nisn)
	resolvedName := ""
	resolvedClass := strings.TrimSpace(className)

	if resolved != nil {
		addID(resolved.ID)
		if resolved.PersonID != nil {
			addID(*resolved.PersonID)
		}
		if resolved.NISN != "" {
			resolvedNISN = resolved.NISN
		}
		if resolved.FullName != "" {
			resolvedName = resolved.FullName
		}
		if resolvedClass == "" && resolved.ClassName != "" {
			resolvedClass = resolved.ClassName
		}
	}
	return resolved, studentIDs, resolvedNISN, resolvedName, resolvedClass
}

func (u *useCase) GetStudentRecap(
	ctx context.Context,
	userID, nisn, className, academicYear, semester string,
	kkm float64,
) (*domain.StudentGradeRecapResponse, error) {
	if kkm <= 0 {
		kkm = domain.DefaultKKM
	}
	academicYear = strings.TrimSpace(academicYear)
	semester = strings.ToUpper(strings.TrimSpace(semester))

	resolved, studentIDs, resolvedNISN, resolvedName, resolvedClass := u.resolveStudentForRecap(ctx, userID, nisn, className)

	details, err := u.repo.GetDetailsByStudent(ctx, studentIDs, resolvedNISN, academicYear, semester)
	if err != nil {
		return nil, err
	}
	legacyGrades, err := u.repo.GetLegacyGradesByStudent(ctx, studentIDs, resolvedNISN, academicYear, semester)
	if err != nil {
		return nil, err
	}

	if resolvedClass == "" {
		for _, d := range details {
			if d.ClassName != "" {
				resolvedClass = d.ClassName
				break
			}
		}
	}
	if resolvedClass == "" {
		for _, g := range legacyGrades {
			if g.ClassName != "" {
				resolvedClass = g.ClassName
				break
			}
		}
	}

	var classConfigs []domain.GradeComponentConfig
	if resolvedClass != "" {
		classConfigs, _ = u.repo.GetConfigsByClass(ctx, resolvedClass, academicYear, semester)
	}

	subjects, trend, summary, _ := computePeriodRecapData(details, legacyGrades, classConfigs, kkm)

	primaryID := userID
	if resolved != nil && resolved.ID != "" {
		primaryID = resolved.ID
	}

	return &domain.StudentGradeRecapResponse{
		StudentID:    primaryID,
		StudentNISN:  resolvedNISN,
		StudentName:  resolvedName,
		ClassName:    resolvedClass,
		AcademicYear: academicYear,
		Semester:     semester,
		KKM:          kkm,
		Subjects:     subjects,
		Trend:        trend,
		Summary:      summary,
	}, nil
}

func semesterOrderRank(sem string) int {
	switch strings.ToUpper(strings.TrimSpace(sem)) {
	case "GANJIL", "1":
		return 1
	case "GENAP", "2":
		return 2
	default:
		return 3
	}
}

func (u *useCase) GetStudentSemesterHistory(
	ctx context.Context,
	userID, nisn, className string,
	kkm float64,
) (*domain.StudentSemesterHistoryResponse, error) {
	if kkm <= 0 {
		kkm = domain.DefaultKKM
	}
	resolved, studentIDs, resolvedNISN, resolvedName, resolvedClass := u.resolveStudentForRecap(ctx, userID, nisn, className)

	details, err := u.repo.GetDetailsByStudent(ctx, studentIDs, resolvedNISN, "", "")
	if err != nil {
		return nil, err
	}
	legacyGrades, err := u.repo.GetLegacyGradesByStudent(ctx, studentIDs, resolvedNISN, "", "")
	if err != nil {
		return nil, err
	}

	type periodBucket struct {
		AcademicYear string
		Semester     string
		ClassName    string
		Details      []domain.GradeDetail
		Legacy       []*gradesDomain.StudentGrade
	}
	buckets := make(map[string]*periodBucket)
	getBucket := func(yr, sem, cls string) *periodBucket {
		defYear, defSem := currentAcademicPeriodDefaults()
		y := strings.TrimSpace(yr)
		if y == "" {
			y = defYear
		}
		s := strings.ToUpper(strings.TrimSpace(sem))
		if s == "" {
			s = defSem
		}
		key := y + "|" + s
		b, ok := buckets[key]
		if !ok {
			b = &periodBucket{
				AcademicYear: y,
				Semester:     s,
				ClassName:    strings.TrimSpace(cls),
			}
			buckets[key] = b
		}
		if b.ClassName == "" && strings.TrimSpace(cls) != "" {
			b.ClassName = strings.TrimSpace(cls)
		}
		return b
	}

	for _, d := range details {
		b := getBucket(d.AcademicYear, d.Semester, d.ClassName)
		b.Details = append(b.Details, d)
	}
	for _, g := range legacyGrades {
		b := getBucket(g.AcademicYear, g.Semester, g.ClassName)
		b.Legacy = append(b.Legacy, g)
	}

	keys := make([]string, 0, len(buckets))
	for k := range buckets {
		keys = append(keys, k)
	}
	sort.Slice(keys, func(i, j int) bool {
		bi, bj := buckets[keys[i]], buckets[keys[j]]
		if bi.AcademicYear != bj.AcademicYear {
			return bi.AcademicYear < bj.AcademicYear
		}
		ri, rj := semesterOrderRank(bi.Semester), semesterOrderRank(bj.Semester)
		if ri != rj {
			return ri < rj
		}
		return bi.Semester < bj.Semester
	})

	semesters := make([]domain.SemesterProgressPoint, 0, len(keys))
	cumSum := 0.0
	cumCount := 0
	for _, k := range keys {
		b := buckets[k]
		cls := b.ClassName
		if cls == "" {
			cls = resolvedClass
		}
		var configs []domain.GradeComponentConfig
		if cls != "" {
			configs, _ = u.repo.GetConfigsByClass(ctx, cls, b.AcademicYear, b.Semester)
		}
		subjects, _, sum, lowPtr := computePeriodRecapData(b.Details, b.Legacy, configs, kkm)
		if sum.OverallAverage != nil {
			cumSum += *sum.OverallAverage
			cumCount++
		}
		semesters = append(semesters, domain.SemesterProgressPoint{
			AcademicYear:       b.AcademicYear,
			Semester:           b.Semester,
			ClassName:          cls,
			SubjectCount:       sum.SubjectCount,
			GradedSubjectCount: sum.GradedSubjectCount,
			PassedCount:        sum.PassedCount,
			AverageScore:       sum.OverallAverage,
			HighestScore:       sum.HighestScore,
			LowestScore:        lowPtr,
			Subjects:           subjects,
		})
	}

	var cumAvg *float64
	if cumCount > 0 {
		v := round2(cumSum / float64(cumCount))
		cumAvg = &v
	}

	primaryID := userID
	if resolved != nil && resolved.ID != "" {
		primaryID = resolved.ID
	}

	return &domain.StudentSemesterHistoryResponse{
		StudentID:         primaryID,
		NISN:              resolvedNISN,
		StudentName:       resolvedName,
		CurrentClass:      resolvedClass,
		KKM:               kkm,
		TotalSemesters:    len(semesters),
		CumulativeAverage: cumAvg,
		Semesters:         semesters,
	}, nil
}

func (u *useCase) GetUASConversion(ctx context.Context, rawScope domain.ConfigScope) (*domain.UASConversionResponse, error) {
	scope := normalizeScope(rawScope)
	if scope.SubjectCode == "" || scope.ClassName == "" {
		return nil, errors.New("subject_code dan class_name wajib diisi")
	}

	cfg, err := u.repo.GetUASConversionConfig(ctx, scope)
	if err != nil {
		return nil, err
	}

	students, err := u.repo.ListClassStudents(ctx, scope.ClassName)
	if err != nil {
		return nil, err
	}
	details, err := u.repo.GetDetailsByScope(ctx, scope)
	if err != nil {
		return nil, err
	}
	pasGrades, err := u.repo.GetLegacyGradesByScope(ctx, scope, "PAS")
	if err != nil {
		return nil, err
	}

	studentMap := make(map[string]*domain.StudentAccountRef, len(students))
	for i := range students {
		st := students[i]
		studentMap[st.ID] = &st
	}

	uasDetailByStudent := make(map[string]domain.GradeDetail)
	for _, d := range details {
		if domain.NormalizeComponentCode(d.ComponentCode) != "UAS" {
			continue
		}
		if _, ok := uasDetailByStudent[d.StudentID]; !ok || d.ItemLabel == domain.DefaultItemLabel {
			uasDetailByStudent[d.StudentID] = d
		}
		if _, exists := studentMap[d.StudentID]; !exists {
			studentMap[d.StudentID] = &domain.StudentAccountRef{
				ID:        d.StudentID,
				NISN:      d.StudentNISN,
				FullName:  d.StudentName,
				ClassName: scope.ClassName,
			}
		}
	}

	pasByStudent := make(map[string]*gradesDomain.StudentGrade, len(pasGrades))
	for _, g := range pasGrades {
		pasByStudent[g.StudentID] = g
		if _, exists := studentMap[g.StudentID]; !exists {
			studentMap[g.StudentID] = &domain.StudentAccountRef{
				ID:        g.StudentID,
				NISN:      g.NISN,
				FullName:  g.StudentName,
				ClassName: scope.ClassName,
			}
		}
	}

	ordered := make([]domain.StudentAccountRef, 0, len(studentMap))
	for _, ref := range studentMap {
		ordered = append(ordered, *ref)
	}
	sort.Slice(ordered, func(i, j int) bool {
		return strings.ToLower(ordered[i].FullName) < strings.ToLower(ordered[j].FullName)
	})

	inputs := make([]domain.UASRawEntryInput, 0, len(ordered))
	existingDetails := make(map[string]domain.GradeDetail, len(ordered))
	for _, st := range ordered {
		var rawPtr *float64
		if d, ok := uasDetailByStudent[st.ID]; ok {
			existingDetails[st.ID] = d
			if d.RawScore != nil {
				v := round2(*d.RawScore)
				rawPtr = &v
			} else if d.IsConverted {
				// Bila sudah terkonversi tapi raw_score kosong, cek arsip PAS
				if pg, hasPG := pasByStudent[st.ID]; hasPG && pg.Score >= 0 {
					v := round2(pg.Score)
					rawPtr = &v
				} else {
					v := round2(d.Score)
					rawPtr = &v
				}
			} else {
				v := round2(d.Score)
				rawPtr = &v
			}
		} else if pg, hasPG := pasByStudent[st.ID]; hasPG && pg.Score >= 0 {
			v := round2(pg.Score)
			rawPtr = &v
		}

		inputs = append(inputs, domain.UASRawEntryInput{
			StudentID:   st.ID,
			StudentNISN: st.NISN,
			StudentName: st.FullName,
			RawScore:    rawPtr,
		})
	}

	nhMin := 65.0
	nhMax := 90.0
	if cfg != nil {
		nhMin = cfg.NHMin
		nhMax = cfg.NHMax
	}

	rows, ncMin, ncMax, participantCount, zeroCount, err := domain.CalculateUASConversions(inputs, nhMin, nhMax)
	if err != nil {
		return nil, err
	}

	// Jika belum pernah dikonversi (cfg == nil || !cfg.IsActive), nilai converted_score tetap null agar UI menampilkan pratinjau jelas
	if cfg == nil || !cfg.IsActive {
		for i := range rows {
			if d, ok := existingDetails[rows[i].StudentID]; ok && !d.IsConverted {
				rows[i].IsConverted = false
			}
		}
	}

	return &domain.UASConversionResponse{
		Scope:            scope,
		Config:           cfg,
		NCMin:            ncMin,
		NCMax:            ncMax,
		ParticipantCount: participantCount,
		ZeroCount:        zeroCount,
		Rows:             rows,
	}, nil
}

func (u *useCase) ApplyUASConversion(ctx context.Context, req domain.ApplyUASConversionRequest, actorID, actorName string) (*domain.UASConversionResponse, error) {
	scope := normalizeScope(domain.ConfigScope{
		AcademicYear: req.AcademicYear,
		Semester:     req.Semester,
		SubjectCode:  req.SubjectCode,
		SubjectName:  req.SubjectName,
		ClassName:    req.ClassName,
	})
	if scope.SubjectCode == "" || scope.ClassName == "" {
		return nil, errors.New("subject_code dan class_name wajib diisi")
	}

	compCode := domain.NormalizeComponentCode(req.ComponentCode)
	if compCode == "" {
		compCode = "UAS"
	}

	kkm := req.KKM
	if kkm <= 0 {
		kkm = domain.DefaultKKM
	}

	rows, ncMin, ncMax, participantCount, zeroCount, err := domain.CalculateUASConversions(req.Items, req.NHMin, req.NHMax)
	if err != nil {
		return nil, err
	}

	configs, _, _, _, err := u.resolveConfigs(ctx, scope)
	if err != nil {
		return nil, err
	}
	existingDetails, err := u.repo.GetDetailsByScope(ctx, scope)
	if err != nil {
		return nil, err
	}
	existingByStudent := make(map[string][]domain.GradeDetail)
	for _, d := range existingDetails {
		existingByStudent[d.StudentID] = append(existingByStudent[d.StudentID], d)
	}

	teacherID := strings.TrimSpace(req.TeacherID)
	if teacherID == "" {
		teacherID = strings.TrimSpace(actorID)
	}
	teacherName := strings.TrimSpace(req.TeacherName)
	if teacherName == "" {
		teacherName = strings.TrimSpace(actorName)
	}
	subjName := scope.SubjectName
	if subjName == "" {
		subjName = scope.SubjectCode
	}

	now := time.Now()
	cfg := &domain.UASConversionConfig{
		ID:           newID("uconv"),
		AcademicYear: scope.AcademicYear,
		Semester:     scope.Semester,
		SubjectCode:  scope.SubjectCode,
		SubjectName:  subjName,
		ClassName:    scope.ClassName,
		NHMin:        round2(req.NHMin),
		NHMax:        round2(req.NHMax),
		NCMin:        ncMin,
		NCMax:        ncMax,
		IsActive:     true,
		UpdatedBy:    teacherID,
		CreatedAt:    now,
		UpdatedAt:    now,
	}
	if err := u.repo.UpsertUASConversionConfig(ctx, cfg); err != nil {
		return nil, err
	}

	var toUpsert []domain.GradeDetail
	var toDelete []domain.DetailDeleteKey
	var gradesToSync []gradesDomain.StudentGrade

	for _, row := range rows {
		if row.StudentID == "" {
			continue
		}

		// Kumpulkan rincian lain milik siswa untuk menghitung Nilai Akhir berbobot
		mergedList := make([]domain.GradeDetail, 0, len(existingByStudent[row.StudentID])+1)
		for _, ed := range existingByStudent[row.StudentID] {
			if domain.NormalizeComponentCode(ed.ComponentCode) == compCode {
				continue
			}
			mergedList = append(mergedList, ed)
		}

		if row.ConvertedScore == nil || row.RawScore == nil {
			toDelete = append(toDelete, domain.DetailDeleteKey{
				AcademicYear:  scope.AcademicYear,
				Semester:      scope.Semester,
				SubjectCode:   scope.SubjectCode,
				ClassName:     scope.ClassName,
				StudentID:     row.StudentID,
				ComponentCode: compCode,
				ItemLabel:     domain.DefaultItemLabel,
			})
		} else {
			detail := domain.GradeDetail{
				ID:            newID("gdt"),
				AcademicYear:  scope.AcademicYear,
				Semester:      scope.Semester,
				SubjectCode:   scope.SubjectCode,
				SubjectName:   subjName,
				ClassName:     scope.ClassName,
				StudentID:     row.StudentID,
				StudentNISN:   row.NISN,
				StudentName:   row.StudentName,
				ComponentCode: compCode,
				ItemLabel:     domain.DefaultItemLabel,
				Score:         *row.ConvertedScore,
				RawScore:      row.RawScore,
				IsConverted:   row.IsConverted,
				SourceRefID:   "UAS_CONVERSION",
				InputBy:       teacherID,
				CreatedAt:     now,
				UpdatedAt:     now,
			}
			toUpsert = append(toUpsert, detail)
			mergedList = append(mergedList, detail)

			stName := row.StudentName
			if stName == "" {
				stName = "Siswa"
			}
			rawPred := domain.CalculatePredicate(*row.RawScore)
			gradesToSync = append(gradesToSync, gradesDomain.StudentGrade{
				ID:             newID("gpas"),
				StudentID:      clampStr(row.StudentID, 64),
				NISN:           clampStr(row.NISN, 32),
				StudentName:    clampStr(stName, 255),
				ClassName:      clampStr(scope.ClassName, 32),
				SubjectCode:    clampStr(scope.SubjectCode, 16),
				SubjectName:    clampStr(subjName, 255),
				AssessmentType: "PAS",
				AcademicYear:   clampStr(scope.AcademicYear, 16),
				Semester:       clampStr(scope.Semester, 8),
				Score:          *row.RawScore,
				Predicate:      rawPred,
				Description:    fmt.Sprintf("Nilai Asli UAS (%s %s) pada mata pelajaran %s.", scope.AcademicYear, scope.Semester, subjName),
				TeacherID:      clampStr(teacherID, 64),
				TeacherName:    clampStr(teacherName, 255),
				CreatedAt:      now,
				UpdatedAt:      now,
			})
		}

		finalScore, _, predicate, _ := domain.CalculateWeightedFinalScore(configs, mergedList, kkm)
		if finalScore != nil {
			stName := row.StudentName
			if stName == "" {
				stName = "Siswa"
			}
			gradesToSync = append(gradesToSync, gradesDomain.StudentGrade{
				ID:             newID("ga"),
				StudentID:      clampStr(row.StudentID, 64),
				NISN:           clampStr(row.NISN, 32),
				StudentName:    clampStr(stName, 255),
				ClassName:      clampStr(scope.ClassName, 32),
				SubjectCode:    clampStr(scope.SubjectCode, 16),
				SubjectName:    clampStr(subjName, 255),
				AssessmentType: "AKHIR",
				AcademicYear:   clampStr(scope.AcademicYear, 16),
				Semester:       clampStr(scope.Semester, 8),
				Score:          *finalScore,
				Predicate:      predicate,
				Description:    fmt.Sprintf("Nilai Akhir berbobot (%s %s) pada mata pelajaran %s.", scope.AcademicYear, scope.Semester, subjName),
				TeacherID:      clampStr(teacherID, 64),
				TeacherName:    clampStr(teacherName, 255),
				CreatedAt:      now,
				UpdatedAt:      now,
			})
		}
	}

	if err := u.repo.UpsertDetailsAndSyncFinalGrades(ctx, toUpsert, toDelete, gradesToSync); err != nil {
		return nil, err
	}

	return &domain.UASConversionResponse{
		Scope:            scope,
		Config:           cfg,
		NCMin:            ncMin,
		NCMax:            ncMax,
		ParticipantCount: participantCount,
		ZeroCount:        zeroCount,
		Rows:             rows,
	}, nil
}

func (u *useCase) ResetUASConversion(ctx context.Context, req domain.ResetUASConversionRequest, actorID, actorName string) (*domain.UASConversionResponse, error) {
	scope := normalizeScope(domain.ConfigScope{
		AcademicYear: req.AcademicYear,
		Semester:     req.Semester,
		SubjectCode:  req.SubjectCode,
		SubjectName:  req.SubjectName,
		ClassName:    req.ClassName,
	})
	if scope.SubjectCode == "" || scope.ClassName == "" {
		return nil, errors.New("subject_code dan class_name wajib diisi")
	}

	compCode := domain.NormalizeComponentCode(req.ComponentCode)
	if compCode == "" {
		compCode = "UAS"
	}

	kkm := req.KKM
	if kkm <= 0 {
		kkm = domain.DefaultKKM
	}

	configs, _, _, _, err := u.resolveConfigs(ctx, scope)
	if err != nil {
		return nil, err
	}
	existingDetails, err := u.repo.GetDetailsByScope(ctx, scope)
	if err != nil {
		return nil, err
	}

	existingByStudent := make(map[string][]domain.GradeDetail)
	for _, d := range existingDetails {
		existingByStudent[d.StudentID] = append(existingByStudent[d.StudentID], d)
	}

	teacherID := strings.TrimSpace(req.TeacherID)
	if teacherID == "" {
		teacherID = strings.TrimSpace(actorID)
	}
	teacherName := strings.TrimSpace(req.TeacherName)
	if teacherName == "" {
		teacherName = strings.TrimSpace(actorName)
	}
	subjName := scope.SubjectName
	if subjName == "" {
		subjName = scope.SubjectCode
	}

	now := time.Now()
	var toUpsert []domain.GradeDetail
	var finalGrades []gradesDomain.StudentGrade

	for studentID, list := range existingByStudent {
		updatedList := make([]domain.GradeDetail, 0, len(list))
		var sampleDetail domain.GradeDetail
		changed := false

		for _, d := range list {
			sampleDetail = d
			if domain.NormalizeComponentCode(d.ComponentCode) == compCode {
				restored := round2(d.Score)
				if d.RawScore != nil {
					restored = round2(*d.RawScore)
				}
				d.Score = restored
				d.RawScore = nil
				d.IsConverted = false
				d.UpdatedAt = now
				toUpsert = append(toUpsert, d)
				changed = true
			}
			updatedList = append(updatedList, d)
		}

		if changed {
			finalScore, _, predicate, _ := domain.CalculateWeightedFinalScore(configs, updatedList, kkm)
			if finalScore != nil {
				stName := sampleDetail.StudentName
				if stName == "" {
					stName = "Siswa"
				}
				finalGrades = append(finalGrades, gradesDomain.StudentGrade{
					ID:             newID("ga"),
					StudentID:      clampStr(studentID, 64),
					NISN:           clampStr(sampleDetail.StudentNISN, 32),
					StudentName:    clampStr(stName, 255),
					ClassName:      clampStr(scope.ClassName, 32),
					SubjectCode:    clampStr(scope.SubjectCode, 16),
					SubjectName:    clampStr(subjName, 255),
					AssessmentType: "AKHIR",
					AcademicYear:   clampStr(scope.AcademicYear, 16),
					Semester:       clampStr(scope.Semester, 8),
					Score:          *finalScore,
					Predicate:      predicate,
					Description:    fmt.Sprintf("Nilai Akhir berbobot (%s %s) pada mata pelajaran %s.", scope.AcademicYear, scope.Semester, subjName),
					TeacherID:      clampStr(teacherID, 64),
					TeacherName:    clampStr(teacherName, 255),
					CreatedAt:      now,
					UpdatedAt:      now,
				})
			}
		}
	}

	if err := u.repo.DeleteUASConversionConfig(ctx, scope); err != nil {
		return nil, err
	}
	if err := u.repo.UpsertDetailsAndSyncFinalGrades(ctx, toUpsert, nil, finalGrades); err != nil {
		return nil, err
	}

	return u.GetUASConversion(ctx, scope)
}

func cleanExternalClassName(raw string) string {
	s := strings.TrimSpace(raw)
	if len(s) >= 6 && strings.EqualFold(s[:6], "kelas ") {
		if trimmed := strings.TrimSpace(s[6:]); trimmed != "" {
			return trimmed
		}
	}
	return s
}

func (u *useCase) SyncExternalDetails(ctx context.Context, req domain.BulkSaveDetailsRequest) (*domain.ExternalSyncResponse, error) {
	defYear, defSem := currentAcademicPeriodDefaults()
	year := strings.TrimSpace(req.AcademicYear)
	if year == "" {
		year = defYear
	}
	sem := strings.ToUpper(strings.TrimSpace(req.Semester))
	if sem == "" {
		sem = defSem
	}

	subjCode := strings.ToUpper(strings.TrimSpace(req.SubjectCode))
	subjName := strings.TrimSpace(req.SubjectName)
	if ext, ok := u.repo.(domain.SyncRepositoryExt); ok {
		if resolvedCode, resolvedName, found := ext.ResolveCourse(ctx, req.SubjectCode, req.SubjectName); found {
			subjCode = resolvedCode
			if resolvedName != "" {
				subjName = resolvedName
			}
		}
	}
	if subjCode == "" && subjName != "" {
		subjCode = domain.NormalizeComponentCode(subjName)
	}
	if subjCode == "" {
		return nil, errors.New("subject_code atau subject_name wajib diisi")
	}
	if subjName == "" {
		subjName = subjCode
	}

	defaultClass := cleanExternalClassName(req.ClassName)
	groups := make(map[string][]domain.DetailItemInput)
	groupOrder := make([]string, 0)
	totalItems := 0

	for _, it := range req.Items {
		item := it
		if acc, _ := u.repo.ResolveStudentIdentity(ctx, item.StudentID, item.StudentNISN); acc != nil {
			if strings.TrimSpace(acc.ID) != "" {
				item.StudentID = strings.TrimSpace(acc.ID)
			}
			if strings.TrimSpace(item.StudentNISN) == "" {
				item.StudentNISN = strings.TrimSpace(acc.NISN)
			}
			if strings.TrimSpace(item.StudentName) == "" {
				item.StudentName = strings.TrimSpace(acc.FullName)
			}
			if strings.TrimSpace(item.ClassName) == "" && strings.TrimSpace(acc.ClassName) != "" {
				item.ClassName = strings.TrimSpace(acc.ClassName)
			}
		}
		itemClass := cleanExternalClassName(item.ClassName)
		if itemClass == "" {
			itemClass = defaultClass
		}
		if itemClass == "" || strings.TrimSpace(item.StudentID) == "" {
			continue
		}
		item.ClassName = itemClass
		if _, exists := groups[itemClass]; !exists {
			groupOrder = append(groupOrder, itemClass)
		}
		groups[itemClass] = append(groups[itemClass], item)
		totalItems++
	}

	kkm := req.KKM
	if kkm <= 0 {
		kkm = domain.DefaultKKM
	}

	for _, cls := range groupOrder {
		items := groups[cls]
		groupReq := domain.BulkSaveDetailsRequest{
			AcademicYear: year,
			Semester:     sem,
			SubjectCode:  subjCode,
			SubjectName:  subjName,
			ClassName:    cls,
			TeacherID:    req.TeacherID,
			TeacherName:  req.TeacherName,
			KKM:          kkm,
			Items:        items,
		}
		if _, err := u.SaveBulkDetails(ctx, groupReq, req.TeacherID, req.TeacherName); err != nil {
			return nil, err
		}
	}

	return &domain.ExternalSyncResponse{
		SyncedItems:   totalItems,
		SyncedClasses: len(groupOrder),
		SubjectCode:   subjCode,
		SubjectName:   subjName,
	}, nil
}

func (u *useCase) DeleteSyncedSource(ctx context.Context, sourceRefID, studentID string) (int, error) {
	ext, ok := u.repo.(domain.SyncRepositoryExt)
	if !ok {
		return 0, errors.New("repository tidak mendukung penghapusan berdasarkan source_ref_id")
	}
	deleted, err := ext.DeleteDetailsBySourceRef(ctx, sourceRefID, studentID)
	if err != nil {
		return 0, err
	}
	if len(deleted) == 0 {
		return 0, nil
	}

	type scopeKey struct {
		academicYear string
		semester     string
		subjectCode  string
		className    string
	}
	scopeMeta := make(map[scopeKey]domain.ConfigScope)
	affectedByScope := make(map[scopeKey]map[string]domain.GradeDetail)

	for _, d := range deleted {
		k := scopeKey{
			academicYear: strings.TrimSpace(d.AcademicYear),
			semester:     strings.ToUpper(strings.TrimSpace(d.Semester)),
			subjectCode:  strings.ToUpper(strings.TrimSpace(d.SubjectCode)),
			className:    strings.TrimSpace(d.ClassName),
		}
		if _, exists := scopeMeta[k]; !exists {
			scopeMeta[k] = domain.ConfigScope{
				AcademicYear: k.academicYear,
				Semester:     k.semester,
				SubjectCode:  k.subjectCode,
				SubjectName:  strings.TrimSpace(d.SubjectName),
				ClassName:    k.className,
			}
			affectedByScope[k] = make(map[string]domain.GradeDetail)
		}
		affectedByScope[k][strings.TrimSpace(d.StudentID)] = d
	}

	now := time.Now()
	for k, scope := range scopeMeta {
		configs, _, _, _, err := u.resolveConfigs(ctx, scope)
		if err != nil {
			return len(deleted), err
		}
		remaining, err := u.repo.GetDetailsByScope(ctx, scope)
		if err != nil {
			return len(deleted), err
		}
		remByStudent := make(map[string][]domain.GradeDetail)
		for _, rd := range remaining {
			remByStudent[strings.TrimSpace(rd.StudentID)] = append(remByStudent[strings.TrimSpace(rd.StudentID)], rd)
		}

		var finalGrades []gradesDomain.StudentGrade
		subjName := scope.SubjectName
		if subjName == "" {
			subjName = scope.SubjectCode
		}
		for sid, sample := range affectedByScope[k] {
			if sid == "" {
				continue
			}
			finalScore, _, predicate, _ := domain.CalculateWeightedFinalScore(configs, remByStudent[sid], domain.DefaultKKM)
			if finalScore == nil {
				if err := ext.DeleteFinalGrade(ctx, scope.AcademicYear, scope.Semester, scope.SubjectCode, sid); err != nil {
					return len(deleted), err
				}
				continue
			}
			stName := strings.TrimSpace(sample.StudentName)
			if stName == "" {
				stName = "Siswa"
			}
			finalGrades = append(finalGrades, gradesDomain.StudentGrade{
				ID:             newID("ga"),
				StudentID:      clampStr(sid, 64),
				NISN:           clampStr(sample.StudentNISN, 32),
				StudentName:    clampStr(stName, 255),
				ClassName:      clampStr(scope.ClassName, 32),
				SubjectCode:    clampStr(scope.SubjectCode, 16),
				SubjectName:    clampStr(subjName, 255),
				AssessmentType: "AKHIR",
				AcademicYear:   clampStr(scope.AcademicYear, 16),
				Semester:       clampStr(scope.Semester, 8),
				Score:          *finalScore,
				Predicate:      predicate,
				Description:    fmt.Sprintf("Nilai Akhir berbobot (%s %s) pada mata pelajaran %s.", scope.AcademicYear, scope.Semester, subjName),
				TeacherID:      clampStr(sample.InputBy, 64),
				TeacherName:    "Sistem Sinkronisasi",
				CreatedAt:      now,
				UpdatedAt:      now,
			})
		}
		if len(finalGrades) > 0 {
			if err := u.repo.UpsertDetailsAndSyncFinalGrades(ctx, nil, nil, finalGrades); err != nil {
				return len(deleted), err
			}
		}
	}

	return len(deleted), nil
}
