package usecase

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
	"github.com/spenspra/kesiswaan-be/internal/ssoclient"
)

func buildMasterDefaultsForSession(sess *domain.AISession, tc *domain.TeachingContextResponse) map[string]string {
	defaults := map[string]string{
		domain.FieldSourceMasterSekolah:  "SMP Negeri 1 Prambon",
		domain.FieldSourceMasterGuru:     "Guru Mata Pelajaran",
		domain.FieldSourceMasterTahun:    normalizeYear(""),
		domain.FieldSourceMasterSemester: normalizeSemester(""),
	}
	if tc != nil {
		if strings.TrimSpace(tc.SchoolName) != "" {
			defaults[domain.FieldSourceMasterSekolah] = tc.SchoolName
		}
		if strings.TrimSpace(tc.TeacherName) != "" {
			defaults[domain.FieldSourceMasterGuru] = tc.TeacherName
		}
		if strings.TrimSpace(tc.AcademicYear) != "" {
			defaults[domain.FieldSourceMasterTahun] = tc.AcademicYear
		}
		if strings.TrimSpace(tc.Semester) != "" {
			defaults[domain.FieldSourceMasterSemester] = tc.Semester
		}
		for k, v := range tc.MasterDefaults {
			if strings.TrimSpace(v) != "" {
				defaults[k] = v
			}
		}
	}
	if sess != nil {
		if strings.TrimSpace(sess.GuruName) != "" {
			defaults[domain.FieldSourceMasterGuru] = sess.GuruName
		}
		if strings.TrimSpace(sess.AcademicYear) != "" {
			defaults[domain.FieldSourceMasterTahun] = sess.AcademicYear
		}
		if strings.TrimSpace(sess.Semester) != "" {
			defaults[domain.FieldSourceMasterSemester] = sess.Semester
		}
		if strings.TrimSpace(sess.SubjectName) != "" {
			defaults[domain.FieldSourceMasterMapel] = sess.SubjectName
		} else if strings.TrimSpace(sess.SubjectCode) != "" {
			defaults[domain.FieldSourceMasterMapel] = sess.SubjectCode
		}
		if strings.TrimSpace(sess.GradeLevel) != "" {
			defaults[domain.FieldSourceMasterTingkat] = "Kelas " + domain.GradeToRoman(sess.GradeLevel) + " / Fase D"
		}
		if strings.TrimSpace(sess.ClassTargets) != "" {
			defaults[domain.FieldSourceMasterKelas] = sess.ClassTargets
		}
		if tc != nil {
			for _, mt := range tc.MyTeaching {
				if (sess.SubjectCode == "" || strings.EqualFold(mt.SubjectCode, sess.SubjectCode)) &&
					(sess.GradeLevel == "" || mt.GradeLevel == sess.GradeLevel) {
					if strings.TrimSpace(mt.AlokasiWaktuLabel) != "" {
						defaults[domain.FieldSourceMasterAlokasi] = mt.AlokasiWaktuLabel
					}
					if defaults[domain.FieldSourceMasterKelas] == "" && len(mt.ClassNames) > 0 {
						defaults[domain.FieldSourceMasterKelas] = strings.Join(mt.ClassNames, ", ")
					}
					break
				}
			}
		}
	}
	return defaults
}

func defaultFallbackTemplateSchema(docType string) *domain.TemplateSchema {
	if domain.IsDeepLearningDocType(docType) {
		return domain.BuildDeepLearningModulAjarSchema(docType)
	}
	s := &domain.TemplateSchema{
		Version: 1,
		Mode:    domain.TemplateModeStructuredExample,
		Sections: []domain.TemplateSection{
			{
				Key:   "identitas",
				Title: "Identitas Perangkat & Data Master Sekolah",
				Fields: []domain.TemplateField{
					{Key: "nama_sekolah", Label: "Satuan Pendidikan", Type: domain.FieldTypeText, Required: true, Source: domain.FieldSourceMasterSekolah},
					{Key: "mata_pelajaran", Label: "Mata Pelajaran", Type: domain.FieldTypeText, Required: true, Source: domain.FieldSourceMasterMapel},
					{Key: "guru_pengampu", Label: "Guru Pengampu", Type: domain.FieldTypeText, Required: true, Source: domain.FieldSourceMasterGuru},
					{Key: "tingkat_fase", Label: "Tingkat / Fase", Type: domain.FieldTypeText, Required: true, Source: domain.FieldSourceMasterTingkat},
					{Key: "kelas_target", Label: "Kelas / Rombel", Type: domain.FieldTypeText, Required: true, Source: domain.FieldSourceMasterKelas},
					{Key: "tahun_ajaran", Label: "Tahun Ajaran", Type: domain.FieldTypeText, Required: true, Source: domain.FieldSourceMasterTahun},
					{Key: "semester", Label: "Semester", Type: domain.FieldTypeText, Required: true, Source: domain.FieldSourceMasterSemester},
					{Key: "alokasi_waktu", Label: "Alokasi Waktu (JP)", Type: domain.FieldTypeText, Required: false, Source: domain.FieldSourceMasterAlokasi},
				},
			},
			{
				Key:   "komponen_inti",
				Title: "Komponen Inti Perangkat " + docType,
				Fields: []domain.TemplateField{
					{Key: "capaian_pembelajaran", Label: "Capaian Pembelajaran (CP)", Type: domain.FieldTypeParagraph, Required: true, Source: domain.FieldSourceAI},
					{Key: "tujuan_pembelajaran", Label: "Tujuan Pembelajaran (TP)", Type: domain.FieldTypeList, Required: true, Source: domain.FieldSourceAI},
					{Key: "alur_tujuan", Label: "Alur Tujuan Pembelajaran (ATP)", Type: domain.FieldTypeList, Required: true, Source: domain.FieldSourceAI},
					{Key: "kegiatan_inti", Label: "Langkah Kegiatan Pembelajaran", Type: domain.FieldTypeList, Required: true, Source: domain.FieldSourceAI},
					{Key: "asesmen", Label: "Asesmen Formatif & Sumatif", Type: domain.FieldTypeParagraph, Required: true, Source: domain.FieldSourceAI},
				},
			},
		},
	}
	_ = domain.ValidateAndNormalizeTemplateSchema(s)
	return s
}

