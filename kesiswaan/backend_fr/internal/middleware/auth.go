package middleware

import (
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

func (a *AuthMiddleware) Authenticate() fiber.Handler {
	return func(c *fiber.Ctx) error {
		tokenStr := extractToken(c)
		if tokenStr == "" {
			return c.Status(http.StatusUnauthorized).JSON(fiber.Map{
				"success": false,
				"error":   fiber.Map{"code": "UNAUTHORIZED", "message": "token autentikasi tidak ditemukan"},
			})
		}

		parseWith := func(pub *rsa.PublicKey) (*jwt.Token, error) {
			return jwt.Parse(tokenStr, func(t *jwt.Token) (interface{}, error) {
				if _, ok := t.Method.(*jwt.SigningMethodRSA); ok {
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
			})
		}

		parsedToken, err := parseWith(a.currentPublicKey())
		if err != nil {
			if freshPub := a.fetchPublicKeyFromSSO(); freshPub != nil {
				parsedToken, err = parseWith(freshPub)
			}
		}

		if err != nil || parsedToken == nil || !parsedToken.Valid {
			return c.Status(http.StatusUnauthorized).JSON(fiber.Map{
				"success": false,
				"error":   fiber.Map{"code": "UNAUTHORIZED", "message": "token tidak valid atau telah kedaluwarsa"},
			})
		}

		claims, ok := parsedToken.Claims.(jwt.MapClaims)
		if !ok {
			return c.Status(http.StatusUnauthorized).JSON(fiber.Map{
				"success": false,
				"error":   fiber.Map{"code": "UNAUTHORIZED", "message": "klaim token tidak valid"},
			})
		}

		if jti, ok := claims["jti"].(string); ok && jti != "" && a.cache != nil {
			if exists, rErr := a.cache.Exists(c.UserContext(), "auth:blacklist:"+jti).Result(); rErr == nil && exists > 0 {
				return c.Status(http.StatusUnauthorized).JSON(fiber.Map{
					"success": false,
					"error":   fiber.Map{"code": "TOKEN_REVOKED", "message": "token telah dicabut (revoked)"},
				})
			}
		}

		sub, _ := claims["sub"].(string)
		if sub == "" {
			sub, _ = claims["id"].(string)
		}
		roleName, _ := claims["role_name"].(string)
		username, _ := claims["username"].(string)
		fullName, _ := claims["full_name"].(string)
		className, _ := claims["class_name"].(string)

		c.Locals("user_id", strings.Clone(strings.TrimSpace(sub)))
		c.Locals("user_role", normalizeSSORole(username, roleName))
		c.Locals("username", strings.Clone(strings.TrimSpace(username)))
		c.Locals("full_name", strings.Clone(strings.TrimSpace(fullName)))
		c.Locals("class_name", strings.Clone(strings.TrimSpace(className)))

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

func IsStaffRole(role string) bool {
	r := strings.ToUpper(strings.TrimSpace(role))
	return r != "" && r != "SISWA" && r != "STUDENT"
}

func CanManageDiscipline(role string) bool {
	switch strings.ToUpper(strings.TrimSpace(role)) {
	case "GURU_BK", "BK", "KONSELOR", "GURU_TATIB", "TATIB", "TIM_TATIB",
		"KESISWAAN", "WAKA_KESISWAAN", "ADMIN":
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

func CanManageBK(role string) bool {
	switch strings.ToUpper(strings.TrimSpace(role)) {
	case "GURU_BK", "BK", "KONSELOR", "ADMIN":
		return true
	default:
		return false
	}
}

func IsAdminOrBK(role string) bool {
	return CanManageBK(role) || strings.ToUpper(strings.TrimSpace(role)) == "KESISWAAN"
}

func IsPrincipalRole(role string) bool {
	r := strings.ToUpper(strings.TrimSpace(role))
	return r == "KEPALA_SEKOLAH" || strings.Contains(r, "KEPALA")
}
