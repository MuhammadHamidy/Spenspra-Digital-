package academic_calendar

import (
	"github.com/gofiber/fiber/v2"
	"github.com/sso/sso-be/libraries/middleware"
	"github.com/sso/sso-be/sso/module/academic_calendar/delivery/http"
	"github.com/sso/sso-be/sso/module/academic_calendar/repository/postgresql"
	"github.com/sso/sso-be/sso/module/academic_calendar/usecase"
	"go.uber.org/fx"
)

var Module = fx.Options(
	fx.Provide(
		postgresql.NewRepository,
		usecase.NewUseCase,
		http.NewAcademicCalendarHandler,
	),
	fx.Invoke(registerRoutes),
)

func registerRoutes(h *http.AcademicCalendarHandler, app *fiber.App, authMw *middleware.AuthorizationMiddleware) {
	h.RegisterRoutes(app, authMw)
}
