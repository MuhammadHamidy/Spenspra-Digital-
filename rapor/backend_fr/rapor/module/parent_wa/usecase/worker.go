package usecase

import (
	"context"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/rapor/rapor-be/rapor/module/parent_wa/domain"
	"github.com/redis/go-redis/v9"
	"go.uber.org/fx"
)

func throttleDuration() time.Duration {
	if raw := strings.TrimSpace(os.Getenv("WA_THROTTLE_MS")); raw != "" {
		if ms, err := strconv.Atoi(raw); err == nil && ms >= 100 {
			return time.Duration(ms) * time.Millisecond
		}
	}
	return 1500 * time.Millisecond
}

// StartBackgroundWorkers menjalankan dua background worker pada service e-Rapor:
// 1. Redis Throttled WA Queue Worker (jeda anti-spam per pesan)
// 2. Dismissal Cron Scheduler berbasis jam WIB per hari (Senin-Sabtu) dengan pengaman idempoten Redis.
func StartBackgroundWorkers(
	lc fx.Lifecycle,
	uc domain.UseCase,
	redisClient redis.UniversalClient,
) {
	ctx, cancel := context.WithCancel(context.Background())

	lc.Append(fx.Hook{
		OnStart: func(_ context.Context) error {
			// Worker 1: Redis Throttled Queue Consumer
			if redisClient != nil {
				go func() {
					delay := throttleDuration()
					for {
						select {
						case <-ctx.Done():
							return
						default:
						}

						res, err := redisClient.BLPop(ctx, 5*time.Second, redisQueueKey).Result()
						if err != nil || len(res) < 2 {
							continue
						}

						logID := strings.TrimSpace(res[1])
						if logID != "" {
							_ = uc.ProcessLogID(ctx, logID)
							timer := time.NewTimer(delay)
							select {
							case <-ctx.Done():
								timer.Stop()
								return
							case <-timer.C:
							}
						}
					}
				}()
			}

			// Worker 2: Cron Scheduler Jam Pulang Sekolah (WIB UTC+7)
			go func() {
				wib := time.FixedZone("WIB", 7*3600)
				ticker := time.NewTicker(45 * time.Second)
				defer ticker.Stop()

				lastLocalDispatched := ""
				for {
					select {
					case <-ctx.Done():
						return
					case now := <-ticker.C:
						nowWIB := now.In(wib)
						wd := int(nowWIB.Weekday())
						if wd == 0 || wd > 6 {
							continue
						}

						sched, err := uc.GetScheduleByDay(ctx, wd)
						if err != nil || !domain.ShouldTriggerDismissalNow(nowWIB, sched) {
							continue
						}

						dateStr := nowWIB.Format("2006-01-02")
						if lastLocalDispatched == dateStr {
							continue
						}

						if redisClient != nil {
							idempKey := "wa:dismissal:dispatched:" + dateStr
							acquired, rErr := redisClient.SetNX(ctx, idempKey, nowWIB.Format(time.RFC3339), 24*time.Hour).Result()
							if rErr == nil && !acquired {
								lastLocalDispatched = dateStr
								continue
							}
						}

						lastLocalDispatched = dateStr
						_, _ = uc.DispatchDailyReports(ctx, domain.DispatchRequest{
							ReportDate: dateStr,
						})
					}
				}
			}()

			return nil
		},
		OnStop: func(_ context.Context) error {
			cancel()
			return nil
		},
	})
}
