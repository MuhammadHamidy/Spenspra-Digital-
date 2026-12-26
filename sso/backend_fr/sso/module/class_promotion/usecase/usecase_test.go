package usecase_test

import (
	"context"
	"testing"

	"github.com/sso/sso-be/sso/module/class_promotion/domain"
	"github.com/sso/sso-be/sso/module/class_promotion/usecase"
)

type dummyPromoRepo struct {
	executedBatch   *domain.PromotionBatch
	executedHistory []domain.StudentClassHistory
	executedItems   []domain.PromotionMappingItem
}

func (d *dummyPromoRepo) ListActiveStudents(ctx context.Context, sourceClass string) ([]domain.StudentCandidate, error) {
	return nil, nil
}
func (d *dummyPromoRepo) FindStudentsByIDsOrNISNs(ctx context.Context, ids []string, nisns []string) ([]domain.StudentCandidate, error) {
	return nil, nil
}
func (d *dummyPromoRepo) ExecutePromotionBatch(ctx context.Context, batch *domain.PromotionBatch, histories []domain.StudentClassHistory, items []domain.PromotionMappingItem) error {
	d.executedBatch = batch
	d.executedHistory = histories
	d.executedItems = items
	return nil
}
func (d *dummyPromoRepo) RollbackPromotionBatch(ctx context.Context, batchID, actorID string) (*domain.PromotionBatch, error) {
	return nil, nil
}
func (d *dummyPromoRepo) ListBatches(ctx context.Context) ([]domain.PromotionBatch, error) {
	return nil, nil
}
func (d *dummyPromoRepo) GetBatchDetail(ctx context.Context, batchID string) (*domain.PromotionBatchDetail, error) {
	return nil, nil
}
func (d *dummyPromoRepo) GetStudentHistory(ctx context.Context, studentID string) ([]domain.StudentClassHistory, error) {
	return nil, nil
}
func (d *dummyPromoRepo) HasIdentityWritePermission(ctx context.Context, userID string) (bool, error) {
	return false, nil
}

func TestComputeNextClassCode(t *testing.T) {
	cases := []struct {
		in         string
		wantClass  string
		wantAction string
	}{
		{in: "VII-A", wantClass: "VIII-A", wantAction: "PROMOTED"},
		{in: "VIII-C", wantClass: "IX-C", wantAction: "PROMOTED"},
		{in: "IX-F", wantClass: "", wantAction: "GRADUATED"},
		{in: "7A", wantClass: "8A", wantAction: "PROMOTED"},
		{in: "8-B", wantClass: "9-B", wantAction: "PROMOTED"},
		{in: "9D", wantClass: "", wantAction: "GRADUATED"},
		{in: "Kelas VII-A", wantClass: "VIII-A", wantAction: "PROMOTED"},
		{in: "Kelas 7A", wantClass: "8A", wantAction: "PROMOTED"},
		{in: "Rombel VIII-C", wantClass: "IX-C", wantAction: "PROMOTED"},
	}

	for _, tc := range cases {
		gotClass, gotAction := domain.ComputeNextClassCode(tc.in)
		if gotClass != tc.wantClass || gotAction != tc.wantAction {
			t.Fatalf("ComputeNextClassCode(%q) = (%q, %q), want (%q, %q)", tc.in, gotClass, gotAction, tc.wantClass, tc.wantAction)
		}
	}
}

func TestDryRunSummaryAndValidation(t *testing.T) {
	uc := usecase.NewUseCase(&dummyPromoRepo{})

	// Case 1: valid mixed batch
	res, err := uc.DryRun(context.Background(), domain.PromotionPlanRequest{
		FromAcademicYear: "2025/2026",
		ToAcademicYear:   "2026/2027",
		Items: []domain.PromotionMappingItem{
			{StudentSSOID: "s1", StudentNISN: "001", StudentName: "Siswa 1", FromClassName: "VII-A", ToClassName: "VIII-C", Action: "PROMOTED"},
			{StudentSSOID: "s2", StudentNISN: "002", StudentName: "Siswa 2", FromClassName: "VII-B", ToClassName: "VII-B", Action: "RETAINED"},
			{StudentSSOID: "s3", StudentNISN: "003", StudentName: "Siswa 3", FromClassName: "IX-A", ToClassName: "", Action: "GRADUATED"},
			{StudentSSOID: "s4", StudentNISN: "004", StudentName: "Siswa 4", FromClassName: "VIII-D", ToClassName: "", Action: "TRANSFERRED_OUT"},
		},
	})
	if err != nil {
		t.Fatalf("unexpected DryRun error: %v", err)
	}
	if !res.CanExecute || len(res.Errors) != 0 {
		t.Fatalf("expected CanExecute=true and no errors, got errors=%v", res.Errors)
	}
	if res.TotalPromoted != 1 || res.TotalRetained != 1 || res.TotalGraduated != 1 || res.TotalMutated != 1 {
		t.Fatalf("unexpected counts: %+v", res)
	}
	if res.TargetClassCounts["VIII-C"] != 1 || res.TargetClassCounts["VII-B"] != 1 {
		t.Fatalf("unexpected target class counts: %+v", res.TargetClassCounts)
	}

	// Case 2: promoted student missing target class -> CanExecute false
	bad, err := uc.DryRun(context.Background(), domain.PromotionPlanRequest{
		FromAcademicYear: "2025/2026",
		ToAcademicYear:   "2026/2027",
		Items: []domain.PromotionMappingItem{
			{StudentSSOID: "s1", StudentNISN: "001", StudentName: "Siswa 1", FromClassName: "VII-A", ToClassName: "", Action: "PROMOTED"},
		},
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if bad.CanExecute || len(bad.Errors) == 0 {
		t.Fatalf("expected CanExecute=false when target class is empty")
	}
}

func TestExecuteForwardsUpdatedClassAndTargetStatus(t *testing.T) {
	repo := &dummyPromoRepo{}
	uc := usecase.NewUseCase(repo)

	batch, err := uc.Execute(context.Background(), "admin-1", "Admin Spenspra", domain.PromotionPlanRequest{
		FromAcademicYear: "2026/2027",
		ToAcademicYear:   "2027/2028",
		Notes:            "Kenaikan kelas test",
		Items: []domain.PromotionMappingItem{
			{StudentSSOID: "s1", StudentNISN: "001", StudentName: "Siswa Naik", FromClassName: "VII-A", ToClassName: "VIII-A", Action: "PROMOTED"},
			{StudentSSOID: "s2", StudentNISN: "002", StudentName: "Siswa Lulus", FromClassName: "IX-A", ToClassName: "", Action: "GRADUATED"},
		},
	})
	if err != nil {
		t.Fatalf("unexpected Execute error: %v", err)
	}
	if batch == nil || batch.Status != "APPLIED" {
		t.Fatalf("expected APPLIED batch, got %+v", batch)
	}
	if len(repo.executedItems) != 2 {
		t.Fatalf("expected 2 executed items, got %d", len(repo.executedItems))
	}
	if repo.executedItems[0].ToClassName != "VIII-A" || repo.executedItems[0].TargetStatus != "ACTIVE" {
		t.Fatalf("unexpected promoted item sync payload: %+v", repo.executedItems[0])
	}
	if repo.executedItems[1].ToClassName != "" || repo.executedItems[1].TargetStatus != "GRADUATED" {
		t.Fatalf("unexpected graduated item sync payload: %+v", repo.executedItems[1])
	}
}
