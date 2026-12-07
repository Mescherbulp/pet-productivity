package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/go-chi/chi/v5"
	chi_middleware "github.com/go-chi/chi/v5/middleware"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/mescherbulp/pet-productivity/internal/config"
	delivery "github.com/mescherbulp/pet-productivity/internal/delivery/http"
	"github.com/mescherbulp/pet-productivity/internal/delivery/http/middleware"
	"github.com/mescherbulp/pet-productivity/internal/repository/postgres"
	"github.com/mescherbulp/pet-productivity/internal/usecase"

	// Встраиваем базу часовых поясов, чтобы time.LoadLocation работал в Alpine-образе
	_ "time/tzdata"
)

func main() {
	// 1. Загружаем конфигурацию
	cfg := config.LoadConfig()

	// 2. Подключаемся к PostgreSQL через пул соединений (pgxpool)
	ctx := context.Background()
	dbPool, err := pgxpool.New(ctx, cfg.PGURL)
	if err != nil {
		log.Fatalf("Unable to create connection pool: %v\n", err)
	}
	defer dbPool.Close()

	// Проверяем, что БД реально доступна
	if err := dbPool.Ping(ctx); err != nil {
		log.Fatalf("Unable to ping database: %v\n", err)
	}
	log.Println("Connected to PostgreSQL!")

	// 3. Инициализируем слои (Dependency Injection)
	// postgres.New() сгенерирован sqlc
	repo := postgres.New(dbPool)
	authUC := usecase.NewAuthUseCase(repo, cfg.JWTSecret)
	authHandler := delivery.NewAuthHandler(authUC, cfg.CookieSecure)

	// Инициализируем аналитику
	analyticsUC := usecase.NewAnalyticsUseCase(repo)
	analyticsHandler := delivery.NewAnalyticsHandler(analyticsUC)

	// Инициализируем финансы
	financeUC := usecase.NewFinanceUseCase(repo)
	financeHandler := delivery.NewFinanceHandler(financeUC)

	// Инициализируем помидоры
	pomodoroUC := usecase.NewPomodoroUseCase(repo)
	pomodoroHandler := delivery.NewPomodoroHandler(pomodoroUC)

	// Инициализируем привычки
	habitUC := usecase.NewHabitUseCase(repo)
	habitHandler := delivery.NewHabitHandler(habitUC)

	// Инициализируем бюджеты по тегам
	budgetUC := usecase.NewBudgetUseCase(repo)
	budgetHandler := delivery.NewBudgetHandler(budgetUC)

	// 4. Настраиваем роутер (chi)
	r := chi.NewRouter()
	r.Use(chi_middleware.Logger) // Обрати внимание: встроенный мидлварь chi я тут назвал chi_middleware (или просто middleware, если импорты не конфликтуют)
	r.Use(chi_middleware.Recoverer)

	// Публичные роуты (доступны всем)
	r.Get("/healthz", func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
		defer cancel()

		if err := dbPool.Ping(ctx); err != nil {
			http.Error(w, "database unavailable", http.StatusServiceUnavailable)
			return
		}

		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte("ok"))
	})

	authHandler.RegisterRoutes(r)

	// --- Защищенные роуты ---
	r.Group(func(r chi.Router) {
		// Навешиваем нашу проверку JWT токена
		r.Use(middleware.AuthMiddleware(cfg.JWTSecret))

		r.Get("/auth/me", authHandler.Me)

		r.Route("/analytics", func(r chi.Router) {
			analyticsHandler.RegisterRoutes(r)
		})

		// Все роуты внутри этого блока требуют авторизации
		r.Route("/finance", func(r chi.Router) {
			financeHandler.RegisterRoutes(r)
			budgetHandler.RegisterRoutes(r)
		})

		r.Route("/pomodoro", func(r chi.Router) {
			pomodoroHandler.RegisterRoutes(r)
		})

		r.Route("/habits", func(r chi.Router) {
			habitHandler.RegisterRoutes(r)
		})

	})

	// 5. Запускаем HTTP сервер с Graceful Shutdown
	srv := &http.Server{
		Addr:              ":" + cfg.HTTPPort,
		Handler:           r,
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      60 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	// Запускаем сервер в отдельной горутине
	go func() {
		log.Printf("Starting server on port %s", cfg.HTTPPort)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("listen: %s\n", err)
		}
	}()

	// Ждем сигнал от ОС (Ctrl+C или сигнал от Docker/Kubernetes)
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit
	log.Println("Shutting down server...")

	// Даем серверу 5 секунд на завершение текущих запросов
	ctxShutdown, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := srv.Shutdown(ctxShutdown); err != nil {
		log.Fatalf("Server forced to shutdown: %v", err)
	}

	log.Println("Server exiting")
}
