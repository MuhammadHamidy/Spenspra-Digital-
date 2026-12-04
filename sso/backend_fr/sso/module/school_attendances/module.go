package school_attendances

import (
	gofiber "github.com/gofiber/fiber/v2"
	"github.com/sso/sso-be/libraries/middleware"
	"github.com/sso/sso-be/sso/module/school_attendances/delivery/http"
	"github.com/sso/sso-be/sso/module/school_attendances/repository/postgresql"
	"github.com/sso/sso-be/sso/module/school_attendances/usecase"
	"go.uber.org/fx"
)

var Module = fx.Options(
	fx.Provide(
		postgresql.NewRepository,
		usecase.NewUseCase,
		http.NewSchoolAttendanceHandler,
	),
	fx.Invoke(registerRoutes),
)

func registerRoutes(h *http.SchoolAttendanceHandler, app *gofiber.App, authMw *middleware.AuthorizationMiddleware) {
	h.RegisterRoutes(app, authMw)
}
