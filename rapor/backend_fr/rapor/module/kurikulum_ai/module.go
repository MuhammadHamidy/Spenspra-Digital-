package kurikulum_ai

import (
	gofiber "github.com/gofiber/fiber/v2"
	"github.com/rapor/rapor-be/libraries/middleware"
	"github.com/rapor/rapor-be/rapor/module/kurikulum_ai/ai"
	"github.com/rapor/rapor-be/rapor/module/kurikulum_ai/delivery/http"
	"github.com/rapor/rapor-be/rapor/module/kurikulum_ai/repository/postgresql"
	"github.com/rapor/rapor-be/rapor/module/kurikulum_ai/usecase"
	"go.uber.org/fx"
)

var Module = fx.Options(
	fx.Provide(
		ai.NewLocalOnlyProvider,
		postgresql.NewRepository,
		usecase.NewUseCase,
		http.NewKurikulumHandler,
	),
	fx.Invoke(registerRoutes),
)

func registerRoutes(h *http.KurikulumHandler, app *gofiber.App, authMw *middleware.AuthorizationMiddleware) {
	h.RegisterRoutes(app, authMw)
}
