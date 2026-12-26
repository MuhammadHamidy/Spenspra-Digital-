package usecase

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/facerec/facerec-be/facerec/module/literary_works/domain"
)

var (
	ErrForbidden = errors.New("akses ditolak")
	ErrNotFound  = errors.New("karya tulis tidak ditemukan")
	ErrInvalid   = errors.New("input tidak valid")
)

type literaryWorkUseCase struct {
	repo domain.Repository
}

func NewUseCase(repo domain.Repository) domain.UseCase {
	return &literaryWorkUseCase{repo: repo}
}

func newID() string {
	b := make([]byte, 12)
	if _, err := rand.Read(b); err != nil {
		return fmt.Sprintf("lit-%d", time.Now().UnixNano())
	}
	return "lit-" + hex.EncodeToString(b)
}

func (u *literaryWorkUseCase) Create(ctx context.Context, in domain.CreateInput) (*domain.LiteraryWork, error) {
	if strings.TrimSpace(in.AuthorSsoID) == "" {
		return nil, fmt.Errorf("%w: identitas penulis wajib ada", ErrInvalid)
	}
	title := strings.TrimSpace(in.Title)
	if title == "" {
		return nil, fmt.Errorf("%w: judul karya tulis wajib diisi", ErrInvalid)
	}
	if strings.TrimSpace(in.ContentText) == "" && strings.TrimSpace(in.FileURL) == "" {
		return nil, fmt.Errorf("%w: isi teks karya atau tautan dokumen wajib diisi", ErrInvalid)
	}

	status := domain.StatusPendingCuration
	if in.SaveAsDraft {
		status = domain.StatusDraft
	} else if in.PublishNow && domain.CanCurateRole(in.ActorRole) {
		status = domain.StatusPublished
	}

	authorRole := strings.ToUpper(strings.TrimSpace(in.AuthorRole))
	if authorRole == "" {
		authorRole = "SISWA"
	}

	now := time.Now()
	w := &domain.LiteraryWork{
		ID:             newID(),
		AuthorSsoID:    strings.TrimSpace(in.AuthorSsoID),
		AuthorName:     strings.TrimSpace(in.AuthorName),
		AuthorRole:     authorRole,
		AuthorClass:    strings.TrimSpace(in.AuthorClass),
		Title:          title,
		Category:       domain.NormalizeCategory(in.Category),
		Synopsis:       strings.TrimSpace(in.Synopsis),
		FileURL:        strings.TrimSpace(in.FileURL),
		ContentText:    strings.TrimSpace(in.ContentText),
		CurationStatus: status,
		CreatedAt:      now,
		UpdatedAt:      now,
	}
	if status == domain.StatusPublished {
		w.CuratorSsoID = strings.TrimSpace(in.AuthorSsoID)
		w.CuratorName = strings.TrimSpace(in.ActorName)
		w.CuratedAt = &now
	}
	if err := u.repo.Create(ctx, w); err != nil {
		return nil, err
	}
	return w, nil
}

func (u *literaryWorkUseCase) Update(ctx context.Context, in domain.UpdateInput) (*domain.LiteraryWork, error) {
	item, err := u.repo.FindByID(ctx, strings.TrimSpace(in.ID))
	if err != nil {
		return nil, err
	}
	if item == nil {
		return nil, ErrNotFound
	}
	isCurator := domain.CanCurateRole(in.ActorRole)
	if item.AuthorSsoID != strings.TrimSpace(in.ActorSsoID) && !isCurator {
		return nil, ErrForbidden
	}
	if !isCurator && item.CurationStatus != domain.StatusDraft && item.CurationStatus != domain.StatusNeedRevision {
		return nil, fmt.Errorf("%w: karya dengan status %s tidak dapat diedit langsung oleh penulis", ErrInvalid, item.CurationStatus)
	}

	if t := strings.TrimSpace(in.Title); t != "" {
		item.Title = t
	}
	if strings.TrimSpace(in.Category) != "" {
		item.Category = domain.NormalizeCategory(in.Category)
	}
	item.Synopsis = strings.TrimSpace(in.Synopsis)
	item.FileURL = strings.TrimSpace(in.FileURL)
	item.ContentText = strings.TrimSpace(in.ContentText)

	if in.Submit {
		item.CurationStatus = domain.StatusPendingCuration
	}
	item.UpdatedAt = time.Now()

	if err := u.repo.Update(ctx, item); err != nil {
		return nil, err
	}
	return item, nil
}

