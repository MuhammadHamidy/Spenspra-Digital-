package usecase

import (
	"context"
	"strings"
	"testing"
	"time"

	"github.com/sso/sso-be/sso/module/auth/domain"
)

type stubAuthRepo struct {
	settings  map[string]string
	auditLogs []*domain.AuditLog
}

func (s *stubAuthRepo) FindByUsername(context.Context, string) (*domain.Account, error) {
	return nil, nil
}
func (s *stubAuthRepo) FindAccountByID(context.Context, string) (*domain.Account, error) {
	return nil, nil
}
func (s *stubAuthRepo) FindAllAccounts(context.Context, string) ([]*domain.Account, error) {
	return nil, nil
}
func (s *stubAuthRepo) StoreAccount(context.Context, *domain.Account) error { return nil }
func (s *stubAuthRepo) UpdateAccount(context.Context, *domain.Account) error { return nil }
func (s *stubAuthRepo) DeleteAccount(context.Context, string) error { return nil }
func (s *stubAuthRepo) AssignTeacherCourses(context.Context, string, []string) error { return nil }
func (s *stubAuthRepo) GetTeacherCourseIDs(context.Context, string) ([]string, error) {
	return nil, nil
}
func (s *stubAuthRepo) AssignTeacherClasses(context.Context, string, []string) error { return nil }
func (s *stubAuthRepo) GetTeacherClassIDs(context.Context, string) ([]string, error) {
	return nil, nil
}
func (s *stubAuthRepo) FindAllRoles(context.Context) ([]*domain.Role, error) { return nil, nil }
func (s *stubAuthRepo) FindRoleByID(context.Context, string) (*domain.Role, error) {
	return nil, nil
}
func (s *stubAuthRepo) ResetPassword(context.Context, string, string, ...string) error {
	return nil
}
func (s *stubAuthRepo) UpdateProfile(context.Context, string, domain.UpdateProfileRequest, string) (*domain.Account, error) {
	return nil, nil
}
func (s *stubAuthRepo) GetSetting(_ context.Context, key string) (string, error) {
	if s.settings == nil {
		return "", nil
	}
	return s.settings[key], nil
}
func (s *stubAuthRepo) SetSetting(_ context.Context, key string, value string) error {
	if s.settings == nil {
		s.settings = make(map[string]string)
	}
	s.settings[key] = value
	return nil
}
func (s *stubAuthRepo) InsertAuditLog(_ context.Context, entry *domain.AuditLog) error {
	s.auditLogs = append(s.auditLogs, entry)
	return nil
}
func (s *stubAuthRepo) ListAuditLogs(_ context.Context, category, search string, limit int) ([]*domain.AuditLog, error) {
	out := make([]*domain.AuditLog, 0, len(s.auditLogs))
	for _, item := range s.auditLogs {
		if category != "" && category != "ALL" && !strings.EqualFold(item.Category, category) {
			continue
		}
		out = append(out, item)
	}
	return out, nil
}

func TestComputeDefaultAcademicPeriod(t *testing.T) {
	dec := computeDefaultAcademicPeriod(time.Date(2026, time.December, 16, 10, 0, 0, 0, time.Local))
	if dec["year"] != "2026/2027" || dec["semester"] != "GANJIL" {
		t.Fatalf("unexpected Dec period: %+v", dec)
	}
	if dec["startDate"] != "2026-07-01" || dec["endDate"] != "2026-12-31" {
		t.Fatalf("unexpected Dec date range: %+v", dec)
	}

	mar := computeDefaultAcademicPeriod(time.Date(2026, time.March, 10, 10, 0, 0, 0, time.Local))
	if mar["year"] != "2025/2026" || mar["semester"] != "GENAP" {
		t.Fatalf("unexpected Mar period: %+v", mar)
	}
	if mar["startDate"] != "2026-01-01" || mar["endDate"] != "2026-06-30" {
		t.Fatalf("unexpected Mar date range: %+v", mar)
	}
}

