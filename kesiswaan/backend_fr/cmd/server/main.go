package main

import (
	"context"
	"log"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/cors"
	"github.com/redis/go-redis/v9"
	"github.com/spenspra/kesiswaan-be/internal/bk"
	"github.com/spenspra/kesiswaan-be/internal/ketertiban"
	kurikulumAI "github.com/spenspra/kesiswaan-be/internal/kurikulum/ai"
	kurikulumHTTP "github.com/spenspra/kesiswaan-be/internal/kurikulum/delivery/http"
	kurikulumRepo "github.com/spenspra/kesiswaan-be/internal/kurikulum/repository/postgresql"
	kurikulumUsecase "github.com/spenspra/kesiswaan-be/internal/kurikulum/usecase"
	"github.com/spenspra/kesiswaan-be/internal/middleware"
	parentwaHTTP "github.com/spenspra/kesiswaan-be/internal/parentwa/delivery/http"
	parentwaGateway "github.com/spenspra/kesiswaan-be/internal/parentwa/gateway"
	parentwaRepo "github.com/spenspra/kesiswaan-be/internal/parentwa/repository/postgresql"
	parentwaUsecase "github.com/spenspra/kesiswaan-be/internal/parentwa/usecase"
	presensiHTTP "github.com/spenspra/kesiswaan-be/internal/presensi/delivery/http"
	presensiRepo "github.com/spenspra/kesiswaan-be/internal/presensi/repository/postgresql"
	presensiUsecase "github.com/spenspra/kesiswaan-be/internal/presensi/usecase"
	"github.com/spenspra/kesiswaan-be/internal/qrsession"
	"github.com/spenspra/kesiswaan-be/internal/ssoclient"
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
		BodyLimit:      20 * 1024 * 1024,
		ReadBufferSize: 32 * 1024,
	})

	app.Use(cors.New(cors.Config{
		AllowOriginsFunc: middleware.IsAllowedCORSOrigin,
		AllowHeaders:     "Origin, Content-Type, Accept, Authorization, X-User-Id",
		AllowMethods:     "GET, POST, PUT, PATCH, DELETE, OPTIONS",
		AllowCredentials: true,
	}))

	app.Get("/health", func(c *fiber.Ctx) error {
		return c.JSON(fiber.Map{"status": "ok", "service": "kesiswaan"})
	})

	authMw := middleware.NewAuthMiddleware(redisClient)
	ssoClient := ssoclient.NewClient()
	authMw.RegisterSessionRoutes(app, ssoClient)

	ketertibanRepo := ketertiban.NewRepository(db)
	ketertibanUC := ketertiban.NewUseCase(ketertibanRepo)
	ketertibanHandler := ketertiban.NewHandler(ketertibanUC)
	ketertibanHandler.RegisterRoutes(app, authMw)

	waGateway := parentwaGateway.NewFonnteGateway()

	bkCipher := bk.NewFieldCipherFromEnv()
	if !bkCipher.Enabled() {
		log.Printf("PERINGATAN: BK_ENCRYPTION_KEY belum diatur; data sensitif BK disimpan tanpa enkripsi kolom.")
	}
	bkRepo := bk.NewRepositoryWithCipher(db, bkCipher)
	bkUC := bk.NewUseCaseWithDeps(bkRepo, bk.NewGeminiClientFromEnv(), ssoClient, waGateway)
	bkHandler := bk.NewHandler(bkUC)
	bkHandler.RegisterRoutes(app, authMw)
	bk.StartRetentionWorker(context.Background(), bkUC)

	// Rekap & WA Orang Tua + Worker
	waRepo := parentwaRepo.NewRepository(db, ssoClient)
	waUC := parentwaUsecase.NewUseCase(waRepo, waGateway, redisClient)
	waHandler := parentwaHTTP.NewParentWAHandler(waUC)
	waHandler.RegisterRoutes(app, authMw)
	parentwaUsecase.StartBackgroundWorkers(context.Background(), waUC, redisClient)

	// Perangkat Pembelajaran & AI + Upload/Ekspor + Monitoring
	kurRepo := kurikulumRepo.NewRepository(db)
	kurAI := kurikulumAI.NewGeminiProvider()
	kurUC := kurikulumUsecase.NewUseCase(kurRepo, kurAI, ssoClient, waGateway, redisClient)
	kurHandler := kurikulumHTTP.NewKurikulumHandler(kurUC)
	kurHandler.RegisterRoutes(app, authMw)

	// Presensi Mapel per JP, Jadwal, Guru Piket, Jurnal Mengajar, & Usulan Walas
	presRepo := presensiRepo.NewRepository(db, ssoClient)
	presUC := presensiUsecase.NewUseCase(presRepo)
	presHandler := presensiHTTP.NewLessonPresensiHandler(presUC)
	presHandler.RegisterRoutes(app, authMw)

	// Sesi QR Presensi Kelas
	qrHandler := qrsession.NewHandler(db, ssoClient)
	qrHandler.RegisterRoutes(app, authMw)

	port := strings.TrimSpace(os.Getenv("APP_PORT"))
	if port == "" {
		port = "8080"
	}
	log.Printf("kesiswaan-api listening on :%s", port)
	log.Fatal(app.Listen(":" + port))
}
