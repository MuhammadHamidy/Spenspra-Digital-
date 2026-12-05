package main

import (
	"log"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/cors"
	"github.com/redis/go-redis/v9"
	"github.com/spenspra/kesiswaan-be/internal/bk"
	"github.com/spenspra/kesiswaan-be/internal/middleware"
	"github.com/spenspra/kesiswaan-be/internal/tatib"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

func main() {
	pgURL := strings.TrimSpace(os.Getenv("APP_POSTGRES_URL"))
	if pgURL == "" {
		pgURL = "postgres://user:change-me@localhost:5432/presdig_kesiswaan?sslmode=disable"
	}

	db, err := gorm.Open(postgres.Open(pgURL), &gorm.Config{})
	if err != nil {
		log.Fatalf("gagal terhubung ke database presdig_kesiswaan: %v", err)
	}

	var redisClient redis.UniversalClient
	redisAddr := strings.TrimSpace(os.Getenv("APP_REDIS_ADDRESS"))
	if redisAddr != "" {
		redisDB := 4
		if dbEnv := strings.TrimSpace(os.Getenv("APP_REDIS_DB")); dbEnv != "" {
			if parsed, pErr := strconv.Atoi(dbEnv); pErr == nil {
				redisDB = parsed
			}
		}
		redisClient = redis.NewClient(&redis.Options{
			Addr:     redisAddr,
			Password: strings.TrimSpace(os.Getenv("APP_REDIS_PASSWORD")),
			DB:       redisDB,
		})
	}

	app := fiber.New(fiber.Config{
		AppName:        "Spenspra Kesiswaan & BK API",
		ReadTimeout:    15 * time.Second,
		WriteTimeout:   15 * time.Second,
		ReadBufferSize: 32 * 1024,
	})

	app.Use(cors.New(cors.Config{
		AllowOrigins:     "*",
		AllowHeaders:     "Origin, Content-Type, Accept, Authorization, X-User-Id",
		AllowMethods:     "GET, POST, PUT, DELETE, OPTIONS",
		AllowCredentials: false,
	}))

	app.Get("/health", func(c *fiber.Ctx) error {
		return c.JSON(fiber.Map{"status": "ok", "service": "kesiswaan"})
	})

	authMw := middleware.NewAuthMiddleware(redisClient)
	tatibRepo := tatib.NewRepository(db)
	tatibUC := tatib.NewUseCase(tatibRepo)
	tatibHandler := tatib.NewHandler(tatibUC)
	tatibHandler.RegisterRoutes(app, authMw)

	bkRepo := bk.NewRepository(db)
	bkUC := bk.NewUseCase(bkRepo, bk.NewGeminiClientFromEnv())
	bkHandler := bk.NewHandler(bkUC)
	bkHandler.RegisterRoutes(app, authMw)

	port := strings.TrimSpace(os.Getenv("APP_PORT"))
	if port == "" {
		port = "8080"
	}
	log.Printf("kesiswaan-api listening on :%s", port)
	log.Fatal(app.Listen(":" + port))
}
