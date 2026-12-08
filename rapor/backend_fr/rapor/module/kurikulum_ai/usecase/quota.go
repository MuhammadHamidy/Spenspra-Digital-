package usecase

import (
	"context"
	"errors"
	"log"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/rapor/rapor-be/rapor/module/kurikulum_ai/domain"
)

var legacyQuotaWarnOnce sync.Once

func wibPeriodBounds(now time.Time) (dayStart, dayReset, monthStart, monthReset time.Time) {
	wib := time.FixedZone("WIB", 7*3600)
	local := now.In(wib)
	dayStart = time.Date(local.Year(), local.Month(), local.Day(), 0, 0, 0, 0, wib)
	dayReset = dayStart.AddDate(0, 0, 1)
	monthStart = time.Date(local.Year(), local.Month(), 1, 0, 0, 0, 0, wib)
	monthReset = monthStart.AddDate(0, 1, 0)
	return dayStart, dayReset, monthStart, monthReset
}

func loadQuotaConfig() domain.AIQuotaConfig {
	cfg := domain.LoadAIQuotaConfigFromEnv()
	if cfg.LegacyQuotaDetected {
		legacyQuotaWarnOnce.Do(func() {
			log.Printf("[kurikulum_ai] env lama AI_DAILY_QUOTA_PER_TEACHER terdeteksi (nilai=%d); sistem kini memakai kuota poin berbobot (bulanan=%d, harian=%d)",
				cfg.LegacyDailyLimit, cfg.MonthlyPoints, cfg.DailyPoints)
		})
	}
	return cfg
}

func remainingInt(limit, used int) int {
	rem := limit - used
	if rem < 0 {
		return 0
	}
	return rem
}

func (u *useCase) buildQuotaInfo(
	cfg domain.AIQuotaConfig,
	effMonthly, effDaily, usedMonthly, usedDaily int,
	activeOv *domain.AIQuotaOverride,
	now time.Time,
) *domain.AIQuotaInfo {
	dayStart, dayReset, _, monthReset := wibPeriodBounds(now)
	provider, docModel, configured := u.aiProvider.ProviderInfo()
	chatModel := u.aiProvider.ModelForAction(domain.AIActionChatRingan)

	remMonthly := remainingInt(effMonthly, usedMonthly)
	remDaily := remainingInt(effDaily, usedDaily)

	return &domain.AIQuotaInfo{
		Date:       dayStart.Format("2006-01-02"),
		Used:       usedMonthly,
		Limit:      effMonthly,
		Remaining:  remMonthly,
		Provider:   provider,
		Model:      docModel,
		DocModel:   docModel,
		ChatModel:  chatModel,
		Configured: configured,
		Monthly: &domain.AIQuotaBucket{
			UsedPoints:      usedMonthly,
			LimitPoints:     effMonthly,
			RemainingPoints: remMonthly,
			ResetAt:         monthReset,
		},
		Daily: &domain.AIQuotaBucket{
			UsedPoints:      usedDaily,
			LimitPoints:     effDaily,
			RemainingPoints: remDaily,
			ResetAt:         dayReset,
		},
		ActionWeights:  cfg.ActionWeights,
		ActiveOverride: activeOv,
	}
}

func (u *useCase) GetAIQuota(ctx context.Context, actorID string) (*domain.AIQuotaInfo, error) {
	cfg := loadQuotaConfig()
	now := nowWIB()
	dayStart, _, monthStart, _ := wibPeriodBounds(now)

	effMonthly := cfg.MonthlyPoints
	effDaily := cfg.DailyPoints
	usedMonthly := 0
	usedDaily := 0
	var activeOv *domain.AIQuotaOverride

	if strings.TrimSpace(actorID) != "" {
		var err error
		effMonthly, effDaily, usedMonthly, usedDaily, activeOv, err = u.repo.GetAIQuotaSnapshot(
			ctx, strings.TrimSpace(actorID), cfg.MonthlyPoints, cfg.DailyPoints, monthStart, dayStart,
		)
		if err != nil {
			return nil, err
		}
	}

	return u.buildQuotaInfo(cfg, effMonthly, effDaily, usedMonthly, usedDaily, activeOv, now), nil
}

func (u *useCase) reserveAndExecuteAI(
	ctx context.Context,
	actorID string,
	sesiID *string,
	action string,
	callFn func(ctx context.Context, model string) (usage domain.TokenUsage, fromAI bool, err error),
) (model string, usage domain.TokenUsage, fromAI bool, pointsDeducted int, quota *domain.AIQuotaInfo, err error) {
	cfg := loadQuotaConfig()
	points := cfg.PointsForAction(action)
	model = u.aiProvider.ModelForAction(action)
	now := nowWIB()
	dayStart, dayReset, monthStart, monthReset := wibPeriodBounds(now)

	logID := newID("ailog")
	entry := &domain.AIUsageLog{
		ID:        logID,
		GuruID:    strings.TrimSpace(actorID),
		SesiID:    sesiID,
		Aksi:      action,
		Model:     model,
		Poin:      points,
		Status:    domain.AIUsageStatusReserved,
		CreatedAt: now,
	}

	_, _, _, _, _, reserveErr := u.repo.ReserveAIQuota(
		ctx, entry, cfg.MonthlyPoints, cfg.DailyPoints, monthStart, dayStart, monthReset, dayReset,
	)
	if reserveErr != nil {
		return model, domain.TokenUsage{}, false, 0, nil, reserveErr
	}

	usage, fromAI, callErr := callFn(ctx, model)
	if callErr != nil {
		_ = u.repo.FinalizeAIUsage(ctx, logID, domain.AIUsageStatusFailed, model, usage.InputTokens, usage.OutputTokens, 0)
		return model, usage, false, 0, nil, callErr
	}

	status := domain.AIUsageStatusFallback
	pointsDeducted = 0
	if fromAI {
		status = domain.AIUsageStatusOK
		pointsDeducted = points
	}
	_ = u.repo.FinalizeAIUsage(ctx, logID, status, model, usage.InputTokens, usage.OutputTokens, pointsDeducted)

	quota, _ = u.GetAIQuota(ctx, actorID)
	return model, usage, fromAI, pointsDeducted, quota, nil
}