func TestIsDateExpired(t *testing.T) {
	now := time.Date(2026, time.December, 16, 12, 0, 0, 0, time.Local)
	if !isDateExpired("2026-06-20", now) {
		t.Fatal("expected 2026-06-20 to be expired on 2026-12-16")
	}
	if isDateExpired("2026-12-31", now) {
		t.Fatal("expected 2026-12-31 not to be expired on 2026-12-16")
	}
	if isDateExpired("", now) {
		t.Fatal("expected empty date not to be expired")
	}
}

func TestAcademicPeriodHistoryAndAuditLogPersistence(t *testing.T) {
	repo := &stubAuthRepo{}
	uc := NewUseCase(repo, "test-secret", nil, nil)
	ctx := context.Background()

	// Initial load without saved setting yields computed default + 1 history entry
	initial, err := uc.GetAcademicPeriod(ctx)
	if err != nil {
		t.Fatalf("GetAcademicPeriod failed: %v", err)
	}
	if initial["is_expired"] != false {
		t.Fatalf("expected default period not expired, got %v", initial["is_expired"])
	}

	// Save expired GENAP then switch to GANJIL
	if err := uc.SetAcademicPeriod(ctx, map[string]interface{}{
		"year":      "2025/2026",
		"semester":  "GENAP",
		"startDate": "2026-01-05",
		"endDate":   "2026-06-20",
		"kkm":       75,
	}); err != nil {
		t.Fatalf("SetAcademicPeriod 1 failed: %v", err)
	}
	if err := uc.SetAcademicPeriod(ctx, map[string]interface{}{
		"year":      "2026/2027",
		"semester":  "GANJIL",
		"startDate": "2026-07-01",
		"endDate":   "2026-12-31",
		"kkm":       78,
	}); err != nil {
		t.Fatalf("SetAcademicPeriod 2 failed: %v", err)
	}

	cur, err := uc.GetAcademicPeriod(ctx)
	if err != nil {
		t.Fatalf("GetAcademicPeriod 2 failed: %v", err)
	}
	hist, ok := cur["period_history"].([]map[string]interface{})
	if !ok || len(hist) != 2 {
		t.Fatalf("expected 2 period_history entries, got %+v", cur["period_history"])
	}
	if hist[0]["status"] != "AKTIF" || hist[1]["status"] != "ARSIP" {
		t.Fatalf("unexpected history statuses: %+v", hist)
	}
	if len(repo.auditLogs) != 2 || repo.auditLogs[0].Action != "UPDATE_ACADEMIC_PERIOD" {
		t.Fatalf("expected 2 audit logs recorded, got %+v", repo.auditLogs)
	}
}

func TestCloseAcademicPeriod(t *testing.T) {
	repo := &stubAuthRepo{}
	uc := NewUseCase(repo, "test-secret", nil, nil)
	ctx := context.Background()

	if err := uc.SetAcademicPeriod(ctx, map[string]interface{}{
		"year":      "2026/2027",
		"semester":  "GANJIL",
		"startDate": "2026-07-01",
		"endDate":   "2026-12-31",
		"kkm":       75,
		"status":    "DITUTUP",
	}); err != nil {
		t.Fatalf("close academic period failed: %v", err)
	}

	cur, err := uc.GetAcademicPeriod(ctx)
	if err != nil {
		t.Fatalf("GetAcademicPeriod failed: %v", err)
	}
	if cur["status"] != "DITUTUP" {
		t.Fatalf("expected status DITUTUP, got %v", cur["status"])
	}
	hist, ok := cur["period_history"].([]map[string]interface{})
	if !ok || len(hist) != 1 || hist[0]["status"] != "ARSIP" {
		t.Fatalf("expected archived history entry on closed period, got %+v", cur["period_history"])
	}
	if len(repo.auditLogs) == 0 || repo.auditLogs[len(repo.auditLogs)-1].Action != "CLOSE_ACADEMIC_PERIOD" {
		t.Fatalf("expected CLOSE_ACADEMIC_PERIOD audit log, got %+v", repo.auditLogs)
	}
}
