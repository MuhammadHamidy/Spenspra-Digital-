package school_imports

import (
	gofiber "github.com/gofiber/fiber/v2"
	"github.com/sso/sso-be/libraries/middleware"
	"github.com/sso/sso-be/sso/module/school_imports/delivery/http"
	"github.com/sso/sso-be/sso/module/school_imports/usecase"
	"go.uber.org/fx"
)

var Module = fx.Options(
	fx.Provide(
		usecase.NewUseCase,
		http.NewSchoolImportHandler,
	),
	fx.Invoke(registerRoutes),
)

func registerRoutes(h *http.SchoolImportHandler, app *gofiber.App, authMw *middleware.AuthorizationMiddleware) {
	h.RegisterRoutes(app, authMw)
}
