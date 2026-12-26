package usecase

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/facerec/facerec-be/facerec/module/banners/domain"
)

var (
	ErrNotFound = errors.New("banner tidak ditemukan")
	ErrInvalid  = errors.New("input tidak valid")
)

type bannerUseCase struct {
	repo domain.Repository
}

func NewUseCase(repo domain.Repository) domain.UseCase {
	return &bannerUseCase{repo: repo}
}

func newID() string {
	b := make([]byte, 12)
	if _, err := rand.Read(b); err != nil {
		return fmt.Sprintf("bnr-%d", time.Now().UnixNano())
	}
	return "bnr-" + hex.EncodeToString(b)
}

func (u *bannerUseCase) Create(ctx context.Context, in domain.SaveInput) (*domain.LibraryBanner, error) {
	title := strings.TrimSpace(in.Title)
	if title == "" {
		return nil, fmt.Errorf("%w: judul berita atau slide wajib diisi", ErrInvalid)
	}

	isHighlighted := true
	if in.IsHighlighted != nil {
		isHighlighted = *in.IsHighlighted
	}
	isActive := true
	if in.IsActive != nil {
		isActive = *in.IsActive
	}
	sortOrder := 0
	if in.SortOrder != nil {
		sortOrder = *in.SortOrder
	}

	now := time.Now()
	b := &domain.LibraryBanner{
		ID:            newID(),
		Title:         title,
		Subtitle:      strings.TrimSpace(in.Subtitle),
		Content:       strings.TrimSpace(in.Content),
		Category:      domain.NormalizeCategory(in.Category),
		EventDate:     strings.TrimSpace(in.EventDate),
		ImageURL:      strings.TrimSpace(in.ImageURL),
		IsHighlighted: isHighlighted,
		IsActive:      isActive,
		SortOrder:     sortOrder,
		AuthorSsoID:   strings.TrimSpace(in.ActorID),
		AuthorName:    strings.TrimSpace(in.ActorName),
		CreatedAt:     now,
		UpdatedAt:     now,
	}
	if err := u.repo.Create(ctx, b); err != nil {
		return nil, err
	}
	return b, nil
}

func (u *bannerUseCase) Update(ctx context.Context, in domain.SaveInput) (*domain.LibraryBanner, error) {
	item, err := u.repo.FindByID(ctx, strings.TrimSpace(in.ID))
	if err != nil {
		return nil, err
	}
	if item == nil {
		return nil, ErrNotFound
	}

	title := strings.TrimSpace(in.Title)
	if title == "" {
		return nil, fmt.Errorf("%w: judul berita atau slide wajib diisi", ErrInvalid)
	}

	item.Title = title
	item.Subtitle = strings.TrimSpace(in.Subtitle)
	item.Content = strings.TrimSpace(in.Content)
	item.Category = domain.NormalizeCategory(in.Category)
	item.EventDate = strings.TrimSpace(in.EventDate)
	item.ImageURL = strings.TrimSpace(in.ImageURL)
	if in.IsHighlighted != nil {
		item.IsHighlighted = *in.IsHighlighted
	}
	if in.IsActive != nil {
		item.IsActive = *in.IsActive
	}
	if in.SortOrder != nil {
		item.SortOrder = *in.SortOrder
	}
	item.UpdatedAt = time.Now()

	if err := u.repo.Update(ctx, item); err != nil {
		return nil, err
	}
	return item, nil
}

func (u *bannerUseCase) Delete(ctx context.Context, id string) error {
	item, err := u.repo.FindByID(ctx, strings.TrimSpace(id))
	if err != nil {
		return err
	}
	if item == nil {
		return ErrNotFound
	}
	return u.repo.Delete(ctx, item.ID)
}

func (u *bannerUseCase) ListPublic(ctx context.Context, highlightedOnly bool, category string) ([]domain.LibraryBanner, error) {
	return u.repo.List(ctx, domain.Filter{
		Category:        strings.TrimSpace(category),
		HighlightedOnly: highlightedOnly,
		ActiveOnly:      true,
	})
}

func (u *bannerUseCase) ListAll(ctx context.Context) ([]domain.LibraryBanner, error) {
	return u.repo.List(ctx, domain.Filter{})
}
