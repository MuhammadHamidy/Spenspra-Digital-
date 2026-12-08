package usecase

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"sort"
	"strings"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/parentwa/domain"
	"github.com/redis/go-redis/v9"
)

const redisQueueKey = "presensi:wa:queue"

var timeFormatPattern = regexp.MustCompile(`^(?:[01]\d|2[0-3]):[0-5]\d$`)

type useCase struct {
	repo        domain.Repository
	gateway     domain.WhatsAppGateway
	redisClient redis.UniversalClient
}

func NewUseCase(
	repo domain.Repository,
	gateway domain.WhatsAppGateway,
	redisClient redis.UniversalClient,
) domain.UseCase {
	return &useCase{
		repo:        repo,
		gateway:     gateway,
		redisClient: redisClient,
	}
}

func newID(prefix string) string {
	b := make([]byte, 12)
	if _, err := rand.Read(b); err != nil {
		return fmt.Sprintf("%s-%d", prefix, time.Now().UnixNano())
	}
	return prefix + "-" + hex.EncodeToString(b)
}

func todayWIBDateStr(raw string) string {
	raw = strings.TrimSpace(raw)
	if raw != "" {
		return raw
	}
	wib := time.FixedZone("WIB", 7*3600)
	return time.Now().In(wib).Format("2006-01-02")
}

func (u *useCase) ListSchedules(ctx context.Context) ([]domain.ParentWASchedule, error) {
	return u.repo.ListSchedules(ctx)
}

func (u *useCase) GetScheduleByDay(ctx context.Context, dayOfWeek int) (*domain.ParentWASchedule, error) {
	return u.repo.GetScheduleByDay(ctx, dayOfWeek)
}

func (u *useCase) SaveSchedules(ctx context.Context, items []domain.SaveScheduleItem, actorID string) ([]domain.ParentWASchedule, error) {
	if len(items) == 0 {
		return nil, errors.New("daftar jadwal jam pulang tidak boleh kosong")
	}

	now := time.Now()
	models := make([]domain.ParentWASchedule, 0, len(items))
	for _, it := range items {
		if it.DayOfWeek < 1 || it.DayOfWeek > 6 {
			return nil, fmt.Errorf("hari ke-%d tidak valid (gunakan 1=Senin s.d. 6=Sabtu)", it.DayOfWeek)
		}
		tStr := strings.TrimSpace(it.DismissalTime)
		if !timeFormatPattern.MatchString(tStr) {
			return nil, fmt.Errorf("format jam pulang '%s' harus HH:MM (contoh 14:30)", tStr)
		}
		models = append(models, domain.ParentWASchedule{
			DayOfWeek:     it.DayOfWeek,
			DismissalTime: tStr,
			IsEnabled:     it.IsEnabled,
			UpdatedBy:     strings.TrimSpace(actorID),
			UpdatedAt:     now,
		})
	}

	if err := u.repo.SaveSchedules(ctx, models); err != nil {
		return nil, err
	}
	return u.repo.ListSchedules(ctx)
}

func (u *useCase) PreviewDailyReports(ctx context.Context, reportDate, className string) ([]domain.StudentDailyReportPreview, error) {
	dateStr := todayWIBDateStr(reportDate)
	rows, err := u.repo.GetDailyStudentAttendances(ctx, dateStr, className)
	if err != nil {
		return nil, err
	}

	type bucket struct {
		StudentSsoID string
		StudentNISN  string
		StudentName  string
		ClassName    string
		ReportDate   string
		ParentName   string
		ParentPhone  string
		Entries      []domain.PeriodAttendanceEntry
	}

	grouped := make(map[string]*bucket)
	for _, r := range rows {
		sid := strings.TrimSpace(r.StudentSsoID)
		if sid == "" {
			continue
		}
		b, exists := grouped[sid]
		if !exists {
			b = &bucket{
				StudentSsoID: sid,
				StudentNISN:  r.StudentNISN,
				StudentName:  r.StudentName,
				ClassName:    r.ClassName,
				ReportDate:   dateStr,
				ParentName:   r.ParentName,
				ParentPhone:  r.ParentPhone,
			}
			grouped[sid] = b
		}
		b.Entries = append(b.Entries, domain.PeriodAttendanceEntry{
			PeriodNumber: r.PeriodNumber,
			StartTime:    r.StartTime,
			EndTime:      r.EndTime,
			SubjectCode:  r.SubjectCode,
			SubjectName:  r.SubjectName,
			Status:       r.Status,
			ReasonNote:   r.ReasonNote,
			TeacherName:  r.TeacherName,
		})
	}

	previews := make([]domain.StudentDailyReportPreview, 0, len(grouped))
	for _, b := range grouped {
		msg, hasAlert := domain.FormatDailyParentWAMessage(
			dateStr, b.StudentName, b.ClassName, b.ParentName, b.Entries,
		)
		previews = append(previews, domain.StudentDailyReportPreview{
			StudentSsoID:    b.StudentSsoID,
			StudentNISN:     b.StudentNISN,
			StudentName:     b.StudentName,
			ClassName:       b.ClassName,
			ReportDate:      dateStr,
			ParentName:      b.ParentName,
			ParentPhone:     b.ParentPhone,
			NormalizedPhone: domain.NormalizeIndonesianPhone(b.ParentPhone),
			HasAbsenceAlert: hasAlert,
			Entries:         b.Entries,
			MessageText:     msg,
		})
	}

	sort.Slice(previews, func(i, j int) bool {
		if previews[i].ClassName != previews[j].ClassName {
			return previews[i].ClassName < previews[j].ClassName
		}
		return strings.ToLower(previews[i].StudentName) < strings.ToLower(previews[j].StudentName)
	})

	return previews, nil
}

