package middleware

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/golang-jwt/jwt/v5"
)

func signTestJWT(t *testing.T, secret string, claims jwt.MapClaims) string {
	t.Helper()
	tok := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	signed, err := tok.SignedString([]byte(secret))
	if err != nil {
		t.Fatalf("SignedString err: %v", err)
	}
	return signed
}

func TestSessionEstablishSetsHttpOnlyCookieAndRejectsInvalidToken(t *testing.T) {
	const testSecret = "unit-test-jwt-secret-32-bytes-minimum"
	t.Setenv("JWT_SECRET", testSecret)

	mw := NewAuthMiddleware(nil)
	app := fiber.New()
	mw.RegisterSessionRoutes(app, nil)

	validToken := signTestJWT(t, testSecret, jwt.MapClaims{
		"sub":        "bk-01",
		"username":   "guru.bk1",
		"role_name":  "GURU_BK",
		"full_name":  "Bu Sari BK",
		"class_name": "",
		"exp":        time.Now().Add(2 * time.Hour).Unix(),
	})

	req := httptest.NewRequest(http.MethodPost, "/api/kesiswaan/auth/session", strings.NewReader(`{"token":"`+validToken+`"}`))
	req.Header.Set("Content-Type", "application/json")
	resp, err := app.Test(req)
	if err != nil {
		t.Fatalf("app.Test err: %v", err)
	}
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 OK, got %d", resp.StatusCode)
	}

	setCookie := strings.Join(resp.Header.Values("Set-Cookie"), "; ")
	if !strings.Contains(setCookie, "access_token=") || !strings.Contains(setCookie, "HttpOnly") || !strings.Contains(strings.ToLower(setCookie), "samesite=lax") {
		t.Fatalf("expected HttpOnly SameSite=Lax access_token cookie, got %q", setCookie)
	}

	var payload struct {
		Success bool `json:"success"`
		Data    struct {
			Authenticated bool        `json:"authenticated"`
			User          SessionUser `json:"user"`
		} `json:"data"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&payload); err != nil {
		t.Fatalf("decode err: %v", err)
	}
	if !payload.Success || !payload.Data.Authenticated || payload.Data.User.ID != "bk-01" || payload.Data.User.Role != "GURU_BK" {
		t.Fatalf("unexpected session payload: %+v", payload)
	}

	// Invalid token must return 401 and must NOT set access_token cookie
	badReq := httptest.NewRequest(http.MethodPost, "/api/kesiswaan/auth/session", strings.NewReader(`{"token":"invalid.jwt.token"}`))
	badReq.Header.Set("Content-Type", "application/json")
	badResp, err := app.Test(badReq)
	if err != nil {
		t.Fatalf("badReq err: %v", err)
	}
	if badResp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 for invalid token, got %d", badResp.StatusCode)
	}
	if len(badResp.Header.Values("Set-Cookie")) > 0 {
		t.Fatalf("invalid token must NOT set cookie, got %v", badResp.Header.Values("Set-Cookie"))
	}
}

func TestCookieAuthHydratesBearerHeaderForDownstreamHandlers(t *testing.T) {
	const testSecret = "unit-test-jwt-secret-32-bytes-minimum"
	t.Setenv("JWT_SECRET", testSecret)

	mw := NewAuthMiddleware(nil)
	app := fiber.New()
	mw.RegisterSessionRoutes(app, nil)

	var capturedAuthHeader string
	app.Get("/api/kesiswaan/test-downstream", mw.Authenticate(), func(c *fiber.Ctx) error {
		capturedAuthHeader = c.Get("Authorization")
		return c.JSON(fiber.Map{"success": true, "actor_id": ActorID(c)})
	})

	validToken := signTestJWT(t, testSecret, jwt.MapClaims{
		"sub":        "stu-123",
		"username":   "siswa_00881234",
		"role_name":  "SISWA",
		"full_name":  "Nadia Siswa",
		"class_name": "8B",
		"nisn":       "00881234",
		"exp":        time.Now().Add(1 * time.Hour).Unix(),
	})

	// 1. Check GET /api/kesiswaan/auth/session with Cookie ONLY
	reqSession := httptest.NewRequest(http.MethodGet, "/api/kesiswaan/auth/session", nil)
	reqSession.AddCookie(&http.Cookie{Name: sessionCookieName, Value: validToken})
	respSession, err := app.Test(reqSession)
	if err != nil {
		t.Fatalf("GET /auth/session err: %v", err)
	}
	if respSession.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 on GET /auth/session with cookie, got status=%d", respSession.StatusCode)
	}

	// 2. Check downstream Authorization header hydration from HttpOnly cookie
	reqDown := httptest.NewRequest(http.MethodGet, "/api/kesiswaan/test-downstream", nil)
	reqDown.AddCookie(&http.Cookie{Name: sessionCookieName, Value: validToken})
	respDown, err := app.Test(reqDown)
	if err != nil {
		t.Fatalf("GET /test-downstream err: %v", err)
	}
	if respDown.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 on downstream cookie-auth route, got %d", respDown.StatusCode)
	}
	if capturedAuthHeader != "Bearer "+validToken {
		t.Fatalf("expected Authorization header hydrated from HttpOnly cookie, got %q", capturedAuthHeader)
	}
}

func TestLogoutClearsHttpOnlyCookie(t *testing.T) {
	mw := NewAuthMiddleware(nil)
	app := fiber.New()
	mw.RegisterSessionRoutes(app, nil)

	req := httptest.NewRequest(http.MethodPost, "/api/kesiswaan/auth/logout", nil)
	resp, err := app.Test(req)
	if err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 on logout, got %d err=%v", resp.StatusCode, err)
	}
	setCookie := strings.Join(resp.Header.Values("Set-Cookie"), "; ")
	if !strings.Contains(setCookie, "access_token=;") || !strings.Contains(setCookie, "HttpOnly") {
		t.Fatalf("expected expired HttpOnly access_token cookie on logout, got %q", setCookie)
	}
}

func TestIsAllowedCORSOrigin(t *testing.T) {
	t.Setenv("CORS_ALLOWED_ORIGINS", "https://custom-portal.example.org")

	allowed := []string{
		"http://localhost:3005",
		"http://127.0.0.1:3000",
		"https://kesiswaan.spenspra.com",
		"https://sso.spenspra.sch.id",
		"https://custom-portal.example.org",
	}
	for _, origin := range allowed {
		if !IsAllowedCORSOrigin(origin) {
			t.Errorf("expected origin %q to be allowed", origin)
		}
	}

	rejected := []string{
		"",
		"https://evil.example.com",
		"https://spenspra.com.evil.net",
		"http://attacker-localhost.com",
	}
	for _, origin := range rejected {
		if IsAllowedCORSOrigin(origin) {
			t.Errorf("expected origin %q to be rejected", origin)
		}
	}
}
