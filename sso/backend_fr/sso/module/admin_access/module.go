package admin_access

import (
	"github.com/gofiber/fiber/v2"
	"github.com/sso/sso-be/libraries/middleware"
	"github.com/sso/sso-be/sso/module/admin_access/delivery/http"
	"github.com/sso/sso-be/sso/module/admin_access/repository/postgresql"
	"github.com/sso/sso-be/sso/module/admin_access/usecase"
	"go.uber.org/fx"
)

var Module = fx.Options(
	fx.Provide(
		postgresql.NewRepository,
		usecase.NewUseCase,
		http.NewAdminAccessHandler,
	),
	fx.Invoke(registerRoutes),
)

func registerRoutes(h *http.AdminAccessHandler, app *fiber.App, authMw *middleware.AuthorizationMiddleware) {
	h.RegisterRoutes(app, authMw)
}
