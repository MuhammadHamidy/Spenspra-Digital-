package usecase

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/facerec/facerec-be/facerec/module/literary_works/domain"
)

type fakeRepo struct {
	items map[string]*domain.LiteraryWork
}

func newFakeRepo() *fakeRepo {
	return &fakeRepo{items: make(map[string]*domain.LiteraryWork)}
}

func (f *fakeRepo) Create(_ context.Context, w *domain.LiteraryWork) error {
	cp := *w
	f.items[w.ID] = &cp
	return nil
}

func (f *fakeRepo) Update(_ context.Context, w *domain.LiteraryWork) error {
	cp := *w
	f.items[w.ID] = &cp
	return nil
}

func (f *fakeRepo) Delete(_ context.Context, id string) error {
	delete(f.items, id)
	return nil
}

func (f *fakeRepo) FindByID(_ context.Context, id string) (*domain.LiteraryWork, error) {
	w, ok := f.items[id]
	if !ok {
		return nil, nil
	}
	cp := *w
	return &cp, nil
}

func (f *fakeRepo) List(_ context.Context, flt domain.Filter) ([]domain.LiteraryWork, error) {
	var out []domain.LiteraryWork
	for _, w := range f.items {
		if flt.Status != "" && flt.Status != "ALL" && w.CurationStatus != flt.Status {
			continue
		}
		if flt.Category != "" && flt.Category != "ALL" && w.Category != flt.Category {
			continue
		}
		if flt.AuthorID != "" && w.AuthorSsoID != flt.AuthorID {
			continue
		}
		if flt.Search != "" && !strings.Contains(strings.ToLower(w.Title), strings.ToLower(flt.Search)) {
			continue
		}
		out = append(out, *w)
	}
	return out, nil
}

func (f *fakeRepo) IncrementReadCount(_ context.Context, id string) error {
	if w, ok := f.items[id]; ok && w.CurationStatus == domain.StatusPublished {
		w.ReadCount++
	}
	return nil
}

func (f *fakeRepo) GetSummary(_ context.Context, _ int) (*domain.Summary, error) {
	sum := &domain.Summary{}
	for _, w := range f.items {
		switch w.CurationStatus {
		case domain.StatusPublished:
			sum.TotalPublished++
			sum.TotalReads += int64(w.ReadCount)
			sum.LatestWorks = append(sum.LatestWorks, *w)
		case domain.StatusPendingCuration:
			sum.TotalPending++
		case domain.StatusNeedRevision:
			sum.TotalRevision++
		case domain.StatusRejected:
			sum.TotalRejected++
		}
	}
	return sum, nil
}