func (u *literaryWorkUseCase) Delete(ctx context.Context, id, actorSsoID, actorRole string) error {
	item, err := u.repo.FindByID(ctx, strings.TrimSpace(id))
	if err != nil {
		return err
	}
	if item == nil {
		return ErrNotFound
	}
	if item.AuthorSsoID != strings.TrimSpace(actorSsoID) && !domain.CanCurateRole(actorRole) {
		return ErrForbidden
	}
	return u.repo.Delete(ctx, item.ID)
}

func (u *literaryWorkUseCase) Curate(ctx context.Context, in domain.CurateInput) (*domain.LiteraryWork, error) {
	if !domain.CanCurateRole(in.CuratorRole) {
		return nil, ErrForbidden
	}
	item, err := u.repo.FindByID(ctx, strings.TrimSpace(in.ID))
	if err != nil {
		return nil, err
	}
	if item == nil {
		return nil, ErrNotFound
	}

	targetStatus := strings.ToUpper(strings.TrimSpace(in.Status))
	note := strings.TrimSpace(in.CuratorNote)
	switch targetStatus {
	case domain.StatusPublished:
	case domain.StatusNeedRevision, domain.StatusRejected:
		if note == "" {
			return nil, fmt.Errorf("%w: catatan kurator wajib diisi jika meminta revisi atau menolak karya", ErrInvalid)
		}
	default:
		return nil, fmt.Errorf("%w: status kurasi harus PUBLISHED, NEED_REVISION, atau REJECTED", ErrInvalid)
	}

	now := time.Now()
	item.CurationStatus = targetStatus
	item.CuratorSsoID = strings.TrimSpace(in.CuratorSsoID)
	item.CuratorName = strings.TrimSpace(in.CuratorName)
	item.CuratorNote = note
	item.CuratedAt = &now
	item.UpdatedAt = now

	if err := u.repo.Update(ctx, item); err != nil {
		return nil, err
	}
	return item, nil
}

func (u *literaryWorkUseCase) ListPublished(ctx context.Context, category, search string) ([]domain.LiteraryWork, error) {
	return u.repo.List(ctx, domain.Filter{
		Status:   domain.StatusPublished,
		Category: category,
		Search:   search,
	})
}

func (u *literaryWorkUseCase) ListMine(ctx context.Context, authorSsoID string) ([]domain.LiteraryWork, error) {
	return u.repo.List(ctx, domain.Filter{
		AuthorID: strings.TrimSpace(authorSsoID),
	})
}

func (u *literaryWorkUseCase) ListForCuration(ctx context.Context, status, category, search string) ([]domain.LiteraryWork, error) {
	return u.repo.List(ctx, domain.Filter{
		Status:   status,
		Category: category,
		Search:   search,
	})
}

func (u *literaryWorkUseCase) RecordRead(ctx context.Context, id string) (*domain.LiteraryWork, error) {
	item, err := u.repo.FindByID(ctx, strings.TrimSpace(id))
	if err != nil {
		return nil, err
	}
	if item == nil || item.CurationStatus != domain.StatusPublished {
		return nil, ErrNotFound
	}
	if err := u.repo.IncrementReadCount(ctx, item.ID); err != nil {
		return nil, err
	}
	item.ReadCount++
	return item, nil
}

func (u *literaryWorkUseCase) GetSummary(ctx context.Context) (*domain.Summary, error) {
	return u.repo.GetSummary(ctx, 8)
}