func (u *useCase) resolveSessionTemplateSchema(ctx context.Context, sess *domain.AISession, overrideTemplateID *string) (*domain.TemplateSchema, *domain.DocumentTemplate, error) {
	tplID := ""
	if overrideTemplateID != nil && strings.TrimSpace(*overrideTemplateID) != "" {
		tplID = strings.TrimSpace(*overrideTemplateID)
	} else if sess != nil && sess.TemplateID != nil && strings.TrimSpace(*sess.TemplateID) != "" {
		tplID = strings.TrimSpace(*sess.TemplateID)
	}
	if tplID == "" {
		docType := domain.DocTypeModulAjar
		if sess != nil && strings.TrimSpace(sess.DocType) != "" {
			docType = sess.DocType
		}
		return defaultFallbackTemplateSchema(docType), nil, nil
	}

	tpl, err := u.repo.GetTemplateByID(ctx, tplID)
	if err != nil {
		return nil, nil, err
	}
	if tpl == nil {
		return nil, nil, errors.New("template dokumen sekolah tidak ditemukan")
	}
	var schema domain.TemplateSchema
	if len(tpl.SchemaJSON) > 0 {
		if err := json.Unmarshal(tpl.SchemaJSON, &schema); err != nil {
			return nil, nil, errors.New("skema kolom template tidak valid")
		}
	}
	return &schema, tpl, nil
}

func (u *useCase) resolveSchoolProfile(ctx context.Context, authHeader string) domain.SchoolProfileMeta {
	schoolName := nonEmptyStr(os.Getenv("SCHOOL_NAME"), "SMP Negeri 1 Prambon")
	schoolAddress := nonEmptyStr(os.Getenv("SCHOOL_ADDRESS"), "Jl. Raya Prambon, Kabupaten Sidoarjo")
	principalName := strings.TrimSpace(os.Getenv("SCHOOL_PRINCIPAL_NAME"))
	principalNIP := strings.TrimSpace(os.Getenv("SCHOOL_PRINCIPAL_NIP"))

	if u.ssoClient != nil {
		var people []ssoclient.Person
		if pList, err := u.ssoClient.ListPeople(ctx, authHeader, "KEPALA_SEKOLAH"); err == nil && len(pList) > 0 {
			people = pList
		} else if allList, err := u.ssoClient.ListPeople(ctx, authHeader, ""); err == nil {
			people = allList
		}
		for _, p := range people {
			pt := strings.ToUpper(strings.TrimSpace(p.PersonType))
			if pt == "KEPALA_SEKOLAH" || strings.Contains(pt, "KEPALA") {
				if strings.TrimSpace(p.FullName) != "" {
					principalName = strings.TrimSpace(p.FullName)
				}
				if strings.TrimSpace(p.NIP) != "" {
					principalNIP = strings.TrimSpace(p.NIP)
				}
				break
			}
		}
	}

	return domain.SchoolProfileMeta{
		Name:          schoolName,
		Address:       schoolAddress,
		PrincipalName: principalName,
		PrincipalNIP:  principalNIP,
	}
}

func (u *useCase) resolveTeacherNIP(ctx context.Context, authHeader, actorID, actorName string) string {
	if u.ssoClient == nil {
		return ""
	}
	teachers, err := u.ssoClient.ListPeople(ctx, authHeader, "GURU")
	if err != nil || len(teachers) == 0 {
		teachers, _ = u.ssoClient.ListPeople(ctx, authHeader, "")
	}
	aid := strings.TrimSpace(actorID)
	aname := strings.TrimSpace(actorName)
	for _, p := range teachers {
		if (aid != "" && strings.EqualFold(strings.TrimSpace(p.ID), aid)) ||
			(aname != "" && strings.EqualFold(strings.TrimSpace(p.FullName), aname)) {
			if nip := strings.TrimSpace(p.NIP); nip != "" {
				return nip
			}
		}
	}
	return ""
}

