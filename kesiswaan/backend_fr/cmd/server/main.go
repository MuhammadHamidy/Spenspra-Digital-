package main

import (
	"bufio"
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
	"github.com/spenspra/kesiswaan-be/internal/ekskul"
	"github.com/spenspra/kesiswaan-be/internal/executive"
	"github.com/spenspra/kesiswaan-be/internal/jurnalnilai"
	"github.com/spenspra/kesiswaan-be/internal/kebiasaan"
	"github.com/spenspra/kesiswaan-be/internal/ketertiban"
	kurikulumAI "github.com/spenspra/kesiswaan-be/internal/kurikulum/ai"
	kurikulumHTTP "github.com/spenspra/kesiswaan-be/internal/kurikulum/delivery/http"
	kurikulumDomain "github.com/spenspra/kesiswaan-be/internal/kurikulum/domain"
	kurikulumRepo "github.com/spenspra/kesiswaan-be/internal/kurikulum/repository/postgresql"
	kurikulumUsecase "github.com/spenspra/kesiswaan-be/internal/kurikulum/usecase"
	"github.com/spenspra/kesiswaan-be/internal/middleware"
	parentwaHTTP "github.com/spenspra/kesiswaan-be/internal/parentwa/delivery/http"
	parentwaGateway "github.com/spenspra/kesiswaan-be/internal/parentwa/gateway"
	parentwaRepo "github.com/spenspra/kesiswaan-be/internal/parentwa/repository/postgresql"
	parentwaUsecase "github.com/spenspra/kesiswaan-be/internal/parentwa/usecase"
	presensiHTTP "github.com/spenspra/kesiswaan-be/internal/presensi/delivery/http"
	presensiDomain "github.com/spenspra/kesiswaan-be/internal/presensi/domain"
	presensiRepo "github.com/spenspra/kesiswaan-be/internal/presensi/repository/postgresql"
	presensiUsecase "github.com/spenspra/kesiswaan-be/internal/presensi/usecase"
	"github.com/spenspra/kesiswaan-be/internal/qrsession"
	"github.com/spenspra/kesiswaan-be/internal/sikap"
	"github.com/spenspra/kesiswaan-be/internal/ssoclient"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

func loadDotEnvFiles(paths ...string) {
	for _, p := range paths {
		f, err := os.Open(p)
		if err != nil {
			continue
		}
		scanner := bufio.NewScanner(f)
		for scanner.Scan() {
			line := strings.TrimSpace(scanner.Text())
			if line == "" || strings.HasPrefix(line, "#") {
				continue
			}
			line = strings.TrimPrefix(line, "export ")
			idx := strings.IndexByte(line, '=')
			if idx <= 0 {
				continue
			}
			key := strings.TrimSpace(line[:idx])
			val := strings.TrimSpace(line[idx+1:])
			if len(val) >= 2 && ((val[0] == '"' && val[len(val)-1] == '"') || (val[0] == '\'' && val[len(val)-1] == '\'')) {
				val = val[1 : len(val)-1]
			}
			if key != "" && strings.TrimSpace(os.Getenv(key)) == "" {
				_ = os.Setenv(key, val)
			}
		}
		if err := scanner.Err(); err != nil {
			log.Printf("peringatan membaca file env %s: %v", p, err)
		}
		_ = f.Close()
	}
}

type kurikulumMeetingAdapter struct {
	uc kurikulumDomain.UseCase
}

type jurnalNilaiRaporSyncAdapter struct {
	client *ssoclient.Client
}

func (a *jurnalNilaiRaporSyncAdapter) SyncGradeDetails(ctx context.Context, payload jurnalnilai.RaporSyncPayload) error {
	items := make([]ssoclient.RaporGradeDetailSyncItem, 0, len(payload.Items))
	for _, it := range payload.Items {
		items = append(items, ssoclient.RaporGradeDetailSyncItem{
			StudentID:     it.StudentID,
			StudentNISN:   it.StudentNISN,
			StudentName:   it.StudentName,
			ClassName:     it.ClassName,
			ComponentCode: it.ComponentCode,
			ItemLabel:     it.ItemLabel,
			Score:         it.Score,
			SourceRefID:   it.SourceRefID,
		})
	}
	return a.client.SyncGradeDetailsToRapor(ctx, ssoclient.RaporGradeSyncRequest{
		AcademicYear: payload.AcademicYear,
		Semester:     payload.Semester,
		SubjectCode:  payload.SubjectCode,
		SubjectName:  payload.SubjectName,
		ClassName:    payload.ClassName,
		TeacherID:    payload.TeacherID,
		TeacherName:  payload.TeacherName,
		Items:        items,
	})
}

func (a *jurnalNilaiRaporSyncAdapter) DeleteSyncedGradeSource(ctx context.Context, sourceRefID, studentID string) error {
	return a.client.DeleteSyncedGradeSourceInRapor(ctx, sourceRefID, studentID)
}

func (a *kurikulumMeetingAdapter) ListApprovedModuleMeetings(
	ctx context.Context,
	subjectCode, subjectName, gradeLevel, academicYear, semester, teacherID string,
) ([]presensiDomain.ApprovedModuleMeetingRef, error) {
	items, err := a.uc.ListApprovedModuleMeetings(ctx, kurikulumDomain.ApprovedMeetingFilter{
		SubjectCode:  subjectCode,
		SubjectName:  subjectName,
		GradeLevel:   gradeLevel,
		AcademicYear: academicYear,
		Semester:     semester,
		TeacherID:    teacherID,
	})
	if err != nil {
		return nil, err
	}
	out := make([]presensiDomain.ApprovedModuleMeetingRef, 0, len(items))
	for _, it := range items {
		out = append(out, presensiDomain.ApprovedModuleMeetingRef{
			DocumentID:             it.DocumentID,
			DocumentTitle:          it.DocumentTitle,
			DocType:                it.DocType,
			Version:                it.Version,
			SubjectCode:            it.SubjectCode,
			SubjectName:            it.SubjectName,
			GradeLevel:             it.GradeLevel,
			AcademicYear:           it.AcademicYear,
			Semester:               it.Semester,
			TeacherID:              it.TeacherID,
			TeacherName:            it.TeacherName,
			PrincipalSignatureCode: it.PrincipalSignatureCode,
			MeetingID:              it.MeetingID,
			MeetingNumber:          it.MeetingNumber,
			JP:                     it.JP,
			DurationMinutes:        it.DurationMinutes,
			ATPRowID:               it.ATPRowID,
			ATPMateri:              it.ATPMateri,
			ATPTP:                  it.ATPTP,
			Focus:                  it.Focus,
			Objective:              it.Objective,
			Material:               it.Material,
			Activities:             it.Activities,
			Pendahuluan:            it.Pendahuluan,
			IntiMemahami:           it.IntiMemahami,
			IntiMengaplikasi:       it.IntiMengaplikasi,
			IntiMerefleksi:         it.IntiMerefleksi,
			Penutup:                it.Penutup,
			Assessment:             it.Assessment,
		})
	}
	return out, nil
}

func main() {
	loadDotEnvFiles(".env", "../.env", "../../.env", "../../../.env", "../../../../.env")

	pgURL := strings.TrimSpace(os.Getenv("APP_POSTGRES_URL"))
	if pgURL == "" {
		pgURL = "postgres://user:change-me@localhost:5432/presdig_kesiswaan?sslmode=disable"
	}

	gormLogger := logger.New(
		log.New(os.Stdout, "\r\n", log.LstdFlags),
		logger.Config{
			SlowThreshold:             1 * time.Second,
			LogLevel:                  logger.Warn,
			IgnoreRecordNotFoundError: true,
			Colorful:                  false,
		},
	)
	db, err := gorm.Open(postgres.Open(pgURL), &gorm.Config{
		Logger: gormLogger,
	})
	if err != nil {
		log.Fatalf("gagal terhubung ke database presdig_kesiswaan: %v", err)
	}
	if sqlDB, sqlErr := db.DB(); sqlErr == nil {
		sqlDB.SetMaxIdleConns(5)
		sqlDB.SetMaxOpenConns(20)
		sqlDB.SetConnMaxLifetime(30 * time.Minute)
		sqlDB.SetConnMaxIdleTime(5 * time.Minute)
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
		ReadTimeout:    30 * time.Second,
		WriteTimeout:   120 * time.Second,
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

	sikapRepo := sikap.NewRepository(db)
	sikapUC := sikap.NewUseCase(sikapRepo)
	sikapHandler := sikap.NewHandler(sikapUC)
	sikapHandler.RegisterRoutes(app, authMw)

	kebiasaanRepo := kebiasaan.NewRepository(db)
	kebiasaanUC := kebiasaan.NewUseCase(kebiasaanRepo, ssoClient)
	kebiasaanHandler := kebiasaan.NewHandler(kebiasaanUC)
	kebiasaanHandler.RegisterRoutes(app, authMw)

	jurnalNilaiRepo := jurnalnilai.NewRepository(db)
	jurnalNilaiUC := jurnalnilai.NewUseCaseWithSync(jurnalNilaiRepo, &jurnalNilaiRaporSyncAdapter{client: ssoClient})
	jurnalNilaiHandler := jurnalnilai.NewHandler(jurnalNilaiUC)
	jurnalNilaiHandler.RegisterRoutes(app, authMw)

	ekskulRepo := ekskul.NewRepository(db)
	ekskulUC := ekskul.NewUseCase(ekskulRepo)
	ekskulHandler := ekskul.NewHandler(ekskulUC)
	ekskulHandler.RegisterRoutes(app, authMw)

	waGateway := parentwaGateway.NewFonnteGateway()

	bkCipher := bk.NewFieldCipherFromEnv()
	if !bkCipher.Enabled() {
		log.Printf("PERINGATAN: BK_ENCRYPTION_KEY belum diatur; data sensitif BK disimpan tanpa enkripsi kolom.")
	}
	bkRepo := bk.NewRepositoryWithCipher(db, bkCipher)
	bkAI := bk.NewGeminiClientFromEnv()
	if bkAI.Enabled() {
		log.Printf("[BK AI] aktif: provider=gemini model=%s", bkAI.Model())
	} else {
		log.Printf("[BK AI] PERINGATAN: BK_GEMINI_API_KEY/GEMINI_API_KEY kosong; Chatbot BK berjalan dalam mode fallback lokal")
	}
	bkUC := bk.NewUseCaseWithDeps(bkRepo, bkAI, ssoClient, waGateway)
	bkHandler := bk.NewHandler(bkUC)
	bkHandler.RegisterRoutes(app, authMw)
	bk.StartRetentionWorker(context.Background(), bkUC)

	// Rekap & WA Orang Tua + Worker
	waRepo := parentwaRepo.NewRepository(db, ssoClient)
	waUC := parentwaUsecase.NewUseCase(waRepo, waGateway, redisClient)
	waHandler := parentwaHTTP.NewParentWAHandler(waUC)
	waHandler.RegisterRoutes(app, authMw)
	parentwaUsecase.StartBackgroundWorkers(context.Background(), waUC, redisClient)

	// Perangkat Pembelajaran + Upload/Ekspor + Monitoring (Gemini hanya untuk Chatbot BK)
	kurRepo := kurikulumRepo.NewRepository(db)
	kurAI := kurikulumAI.NewLocalOnlyProvider()
	log.Printf("[Kurikulum AI] Gemini dinonaktifkan (AI Gemini hanya digunakan untuk Chatbot Bimbingan Konseling); berjalan dalam mode lokal (0 token)")
	kurUC := kurikulumUsecase.NewUseCase(kurRepo, kurAI, ssoClient, waGateway, redisClient)
	kurHandler := kurikulumHTTP.NewKurikulumHandler(kurUC)
	kurHandler.RegisterRoutes(app, authMw)

	// Presensi Mapel per JP, Jadwal, Guru Piket, Jurnal Mengajar, & Usulan Walas
	presRepo := presensiRepo.NewRepository(db, ssoClient)
	presUC := presensiUsecase.NewUseCaseWithMeetingProvider(presRepo, &kurikulumMeetingAdapter{uc: kurUC})
	presHandler := presensiHTTP.NewLessonPresensiHandlerWithDocs(presUC, sikapUC, jurnalNilaiUC, ssoClient)
	presHandler.RegisterRoutes(app, authMw)

	// Sesi QR Presensi Kelas
	qrHandler := qrsession.NewHandler(db, ssoClient)
	qrHandler.RegisterRoutes(app, authMw)

	// Ringkasan Eksekutif & Laporan PDF Kepala Sekolah (Read-Only)
	execHandler := executive.NewHandler(db, ssoClient)
	execHandler.RegisterRoutes(app, authMw)

	port := strings.TrimSpace(os.Getenv("APP_PORT"))
	if port == "" {
		port = "8080"
	}
	log.Printf("kesiswaan-api listening on :%s", port)
	log.Fatal(app.Listen(":" + port))
}
