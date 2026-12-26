package usecase

import (
	"context"
	"testing"
	"time"

	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
	"gorm.io/gorm"
)

type stubMonitoringRepo struct {
	stubQuotaRepo
	assignments []domain.DocumentAssignment
	deletedIDs  []string
}

func (r *stubMonitoringRepo) ListAssignments(_ context.Context, _, _ string, _ bool) ([]domain.DocumentAssignment, error) {
	out := make([]domain.DocumentAssignment, len(r.assignments))
	copy(out, r.assignments)
	return out, nil
}

func (r *stubMonitoringRepo) GetAssignmentByID(_ context.Context, id string) (*domain.DocumentAssignment, error) {
	for i := range r.assignments {
		if r.assignments[i].ID == id {
			cp := r.assignments[i]
			return &cp, nil
		}
	}
	return nil, gorm.ErrRecordNotFound
}

func (r *stubMonitoringRepo) DeleteAssignment(_ context.Context, id string) error {
	r.deletedIDs = append(r.deletedIDs, id)
	filtered := make([]domain.DocumentAssignment, 0, len(r.assignments))
	found := false
	for _, a := range r.assignments {
		if a.ID == id {
			found = true
			continue
		}
		filtered = append(filtered, a)
	}
	if !found {
		return gorm.ErrRecordNotFound
	}
	r.assignments = filtered
	return nil
}

func TestDeleteAssignmentAndChecklistFallback(t *testing.T) {
	repo := &stubMonitoringRepo{
		assignments: []domain.DocumentAssignment{
			{ID: "a-1", Title: "Penugasan 1", AcademicYear: "2026/2027", Semester: "GANJIL", RequiredDocTypes: domain.StringSlice{"MODUL_AJAR"}, DueDate: time.Now().Add(24 * time.Hour), IsActive: true},
			{ID: "a-2", Title: "Penugasan 2", AcademicYear: "2026/2027", Semester: "GANJIL", RequiredDocTypes: domain.StringSlice{"RPP"}, DueDate: time.Now().Add(48 * time.Hour), IsActive: true},
		},
	}
	uc := &useCase{repo: repo}

	if err := uc.DeleteAssignment(context.Background(), "a-1"); err != nil {
		t.Fatalf("DeleteAssignment failed: %v", err)
	}
	if len(repo.deletedIDs) != 1 || repo.deletedIDs[0] != "a-1" {
		t.Fatalf("expected deletedIDs=[a-1], got %v", repo.deletedIDs)
	}

	// Saat assignment_id lama yang sudah dihapus dikirim, harus fallback ke a-2.
	res, err := uc.GetMonitoringChecklist(context.Background(), domain.ChecklistFilter{
		AssignmentID: "a-1",
		AcademicYear: "2026/2027",
		Semester:     "GANJIL",
	})
	if err != nil {
		t.Fatalf("GetMonitoringChecklist fallback failed: %v", err)
	}
	if res.Assignment == nil || res.Assignment.ID != "a-2" {
		t.Fatalf("expected fallback assignment a-2, got %+v", res.Assignment)
	}

	// Setelah semua penugasan dihapus, res.Assignment harus nil.
	if err := uc.DeleteAssignment(context.Background(), "a-2"); err != nil {
		t.Fatalf("DeleteAssignment a-2 failed: %v", err)
	}
	resEmpty, err := uc.GetMonitoringChecklist(context.Background(), domain.ChecklistFilter{
		AssignmentID: "a-2",
		AcademicYear: "2026/2027",
		Semester:     "GANJIL",
	})
	if err != nil {
		t.Fatalf("GetMonitoringChecklist empty failed: %v", err)
	}
	if resEmpty.Assignment != nil {
		t.Fatalf("expected nil assignment after deleting all, got %+v", resEmpty.Assignment)
	}
}
