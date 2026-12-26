package banners

import (
	"github.com/facerec/facerec-be/facerec/module/banners/delivery/http"
	"github.com/facerec/facerec-be/facerec/module/banners/repository/postgresql"
	"github.com/facerec/facerec-be/facerec/module/banners/usecase"
	gofiber "github.com/gofiber/fiber/v2"
	"go.uber.org/fx"
)

var Module = fx.Options(
	fx.Provide(
		postgresql.NewRepository,
		usecase.NewUseCase,
		http.NewBannerHandler,
	),
	fx.Invoke(registerRoutes),
)

func registerRoutes(h *http.BannerHandler, app *gofiber.App) {
	h.RegisterRoutes(app)
}
