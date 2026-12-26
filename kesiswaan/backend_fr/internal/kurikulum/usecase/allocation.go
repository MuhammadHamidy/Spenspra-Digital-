package usecase

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
	"github.com/spenspra/kesiswaan-be/internal/ssoclient"
)

func configuredMinutesPerJP() int {
	if raw := strings.TrimSpace(os.Getenv("SCHOOL_MINUTES_PER_JP")); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed > 0 {
			return parsed
		}
	}
	return 40
}

func isCalendarAdminRole(role string) bool {
	switch strings.ToUpper(strings.TrimSpace(role)) {
	case "ADMIN", "WAKA_KURIKULUM", "SUPER_ADMIN":
		return true
	default:
		return false
	}
}

func (u *useCase) GetEffectiveWeeks(ctx context.Context, academicYear, semester string) (*domain.EffectiveWeeksResponse, error) {
	ay := strings.TrimSpace(academicYear)
	sem := strings.ToUpper(strings.TrimSpace(semester))

	var ssoStart, ssoEnd string
	if u.ssoClient != nil {
		if period, err := u.ssoClient.GetAcademicPeriod(ctx); err == nil && period != nil {
			if ay == "" {
				ay = strings.TrimSpace(period.Year)
			}
			if sem == "" {
				sem = strings.ToUpper(strings.TrimSpace(period.Semester))
			}
			ssoStart = strings.TrimSpace(period.StartDate)
			ssoEnd = strings.TrimSpace(period.EndDate)
		}
	}
	if ay == "" {
		ay = normalizeYear("")
	}
	if sem == "" {
		sem = normalizeSemester("")
	}

	// 1. Utamakan kalender pendidikan yang sudah diperiksa & disahkan admin.
	if ar := u.assistantRepo(); ar != nil {
		if cal, err := ar.GetAcademicCalendar(ctx, ay, sem); err == nil && cal != nil && strings.EqualFold(cal.Status, domain.CalendarStatusVerified) {
			var events []domain.CalendarEventInput
			if len(cal.EventsJSON) > 0 {
				_ = json.Unmarshal(cal.EventsJSON, &events)
			}
			var overrides map[string]bool
			if len(cal.WeekOverridesJSON) > 0 {
				_ = json.Unmarshal(cal.WeekOverridesJSON, &overrides)
			}
			var overrideReasons map[string]string
			if len(cal.WeekOverrideReasonsJSON) > 0 {
				_ = json.Unmarshal(cal.WeekOverrideReasonsJSON, &overrideReasons)
			}
			res, calcErr := domain.CalculateEffectiveWeeks(domain.EffectiveWeeksInput{
				AcademicYear:        cal.AcademicYear,
				Semester:            cal.Semester,
				StartDate:           cal.StartDate,
				EndDate:             cal.EndDate,
				SchoolDaysPerWeek:   cal.SchoolDaysPerWeek,
				Events:              events,
				WeekOverrides:       overrides,
				WeekOverrideReasons: overrideReasons,
			})
			if calcErr == nil {
				return &domain.EffectiveWeeksResponse{
					CalendarVerified:    true,
					Status:              domain.CalendarStatusVerified,
					Source:              domain.CalendarSourceVerified,
					VerifiedByName:      cal.VerifiedByName,
					VerifiedAt:          cal.VerifiedAt,
					WeekOverrides:       overrides,
					WeekOverrideReasons: overrideReasons,
					Result:              *res,
				}, nil
			}
		}
	}

	// 2. Fallback ke rentang periode + event kalender SSO jika belum ada kalender terverifikasi.
	if ssoStart != "" && ssoEnd != "" {
		var evInputs []domain.CalendarEventInput
		if u.ssoClient != nil {
			authHeader := ssoclient.AuthHeaderFromContext(ctx)
			if events, err := u.ssoClient.ListCalendarEvents(ctx, authHeader, ssoStart, ssoEnd); err == nil {
				for _, ev := range events {
					evInputs = append(evInputs, domain.CalendarEventInput{
						Title:          ev.Title,
						Category:       ev.Category,
						StartDate:      ev.StartDate,
						EndDate:        ev.EndDate,
						IsNonEffective: ev.IsNonEffective,
					})
				}
			}
		}
		res, err := domain.CalculateEffectiveWeeks(domain.EffectiveWeeksInput{
			AcademicYear:      ay,
			Semester:          sem,
			StartDate:         ssoStart,
			EndDate:           ssoEnd,
			SchoolDaysPerWeek: 5,
			Events:            evInputs,
		})
		if err == nil {
			return &domain.EffectiveWeeksResponse{
				CalendarVerified: false,
				Status:           domain.CalendarStatusDraft,
				Source:           domain.CalendarSourceSSO,
				Notice:           "Kalender pendidikan periode ini belum diverifikasi admin; angka dihitung dari rentang & agenda SSO.",
				Result:           *res,
			}, nil
		}
	}

	return &domain.EffectiveWeeksResponse{
		CalendarVerified: false,
		Status:           domain.CalendarStatusDraft,
		Source:           domain.CalendarSourceEmpty,
		Notice:           "Rentang tanggal semester belum diatur oleh admin. Minggu efektif belum dapat dihitung.",
		Result: domain.EffectiveWeeksResult{
			AcademicYear:           ay,
			Semester:               sem,
			SchoolDaysPerWeek:      5,
			Monthly:                []domain.MonthlyWeekBreakdown{},
			NonEffectiveActivities: []domain.NonEffectiveActivitySummary{},
			Weeks:                  []domain.CalendarWeekSlot{},
		},
	}, nil
}