func (u *useCase) DispatchDailyReports(ctx context.Context, req domain.DispatchRequest) (*domain.DispatchResult, error) {
	dateStr := todayWIBDateStr(req.ReportDate)
	previews, err := u.PreviewDailyReports(ctx, dateStr, req.ClassName)
	if err != nil {
		return nil, err
	}

	result := &domain.DispatchResult{ReportDate: dateStr}
	now := time.Now()
	var fallbackIDs []string

	for _, p := range previews {
		if req.OnlyAlert && !p.HasAbsenceAlert {
			continue
		}
		result.TotalCount++

		status := domain.StatusQueued
		errMsg := ""
		if p.NormalizedPhone == "" {
			status = domain.StatusNoPhone
			errMsg = "Nomor WhatsApp orang tua belum terdaftar atau tidak valid"
			result.NoPhone++
		} else {
			result.QueuedCount++
		}

		payloadBytes, _ := json.Marshal(map[string]interface{}{
			"entries": p.Entries,
		})
		payloadStr := "{}"
		if len(payloadBytes) > 0 {
			payloadStr = string(payloadBytes)
		}

		logEntry := &domain.ParentWALog{
			ID:              newID("walog"),
			StudentSsoID:    p.StudentSsoID,
			StudentNISN:     p.StudentNISN,
			StudentName:     p.StudentName,
			ClassName:       p.ClassName,
			ReportDate:      dateStr,
			ParentName:      p.ParentName,
			ParentPhone:     p.NormalizedPhone,
			SummaryPayload:  payloadStr,
			MessageText:     p.MessageText,
			HasAbsenceAlert: p.HasAbsenceAlert,
			Status:          status,
			ErrorMessage:    errMsg,
			Provider:        "FONNTE",
			CreatedAt:       now,
			UpdatedAt:       now,
		}

		if err := u.repo.UpsertWALog(ctx, logEntry); err != nil {
			return nil, err
		}

		if status == domain.StatusQueued {
			if u.redisClient != nil {
				if pushErr := u.redisClient.RPush(ctx, redisQueueKey, logEntry.ID).Err(); pushErr != nil {
					fallbackIDs = append(fallbackIDs, logEntry.ID)
				}
			} else {
				fallbackIDs = append(fallbackIDs, logEntry.ID)
			}
		}
	}

	// Fallback aman bila Redis sedang tidak tersedia
	if len(fallbackIDs) > 0 {
		for _, id := range fallbackIDs {
			if procErr := u.ProcessLogID(ctx, id); procErr != nil {
				result.FailedCount++
			} else {
				result.SentCount++
			}
		}
	}

	return result, nil
}

func (u *useCase) ProcessLogID(ctx context.Context, logID string) error {
	logEntry, err := u.repo.GetWALogByID(ctx, logID)
	if err != nil || logEntry == nil {
		return errors.New("log pengiriman WA tidak ditemukan")
	}

	phone := domain.NormalizeIndonesianPhone(logEntry.ParentPhone)
	if phone == "" {
		_ = u.repo.UpdateWALogStatus(ctx, logEntry.ID, domain.StatusNoPhone, "Nomor WhatsApp orang tua kosong/tidak valid", logEntry.Provider, nil, false)
		return errors.New("nomor WhatsApp kosong")
	}

	provider, sendErr := u.gateway.Send(ctx, phone, logEntry.MessageText)
	if sendErr != nil {
		_ = u.repo.UpdateWALogStatus(ctx, logEntry.ID, domain.StatusFailed, sendErr.Error(), provider, nil, false)
		return sendErr
	}

	sentAt := time.Now()
	return u.repo.UpdateWALogStatus(ctx, logEntry.ID, domain.StatusSent, "", provider, &sentAt, false)
}

func (u *useCase) RetryLog(ctx context.Context, logID string) (*domain.ParentWALog, error) {
	logEntry, err := u.repo.GetWALogByID(ctx, logID)
	if err != nil {
		return nil, err
	}
	if logEntry == nil {
		return nil, errors.New("log pengiriman WA tidak ditemukan")
	}
	if domain.NormalizeIndonesianPhone(logEntry.ParentPhone) == "" {
		return nil, errors.New("nomor WhatsApp orang tua masih kosong; perbarui terlebih dahulu di Master Siswa SSO")
	}

	if err := u.repo.UpdateWALogStatus(ctx, logEntry.ID, domain.StatusQueued, "", logEntry.Provider, nil, true); err != nil {
		return nil, err
	}

	if u.redisClient != nil {
		if pushErr := u.redisClient.RPush(ctx, redisQueueKey, logEntry.ID).Err(); pushErr != nil {
			_ = u.ProcessLogID(ctx, logEntry.ID)
		}
	} else {
		_ = u.ProcessLogID(ctx, logEntry.ID)
	}

	return u.repo.GetWALogByID(ctx, logEntry.ID)
}

func (u *useCase) ListLogs(ctx context.Context, f domain.LogFilter) (*domain.LogsResponse, error) {
	logs, err := u.repo.ListWALogs(ctx, f)
	if err != nil {
		return nil, err
	}

	summary := domain.LogSummary{Total: len(logs)}
	for _, l := range logs {
		switch strings.ToUpper(strings.TrimSpace(l.Status)) {
		case domain.StatusSent:
			summary.Sent++
		case domain.StatusQueued:
			summary.Queued++
		case domain.StatusFailed:
			summary.Failed++
		case domain.StatusNoPhone:
			summary.NoPhone++
		}
	}

	return &domain.LogsResponse{
		Logs:    logs,
		Summary: summary,
	}, nil
}
