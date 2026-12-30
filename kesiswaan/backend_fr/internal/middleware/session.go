package middleware

import (
	"errors"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/golang-jwt/jwt/v5"
	"github.com/spenspra/kesiswaan-be/internal/ssoclient"
)

const sessionCookieName = "access_token"

type SessionUser struct {
	ID        string `json:"id"`
	Username  string `json:"username"`
	Name      string `json:"name"`
	Role      string `json:"role"`
	ClassName string `json:"class_name"`
	NISN      string `json:"nisn"`
	NIP       string `json:"nip"`
}

func SessionUserFromClaims(claims jwt.MapClaims) SessionUser {
	strClaim := func(keys ...string) string {
		for _, k := range keys {
			if v, ok := claims[k].(string); ok && strings.TrimSpace(v) != "" {
				return strings.TrimSpace(v)
			}
		}
		return ""
	}
	sub := strClaim("sub", "id", "user_id")
	username := strClaim("username")
	roleName := strClaim("role_name", "role")
	name := strClaim("full_name", "name")
	if name == "" {
		name = username
	}
	className := strClaim("class_name")
	nisn := strClaim("nisn")
	nip := strClaim("nip", "nim_nip")

	return SessionUser{
		ID:        sub,
		Username:  username,
		Name:      name,
		Role:      normalizeSSORole(username, roleName),
		ClassName: className,
		NISN:      nisn,
		NIP:       nip,
	}
}

func isSecureCookieRequest(c *fiber.Ctx) bool {
	if strings.EqualFold(strings.TrimSpace(os.Getenv("APP_ENV")), "production") {
		return true
	}
	if strings.EqualFold(strings.TrimSpace(c.Protocol()), "https") {
		return true
	}
	if strings.EqualFold(strings.TrimSpace(c.Get("X-Forwarded-Proto")), "https") {
		return true
	}
	return false
}

func computeCookieMaxAge(claims jwt.MapClaims) int {
	const defaultMaxAge = 7 * 24 * 3600
	expRaw, ok := claims["exp"]
	if !ok {
		return defaultMaxAge
	}
	var expUnix int64
	switch v := expRaw.(type) {
	case float64:
		expUnix = int64(v)
	case int64:
		expUnix = v
	}
	if expUnix <= 0 {
		return defaultMaxAge
	}
	remaining := int(time.Until(time.Unix(expUnix, 0)).Seconds())
	if remaining < 60 {
		return 60
	}
	if remaining > defaultMaxAge {
		return defaultMaxAge
	}
	return remaining
}

// IsAllowedCORSOrigin validates cross-origin requests when AllowCredentials=true is enabled for HttpOnly cookies.
func IsAllowedCORSOrigin(origin string) bool {
	trimmed := strings.TrimSpace(origin)
	if trimmed == "" {
		return false
	}
	if extra := strings.TrimSpace(os.Getenv("CORS_ALLOWED_ORIGINS")); extra != "" {
		for _, item := range strings.Split(extra, ",") {
			if strings.EqualFold(strings.TrimRight(strings.TrimSpace(item), "/"), strings.TrimRight(trimmed, "/")) {
				return true
			}
		}
	}
	parsed, err := url.Parse(trimmed)
	if err != nil || parsed.Host == "" {
		return false
	}
	scheme := strings.ToLower(parsed.Scheme)
	host := strings.ToLower(parsed.Hostname())

	if (scheme == "http" || scheme == "https") &&
		(host == "localhost" || host == "127.0.0.1" || strings.HasSuffix(host, ".localhost")) {
		return true
	}
	if scheme == "https" || scheme == "http" {
		if host == "spenspra.com" || strings.HasSuffix(host, ".spenspra.com") ||
			host == "spenspra.sch.id" || strings.HasSuffix(host, ".spenspra.sch.id") {
			return true
		}
	}
	return false
}