func (u *useCase) GenerateSection(ctx context.Context, actorID string, req domain.GenerateSectionRequest) (*domain.GenerateSectionResponse, error) {
	if _, err := domain.NormalizeGenerateSection(req.Section); err != nil {
		return nil, err
	}
	if strings.TrimSpace(req.SubjectCode) == "" && strings.TrimSpace(req.SubjectName) == "" {
		return nil, errors.New("pilih mata pelajaran terlebih dahulu sebelum generate AI")
	}

	var data map[string]interface{}
	var notice string

	model, usage, fromAI, pointsUsed, quota, err := u.reserveAndExecuteAI(
		ctx,
		actorID,
		nil,
		domain.AIActionGenerateBagian,
		func(ctx context.Context, _ string) (domain.TokenUsage, bool, error) {
			var uUsage domain.TokenUsage
			var uFromAI bool
			var uErr error
			data, uUsage, uFromAI, notice, uErr = u.aiProvider.GenerateSection(ctx, req)
			return uUsage, uFromAI, uErr
		},
	)
	if err != nil {
		return nil, err
	}

	provider, _, _ := u.aiProvider.ProviderInfo()
	return &domain.GenerateSectionResponse{
		Section:      strings.ToUpper(strings.TrimSpace(req.Section)),
		Provider:     provider,
		Model:        model,
		TokensUsed:   usage.TotalTokens,
		InputTokens:  usage.InputTokens,
		OutputTokens: usage.OutputTokens,
		PointsUsed:   pointsUsed,
		FromAI:       fromAI,
		Notice:       notice,
		Data:         data,
		Quota:        quota,
	}, nil
}

func (u *useCase) ChatAssist(ctx context.Context, actorID string, req domain.ChatAssistRequest) (*domain.ChatAssistResponse, error) {
	if len(req.Messages) == 0 || strings.TrimSpace(req.Messages[len(req.Messages)-1].Content) == "" {
		return nil, errors.New("pesan obrolan tidak boleh kosong")
	}
	if len(req.Messages) > 40 {
		req.Messages = req.Messages[len(req.Messages)-40:]
	}

	var reply, suggestedTitle, notice string
	var patch map[string]interface{}

	model, usage, fromAI, pointsUsed, quota, err := u.reserveAndExecuteAI(
		ctx,
		actorID,
		nil,
		domain.AIActionChatRingan,
		func(ctx context.Context, _ string) (domain.TokenUsage, bool, error) {
			var uUsage domain.TokenUsage
			var uFromAI bool
			var uErr error
			reply, suggestedTitle, patch, uUsage, uFromAI, notice, uErr = u.aiProvider.ChatAssist(ctx, req)
			return uUsage, uFromAI, uErr
		},
	)
	if err != nil {
		return nil, err
	}

	updated := make([]string, 0, len(patch))
	for k := range patch {
		updated = append(updated, k)
	}
	sort.Strings(updated)

	provider, _, _ := u.aiProvider.ProviderInfo()
	return &domain.ChatAssistResponse{
		Reply:          reply,
		SuggestedTitle: suggestedTitle,
		Patch:          patch,
		UpdatedFields:  updated,
		Provider:       provider,
		Model:          model,
		TokensUsed:     usage.TotalTokens,
		InputTokens:    usage.InputTokens,
		OutputTokens:   usage.OutputTokens,
		PointsUsed:     pointsUsed,
		FromAI:         fromAI,
		Notice:         notice,
		Quota:          quota,
	}, nil
}

func (u *useCase) ListQuotaOverrides(ctx context.Context) ([]domain.AIQuotaOverride, error) {
	return u.repo.ListQuotaOverrides(ctx)
}

func (u *useCase) UpsertQuotaOverride(ctx context.Context, actorID string, req domain.SaveQuotaOverrideRequest) (*domain.AIQuotaOverride, error) {
	if req.MonthlyPoints <= 0 || req.DailyPoints <= 0 {
		return nil, errors.New("jatah poin bulanan dan harian harus lebih dari 0")
	}
	if req.DailyPoints > req.MonthlyPoints {
		return nil, errors.New("jatah poin harian tidak boleh melebihi jatah bulanan")
	}
	var guruPtr *string
	if req.GuruID != nil && strings.TrimSpace(*req.GuruID) != "" {
		g := strings.TrimSpace(*req.GuruID)
		guruPtr = &g
	}
	now := time.Now()
	ov := &domain.AIQuotaOverride{
		ID:            newID("aiov"),
		GuruID:        guruPtr,
		MonthlyPoints: req.MonthlyPoints,
		DailyPoints:   req.DailyPoints,
		ExpiresAt:     req.ExpiresAt,
		Reason:        strings.TrimSpace(req.Reason),
		UpdatedBy:     strings.TrimSpace(actorID),
		CreatedAt:     now,
		UpdatedAt:     now,
	}
	if err := u.repo.UpsertQuotaOverride(ctx, ov); err != nil {
		return nil, err
	}
	return ov, nil
}

func (u *useCase) DeleteQuotaOverride(ctx context.Context, id string) error {
	if strings.TrimSpace(id) == "" {
		return errors.New("id override wajib diisi")
	}
	return u.repo.DeleteQuotaOverride(ctx, id)
}