func (u *useCase) SaveAcademicCalendar(
	ctx context.Context,
	actorID, actorRole, actorName string,
	req domain.SaveAcademicCalendarRequest,
) (*domain.EffectiveWeeksResponse, error) {
	if !isCalendarAdminRole(actorRole) {
		return nil, domain.ErrCalendarReviewForbidden
	}
	ar := u.assistantRepo()
	if ar == nil {
		return nil, errors.New("penyimpanan kalender pendidikan tidak tersedia")
	}

	ay := strings.TrimSpace(req.AcademicYear)
	sem := strings.ToUpper(strings.TrimSpace(req.Semester))
	if ay == "" || sem == "" {
		return nil, errors.New("tahun ajaran dan semester wajib diisi")
	}
	schoolDays := req.SchoolDaysPerWeek
	if schoolDays <= 0 {
		schoolDays = 5
	}

	res, err := domain.CalculateEffectiveWeeks(domain.EffectiveWeeksInput{
		AcademicYear:              ay,
		Semester:                  sem,
		StartDate:                 req.StartDate,
		EndDate:                   req.EndDate,
		SchoolDaysPerWeek:         schoolDays,
		NonEffectiveThresholdDays: req.NonEffectiveThresholdDays,
		Events:                    req.Events,
		WeekOverrides:             req.WeekOverrides,
		WeekOverrideReasons:       req.WeekOverrideReasons,
	})
	if err != nil {
		return nil, err
	}

	status := strings.ToUpper(strings.TrimSpace(req.Status))
	if status != domain.CalendarStatusVerified {
		status = domain.CalendarStatusDraft
	}
	eventsJSON, _ := json.Marshal(req.Events)
	summaryJSON, _ := json.Marshal(res)
	overridesJSON := json.RawMessage(`{}`)
	if len(req.WeekOverrides) > 0 {
		overridesJSON, _ = json.Marshal(req.WeekOverrides)
	}
	overrideReasonsJSON := json.RawMessage(`{}`)
	if len(req.WeekOverrideReasons) > 0 {
		overrideReasonsJSON, _ = json.Marshal(req.WeekOverrideReasons)
	}
	now := time.Now()
	cal := &domain.AcademicCalendarConfig{
		ID:                      fmt.Sprintf("cal-%s-%s", strings.ReplaceAll(ay, "/", "-"), strings.ToLower(sem)),
		AcademicYear:            ay,
		Semester:                sem,
		StartDate:               res.StartDate,
		EndDate:                 res.EndDate,
		SchoolDaysPerWeek:       res.SchoolDaysPerWeek,
		SourceFilename:          strings.TrimSpace(req.SourceFilename),
		EventsJSON:              eventsJSON,
		SummaryJSON:             summaryJSON,
		WeekOverridesJSON:       overridesJSON,
		WeekOverrideReasonsJSON: overrideReasonsJSON,
		Status:                  status,
		CreatedByID:             strings.TrimSpace(actorID),
		CreatedAt:               now,
		UpdatedAt:               now,
	}
	if status == domain.CalendarStatusVerified {
		cal.VerifiedByID = strings.TrimSpace(actorID)
		cal.VerifiedByName = strings.TrimSpace(actorName)
		cal.VerifiedAt = &now
	}

	if err := ar.UpsertAcademicCalendar(ctx, cal); err != nil {
		return nil, err
	}

	return &domain.EffectiveWeeksResponse{
		CalendarVerified:    status == domain.CalendarStatusVerified,
		Status:              status,
		Source:              domain.CalendarSourceVerified,
		VerifiedByName:      cal.VerifiedByName,
		VerifiedAt:          cal.VerifiedAt,
		WeekOverrides:       req.WeekOverrides,
		WeekOverrideReasons: req.WeekOverrideReasons,
		Result:              *res,
	}, nil
}