// RegisterSessionRoutes mounts HttpOnly session exchange/inspection/logout and authenticated SSO master proxy endpoints.
func (a *AuthMiddleware) RegisterSessionRoutes(app *fiber.App, ssoClient *ssoclient.Client) {
	authGroup := app.Group("/api/kesiswaan/auth")

	authGroup.Post("/session", func(c *fiber.Ctx) error {
		var body struct {
			Token string `json:"token"`
		}
		_ = c.BodyParser(&body)
		tokenStr := strings.TrimSpace(body.Token)
		if tokenStr == "" {
			authHeader := strings.TrimSpace(c.Get("Authorization"))
			if len(authHeader) > 7 && strings.EqualFold(authHeader[:7], "Bearer ") {
				tokenStr = strings.TrimSpace(authHeader[7:])
			}
		}
		if tokenStr == "" {
			return c.Status(http.StatusBadRequest).JSON(fiber.Map{
				"success": false,
				"error":   fiber.Map{"code": "VALIDATION_ERROR", "message": "token SSO wajib disertakan"},
			})
		}

		claims, err := a.VerifyToken(c.UserContext(), tokenStr)
		if err != nil {
			code := "UNAUTHORIZED"
			if errors.Is(err, errTokenRevoked) {
				code = "TOKEN_REVOKED"
			}
			return c.Status(http.StatusUnauthorized).JSON(fiber.Map{
				"success": false,
				"error":   fiber.Map{"code": code, "message": err.Error()},
			})
		}

		user := SessionUserFromClaims(claims)
		c.Cookie(&fiber.Cookie{
			Name:     sessionCookieName,
			Value:    tokenStr,
			Path:     "/",
			MaxAge:   computeCookieMaxAge(claims),
			Secure:   isSecureCookieRequest(c),
			HTTPOnly: true,
			SameSite: "Lax",
		})

		return c.JSON(fiber.Map{
			"success": true,
			"data": fiber.Map{
				"authenticated": true,
				"user":          user,
			},
		})
	})

	authGroup.Get("/session", a.Authenticate(), func(c *fiber.Ctx) error {
		user := SessionUser{
			ID:        ActorID(c),
			Username:  ActorUsername(c),
			Name:      ActorName(c),
			Role:      ActorRole(c),
			ClassName: ActorClassName(c),
			NISN:      ActorNISN(c),
			NIP:       ActorNIP(c),
		}
		return c.JSON(fiber.Map{
			"success": true,
			"data": fiber.Map{
				"authenticated": true,
				"user":          user,
			},
		})
	})

	authGroup.Post("/logout", func(c *fiber.Ctx) error {
		c.Cookie(&fiber.Cookie{
			Name:     sessionCookieName,
			Value:    "",
			Path:     "/",
			MaxAge:   -1,
			Expires:  time.Unix(0, 0),
			Secure:   isSecureCookieRequest(c),
			HTTPOnly: true,
			SameSite: "Lax",
		})
		return c.JSON(fiber.Map{"success": true})
	})

	if ssoClient != nil {
		authGroup.Get("/master/people", a.Authenticate(), func(c *fiber.Ctx) error {
			items, err := ssoClient.ListPeople(c.Context(), c.Get("Authorization"), strings.TrimSpace(c.Query("person_type")))
			if err != nil {
				return c.Status(http.StatusBadGateway).JSON(fiber.Map{
					"success": false,
					"error":   fiber.Map{"code": "SSO_UPSTREAM_ERROR", "message": err.Error()},
				})
			}
			return c.JSON(fiber.Map{"success": true, "data": items})
		})

		authGroup.Get("/master/courses", a.Authenticate(), func(c *fiber.Ctx) error {
			items, err := ssoClient.ListCourses(c.Context(), c.Get("Authorization"))
			if err != nil {
				return c.Status(http.StatusBadGateway).JSON(fiber.Map{
					"success": false,
					"error":   fiber.Map{"code": "SSO_UPSTREAM_ERROR", "message": err.Error()},
				})
			}
			return c.JSON(fiber.Map{"success": true, "data": items})
		})

		authGroup.Get("/master/classes", a.Authenticate(), func(c *fiber.Ctx) error {
			items, err := ssoClient.ListClasses(c.Context(), c.Get("Authorization"))
			if err != nil {
				return c.Status(http.StatusBadGateway).JSON(fiber.Map{
					"success": false,
					"error":   fiber.Map{"code": "SSO_UPSTREAM_ERROR", "message": err.Error()},
				})
			}
			return c.JSON(fiber.Map{"success": true, "data": items})
		})

		authGroup.Get("/me/positions", a.Authenticate(), func(c *fiber.Ctx) error {
			items, err := ssoClient.ListMyPositions(c.Context(), c.Get("Authorization"))
			if err != nil {
				return c.Status(http.StatusBadGateway).JSON(fiber.Map{
					"success": false,
					"error":   fiber.Map{"code": "SSO_UPSTREAM_ERROR", "message": err.Error()},
				})
			}
			return c.JSON(fiber.Map{"success": true, "data": items})
		})
	}
}
