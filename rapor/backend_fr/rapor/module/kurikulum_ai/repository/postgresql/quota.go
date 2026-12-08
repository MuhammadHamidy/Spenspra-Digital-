package postgresql

import (
	"context"
	"strings"
	"time"

	"github.com/rapor/rapor-be/rapor/module/kurikulum_ai/domain"
	"gorm.io/gorm"
)

func (r *repository) resolveActiveQuotaLimitsTx(
	ctx context.Context,
	tx *gorm.DB,
	guruID string,
	defaultMonthly, defaultDaily int,
	now time.Time,
) (int, int, *domain.AIQuotaOverride, error) {
	effMonthly := defaultMonthly
	effDaily := defaultDaily

	var teacherOv domain.AIQuotaOverride
	err := tx.WithContext(ctx).
		Where("guru_id = ? AND (expires_at IS NULL OR expires_at > ?)", strings.TrimSpace(guruID), now).
		Order("updated_at DESC").
		Limit(1).
		Take(&teacherOv).Error
	if err == nil {
		if teacherOv.MonthlyPoints > 0 {
			effMonthly = teacherOv.MonthlyPoints
		}
		if teacherOv.DailyPoints > 0 {
			effDaily = teacherOv.DailyPoints
		}
		return effMonthly, effDaily, &teacherOv, nil
	}
	if err != nil && err != gorm.ErrRecordNotFound {
		return 0, 0, nil, err
	}

	var globalOv domain.AIQuotaOverride
	err = tx.WithContext(ctx).
		Where("guru_id IS NULL AND (expires_at IS NULL OR expires_at > ?)", now).
		Order("updated_at DESC").
		Limit(1).
		Take(&globalOv).Error
	if err == nil {
		if globalOv.MonthlyPoints > 0 {
			effMonthly = globalOv.MonthlyPoints
		}
		if globalOv.DailyPoints > 0 {
			effDaily = globalOv.DailyPoints
		}
		return effMonthly, effDaily, &globalOv, nil
	}
	if err != nil && err != gorm.ErrRecordNotFound {
		return 0, 0, nil, err
	}
	return effMonthly, effDaily, nil, nil
}

func sumPointsSinceTx(ctx context.Context, tx *gorm.DB, guruID string, since, staleCutoff time.Time) (int, error) {
	var total int64
	err := tx.WithContext(ctx).
		Table("kurikulum.ai_usage_log").
		Select("COALESCE(SUM(poin), 0)").
		Where("guru_id = ? AND created_at >= ? AND (status = ? OR (status = ? AND created_at > ?))",
			strings.TrimSpace(guruID), since, domain.AIUsageStatusOK, domain.AIUsageStatusReserved, staleCutoff).
		Scan(&total).Error
	return int(total), err
}

func (r *repository) ReserveAIQuota(
	ctx context.Context,
	entry *domain.AIUsageLog,
	defaultMonthly, defaultDaily int,
	monthStart, dayStart, monthReset, dayReset time.Time,
) (int, int, int, int, *domain.AIQuotaOverride, error) {
	var effMonthly, effDaily, usedMonthly, usedDaily int
	var activeOv *domain.AIQuotaOverride

	err := r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		guruID := strings.TrimSpace(entry.GuruID)
		if err := tx.Exec(`SELECT pg_advisory_xact_lock(hashtext(?))`, "ai_quota:"+guruID).Error; err != nil {
			return err
		}

		now := time.Now()
		var err error
		effMonthly, effDaily, activeOv, err = r.resolveActiveQuotaLimitsTx(ctx, tx, guruID, defaultMonthly, defaultDaily, now)
		if err != nil {
			return err
		}

		staleCutoff := now.Add(-2 * time.Minute)
		usedMonthly, err = sumPointsSinceTx(ctx, tx, guruID, monthStart, staleCutoff)
		if err != nil {
			return err
		}
		usedDaily, err = sumPointsSinceTx(ctx, tx, guruID, dayStart, staleCutoff)
		if err != nil {
			return err
		}

		remDaily := effDaily - usedDaily
		if remDaily < 0 {
			remDaily = 0
		}
		remMonthly := effMonthly - usedMonthly
		if remMonthly < 0 {
			remMonthly = 0
		}

		if entry.Poin > 0 {
			if usedMonthly+entry.Poin > effMonthly {
				return &domain.AIQuotaExceededError{
					Code:             "AI_QUOTA_EXCEEDED",
					Scope:            "monthly",
					Message:          domain.FormatQuotaExceededMessage("monthly", entry.Poin, remDaily, remMonthly, monthReset),
					RequiredPoints:   entry.Poin,
					RemainingDaily:   remDaily,
					RemainingMonthly: remMonthly,
					ResetAt:          monthReset,
				}
			}
			if usedDaily+entry.Poin > effDaily {
				return &domain.AIQuotaExceededError{
					Code:             "AI_QUOTA_EXCEEDED",
					Scope:            "daily",
					Message:          domain.FormatQuotaExceededMessage("daily", entry.Poin, remDaily, remMonthly, dayReset),
					RequiredPoints:   entry.Poin,
					RemainingDaily:   remDaily,
					RemainingMonthly: remMonthly,
					ResetAt:          dayReset,
				}
			}
		}

		if entry.CreatedAt.IsZero() {
			entry.CreatedAt = now
		}
		if entry.Poin == 0 {
			entry.Status = domain.AIUsageStatusOK
		} else {
			entry.Status = domain.AIUsageStatusReserved
		}
		if err := tx.Create(entry).Error; err != nil {
			return err
		}
		usedMonthly += entry.Poin
		usedDaily += entry.Poin
		return nil
	})

	return effMonthly, effDaily, usedMonthly, usedDaily, activeOv, err
}