func (u *useCase) GetKurikulumMeta(ctx context.Context, actorID, actorName string) (*domain.KurikulumMetaResponse, error) {
	authHeader := ssoclient.AuthHeaderFromContext(ctx)
	schoolProfile := u.resolveSchoolProfile(ctx, authHeader)

	activeAY := ""
	activeSem := ""
	var startDate, endDate string
	var kkm int
	var allClasses []domain.MasterClassBrief
	var periodYears []string

	if u.ssoClient != nil {
		if period, err := u.ssoClient.GetAcademicPeriod(ctx); err == nil && period != nil {
			activeAY = strings.TrimSpace(period.Year)
			activeSem = strings.ToUpper(strings.TrimSpace(period.Semester))
			startDate = strings.TrimSpace(period.StartDate)
			endDate = strings.TrimSpace(period.EndDate)
			kkm = period.KKM
			periodYears = period.AcademicYears
		}
		if classes, err := u.ssoClient.ListClasses(ctx, authHeader); err == nil {
			for _, cl := range classes {
				allClasses = append(allClasses, domain.MasterClassBrief{
					Code:       cl.Code,
					Name:       cl.Name,
					GradeLevel: cl.GradeLevel,
					Homeroom:   cl.Homeroom,
				})
			}
		}
	}

	if activeAY == "" {
		activeAY = normalizeYear("")
	}
	if activeSem == "" {
		activeSem = normalizeSemester("")
	}

	yearSet := map[string]bool{activeAY: true}
	for _, y := range periodYears {
		if trimmed := strings.TrimSpace(y); trimmed != "" {
			yearSet[trimmed] = true
		}
	}
	if dbYears, err := u.repo.ListDistinctAcademicYears(ctx); err == nil {
		for _, y := range dbYears {
			if trimmed := strings.TrimSpace(y); trimmed != "" {
				yearSet[trimmed] = true
			}
		}
	}
	academicYears := make([]string, 0, len(yearSet))
	for y := range yearSet {
		academicYears = append(academicYears, y)
	}
	sort.Slice(academicYears, func(i, j int) bool {
		return academicYears[i] > academicYears[j]
	})

	qCfg := domain.LoadAIQuotaConfigFromEnv()

	return &domain.KurikulumMetaResponse{
		SchoolProfile: schoolProfile,
		ActivePeriod: domain.AcademicPeriodMeta{
			AcademicYear: activeAY,
			Semester:     activeSem,
			StartDate:    startDate,
			EndDate:      endDate,
			KKM:          kkm,
		},
		AcademicYears:             academicYears,
		Semesters:                 domain.CanonicalSemesters(),
		GradeLevels:               domain.BuildGradeLevelsFromClasses(allClasses),
		DocTypes:                  domain.CanonicalDocTypes(),
		DocStatuses:               domain.CanonicalDocStatuses(),
		DefaultRequiredDocTypes:   []string{domain.DocTypeRPP, domain.DocTypeModulAjar, domain.DocTypeRPE},
		TemplateFieldTypes:        domain.CanonicalTemplateFieldTypes(),
		TemplateFieldSources:      domain.CanonicalTemplateFieldSources(),
		MeetingCountOptions:       []string{"1", "2", "3", "4", "5", "6"},
		DefaultTargetPesertaDidik: "Peserta Didik Reguler/Tipikal",
		DefaultMeetingCount:       "2",
		DefaultSchemas: map[string]*domain.TemplateSchema{
			"deep_learning": domain.BuildDeepLearningModulAjarSchema(domain.DocTypeModulAjar),
			"standard":      defaultFallbackTemplateSchema(domain.DocTypeCP),
		},
		DefaultWeights: domain.CanonicalDefaultWeights(),
		DefaultContent: domain.CanonicalDefaultContent(),
		QuotaDefaults: domain.QuotaDefaultsMeta{
			MonthlyPoints: qCfg.MonthlyPoints,
			DailyPoints:   qCfg.DailyPoints,
			ActionWeights: qCfg.ActionWeights,
		},
		StarterPrompt: domain.CanonicalStarterPrompt(),
	}, nil
}

