package usecase

import (
	"context"
	"testing"

	"github.com/sso/sso-be/sso/module/admin_access/domain"
)

type stubAdminAccessRepo struct {
	positions []*domain.SchoolPosition
}

func (s *stubAdminAccessRepo) ListNotificationsByUserID(context.Context, string, int) ([]*domain.Notification, error) {
	return nil, nil
}
func (s *stubAdminAccessRepo) CountUnreadNotifications(context.Context, string) (int64, error) {
	return 0, nil
}
func (s *stubAdminAccessRepo) MarkNotificationRead(context.Context, string, string) error {
	return nil
}
func (s *stubAdminAccessRepo) MarkAllNotificationsRead(context.Context, string) error {
	return nil
}
func (s *stubAdminAccessRepo) CreateNotification(context.Context, *domain.Notification) error {
	return nil
}
func (s *stubAdminAccessRepo) ListSchoolPositions(_ context.Context, academicYear, positionCode string) ([]*domain.SchoolPosition, error) {
	out := make([]*domain.SchoolPosition, 0, len(s.positions))
	for _, p := range s.positions {
		if academicYear != "" && p.AcademicYear != "" && p.AcademicYear != academicYear {
			continue
		}
		if positionCode != "" && p.PositionCode != positionCode {
			continue
		}
		out = append(out, p)
	}
	return out, nil
}
func (s *stubAdminAccessRepo) ListUserPositions(_ context.Context, userID string) ([]*domain.SchoolPosition, error) {
	out := make([]*domain.SchoolPosition, 0)
	for _, p := range s.positions {
		if p.UserID == userID && p.IsActive {
			out = append(out, p)
		}
	}
	return out, nil
}
func (s *stubAdminAccessRepo) CreateSchoolPosition(_ context.Context, pos *domain.SchoolPosition) error {
	pos.ID = "pos-test-" + pos.PositionCode
	pos.IsActive = true
	s.positions = append(s.positions, pos)
	return nil
}
func (s *stubAdminAccessRepo) DeleteSchoolPosition(_ context.Context, id string) error {
	filtered := make([]*domain.SchoolPosition, 0, len(s.positions))
	for _, p := range s.positions {
		if p.ID != id {
			filtered = append(filtered, p)
		}
	}
	s.positions = filtered
	return nil
}

func TestMultiPositionAssignmentAndGetMyAccess(t *testing.T) {
	repo := &stubAdminAccessRepo{}
	uc := NewUseCase(repo)
	ctx := context.Background()

	catalog := uc.GetPositionCatalog()
	if len(catalog) < 9 {
		t.Fatalf("expected at least 9 position catalog items, got %d", len(catalog))
	}

	// Satu guru dapat merangkap lebih dari satu jabatan struktural
	if _, err := uc.AssignSchoolPosition(ctx, "admin-1", domain.AssignPositionRequest{
		UserID:       "guru-1",
		UserFullName: "Budi Santoso, S.Pd.",
		PositionCode: "TIM_KETERTIBAN",
		AcademicYear: "2026/2027",
	}); err != nil {
		t.Fatalf("assign TIM_KETERTIBAN failed: %v", err)
	}
	if _, err := uc.AssignSchoolPosition(ctx, "admin-1", domain.AssignPositionRequest{
		UserID:       "guru-1",
		UserFullName: "Budi Santoso, S.Pd.",
		PositionCode: "WALI_KELAS",
		ScopeLabel:   "VII-A",
		AcademicYear: "2026/2027",
	}); err != nil {
		t.Fatalf("assign WALI_KELAS failed: %v", err)
	}

	if _, err := uc.AssignSchoolPosition(ctx, "admin-1", domain.AssignPositionRequest{
		UserID:       "guru-1",
		PositionCode: "INVALID_CODE",
	}); err == nil {
		t.Fatalf("expected error for invalid position_code")
	}

	access, err := uc.GetMyAccess(ctx, "guru-1", "GURU")
	if err != nil {
		t.Fatalf("GetMyAccess failed: %v", err)
	}
	if len(access.Positions) != 2 {
		t.Fatalf("expected 2 additive positions on teacher access, got %d", len(access.Positions))
	}
}

func TestAdminMenusExcludeCbtAndPerpus(t *testing.T) {
	repo := &stubAdminAccessRepo{}
	uc := NewUseCase(repo)
	ctx := context.Background()

	access, err := uc.GetMyAccess(ctx, "admin-1", "ADMIN")
	if err != nil {
		t.Fatalf("GetMyAccess failed: %v", err)
	}
	if len(access.Menus) != 4 {
		t.Fatalf("expected 4 admin menus, got %d", len(access.Menus))
	}
	for _, mod := range access.Menus {
		if mod.Code == "cbt_proktor" || mod.Code == "perpus_literasi" {
			t.Fatalf("unexpected hidden module in admin menus: %s", mod.Code)
		}
	}
}

func TestPustakawanPositionInCatalogAndAssignable(t *testing.T) {
	repo := &stubAdminAccessRepo{}
	uc := NewUseCase(repo)
	ctx := context.Background()

	found := false
	for _, item := range uc.GetPositionCatalog() {
		if item.Code == "PUSTAKAWAN" {
			found = true
			break
		}
	}
	if !found {
		t.Fatalf("expected PUSTAKAWAN in position catalog")
	}

	pos, err := uc.AssignSchoolPosition(ctx, "admin-1", domain.AssignPositionRequest{
		UserID:       "guru-2",
		UserFullName: "Siti Rahma, S.Pd.",
		PositionCode: "PUSTAKAWAN",
		AcademicYear: "2026/2027",
	})
	if err != nil {
		t.Fatalf("assign PUSTAKAWAN failed: %v", err)
	}
	if pos.PositionCode != "PUSTAKAWAN" {
		t.Fatalf("expected PUSTAKAWAN, got %s", pos.PositionCode)
	}
}
