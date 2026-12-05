package class_promotion

import (
	"github.com/gofiber/fiber/v2"
	"github.com/sso/sso-be/libraries/middleware"
	"github.com/sso/sso-be/sso/module/class_promotion/delivery/http"
	"github.com/sso/sso-be/sso/module/class_promotion/repository/postgresql"
	"github.com/sso/sso-be/sso/module/class_promotion/usecase"
	"go.uber.org/fx"
)

var Module = fx.Options(
	fx.Provide(
		postgresql.NewRepository,
		usecase.NewUseCase,
		http.NewHandler,
	),
	fx.Invoke(registerRoutes),
)

func registerRoutes(h *http.Handler, app *fiber.App, authMw *middleware.AuthorizationMiddleware) {
	h.RegisterRoutes(app, authMw)
}