func (u *useCase) GetTeachingContext(
	ctx context.Context,
	actorID, actorName, academicYear, semester string,
) (*domain.TeachingContextResponse, error) {
	ay := strings.TrimSpace(academicYear)
	sem := strings.ToUpper(strings.TrimSpace(semester))
	var startDate, endDate string
	var kkm int
	minutesPerJP := 40
	if rawMin := strings.TrimSpace(os.Getenv("SCHOOL_MINUTES_PER_JP")); rawMin != "" {
		if parsed, pErr := strconv.Atoi(rawMin); pErr == nil && parsed > 0 {
			minutesPerJP = parsed
		}
	}
	authHeader := ssoclient.AuthHeaderFromContext(ctx)

	schoolProfile := u.resolveSchoolProfile(ctx, authHeader)
	teacherNIP := u.resolveTeacherNIP(ctx, authHeader, actorID, actorName)

	var allSubjects []domain.MasterSubjectBrief
	var allClasses []domain.MasterClassBrief
	var rawAssignments []domain.TeachingAssignmentInput
	calSummary := domain.CalendarSummary{EffectiveWeeksEstimate: 0}

	if u.ssoClient != nil {
		if period, err := u.ssoClient.GetAcademicPeriod(ctx); err == nil && period != nil {
			if ay == "" && strings.TrimSpace(period.Year) != "" {
				ay = strings.TrimSpace(period.Year)
			}
			if sem == "" && strings.TrimSpace(period.Semester) != "" {
				sem = strings.ToUpper(strings.TrimSpace(period.Semester))
			}
			startDate = period.StartDate
			endDate = period.EndDate
			kkm = period.KKM
		}
		if courses, err := u.ssoClient.ListCourses(ctx, authHeader); err == nil {
			for _, c := range courses {
				allSubjects = append(allSubjects, domain.MasterSubjectBrief{
					ID:         c.ID,
					Code:       c.Code,
					Name:       c.Name,
					DefaultJP:  c.SKS,
					JPPerGrade: c.JPPerGrade,
				})
			}
		}
		if classes, err := u.ssoClient.ListClasses(ctx, authHeader); err == nil {
			seenClass := make(map[string]bool)
			for _, cl := range classes {
				clsCode := strings.TrimSpace(cl.ClassCode)
				if clsCode == "" {
					clsCode = strings.TrimSpace(cl.Code)
				}
				clsName := strings.TrimSpace(cl.Name)
				if clsName == "" {
					clsName = clsCode
				}
				grade := strings.TrimSpace(cl.GradeLevel)
				if grade == "" && clsCode != "" {
					grade = domain.ExtractGradeFromClassCode(clsCode)
				}
				if clsCode != "" {
					key := strings.ToUpper(clsCode)
					if !seenClass[key] {
						seenClass[key] = true
						allClasses = append(allClasses, domain.MasterClassBrief{
							Code:       clsCode,
							Name:       clsName,
							GradeLevel: grade,
							Homeroom:   cl.Homeroom,
						})
					}
				}

				if strings.TrimSpace(cl.CourseCode) != "" || strings.TrimSpace(cl.CourseName) != "" {
					if matchesTeacherAssignment(actorID, teacherNIP, actorName, cl) {
						rawAssignments = append(rawAssignments, domain.TeachingAssignmentInput{
							CourseCode:  cl.CourseCode,
							CourseName:  cl.CourseName,
							ClassCode:   clsCode,
							GradeLevel:  grade,
							TeacherID:   cl.TeacherID,
							DosenID:     cl.DosenID,
							TeacherName: cl.TeacherName,
						})
					}
				}
			}
		}
		if events, err := u.ssoClient.ListCalendarEvents(ctx, authHeader, startDate, endDate); err == nil && len(events) > 0 {
			for _, ev := range events {
				calSummary.ImportantEvents = append(calSummary.ImportantEvents, domain.CalendarEventBrief{
					Title:     ev.Title,
					Category:  ev.Category,
					StartDate: ev.StartDate,
					EndDate:   ev.EndDate,
				})
			}
		}
	}

	if ay == "" {
		ay = normalizeYear("")
	}
	if sem == "" {
		sem = normalizeSemester("")
	}

	if ewResp, ewErr := u.GetEffectiveWeeks(ctx, ay, sem); ewErr == nil && ewResp != nil {
		calSummary.EffectiveWeeksEstimate = ewResp.Result.EffectiveWeeks
		calSummary.TotalWeeks = ewResp.Result.TotalWeeks
		calSummary.NonEffectiveWeeks = ewResp.Result.NonEffectiveWeeks
		calSummary.Verified = ewResp.CalendarVerified
		calSummary.Source = ewResp.Source
	}

	var myTeaching []domain.TeachingScheduleSummary
	if len(rawAssignments) > 0 {
		myTeaching = domain.BuildTeachingSummariesFromAssignments(rawAssignments, allSubjects, minutesPerJP)
	}

	// Fallback ke jadwal presensi bila belum ada penugasan pengampu di e-Rapor untuk guru ini.
	if len(myTeaching) == 0 {
		rows, err := u.repo.ListTeacherSchedules(ctx, actorID, actorName, ay, sem)
		if err != nil {
			rows = nil
		}
		if len(rows) == 0 && (ay != "" || sem != "") {
			if alt, altErr := u.repo.ListTeacherSchedules(ctx, actorID, actorName, "", ""); altErr == nil {
				rows = alt
			}
		}
		myTeaching = domain.BuildTeachingScheduleSummaries(rows)
		for i := range myTeaching {
			myTeaching[i].AssignmentSource = "jadwal_presensi"
			myTeaching[i].JPSource = "jadwal_presensi"
			if masterJP, jpSrc := lookupMasterSubjectJP(allSubjects, myTeaching[i].SubjectCode, myTeaching[i].SubjectName, myTeaching[i].GradeLevel); masterJP > 0 {
				myTeaching[i].WeeklyJP = masterJP
				myTeaching[i].JPSource = jpSrc
				myTeaching[i].AlokasiWaktuLabel = fmt.Sprintf("%d JP / minggu (%d menit/JP)", masterJP, minutesPerJP)
			}
			if myTeaching[i].WeeklyJP > 0 && len(myTeaching[i].ClassNames) > 0 {
				myTeaching[i].TotalLoadJP = myTeaching[i].WeeklyJP * len(myTeaching[i].ClassNames)
			}
		}
	}

	defaults := map[string]string{
		domain.FieldSourceMasterSekolah:  schoolProfile.Name,
		domain.FieldSourceMasterGuru:     strings.TrimSpace(actorName),
		domain.FieldSourceMasterTahun:    ay,
		domain.FieldSourceMasterSemester: sem,
		"master:kepala_sekolah":          schoolProfile.PrincipalName,
		"master:nip_kepala_sekolah":      schoolProfile.PrincipalNIP,
		"master:nip_guru":                teacherNIP,
		"master:target_peserta_didik":    "Peserta Didik Reguler/Tipikal",
		"master:jumlah_pertemuan":        "2",
	}
	if len(myTeaching) > 0 {
		first := myTeaching[0]
		if strings.TrimSpace(first.SubjectName) != "" {
			defaults[domain.FieldSourceMasterMapel] = first.SubjectName
		} else {
			defaults[domain.FieldSourceMasterMapel] = first.SubjectCode
		}
		defaults[domain.FieldSourceMasterTingkat] = "Kelas " + domain.GradeToRoman(first.GradeLevel) + " / Fase D"
		if len(first.ClassNames) > 0 {
			defaults[domain.FieldSourceMasterKelas] = strings.Join(first.ClassNames, ", ")
		}
		defaults[domain.FieldSourceMasterAlokasi] = first.AlokasiWaktuLabel
	}

	return &domain.TeachingContextResponse{
		SchoolName:      schoolProfile.Name,
		SchoolAddress:   schoolProfile.Address,
		PrincipalName:   schoolProfile.PrincipalName,
		PrincipalNIP:    schoolProfile.PrincipalNIP,
		TeacherID:       strings.TrimSpace(actorID),
		TeacherName:     strings.TrimSpace(actorName),
		TeacherNIP:      teacherNIP,
		AcademicYear:    ay,
		Semester:        sem,
		PeriodStartDate: startDate,
		PeriodEndDate:   endDate,
		KKM:             kkm,
		MinutesPerJP:    minutesPerJP,
		MyTeaching:      myTeaching,
		AllSubjects:     allSubjects,
		AllClasses:      allClasses,
		Calendar:        calSummary,
		MasterDefaults:  defaults,
	}, nil
}

