package http

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/golang-jwt/jwt/v5"
	"github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
	"github.com/spenspra/kesiswaan-be/internal/middleware"
)

type stubKurikulumUseCase struct {
	domain.UseCase
}

func (s *stubKurikulumUseCase) ListAssignments(ctx context.Context, academicYear, semester string, activeOnly bool) ([]domain.DocumentAssignment, error) {
	return []domain.DocumentAssignment{}, nil
}

func (s *stubKurikulumUseCase) GetMonitoringChecklist(ctx context.Context, filter domain.ChecklistFilter) (*domain.MonitoringChecklistResponse, error) {
	return &domain.MonitoringChecklistResponse{
		Assignments: []domain.DocumentAssignment{},
		Rows:        []domain.TeacherChecklistRow{},
		Teachers:    []domain.TeacherIdentity{},
		GeneratedAt: time.Now(),
	}, nil
}

func (s *stubKurikulumUseCase) CreateAssignment(ctx context.Context, actorID, actorName string, req domain.SaveAssignmentRequest) (*domain.DocumentAssignment, error) {
	return &domain.DocumentAssignment{ID: "assign-1", Title: req.Title}, nil
}

func makeTestJWT(t *testing.T, secret, userID, username, role string) string {
	t.Helper()
	tok := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{
		"sub":       userID,
		"id":        userID,
		"username":  username,
		"role_name": role,
		"full_name": username,
		"exp":       time.Now().Add(time.Hour).Unix(),
	})
	signed, err := tok.SignedString([]byte(secret))
	if err != nil {
		t.Fatalf("failed signing jwt: %v", err)
	}
	return signed
}

func TestMonitoringRBAC_PrincipalIsReadOnlyAdminCanMutate(t *testing.T) {
	const secret = "test-jwt-secret-rbac-32-bytes-min"
	t.Setenv("JWT_SECRET", secret)
	authMw := middleware.NewAuthMiddleware(nil)
	h := NewKurikulumHandler(&stubKurikulumUseCase{})
	app := fiber.New()
	h.RegisterRoutes(app, authMw)

	kepsekToken := makeTestJWT(t, secret, "kepsek-1", "kepsek_spenspra", "KEPALA_SEKOLAH")
	adminToken := makeTestJWT(t, secret, "admin-1", "Admin_Spenspra", "ADMIN")

	// 1. Kepala Sekolah dapat melihat (GET) monitoring checklist dan daftar penugasan
	reqGet := httptest.NewRequest(http.MethodGet, "/api/kesiswaan/kurikulum/monitoring/checklist", nil)
	reqGet.Header.Set("Authorization", "Bearer "+kepsekToken)
	respGet, err := app.Test(reqGet, -1)
	if err != nil {
		t.Fatalf("app.Test GET failed: %v", err)
	}
	if respGet.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 OK for KEPALA_SEKOLAH GET monitoring, got %d", respGet.StatusCode)
	}

	// 2. Kepala Sekolah ditolak (403) saat mencoba membuat penugasan (POST)
	reqPostKepsek := httptest.NewRequest(http.MethodPost, "/api/kesiswaan/kurikulum/assignments", strings.NewReader(`{"title":"Tes"}`))
	reqPostKepsek.Header.Set("Content-Type", "application/json")
	reqPostKepsek.Header.Set("Authorization", "Bearer "+kepsekToken)
	respPostKepsek, err := app.Test(reqPostKepsek, -1)
	if err != nil {
		t.Fatalf("app.Test POST kepsek failed: %v", err)
	}
	if respPostKepsek.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 FORBIDDEN for KEPALA_SEKOLAH POST assignment, got %d", respPostKepsek.StatusCode)
	}

	// 3. Admin dapat membuat penugasan (POST -> 201)
	reqPostAdmin := httptest.NewRequest(http.MethodPost, "/api/kesiswaan/kurikulum/assignments", strings.NewReader(`{"title":"Penugasan Wajib"}`))
	reqPostAdmin.Header.Set("Content-Type", "application/json")
	reqPostAdmin.Header.Set("Authorization", "Bearer "+adminToken)
	respPostAdmin, err := app.Test(reqPostAdmin, -1)
	if err != nil {
		t.Fatalf("app.Test POST admin failed: %v", err)
	}
	if respPostAdmin.StatusCode != http.StatusCreated {
		t.Fatalf("expected 201 CREATED for ADMIN POST assignment, got %d", respPostAdmin.StatusCode)
	}
}