func TestMandatoryCurationWorkflowAndRBAC(t *testing.T) {
	uc := NewUseCase(newFakeRepo())

	// 1. Student submission MUST start as PENDING_CURATION (not visible in published feed)
	work, err := uc.Create(context.Background(), domain.CreateInput{
		AuthorSsoID: "stu-01",
		AuthorName:  "Nadia",
		AuthorRole:  "SISWA",
		AuthorClass: "8A",
		Title:       "Senja di Pendopo Prambon",
		Category:    domain.CatCerpen,
		ContentText: "Isi cerpen siswa tentang semangat membaca di SMPN 1 Prambon.",
	})
	if err != nil {
		t.Fatalf("Create err: %v", err)
	}
	if work.CurationStatus != domain.StatusPendingCuration {
		t.Fatalf("expected default status PENDING_CURATION, got %s", work.CurationStatus)
	}

	pubBefore, _ := uc.ListPublished(context.Background(), "", "")
	if len(pubBefore) != 0 {
		t.Fatalf("pending work must not appear in published feed, got %d", len(pubBefore))
	}

	// 2. Student cannot curate their own work; Kepala Sekolah (read-only) also cannot curate
	for _, role := range []string{"SISWA", "KEPALA_SEKOLAH"} {
		_, err = uc.Curate(context.Background(), domain.CurateInput{
			ID:           work.ID,
			CuratorSsoID: "actor-x",
			CuratorRole:  role,
			Status:       domain.StatusPublished,
		})
		if !errors.Is(err, ErrForbidden) {
			t.Fatalf("expected ErrForbidden for role %s, got %v", role, err)
		}
	}

	// 3. Curator requests revision without note -> validation error
	_, err = uc.Curate(context.Background(), domain.CurateInput{
		ID:           work.ID,
		CuratorSsoID: "guru-01",
		CuratorName:  "Bu Rina",
		CuratorRole:  "GURU",
		Status:       domain.StatusNeedRevision,
	})
	if !errors.Is(err, ErrInvalid) {
		t.Fatalf("expected ErrInvalid when note missing on revision, got %v", err)
	}

	// 4. Curator requests revision with note -> student updates & resubmits -> curator publishes
	rev, err := uc.Curate(context.Background(), domain.CurateInput{
		ID:           work.ID,
		CuratorSsoID: "guru-01",
		CuratorName:  "Bu Rina",
		CuratorRole:  "GURU",
		Status:       domain.StatusNeedRevision,
		CuratorNote:  "Rapikan paragraf penutup.",
	})
	if err != nil || rev.CurationStatus != domain.StatusNeedRevision {
		t.Fatalf("expected NEED_REVISION, got status=%v err=%v", rev, err)
	}

	resub, err := uc.Update(context.Background(), domain.UpdateInput{
		ID:          work.ID,
		ActorSsoID:  "stu-01",
		ActorRole:   "SISWA",
		Title:       "Senja di Pendopo Prambon (Revisi)",
		ContentText: "Versi perbaikan cerpen siswa yang lebih rapi.",
		Submit:      true,
	})
	if err != nil || resub.CurationStatus != domain.StatusPendingCuration {
		t.Fatalf("expected PENDING_CURATION after resubmit, got %v err=%v", resub, err)
	}

	pub, err := uc.Curate(context.Background(), domain.CurateInput{
		ID:           work.ID,
		CuratorSsoID: "pustakawan-01",
		CuratorName:  "Pak Andi",
		CuratorRole:  "PUSTAKAWAN",
		Status:       domain.StatusPublished,
		CuratorNote:  "Lolos kurasi literasi!",
	})
	if err != nil || pub.CurationStatus != domain.StatusPublished {
		t.Fatalf("expected PUBLISHED, got %v err=%v", pub, err)
	}

	pubAfter, _ := uc.ListPublished(context.Background(), "", "")
	if len(pubAfter) != 1 || pubAfter[0].Title != "Senja di Pendopo Prambon (Revisi)" {
		t.Fatalf("expected 1 published work, got %+v", pubAfter)
	}

	readRes, err := uc.RecordRead(context.Background(), work.ID)
	if err != nil || readRes.ReadCount != 1 {
		t.Fatalf("expected read_count 1, got %v err=%v", readRes, err)
	}
}

func TestPuisiPantunAndPosterCategories(t *testing.T) {
	uc := NewUseCase(newFakeRepo())

	cases := []struct {
		name     string
		category string
		wantCat  string
		text     string
		fileURL  string
	}{
		{name: "puisi", category: "puisi", wantCat: domain.CatPuisi, text: "Bait pertama puisi tentang pagi di sekolah."},
		{name: "pantun", category: "PANTUN", wantCat: domain.CatPantun, text: "Jalan-jalan ke Kota Prambon, jangan lupa membawa buku."},
		{name: "poster-only", category: "POSTER", wantCat: domain.CatPoster, fileURL: "data:image/jpeg;base64,/9j/4AAQ"},
	}

	for i, tc := range cases {
		created, err := uc.Create(context.Background(), domain.CreateInput{
			AuthorSsoID: "stu-02",
			AuthorName:  "Bima",
			AuthorRole:  "SISWA",
			AuthorClass: "7B",
			Title:       "Karya " + tc.name,
			Category:    tc.category,
			Synopsis:    "Deskripsi singkat karya " + tc.name,
			ContentText: tc.text,
			FileURL:     tc.fileURL,
		})
		if err != nil {
			t.Fatalf("%s create err: %v", tc.name, err)
		}
		if created.Category != tc.wantCat {
			t.Fatalf("%s expected category %s, got %s", tc.name, tc.wantCat, created.Category)
		}

		pub, err := uc.Curate(context.Background(), domain.CurateInput{
			ID:           created.ID,
			CuratorSsoID: "pustakawan-01",
			CuratorName:  "Bu Sari",
			CuratorRole:  "PUSTAKAWAN",
			Status:       domain.StatusPublished,
		})
		if err != nil || pub.CurationStatus != domain.StatusPublished {
			t.Fatalf("%s publish failed: status=%v err=%v", tc.name, pub, err)
		}

		filtered, err := uc.ListPublished(context.Background(), tc.wantCat, "")
		if err != nil || len(filtered) != 1 {
			t.Fatalf("%s expected 1 published item for %s, got %d (idx=%d err=%v)", tc.name, tc.wantCat, len(filtered), i, err)
		}
	}
}
