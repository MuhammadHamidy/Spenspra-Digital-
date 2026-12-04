package literary_works

import (
	"github.com/facerec/facerec-be/facerec/module/literary_works/delivery/http"
	"github.com/facerec/facerec-be/facerec/module/literary_works/repository/postgresql"
	"github.com/facerec/facerec-be/facerec/module/literary_works/usecase"
	gofiber "github.com/gofiber/fiber/v2"
	"go.uber.org/fx"
)

var Module = fx.Options(
	fx.Provide(
		postgresql.NewRepository,
		usecase.NewUseCase,
		http.NewLiteraryWorkHandler,
	),
	fx.Invoke(registerRoutes),
)

func registerRoutes(h *http.LiteraryWorkHandler, app *gofiber.App) {
	h.RegisterRoutes(app)
}
