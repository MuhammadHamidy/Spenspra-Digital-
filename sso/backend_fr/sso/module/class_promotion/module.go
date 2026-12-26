package class_promotion

import (
	"github.com/gofiber/fiber/v2"
	"github.com/sso/sso-be/libraries/middleware"
	"github.com/sso/sso-be/sso/module/class_promotion/delivery/http"
	"github.com/sso/sso-be/sso/module/class_promotion/repository/postgresql"
	"github.com/sso/sso-be/sso/module/class_promotion/usecase"
	schoolatthttp "github.com/sso/sso-be/sso/module/school_attendances/delivery/http"
	schoolpeoplehttp "github.com/sso/sso-be/sso/module/school_people/delivery/http"
	"go.uber.org/fx"
)

var Module = fx.Options(
	fx.Provide(
		postgresql.NewRepository,
		usecase.NewUseCase,
		http.NewHandler,
	),
	fx.Invoke(registerRoutes),
)

type registerRoutesParams struct {
	fx.In
	Handler           *http.Handler
	App               *fiber.App
	AuthMw            *middleware.AuthorizationMiddleware
	PeopleHandler     *schoolpeoplehttp.Handler             `optional:"true"`
	AttendanceHandler *schoolatthttp.SchoolAttendanceHandler `optional:"true"`
}

func registerRoutes(p registerRoutesParams) {
	if p.PeopleHandler != nil {
		p.Handler.SetCacheInvalidators(p.PeopleHandler.InvalidateListCache)
	}
	if p.AttendanceHandler != nil {
		p.Handler.SetCacheInvalidators(p.AttendanceHandler.InvalidateClassesCache)
	}
	p.Handler.RegisterRoutes(p.App, p.AuthMw)
}
