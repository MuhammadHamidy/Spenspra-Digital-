package school_attendances

import (
	gofiber "github.com/gofiber/fiber/v2"
	"github.com/rapor/rapor-be/libraries/middleware"
	"github.com/rapor/rapor-be/rapor/module/school_attendances/delivery/http"
	"github.com/rapor/rapor-be/rapor/module/school_attendances/repository/postgresql"
	"github.com/rapor/rapor-be/rapor/module/school_attendances/usecase"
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
