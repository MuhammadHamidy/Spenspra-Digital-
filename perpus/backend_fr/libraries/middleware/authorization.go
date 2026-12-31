package middleware

import (
	"crypto/rsa"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/facerec/facerec-be/libraries/idp"
	"github.com/gofiber/fiber/v2"
	"github.com/golang-jwt/jwt/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/redis/go-redis/v9"
)

const (
	authCookieKey   = "access_token"
	authCookieAlt   = "perpusdig_auth_token"
	PrefixAuthToken = "auth:token:"
)

type AuthorizationMiddleware struct {
	idp       idp.IDPProvider
	db        *pgxpool.Pool
	cache     redis.UniversalClient
	rsaPublic *rsa.PublicKey
	jwtSecret string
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

func extractStringSliceClaim(raw interface{}) []string {
	switch v := raw.(type) {
	case []string:
		out := make([]string, 0, len(v))
		for _, item := range v {
			if s := strings.ToUpper(strings.TrimSpace(item)); s != "" {
				out = append(out, s)
			}
		}
		return out
	case []interface{}:
		out := make([]string, 0, len(v))
		for _, item := range v {
			if s, ok := item.(string); ok {
				if up := strings.ToUpper(strings.TrimSpace(s)); up != "" {
					out = append(out, up)
				}
			}
		}
		return out
	default:
		return nil
	}
}

func hasLibrarianPosition(positions []string) bool {
	for _, p := range positions {
		up := strings.ToUpper(strings.TrimSpace(p))
		if up == "PUSTAKAWAN" || up == "KEPALA_PERPUSTAKAAN" {
			return true
		}
	}
	return false
}

func normalizeSSORoleWithPositions(username, roleName string, positions []string) string {
	base := normalizeSSORole(username, roleName)
	if base != "ADMIN" && base != "SISWA" && hasLibrarianPosition(positions) {
		return "PUSTAKAWAN"
	}
	return base
}

func (a *AuthorizationMiddleware) fetchPublicKeyFromSSO() *rsa.PublicKey {
	ssoUrl := os.Getenv("SSO_API_URL")
	if ssoUrl == "" {
		ssoUrl = "http://sso-api:8080"
	}
	client := &http.Client{Timeout: 3 * time.Second}
	resp, err := client.Get(strings.TrimRight(ssoUrl, "/") + "/api/auth/public-key")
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
	a.rsaPublic = pub
	return pub
}

func NewAuthorizationMiddleware(idp idp.IDPProvider, db *pgxpool.Pool, cache redis.UniversalClient) *AuthorizationMiddleware {
	mw := &AuthorizationMiddleware{idp: idp, db: db, cache: cache}

	// Coba muat RSA Public Key untuk verifikasi RS256
	keyCandidates := []string{
		os.Getenv("JWT_PUBLIC_KEY_PATH"),
		"/keys/jwt_public.pem",
		"shared/keys/jwt_public.pem",
		"../../shared/keys/jwt_public.pem",
		"../../../shared/keys/jwt_public.pem",
	}

	for _, p := range keyCandidates {
		if p != "" {
			if b, err := os.ReadFile(p); err == nil && len(b) > 0 {
				if pub, err := jwt.ParseRSAPublicKeyFromPEM(b); err == nil {
					mw.rsaPublic = pub
					break
				}
			}
		}
	}

	mw.jwtSecret = strings.TrimSpace(os.Getenv("JWT_SECRET"))

	return mw
}

const (
	XTokenKey        = "X-Token"
	XUserIdKey       = "X-User-Id"
	XExternalSubject = "X-External-Subject"
	XGroupKey        = "X-Group"
	XInstitutionId   = "X-Institution-Id"
)

func (a *AuthorizationMiddleware) Authenticate(scopes ...string) fiber.Handler {
	return func(c *fiber.Ctx) error {
		token := strings.TrimSpace(c.Get("Authorization"))
		if strings.HasPrefix(strings.ToLower(token), "bearer ") {
			token = strings.TrimSpace(token[len("Bearer "):])
		}
		if token == "" {
			token = strings.TrimSpace(c.Cookies(authCookieKey))
		}
		if token == "" {
			token = strings.TrimSpace(c.Cookies(authCookieAlt))
		}
		if token == "" {
			return fiber.ErrUnauthorized
		}

		// 1. Verifikasi Kriptografis Tanda Tangan JWT (RS256 atau fallback HS256)
		parsedToken, err := jwt.Parse(token, func(t *jwt.Token) (interface{}, error) {
			if _, ok := t.Method.(*jwt.SigningMethodRSA); ok {
				if a.rsaPublic != nil {
					return a.rsaPublic, nil
				}
				if pub := a.fetchPublicKeyFromSSO(); pub != nil {
					return pub, nil
				}
				return nil, errors.New("kunci publik RSA belum terkonfigurasi")
			}
			if _, ok := t.Method.(*jwt.SigningMethodHMAC); ok {
				if a.jwtSecret == "" {
					return nil, errors.New("verifikasi HS256 dinonaktifkan: JWT_SECRET belum dikonfigurasi")
				}
				return []byte(a.jwtSecret), nil
			}
			return nil, fmt.Errorf("algoritma signing tidak didukung: %v", t.Header["alg"])
		})

		// Retry dengan public key baru dari SSO jika verifikasi awal gagal
		if err != nil {
			if pub := a.fetchPublicKeyFromSSO(); pub != nil {
				parsedToken, err = jwt.Parse(token, func(t *jwt.Token) (interface{}, error) {
					if _, ok := t.Method.(*jwt.SigningMethodRSA); ok {
						return pub, nil
					}
					if _, ok := t.Method.(*jwt.SigningMethodHMAC); ok {
						return []byte(a.jwtSecret), nil
					}
					return nil, fmt.Errorf("algoritma signing tidak didukung: %v", t.Header["alg"])
				})
			}
		}

		if err == nil && parsedToken.Valid {
			if claims, ok := parsedToken.Claims.(jwt.MapClaims); ok {
				// 2. Token Revocation via Redis (Langkah 3)
				if jti, ok := claims["jti"].(string); ok && jti != "" && a.cache != nil {
					exists, rErr := a.cache.Exists(c.UserContext(), "auth:blacklist:"+jti).Result()
					if rErr == nil && exists > 0 {
						return fiber.NewError(fiber.StatusUnauthorized, "token telah dicabut (revoked)")
					}
				}

				// 3. Penegakan Klaim Audience (aud) - Langkah 2
				// Token harus memuat "perpus" (atau "all" untuk admin)
				if audRaw, ok := claims["aud"]; ok {
					hasAudience := false
					switch v := audRaw.(type) {
					case []interface{}:
						for _, item := range v {
							s, _ := item.(string)
							if s == "perpus" || s == "all" {
								hasAudience = true
								break
							}
						}
					case string:
						if v == "perpus" || v == "all" {
							hasAudience = true
						}
					}

					if !hasAudience {
						return fiber.NewError(fiber.StatusForbidden, "akses ditolak: akun tidak memiliki izin untuk Perpustakaan")
					}
				}

				sub, _ := claims["sub"].(string)
				if sub == "" {
					sub, _ = claims["id"].(string)
				}
				roleName, _ := claims["role_name"].(string)
				username, _ := claims["username"].(string)
				fullName, _ := claims["full_name"].(string)
				positions := extractStringSliceClaim(claims["positions"])

				c.Locals(XUserIdKey, sub)
				c.Locals(XTokenKey, token)
				c.Locals(XExternalSubject, sub)
				c.Locals("positions", positions)
				c.Locals("user_role", normalizeSSORoleWithPositions(username, roleName, positions))
				c.Locals("username", username)
				c.Locals("full_name", fullName)
				c.Locals("claims", claims)
				c.Locals(XGroupKey, []string{})
				return c.Next()
			}
		}

		return fiber.ErrUnauthorized
	}
}
