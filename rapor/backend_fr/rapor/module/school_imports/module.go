package school_imports

import (
	gofiber "github.com/gofiber/fiber/v2"
	"github.com/rapor/rapor-be/libraries/middleware"
	"github.com/rapor/rapor-be/rapor/module/school_imports/delivery/http"
	"github.com/rapor/rapor-be/rapor/module/school_imports/usecase"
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
