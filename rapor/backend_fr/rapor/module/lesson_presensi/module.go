package lesson_presensi

import (
	gofiber "github.com/gofiber/fiber/v2"
	"github.com/rapor/rapor-be/libraries/middleware"
	"github.com/rapor/rapor-be/rapor/module/lesson_presensi/delivery/http"
	"github.com/rapor/rapor-be/rapor/module/lesson_presensi/repository/postgresql"
	"github.com/rapor/rapor-be/rapor/module/lesson_presensi/usecase"
	"go.uber.org/fx"
)

var Module = fx.Options(
	fx.Provide(
		postgresql.NewRepository,
		usecase.NewUseCase,
		http.NewLessonPresensiHandler,
	),
	fx.Invoke(registerRoutes),
)

func registerRoutes(h *http.LessonPresensiHandler, app *gofiber.App, authMw *middleware.AuthorizationMiddleware) {
	h.RegisterRoutes(app, authMw)
}
