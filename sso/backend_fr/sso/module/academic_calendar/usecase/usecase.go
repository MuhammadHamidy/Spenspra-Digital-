package usecase

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"regexp"
	"strings"
	"time"

	"github.com/sso/sso-be/sso/module/academic_calendar/domain"
)

var hhmmRegex = regexp.MustCompile(`^([01][0-9]|2[0-3]):[0-5][0-9]$`)

type useCase struct {
	repo domain.Repository
}

func NewUseCase(repo domain.Repository) domain.UseCase {
	return &useCase{repo: repo}
}

func newID() string {
	b := make([]byte, 8)
	if _, err := rand.Read(b); err != nil {
		return "cal-" + time.Now().UTC().Format("20060102150405")
	}
	return "cal-" + hex.EncodeToString(b)
}

func validateAndNormalizeRequest(req domain.SaveEventRequest) (*domain.CalendarEvent, error) {
	title := strings.TrimSpace(req.Title)
	if title == "" {
		return nil, errors.New("judul kegiatan wajib diisi")
	}

	startStr := strings.TrimSpace(req.StartDate)
	startParsed, err := time.Parse("2006-01-02", startStr)
	if err != nil {
		return nil, errors.New("tanggal mulai tidak valid (gunakan format YYYY-MM-DD)")
	}

	endStr := strings.TrimSpace(req.EndDate)
	if endStr == "" {
		endStr = startStr
	}
	endParsed, err := time.Parse("2006-01-02", endStr)
	if err != nil {
		return nil, errors.New("tanggal selesai tidak valid (gunakan format YYYY-MM-DD)")
	}
	if endParsed.Before(startParsed) {
		return nil, errors.New("tanggal selesai tidak boleh lebih awal dari tanggal mulai")
	}

	startTime := ""
	endTime := ""
	if !req.IsAllDay {
		st := strings.TrimSpace(req.StartTime)
		et := strings.TrimSpace(req.EndTime)
		if st == "" {
			st = "07:00"
		}
		if et == "" {
			et = "09:00"
		}
		if !hhmmRegex.MatchString(st) || !hhmmRegex.MatchString(et) {
			return nil, errors.New("format jam tidak valid (gunakan HH:MM 24-jam)")
		}
		startTime = st
		endTime = et
	}

	cat := domain.NormalizeCategory(req.Category)
	isNonEff := domain.DefaultIsNonEffective(cat)
	if req.IsNonEffective != nil {
		isNonEff = *req.IsNonEffective
	}

	return &domain.CalendarEvent{
		Title:          title,
		Description:    strings.TrimSpace(req.Description),
		Category:       cat,
		Audience:       domain.NormalizeAudience(req.Audience),
		StartDate:      startStr,
		EndDate:        endStr,
		StartTime:      startTime,
		EndTime:        endTime,
		IsAllDay:       req.IsAllDay,
		IsNonEffective: isNonEff,
		Location:       strings.TrimSpace(req.Location),
		AcademicYear:   strings.TrimSpace(req.AcademicYear),
		Semester:       strings.ToUpper(strings.TrimSpace(req.Semester)),
	}, nil
}

func (u *useCase) ListEvents(ctx context.Context, role string, filter domain.EventFilter) ([]domain.CalendarEvent, error) {
	filter.Audiences = domain.AllowedAudiencesForRole(role)
	return u.repo.List(ctx, filter)
}

func (u *useCase) CreateEvent(ctx context.Context, actorID, actorName string, req domain.SaveEventRequest) (*domain.CalendarEvent, error) {
	event, err := validateAndNormalizeRequest(req)
	if err != nil {
		return nil, err
	}
	now := time.Now().UTC()
	event.ID = newID()
	event.CreatedByID = strings.TrimSpace(actorID)
	event.CreatedByName = strings.TrimSpace(actorName)
	event.CreatedAt = now
	event.UpdatedAt = now

	if err := u.repo.Create(ctx, event); err != nil {
		return nil, err
	}
	return event, nil
}

func (u *useCase) UpdateEvent(ctx context.Context, id string, req domain.SaveEventRequest) (*domain.CalendarEvent, error) {
	existing, err := u.repo.GetByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if existing == nil {
		return nil, errors.New("kegiatan kalender tidak ditemukan")
	}

	parsed, err := validateAndNormalizeRequest(req)
	if err != nil {
		return nil, err
	}

	existing.Title = parsed.Title
	existing.Description = parsed.Description
	existing.Category = parsed.Category
	existing.Audience = parsed.Audience
	existing.StartDate = parsed.StartDate
	existing.EndDate = parsed.EndDate
	existing.StartTime = parsed.StartTime
	existing.EndTime = parsed.EndTime
	existing.IsAllDay = parsed.IsAllDay
	existing.IsNonEffective = parsed.IsNonEffective
	existing.Location = parsed.Location
	existing.AcademicYear = parsed.AcademicYear
	existing.Semester = parsed.Semester
	existing.UpdatedAt = time.Now().UTC()

	if err := u.repo.Update(ctx, existing); err != nil {
		return nil, err
	}
	return existing, nil
}

func (u *useCase) DeleteEvent(ctx context.Context, id string) error {
	return u.repo.Delete(ctx, id)
}