func matchesTeacherAssignment(actorID, teacherNIP, actorName string, cl ssoclient.SchoolClass) bool {
	aid := strings.TrimSpace(actorID)
	anip := strings.TrimSpace(teacherNIP)
	aname := strings.TrimSpace(actorName)
	for _, cid := range []string{cl.TeacherID, cl.DosenID} {
		tid := strings.TrimSpace(cid)
		if tid == "" {
			continue
		}
		if aid != "" && strings.EqualFold(tid, aid) {
			return true
		}
		if anip != "" && strings.EqualFold(tid, anip) {
			return true
		}
	}
	if aname != "" && strings.TrimSpace(cl.TeacherName) != "" && strings.EqualFold(strings.TrimSpace(cl.TeacherName), aname) {
		return true
	}
	return false
}

func lookupMasterSubjectJP(subjects []domain.MasterSubjectBrief, code, name, grade string) (int, string) {
	cUp := strings.ToUpper(strings.TrimSpace(code))
	nLow := strings.ToLower(strings.TrimSpace(name))
	gKey := domain.ExtractGradeFromClassCode(grade)
	for _, s := range subjects {
		if (cUp != "" && strings.EqualFold(strings.TrimSpace(s.Code), cUp)) ||
			(nLow != "" && strings.EqualFold(strings.TrimSpace(s.Name), nLow)) {
			if gKey != "" && len(s.JPPerGrade) > 0 {
				if v := s.JPPerGrade[gKey]; v > 0 {
					return v, "master_mapel_tingkat"
				}
			}
			if s.DefaultJP > 0 {
				return s.DefaultJP, "master_mapel"
			}
			return 0, ""
		}
	}
	return 0, ""
}

func (u *useCase) ListAISessions(ctx context.Context, actorID, documentID, templateID string) ([]domain.AISession, error) {
	return u.repo.ListAISessions(ctx, actorID, documentID, templateID, 30)
}

func (u *useCase) GetAISession(ctx context.Context, actorID, actorRole, id string) (*domain.AISession, error) {
	sess, err := u.repo.GetAISessionByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if sess == nil {
		return nil, errors.New("sesi konsultasi AI tidak ditemukan")
	}
	if !strings.EqualFold(sess.GuruID, actorID) && !isAdminRole(actorRole) {
		return nil, errors.New("akses ditolak: sesi ini milik guru lain")
	}
	return sess, nil
}

func (u *useCase) CreateAISession(ctx context.Context, actorID, actorName string, req domain.CreateSessionRequest) (*domain.AISession, error) {
	tc, _ := u.GetTeachingContext(ctx, actorID, actorName, req.AcademicYear, req.Semester)

	docType := domain.DocTypeModulAjar
	if strings.TrimSpace(req.DocType) != "" {
		var err error
		docType, err = domain.NormalizeDocType(req.DocType)
		if err != nil {
			return nil, err
		}
	}

	var tplID *string
	if req.TemplateID != nil && strings.TrimSpace(*req.TemplateID) != "" {
		tid := strings.TrimSpace(*req.TemplateID)
		tpl, err := u.repo.GetTemplateByID(ctx, tid)
		if err != nil {
			return nil, err
		}
		if tpl == nil {
			return nil, errors.New("template dokumen sekolah tidak ditemukan")
		}
		tplID = &tpl.ID
		if strings.TrimSpace(req.DocType) == "" && tpl.DocType != "" {
			docType = tpl.DocType
		}
	}

	ay := strings.TrimSpace(req.AcademicYear)
	sem := strings.ToUpper(strings.TrimSpace(req.Semester))
	subjCode := strings.ToUpper(strings.TrimSpace(req.SubjectCode))
	subjName := strings.TrimSpace(req.SubjectName)
	grade := strings.TrimSpace(req.GradeLevel)
	classes := strings.TrimSpace(req.ClassTargets)

	if tc != nil {
		if ay == "" {
			ay = tc.AcademicYear
		}
		if sem == "" {
			sem = tc.Semester
		}
		if len(tc.MyTeaching) > 0 {
			chosen := tc.MyTeaching[0]
			for _, mt := range tc.MyTeaching {
				if (subjCode == "" || strings.EqualFold(mt.SubjectCode, subjCode)) &&
					(grade == "" || mt.GradeLevel == grade) {
					chosen = mt
					break
				}
			}
			if subjCode == "" {
				subjCode = chosen.SubjectCode
			}
			if subjName == "" {
				subjName = chosen.SubjectName
			}
			if grade == "" {
				grade = chosen.GradeLevel
			}
			if classes == "" && len(chosen.ClassNames) > 0 {
				classes = strings.Join(chosen.ClassNames, ", ")
			}
		}
	}
	if ay == "" {
		ay = normalizeYear("")
	}
	if sem == "" {
		sem = normalizeSemester("")
	}
	if grade == "" {
		grade = "7"
	}

	starter := domain.CanonicalStarterPrompt()
	now := time.Now()
	greeting := domain.AISessionMessage{
		ID:   newID("msg"),
		Role: "assistant",
		Content: fmt.Sprintf("Halo %s! Saya siap berdiskusi menyusun perangkat ajar %s (%s Kelas %s, Semester %s %s). Ceritakan topik utama atau kendala belajar siswa yang ingin Anda tekankan agar kita bisa merancangnya bersama sebelum mengisi template.",
			nonEmptyStr(actorName, "Bapak/Ibu Guru"),
			docType, nonEmptyStr(subjName, subjCode, "Mata Pelajaran"), grade, sem, ay),
		Questions:  starter.Questions,
		Options:    starter.Options,
		ActionType: "greeting",
		CreatedAt:  now,
	}
	msgsRaw, _ := json.Marshal([]domain.AISessionMessage{greeting})
	decisions := map[string]string{}
	if strings.TrimSpace(req.Topic) != "" {
		decisions["topik_utama"] = strings.TrimSpace(req.Topic)
	}
	if strings.TrimSpace(req.InitialNote) != "" {
		decisions["catatan_awal"] = strings.TrimSpace(req.InitialNote)
	}
	decRaw, _ := json.Marshal(decisions)

	sess := &domain.AISession{
		ID:              newID("aisess"),
		GuruID:          strings.TrimSpace(actorID),
		GuruName:        strings.TrimSpace(actorName),
		DocumentID:      req.DocumentID,
		TemplateID:      tplID,
		DocType:         docType,
		AcademicYear:    ay,
		Semester:        sem,
		SubjectCode:     subjCode,
		SubjectName:     subjName,
		GradeLevel:      grade,
		ClassTargets:    classes,
		Topic:           strings.TrimSpace(req.Topic),
		Stage:           domain.SessionStageBrainstorm,
		MessagesJSON:    msgsRaw,
		DecisionsJSON:   decRaw,
		DraftValuesJSON: json.RawMessage(`{}`),
		CreatedAt:       now,
		UpdatedAt:       now,
	}

	if err := u.repo.CreateAISession(ctx, sess); err != nil {
		return nil, err
	}
	return sess, nil
}

