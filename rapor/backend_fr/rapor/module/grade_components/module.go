package grade_components

import (
	gofiber "github.com/gofiber/fiber/v2"
	"github.com/rapor/rapor-be/libraries/middleware"
	"github.com/rapor/rapor-be/rapor/module/grade_components/delivery/http"
	"github.com/rapor/rapor-be/rapor/module/grade_components/repository/postgresql"
	"github.com/rapor/rapor-be/rapor/module/grade_components/usecase"
	"go.uber.org/fx"
)

var Module = fx.Options(
	fx.Provide(
		postgresql.NewRepository,
		usecase.NewUseCase,
		http.NewGradeComponentHandler,
	),
	fx.Invoke(registerRoutes),
)

func registerRoutes(h *http.GradeComponentHandler, app *gofiber.App, authMw *middleware.AuthorizationMiddleware) {
	h.RegisterRoutes(app, authMw)
}
