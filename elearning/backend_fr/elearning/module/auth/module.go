package auth

import (
	"os"
	"strings"

	"github.com/gofiber/fiber/v2"
	"github.com/rapor/rapor-be/rapor/config"
	"github.com/rapor/rapor-be/rapor/module/auth/delivery/http"
	"github.com/rapor/rapor-be/rapor/module/auth/domain"
	"github.com/rapor/rapor-be/rapor/module/auth/mailer"
	"github.com/rapor/rapor-be/rapor/module/auth/repository/postgresql"
	"github.com/rapor/rapor-be/rapor/module/auth/usecase"
	"go.uber.org/fx"
)

var Module = fx.Options(
	fx.Provide(
		mailer.NewMailer,
		fx.Annotate(
			postgresql.NewRepository,
			fx.As(new(domain.AuthRepository)),
		),
		func(repo domain.AuthRepository, appConfig *config.InternalAppConfig, m mailer.Mailer) domain.UseCase {
			secret := ""
			if appConfig != nil {
				secret = strings.TrimSpace(appConfig.JwtSecret)
			}
			if secret == "" {
				secret = strings.TrimSpace(os.Getenv("JWT_SECRET"))
			}
			return usecase.NewUseCase(repo, secret, m)
		},
		http.NewAuthHandler,
	),

	fx.Invoke(registerRoutes),
)

func registerRoutes(h *http.AuthHandler, app *fiber.App) {
	h.RegisterRoutes(app)
}