func (r *repository) FinalizeAIUsage(ctx context.Context, id, status, model string, tokenIn, tokenOut, finalPoints int) error {
	if status != domain.AIUsageStatusOK {
		finalPoints = 0
	}
	return r.db.WithContext(ctx).
		Model(&domain.AIUsageLog{}).
		Where("id = ?", strings.TrimSpace(id)).
		Updates(map[string]interface{}{
			"status":       status,
			"model":        strings.TrimSpace(model),
			"token_masuk":  tokenIn,
			"token_keluar": tokenOut,
			"poin":         finalPoints,
		}).Error
}

func (r *repository) GetAIQuotaSnapshot(
	ctx context.Context,
	guruID string,
	defaultMonthly, defaultDaily int,
	monthStart, dayStart time.Time,
) (int, int, int, int, *domain.AIQuotaOverride, error) {
	now := time.Now()
	staleCutoff := now.Add(-2 * time.Minute)
	effMonthly, effDaily, activeOv, err := r.resolveActiveQuotaLimitsTx(ctx, r.db, guruID, defaultMonthly, defaultDaily, now)
	if err != nil {
		return 0, 0, 0, 0, nil, err
	}
	usedMonthly, err := sumPointsSinceTx(ctx, r.db, guruID, monthStart, staleCutoff)
	if err != nil {
		return 0, 0, 0, 0, nil, err
	}
	usedDaily, err := sumPointsSinceTx(ctx, r.db, guruID, dayStart, staleCutoff)
	if err != nil {
		return 0, 0, 0, 0, nil, err
	}
	return effMonthly, effDaily, usedMonthly, usedDaily, activeOv, nil
}

func (r *repository) ListQuotaOverrides(ctx context.Context) ([]domain.AIQuotaOverride, error) {
	var list []domain.AIQuotaOverride
	err := r.db.WithContext(ctx).
		Order("CASE WHEN guru_id IS NULL THEN 0 ELSE 1 END, updated_at DESC").
		Find(&list).Error
	return list, err
}

func (r *repository) UpsertQuotaOverride(ctx context.Context, ov *domain.AIQuotaOverride) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		q := tx.Model(&domain.AIQuotaOverride{})
		if ov.GuruID == nil || strings.TrimSpace(*ov.GuruID) == "" {
			ov.GuruID = nil
			q = q.Where("guru_id IS NULL")
		} else {
			gid := strings.TrimSpace(*ov.GuruID)
			ov.GuruID = &gid
			q = q.Where("guru_id = ?", gid)
		}
		var existing domain.AIQuotaOverride
		err := q.Order("updated_at DESC").Limit(1).Take(&existing).Error
		if err == nil {
			ov.ID = existing.ID
			ov.CreatedAt = existing.CreatedAt
			return tx.Save(ov).Error
		}
		if err != gorm.ErrRecordNotFound {
			return err
		}
		return tx.Create(ov).Error
	})
}

func (r *repository) DeleteQuotaOverride(ctx context.Context, id string) error {
	return r.db.WithContext(ctx).Where("id = ?", strings.TrimSpace(id)).Delete(&domain.AIQuotaOverride{}).Error
}