func (u *useCase) CalculateAllocation(ctx context.Context, req domain.CalculateAllocationRequest) (*domain.CalculateAllocationResponse, error) {
	var ewResp *domain.EffectiveWeeksResponse
	if req.CalendarOverride != nil {
		res, err := domain.CalculateEffectiveWeeks(*req.CalendarOverride)
		if err != nil {
			return nil, err
		}
		ewResp = &domain.EffectiveWeeksResponse{
			CalendarVerified: false,
			Status:           domain.CalendarStatusDraft,
			Source:           "simulasi",
			Result:           *res,
		}
	} else {
		var err error
		ewResp, err = u.GetEffectiveWeeks(ctx, req.AcademicYear, req.Semester)
		if err != nil {
			return nil, err
		}
	}

	jpPerWeek := req.JPPerWeek
	if jpPerWeek <= 0 && u.ssoClient != nil && strings.TrimSpace(req.SubjectCode) != "" {
		authHeader := ssoclient.AuthHeaderFromContext(ctx)
		if courses, err := u.ssoClient.ListCourses(ctx, authHeader); err == nil {
			needle := strings.ToUpper(strings.TrimSpace(req.SubjectCode))
			canonNeedle := domain.CanonicalCPSubjectCode(needle)
			for _, c := range courses {
				cUp := strings.ToUpper(strings.TrimSpace(c.Code))
				if cUp == needle || domain.CanonicalCPSubjectCode(cUp) == canonNeedle {
					jpPerWeek = c.ResolveJP(req.GradeLevel)
					break
				}
			}
		}
	}

	minutesPerJP := req.MinutesPerJP
	if minutesPerJP <= 0 {
		minutesPerJP = configuredMinutesPerJP()
	}

	alloc := domain.CalculateJPAllocation(domain.JPAllocationInput{
		EffectiveWeeks: ewResp.Result.EffectiveWeeks,
		JPPerWeek:      jpPerWeek,
		MinutesPerJP:   minutesPerJP,
		Materials:      req.Materials,
		ReserveJP:      req.ReserveJP,
	})

	var promes *domain.PromesDistributionResult
	if alloc.CanGenerateDocuments {
		if dist, err := domain.DistributePromesWeekly(ewResp.Result, alloc); err == nil {
			promes = dist
		}
	}

	return &domain.CalculateAllocationResponse{
		EffectiveWeeks: *ewResp,
		Allocation:     alloc,
		Promes:         promes,
	}, nil
}

func (u *useCase) ValidateModulAllocation(_ context.Context, req domain.ModulAjarAllocationInput) domain.ModulAjarValidationResult {
	if req.MinutesPerJP <= 0 {
		req.MinutesPerJP = configuredMinutesPerJP()
	}
	return domain.ValidateModulAjarAllocation(req)
}
