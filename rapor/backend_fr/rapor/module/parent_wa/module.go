package parent_wa

import (
	gofiber "github.com/gofiber/fiber/v2"
	"github.com/rapor/rapor-be/libraries/middleware"
	"github.com/rapor/rapor-be/rapor/module/parent_wa/delivery/http"
	"github.com/rapor/rapor-be/rapor/module/parent_wa/gateway"
	"github.com/rapor/rapor-be/rapor/module/parent_wa/repository/postgresql"
	"github.com/rapor/rapor-be/rapor/module/parent_wa/usecase"
	"go.uber.org/fx"
)

var Module = fx.Options(
	fx.Provide(
		gateway.NewFonnteGateway,
		postgresql.NewRepository,
		usecase.NewUseCase,
		http.NewParentWAHandler,
	),
	fx.Invoke(registerRoutes),
	fx.Invoke(usecase.StartBackgroundWorkers),
)

func registerRoutes(h *http.ParentWAHandler, app *gofiber.App, authMw *middleware.AuthorizationMiddleware) {
	h.RegisterRoutes(app, authMw)
}