func (u *useCase) SendSessionMessage(
	ctx context.Context,
	actorID, actorRole, sessionID string,
	req domain.SessionMessageRequest,
) (*domain.SessionMessageResponse, error) {
	if strings.TrimSpace(req.Message) == "" && strings.TrimSpace(req.SelectedOptionLabel) == "" && strings.TrimSpace(req.SelectedOptionID) == "" {
		return nil, errors.New("pesan diskusi atau pilihan opsi wajib diisi")
	}
	sess, err := u.GetAISession(ctx, actorID, actorRole, sessionID)
	if err != nil {
		return nil, err
	}

	var history []domain.AISessionMessage
	if len(sess.MessagesJSON) > 0 {
		_ = json.Unmarshal(sess.MessagesJSON, &history)
	}
	decisions := make(map[string]string)
	if len(sess.DecisionsJSON) > 0 {
		_ = json.Unmarshal(sess.DecisionsJSON, &decisions)
	}

	schema, _, err := u.resolveSessionTemplateSchema(ctx, sess, nil)
	if err != nil {
		return nil, err
	}
	tc, _ := u.GetTeachingContext(ctx, sess.GuruID, sess.GuruName, sess.AcademicYear, sess.Semester)

	selectedOpt := strings.TrimSpace(req.SelectedOptionLabel)
	if selectedOpt == "" {
		selectedOpt = strings.TrimSpace(req.SelectedOptionID)
	}
	userContent := strings.TrimSpace(req.Message)
	if selectedOpt != "" && userContent == "" {
		userContent = "Memilih opsi: " + selectedOpt
	} else if selectedOpt != "" {
		userContent = fmt.Sprintf("[Opsi: %s] %s", selectedOpt, userContent)
	}

	userMsg := domain.AISessionMessage{
		ID:         newID("msg"),
		Role:       "user",
		Content:    userContent,
		ActionType: "chat",
		CreatedAt:  time.Now(),
	}

	var out domain.BrainstormOutput
	var aiNotice string
	model, usage, fromAI, pointsUsed, quota, execErr := u.reserveAndExecuteAI(
		ctx,
		actorID,
		&sess.ID,
		domain.AIActionChatRingan,
		func(callCtx context.Context, _ string) (domain.TokenUsage, bool, error) {
			res, tk, okAI, ntc, bErr := u.aiProvider.ConsultativeBrainstorm(callCtx, domain.BrainstormInput{
				Session:         *sess,
				Schema:          schema,
				TeachingContext: tc,
				History:         history,
				Decisions:       decisions,
				UserMessage:     req.Message,
				SelectedOption:  selectedOpt,
			})
			out = res
			aiNotice = ntc
			return tk, okAI, bErr
		},
	)
	if execErr != nil {
		return nil, execErr
	}

	assistantMsg := domain.AISessionMessage{
		ID:         newID("msg"),
		Role:       "assistant",
		Content:    out.Reply,
		Options:    out.Options,
		Questions:  out.ClarifyingQuestions,
		ActionType: "brainstorm",
		CreatedAt:  time.Now(),
	}
	history = append(history, userMsg, assistantMsg)
	for k, v := range out.SummaryDecisions {
		if strings.TrimSpace(v) != "" {
			decisions[k] = strings.TrimSpace(v)
		}
	}
	if strings.TrimSpace(sess.Topic) == "" && strings.TrimSpace(decisions["topik_utama"]) != "" {
		sess.Topic = strings.TrimSpace(decisions["topik_utama"])
	}
	if out.Stage == domain.SessionStageSiapSusun || out.ReadyToFill {
		sess.Stage = domain.SessionStageSiapSusun
	}

	sess.MessagesJSON, _ = json.Marshal(history)
	sess.DecisionsJSON, _ = json.Marshal(decisions)
	sess.UpdatedAt = time.Now()
	if err := u.repo.UpdateAISession(ctx, sess); err != nil {
		return nil, err
	}

	providerName, _, _ := u.aiProvider.ProviderInfo()
	return &domain.SessionMessageResponse{
		Session:          sess,
		AssistantMessage: assistantMsg,
		Decisions:        decisions,
		ReadyToFill:      out.ReadyToFill || sess.Stage == domain.SessionStageSiapSusun,
		Provider:         providerName,
		Model:            model,
		TokensUsed:       usage.TotalTokens,
		InputTokens:      usage.InputTokens,
		OutputTokens:     usage.OutputTokens,
		PointsUsed:       pointsUsed,
		FromAI:           fromAI,
		Notice:           aiNotice,
		Quota:            quota,
	}, nil
}

