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

func normalizeScope(scope domain.ConfigScope) domain.ConfigScope {
	scope.AcademicYear = strings.TrimSpace(scope.AcademicYear)
	if scope.AcademicYear == "" {
		scope.AcademicYear = "2026/2027"
	}
	scope.Semester = strings.ToUpper(strings.TrimSpace(scope.Semester))
	if scope.Semester == "" {
		scope.Semester = "GANJIL"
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
		for _, d := range stDetails {
			code := domain.NormalizeComponentCode(d.ComponentCode)
			itemsByComp[code] = append(itemsByComp[code], d)
		}

		rows = append(rows, domain.StudentGridRow{
			StudentID:       st.ID,
			PersonID:        st.PersonID,
			NISN:            st.NISN,
			StudentName:     st.FullName,
			ClassName:       scope.ClassName,
			ComponentScores: compAvgs,
			ComponentItems:  itemsByComp,
			FinalScore:      finalScore,
			Predicate:       predicate,
			IsPassed:        isPassed,
		})
	}

	return &domain.GridResponse{
		Scope:           scope,
		IsDefaultConfig: isDefault,
		TotalWeight:     totalWeight,
		SourceDocID:     sourceDocID,
		KKM:             kkm,
		Configs:         configs,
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
			continue
		}

		scoreVal := round2(*item.Score)
		if scoreVal < 0 || scoreVal > 100 || math.IsNaN(scoreVal) {
			return nil, fmt.Errorf("nilai '%s' pada siswa '%s' harus berada di rentang 0-100", compCode, item.StudentName)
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
			SourceRefID:   strings.TrimSpace(item.SourceRefID),
			InputBy:       teacherID,
			CreatedAt:     now,
			UpdatedAt:     now,
		}
		merged[key] = &detail
		toUpsert = append(toUpsert, detail)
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

	for _, code := range subjectCodes {
		meta := subjectMeta[code]
		cfgs := configsBySubject[code]
		if len(cfgs) == 0 {
			cfgs = domain.DefaultComponentConfigs(meta)
		}

		subDetails := detailsBySubject[code]
		finalScore, compMap, predicate, isPassed := domain.CalculateWeightedFinalScore(cfgs, subDetails, kkm)

		// Pengayaan fallback dari student_grades lama jika komponen belum terisi di grade_details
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
			// Hitung bobot dari komponen yang tersedia dari tabel legacy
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
		Summary: domain.StudentRecapSummary{
			SubjectCount:       len(subjects),
			GradedSubjectCount: gradedSubjectCount,
			PassedCount:        passedCount,
			RemedialCount:      remedialCount,
			OverallAverage:     overallAvg,
			HighestScore:       highestScore,
		},
	}, nil
}
