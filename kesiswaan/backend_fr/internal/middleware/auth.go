package middleware

import (
	"context"
	"crypto/rsa"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/golang-jwt/jwt/v5"
	"github.com/redis/go-redis/v9"
)

type AuthMiddleware struct {
	mu        sync.RWMutex
	rsaPublic *rsa.PublicKey
	jwtSecret string
	cache     redis.UniversalClient
}

func NewAuthMiddleware(cache redis.UniversalClient) *AuthMiddleware {
	mw := &AuthMiddleware{
		cache:     cache,
		jwtSecret: strings.TrimSpace(os.Getenv("JWT_SECRET")),
	}

	candidates := []string{
		strings.TrimSpace(os.Getenv("JWT_PUBLIC_KEY_PATH")),
		"/keys/jwt_public.pem",
		"shared/keys/jwt_public.pem",
		"../shared/keys/jwt_public.pem",
		"../../shared/keys/jwt_public.pem",
	}
	for _, p := range candidates {
		if p == "" {
			continue
		}
		if b, err := os.ReadFile(p); err == nil && len(b) > 0 {
			if pub, err := jwt.ParseRSAPublicKeyFromPEM(b); err == nil {
				mw.rsaPublic = pub
				break
			}
		}
	}

	return mw
}

func (a *AuthMiddleware) fetchPublicKeyFromSSO() *rsa.PublicKey {
	ssoURL := strings.TrimSpace(os.Getenv("SSO_API_URL"))
	if ssoURL == "" {
		ssoURL = "http://sso-api:8080"
	}
	client := &http.Client{Timeout: 3 * time.Second}
	resp, err := client.Get(strings.TrimRight(ssoURL, "/") + "/api/auth/public-key")
	if err != nil || resp.StatusCode != http.StatusOK {
		return nil
	}
	defer resp.Body.Close()

	var result struct {
		Data struct {
			PublicKey string `json:"public_key"`
		} `json:"data"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil || result.Data.PublicKey == "" {
		return nil
	}

	pub, err := jwt.ParseRSAPublicKeyFromPEM([]byte(result.Data.PublicKey))
	if err != nil {
		return nil
	}
	a.mu.Lock()
	a.rsaPublic = pub
	a.mu.Unlock()
	return pub
}

func (a *AuthMiddleware) currentPublicKey() *rsa.PublicKey {
	a.mu.RLock()
	pub := a.rsaPublic
	a.mu.RUnlock()
	if pub != nil {
		return pub
	}
	return a.fetchPublicKeyFromSSO()
}

func extractToken(c *fiber.Ctx) string {
	auth := strings.Clone(strings.TrimSpace(c.Get("Authorization")))
	if len(auth) > 7 && strings.EqualFold(auth[:7], "Bearer ") {
		return strings.TrimSpace(auth[7:])
	}
	if ck := strings.Clone(strings.TrimSpace(c.Cookies("access_token"))); ck != "" {
		return ck
	}
	if ck := strings.Clone(strings.TrimSpace(c.Cookies("perpusdig_auth_token"))); ck != "" {
		return ck
	}
	return ""
}

var errTokenRevoked = errors.New("token telah dicabut (revoked)")

// VerifyToken validates signature, expiration, and Redis revocation list for a JWT string.
func (a *AuthMiddleware) VerifyToken(ctx context.Context, tokenStr string) (jwt.MapClaims, error) {
	tokenStr = strings.TrimSpace(tokenStr)
	if tokenStr == "" {
		return nil, errors.New("token autentikasi tidak ditemukan")
	}

	keyFunc := func(pub *rsa.PublicKey) jwt.Keyfunc {
		return func(t *jwt.Token) (interface{}, error) {
			if _, ok := t.Method.(*jwt.SigningMethodRSA); ok {
				if pub == nil {
					pub = a.currentPublicKey()
				}
				if pub == nil {
					return nil, errors.New("kunci publik RSA belum tersedia")
				}
				return pub, nil
			}
			if _, ok := t.Method.(*jwt.SigningMethodHMAC); ok {
				if a.jwtSecret == "" {
					return nil, errors.New("verifikasi HS256 dinonaktifkan")
				}
				return []byte(a.jwtSecret), nil
			}
			return nil, fmt.Errorf("algoritma signing tidak didukung: %v", t.Header["alg"])
		}
	}

	parsedToken, err := jwt.Parse(tokenStr, keyFunc(nil))
	if err != nil && parsedToken != nil {
		if _, isRSA := parsedToken.Method.(*jwt.SigningMethodRSA); isRSA {
			if freshPub := a.fetchPublicKeyFromSSO(); freshPub != nil {
				parsedToken, err = jwt.Parse(tokenStr, keyFunc(freshPub))
			}
		}
	}
	if err != nil || parsedToken == nil || !parsedToken.Valid {
		return nil, errors.New("token tidak valid atau telah kedaluwarsa")
	}

	claims, ok := parsedToken.Claims.(jwt.MapClaims)
	if !ok {
		return nil, errors.New("klaim token tidak valid")
	}

	if jti, ok := claims["jti"].(string); ok && jti != "" && a.cache != nil {
		if exists, rErr := a.cache.Exists(ctx, "auth:blacklist:"+jti).Result(); rErr == nil && exists > 0 {
			return nil, errTokenRevoked
		}
	}

	return claims, nil
}

func (a *AuthMiddleware) Authenticate() fiber.Handler {
	return func(c *fiber.Ctx) error {
		tokenStr := extractToken(c)
		if tokenStr == "" {
			return c.Status(http.StatusUnauthorized).JSON(fiber.Map{
				"success": false,
				"error":   fiber.Map{"code": "UNAUTHORIZED", "message": "token autentikasi tidak ditemukan"},
			})
		}

		claims, err := a.VerifyToken(c.UserContext(), tokenStr)
		if err != nil {
			if errors.Is(err, errTokenRevoked) {
				return c.Status(http.StatusUnauthorized).JSON(fiber.Map{
					"success": false,
					"error":   fiber.Map{"code": "TOKEN_REVOKED", "message": "token telah dicabut (revoked)"},
				})
			}
			return c.Status(http.StatusUnauthorized).JSON(fiber.Map{
				"success": false,
				"error":   fiber.Map{"code": "UNAUTHORIZED", "message": err.Error()},
			})
		}

		user := SessionUserFromClaims(claims)
		c.Locals("raw_token", strings.Clone(tokenStr))
		c.Locals("user_id", strings.Clone(user.ID))
		c.Locals("user_role", strings.Clone(user.Role))
		c.Locals("username", strings.Clone(user.Username))
		c.Locals("full_name", strings.Clone(user.Name))
		c.Locals("class_name", strings.Clone(user.ClassName))
		c.Locals("nisn", strings.Clone(user.NISN))
		c.Locals("nip", strings.Clone(user.NIP))

		// Hydrate Authorization header when authenticated via HttpOnly cookie so downstream SSO/Rapor proxies forward cleanly.
		if strings.TrimSpace(c.Get("Authorization")) == "" {
			c.Request().Header.Set("Authorization", "Bearer "+tokenStr)
		}

		return c.Next()
	}
}

func normalizeSSORole(username, roleName string) string {
	if strings.EqualFold(strings.TrimSpace(username), "Admin_Spenspra") {
		return "ADMIN"
	}
	switch strings.ToUpper(strings.TrimSpace(roleName)) {
	case "SUPER_ADMIN", "ADMIN", "ADMIN_RAPOR", "ADMIN_ABSENSI", "ADMIN_ELEARNING", "ADMIN_KESISWAAN":
		return "GURU"
	case "ADMIN_PROKTOR":
		return "PROKTOR"
	case "ADMIN_PERPUS":
		return "PUSTAKAWAN"
	default:
		return strings.ToUpper(strings.TrimSpace(roleName))
	}
}

func ActorID(c *fiber.Ctx) string {
	if v, ok := c.Locals("user_id").(string); ok {
		return strings.Clone(v)
	}
	return ""
}

func ActorRole(c *fiber.Ctx) string {
	if v, ok := c.Locals("user_role").(string); ok {
		return strings.Clone(strings.ToUpper(v))
	}
	return ""
}

func ActorName(c *fiber.Ctx) string {
	if v, ok := c.Locals("full_name").(string); ok {
		return strings.Clone(v)
	}
	return ""
}

func ActorUsername(c *fiber.Ctx) string {
	if v, ok := c.Locals("username").(string); ok {
		return strings.Clone(v)
	}
	return ""
}

func ActorClassName(c *fiber.Ctx) string {
	if v, ok := c.Locals("class_name").(string); ok {
		return strings.Clone(v)
	}
	return ""
}

func ActorNISN(c *fiber.Ctx) string {
	if v, ok := c.Locals("nisn").(string); ok {
		return strings.Clone(v)
	}
	return ""
}

func ActorNIP(c *fiber.Ctx) string {
	if v, ok := c.Locals("nip").(string); ok {
		return strings.Clone(v)
	}
	return ""
}

func IsStaffRole(role string) bool {
	r := strings.ToUpper(strings.TrimSpace(role))
	return r != "" && !IsStudentRole(r)
}

func IsStudentRole(role string) bool {
	switch strings.ToUpper(strings.TrimSpace(role)) {
	case "SISWA", "STUDENT", "MURID":
		return true
	default:
		return false
	}
}

// IsCounselorRole returns true strictly for professional BK/Counselor roles (excludes technical ADMIN, KESISWAAN, and KEPALA_SEKOLAH).
func IsCounselorRole(role string) bool {
	switch strings.ToUpper(strings.TrimSpace(role)) {
	case "GURU_BK", "BK", "KONSELOR":
		return true
	default:
		return false
	}
}

func CanManageDiscipline(role string) bool {
	switch strings.ToUpper(strings.TrimSpace(role)) {
	case "GURU_BK", "BK", "KONSELOR", "GURU_TATIB", "TATIB", "TIM_TATIB",
		"TIM_KETERTIBAN", "KETERTIBAN", "GURU_KETERTIBAN",
		"KESISWAAN", "WAKA_KESISWAAN", "ADMIN", "ADMIN_SEKOLAH", "SUPER_ADMIN":
		return true
	default:
		return false
	}
}

func CanRecordAchievement(role string) bool {
	if CanManageDiscipline(role) {
		return true
	}
	switch strings.ToUpper(strings.TrimSpace(role)) {
	case "GURU", "WALI_KELAS", "KEPALA_SEKOLAH":
		return true
	default:
		return false
	}
}

// CanManageBK strictly restricts private counseling access (private notes, crisis transcripts) to professional counselors.
func CanManageBK(role string) bool {
	return IsCounselorRole(role)
}

// IsAdminOrBK governs administrative BK plotting (class counselor assignment), NOT private student clinical notes.
func IsAdminOrBK(role string) bool {
	r := strings.ToUpper(strings.TrimSpace(role))
	return IsCounselorRole(r) || r == "ADMIN" || r == "ADMIN_SEKOLAH" || r == "SUPER_ADMIN" || r == "KESISWAAN" || r == "WAKA_KESISWAAN"
}

func IsPrincipalRole(role string) bool {
	r := strings.ToUpper(strings.TrimSpace(role))
	return r == "KEPALA_SEKOLAH" || strings.Contains(r, "KEPALA")
}