func (u *useCase) FillTemplateFromSession(
	ctx context.Context,
	actorID, actorRole, sessionID string,
	req domain.FillTemplateRequest,
) (*domain.FillTemplateResponse, error) {
	sess, err := u.GetAISession(ctx, actorID, actorRole, sessionID)
	if err != nil {
		return nil, err
	}
	schema, tpl, err := u.resolveSessionTemplateSchema(ctx, sess, req.TemplateID)
	if err != nil {
		return nil, err
	}
	if tpl != nil {
		sess.TemplateID = &tpl.ID
	}

	var history []domain.AISessionMessage
	_ = json.Unmarshal(sess.MessagesJSON, &history)
	decisions := make(map[string]string)
	_ = json.Unmarshal(sess.DecisionsJSON, &decisions)
	existingVals := make(map[string]interface{})
	_ = json.Unmarshal(sess.DraftValuesJSON, &existingVals)

	tc, _ := u.GetTeachingContext(ctx, sess.GuruID, sess.GuruName, sess.AcademicYear, sess.Semester)
	masterDefaults := buildMasterDefaultsForSession(sess, tc)

	trimmedExtra := strings.TrimSpace(req.ExtraInstruction)
	if trimmedExtra != "" {
		if strings.TrimSpace(sess.Topic) == "" && strings.TrimSpace(decisions["topik_utama"]) == "" {
			decisions["prompt_utama"] = trimmedExtra
		}
		history = append(history, domain.AISessionMessage{
			ID:         newID("msg"),
			Role:       "user",
			Content:    trimmedExtra,
			ActionType: "prompt",
			CreatedAt:  time.Now(),
		})
	}

	var out domain.FillTemplateOutput
	var aiNotice string
	model, usage, fromAI, pointsUsed, quota, execErr := u.reserveAndExecuteAI(
		ctx,
		actorID,
		&sess.ID,
		domain.AIActionIsiTemplate,
		func(callCtx context.Context, _ string) (domain.TokenUsage, bool, error) {
			res, tk, okAI, ntc, fErr := u.aiProvider.FillTemplate(callCtx, domain.FillTemplateInput{
				Session:          *sess,
				Schema:           schema,
				TeachingContext:  tc,
				History:          history,
				Decisions:        decisions,
				ExistingValues:   existingVals,
				MasterDefaults:   masterDefaults,
				ExtraInstruction: req.ExtraInstruction,
			})
			out = res
			aiNotice = ntc
			return tk, okAI, fErr
		},
	)
	if execErr != nil {
		return nil, execErr
	}

	filledKeys := make([]string, 0, len(out.Values))
	for k := range out.Values {
		filledKeys = append(filledKeys, k)
	}
	sort.Strings(filledKeys)

	valsRaw, _ := json.Marshal(out.Values)
	sess.DraftValuesJSON = valsRaw
	sess.DecisionsJSON, _ = json.Marshal(decisions)
	sess.Stage = domain.SessionStageTersusun
	history = append(history, domain.AISessionMessage{
		ID:         newID("msg"),
		Role:       "assistant",
		Content:    fmt.Sprintf("Seluruh %d kolom template berhasil disusun. Silakan tinjau tiap bagian di panel kanan atau minta revisi per kolom.", len(filledKeys)),
		ActionType: "fill_template",
		CreatedAt:  time.Now(),
	})
	sess.MessagesJSON, _ = json.Marshal(history)
	sess.UpdatedAt = time.Now()
	if err := u.repo.UpdateAISession(ctx, sess); err != nil {
		return nil, err
	}

	if req.ApplyToDocument && sess.DocumentID != nil && strings.TrimSpace(*sess.DocumentID) != "" {
		if doc, dErr := u.repo.GetByID(ctx, *sess.DocumentID); dErr == nil && doc != nil {
			doc.TemplateValuesJSON = valsRaw
			if tpl != nil {
				doc.TemplateID = &tpl.ID
				v := tpl.Version
				doc.TemplateVersion = &v
			}
			doc.AIGenerated = doc.AIGenerated || fromAI
			doc.AITokensUsed += usage.TotalTokens
			doc.UpdatedAt = time.Now()
			_ = u.repo.Update(ctx, doc)
		}
	}

	providerName, _, _ := u.aiProvider.ProviderInfo()
	return &domain.FillTemplateResponse{
		Session:      sess,
		Values:       out.Values,
		FilledKeys:   filledKeys,
		Provider:     providerName,
		Model:        model,
		TokensUsed:   usage.TotalTokens,
		InputTokens:  usage.InputTokens,
		OutputTokens: usage.OutputTokens,
		PointsUsed:   pointsUsed,
		FromAI:       fromAI,
		Notice:       aiNotice,
		Quota:        quota,
	}, nil
}

