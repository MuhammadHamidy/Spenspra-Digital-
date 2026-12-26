package usecase

import (
	"context"
	"strings"
	"time"

	"github.com/facerec/facerec-be/facerec/module/monitoring/domain"
)

type monitoringUseCase struct {
	repo domain.Repository
}

func NewUseCase(repo domain.Repository) domain.UseCase {
	return &monitoringUseCase{repo: repo}
}

func resolveMonitoringPeriod(raw string, now time.Time) (code, label string, since time.Time) {
	today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, now.Location())
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "week", "minggu":
		return "week", "Minggu ini", today.AddDate(0, 0, -6)
	case "semester":
		m := time.January
		if now.Month() >= time.July {
			m = time.July
		}
		return "semester", "Semester ini", time.Date(now.Year(), m, 1, 0, 0, 0, 0, now.Location())
	default:
		return "month", "Bulan ini", time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, now.Location())
	}
}

func (u *monitoringUseCase) GetSummary(ctx context.Context) (*domain.LibrarySummary, error) {
	active, overdue, returned, unpaidFines, _ := u.repo.GetLoanStats(ctx)
	today, members, guests, total, _ := u.repo.GetAttendanceStats(ctx)
	books, memberCount, _ := u.repo.GetCollectionStats(ctx)
	topBooks, _ := u.repo.GetTopBorrowedBooks(ctx, 5)
	trend, _ := u.repo.GetMonthlyTrend(ctx, 6)

	return &domain.LibrarySummary{
		TotalActiveLoans:  active,
		TotalOverdueLoans: overdue,
		TotalReturnedAll:  returned,
		TotalUnpaidFines:  unpaidFines,

		TodayVisitors:  today,
		MemberVisitors: members,
		GuestVisitors:  guests,
		TotalAllVisits: total,

		TotalBooks:   books,
		TotalMembers: memberCount,

		TopBorrowedBooks:  topBooks,
		MonthlyVisitTrend: trend,
	}, nil
}

func (u *monitoringUseCase) GetSummaryByPeriod(ctx context.Context, period string) (*domain.LibrarySummary, error) {
	sum, err := u.GetSummary(ctx)
	if err != nil {
		return nil, err
	}
	code, label, since := resolveMonitoringPeriod(period, time.Now())
	sum.Period = code
	sum.PeriodLabel = label
	sum.PeriodVisits = sum.TotalAllVisits
	if pr, ok := u.repo.(domain.PeriodRepository); ok {
		if cnt, pErr := pr.GetPeriodVisitCount(ctx, since); pErr == nil {
			sum.PeriodVisits = cnt
		}
	}
	return sum, nil
}