func (u *useCase) ReviseSessionField(
	ctx context.Context,
	actorID, actorRole, sessionID string,
	req domain.ReviseFieldRequest,
) (*domain.ReviseFieldResponse, error) {
	fKey := strings.TrimSpace(req.FieldKey)
	if fKey == "" || strings.TrimSpace(req.Instruction) == "" {
		return nil, errors.New("field_key dan instruksi revisi wajib diisi")
	}
	sess, err := u.GetAISession(ctx, actorID, actorRole, sessionID)
	if err != nil {
		return nil, err
	}
	schema, _, err := u.resolveSessionTemplateSchema(ctx, sess, nil)
	if err != nil {
		return nil, err
	}

	var targetField *domain.TemplateField
	for _, sec := range schema.Sections {
		for i := range sec.Fields {
			if strings.EqualFold(sec.Fields[i].Key, fKey) {
				targetField = &sec.Fields[i]
				break
			}
		}
		if targetField != nil {
			break
		}
	}
	if targetField == nil {
		return nil, fmt.Errorf("kolom template '%s' tidak ditemukan pada skema", fKey)
	}

	draftVals := make(map[string]interface{})
	_ = json.Unmarshal(sess.DraftValuesJSON, &draftVals)
	for k, v := range req.CurrentValues {
		draftVals[k] = v
	}
	decisions := make(map[string]string)
	_ = json.Unmarshal(sess.DecisionsJSON, &decisions)
	tc, _ := u.GetTeachingContext(ctx, sess.GuruID, sess.GuruName, sess.AcademicYear, sess.Semester)

	var out domain.ReviseFieldOutput
	var aiNotice string
	model, usage, fromAI, pointsUsed, quota, execErr := u.reserveAndExecuteAI(
		ctx,
		actorID,
		&sess.ID,
		domain.AIActionGenerateBagian,
		func(callCtx context.Context, _ string) (domain.TokenUsage, bool, error) {
			res, tk, okAI, ntc, rErr := u.aiProvider.ReviseTemplateField(callCtx, domain.ReviseFieldInput{
				Session:         *sess,
				Field:           *targetField,
				CurrentValue:    draftVals[targetField.Key],
				Instruction:     req.Instruction,
				TeachingContext: tc,
				Decisions:       decisions,
			})
			out = res
			aiNotice = ntc
			return tk, okAI, rErr
		},
	)
	if execErr != nil {
		return nil, execErr
	}

	draftVals[targetField.Key] = out.Value
	valsRaw, _ := json.Marshal(draftVals)
	sess.DraftValuesJSON = valsRaw
	sess.Stage = domain.SessionStageRevisi
	sess.UpdatedAt = time.Now()
	if err := u.repo.UpdateAISession(ctx, sess); err != nil {
		return nil, err
	}

	if req.ApplyToDocument && sess.DocumentID != nil && strings.TrimSpace(*sess.DocumentID) != "" {
		if doc, dErr := u.repo.GetByID(ctx, *sess.DocumentID); dErr == nil && doc != nil {
			doc.TemplateValuesJSON = valsRaw
			doc.AITokensUsed += usage.TotalTokens
			doc.UpdatedAt = time.Now()
			_ = u.repo.Update(ctx, doc)
		}
	}

	providerName, _, _ := u.aiProvider.ProviderInfo()
	return &domain.ReviseFieldResponse{
		Session:      sess,
		FieldKey:     targetField.Key,
		NewValue:     out.Value,
		Explanation:  out.Explanation,
		Provider:     providerName,
		Model:        model,
		TokensUsed:   usage.TotalTokens,
		InputTokens:  usage.InputTokens,
		OutputTokens: usage.OutputTokens,
		PointsUsed:   pointsUsed,
		FromAI:       fromAI,
		Notice:       aiNotice,
		Quota:        quota,
	}, nil
}

func (u *useCase) CheckSessionConsistency(
	ctx context.Context,
	actorID, actorRole, sessionID string,
	req domain.CheckConsistencyRequest,
) (*domain.CheckConsistencyResponse, error) {
	sess, err := u.GetAISession(ctx, actorID, actorRole, sessionID)
	if err != nil {
		return nil, err
	}
	schema, _, err := u.resolveSessionTemplateSchema(ctx, sess, nil)
	if err != nil {
		return nil, err
	}

	vals := make(map[string]interface{})
	_ = json.Unmarshal(sess.DraftValuesJSON, &vals)
	for k, v := range req.Values {
		vals[k] = v
	}
	tc, _ := u.GetTeachingContext(ctx, sess.GuruID, sess.GuruName, sess.AcademicYear, sess.Semester)

	var report domain.ConsistencyReport
	var aiNotice string
	model, usage, fromAI, pointsUsed, quota, execErr := u.reserveAndExecuteAI(
		ctx,
		actorID,
		&sess.ID,
		domain.AIActionCekKonsistensi,
		func(callCtx context.Context, _ string) (domain.TokenUsage, bool, error) {
			rep, tk, okAI, ntc, cErr := u.aiProvider.CheckConsistency(callCtx, domain.ConsistencyInput{
				Session:         *sess,
				Schema:          schema,
				TeachingContext: tc,
				Values:          vals,
			})
			report = rep
			aiNotice = ntc
			return tk, okAI, cErr
		},
	)
	if execErr != nil {
		return nil, execErr
	}

	providerName, _, _ := u.aiProvider.ProviderInfo()
	return &domain.CheckConsistencyResponse{
		Report:       report,
		Provider:     providerName,
		Model:        model,
		TokensUsed:   usage.TotalTokens,
		InputTokens:  usage.InputTokens,
		OutputTokens: usage.OutputTokens,
		PointsUsed:   pointsUsed,
		FromAI:       fromAI,
		Notice:       aiNotice,
		Quota:        quota,
	}, nil
}

func nonEmptyStr(vals ...string) string {
	for _, v := range vals {
		if t := strings.TrimSpace(v); t != "" {
			return t
		}
	}
	return ""
}
