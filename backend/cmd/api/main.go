package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/renwxyz/carden-api/config"
	"github.com/renwxyz/carden-api/internal/modules/analytics"
	"github.com/renwxyz/carden-api/internal/modules/auth"
	"github.com/renwxyz/carden-api/internal/modules/card"
	"github.com/renwxyz/carden-api/internal/modules/media"
	"github.com/renwxyz/carden-api/internal/modules/subscription"
	"github.com/renwxyz/carden-api/internal/modules/theme"
	"github.com/renwxyz/carden-api/internal/modules/user"
	"github.com/renwxyz/carden-api/internal/pkg/database"
	"github.com/renwxyz/carden-api/internal/pkg/jwt"
	"github.com/renwxyz/carden-api/internal/pkg/mailer"
	"github.com/renwxyz/carden-api/internal/pkg/validator"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		slog.Error("failed to load configuration", slog.String("error", err.Error()))
		os.Exit(1)
	}

	logger := newLogger(cfg.IsProduction())
	slog.SetDefault(logger)

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	dbPool, err := database.NewPool(ctx, cfg.DatabaseURL)
	if err != nil {
		logger.Error("failed to connect to PostgreSQL", slog.String("error", err.Error()))
		os.Exit(1)
	}
	defer dbPool.Close()
	logger.Info("connected to PostgreSQL")

	// Core shared services
	jwtManager := jwt.NewManager(cfg.JWTAccessSecret, cfg.JWTAccessTTL, cfg.JWTRefreshTTL)
	val := validator.New()
	mailSender := buildMailer(cfg, logger)
	mediaStorage := buildMediaStorage(cfg)

	// 1. User module
	userRepo := user.NewPostgresRepository(dbPool)
	userService := user.NewService(userRepo, nil, nil)
	userHandler := user.NewHandler(userService, val, logger)

	// 2. Auth module
	authRepo := auth.NewPostgresRepository(dbPool)
	authService := auth.NewService(
		authRepo,
		&authUserStoreAdapter{users: userService},
		jwtManager,
		mailSender,
		cfg.PublicWebURL,
		logger,
	)
	authHandler := auth.NewHandler(authService, val, logger)

	// 3. Theme module
	themeRepo := theme.NewPostgresRepository(dbPool)
	themeService := theme.NewService(themeRepo)
	themeHandler := theme.NewHandler(themeService, val, logger)

	// 4. Subscription & Payment Gateway module
	gatewayRegistry := subscription.NewGatewayRegistry(
		cfg.PaymentProvider,
		subscription.NewMockGateway(cfg.PublicWebURL, cfg.PaymentWebhookSecret),
		subscription.NewMidtransGateway(cfg.PaymentServerKey, cfg.PaymentIsProduction),
		subscription.NewXenditGateway(cfg.PaymentServerKey, cfg.PaymentWebhookSecret),
	)
	subRepo := subscription.NewPostgresRepository(dbPool)
	subService := subscription.NewService(
		subRepo,
		&subscriptionUserPortAdapter{users: userService},
		gatewayRegistry,
		cfg.PublicWebURL,
		logger,
	)
	subHandler := subscription.NewHandler(subService, val, logger)
	userService.SetEntitlementReader(&userEntitlementAdapter{subs: subService})

	// 5. Card module
	cardRepo := card.NewPostgresRepository(dbPool)
	cardService := card.NewService(
		cardRepo,
		&cardThemeReaderAdapter{themes: themeService},
		&cardEntitlementAdapter{subs: subService},
		cfg.PublicWebURL,
	)
	cardHandler := card.NewHandler(cardService, val, logger)
	userService.SetCardUsageReader(&userCardUsageAdapter{cards: cardService})

	// 6. Media module
	cardLookup := &cardLookupAdapter{cards: cardService}
	mediaRepo := media.NewPostgresRepository(dbPool)
	mediaService := media.NewService(mediaRepo, mediaStorage, cardLookup, logger)
	mediaHandler := media.NewHandler(mediaService, logger)

	// 7. Analytics & Admin Overview module
	analyticsRepo := analytics.NewPostgresRepository(dbPool)
	analyticsService := analytics.NewService(
		analyticsRepo,
		cardLookup,
		&platformStatsAdapter{users: userService, cards: cardService, subs: subService},
	)
	analyticsHandler := analytics.NewHandler(analyticsService, val, logger)

	// Start background subscription expiry worker (cancels cleanly on SIGINT/SIGTERM)
	subService.StartExpiryWorker(ctx, 5*time.Minute)

	router := NewRouter(RouterDeps{
		Config:           cfg,
		Logger:           logger,
		JWTManager:       jwtManager,
		HealthCheck:      dbPool.Ping,
		AuthHandler:      authHandler,
		UserHandler:      userHandler,
		ThemeHandler:     themeHandler,
		SubHandler:       subHandler,
		CardHandler:      cardHandler,
		MediaHandler:     mediaHandler,
		AnalyticsHandler: analyticsHandler,
	})

	srv := &http.Server{
		Addr:              ":" + cfg.AppPort,
		Handler:           router,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	errCh := make(chan error, 1)
	go func() {
		logger.Info("starting carden-api server",
			slog.String("port", cfg.AppPort),
			slog.String("env", cfg.AppEnv),
			slog.String("mailer", cfg.MailerDriver),
			slog.String("media_storage", cfg.MediaStorageDriver),
			slog.String("payment_provider", cfg.PaymentProvider),
			slog.Bool("api_docs", cfg.EnableAPIDocs),
		)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			errCh <- err
		}
		close(errCh)
	}()

	select {
	case err := <-errCh:
		if err != nil {
			logger.Error("server error", slog.String("error", err.Error()))
			os.Exit(1)
		}
	case <-ctx.Done():
		logger.Info("shutdown signal received, draining active connections")
	}

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	if err := srv.Shutdown(shutdownCtx); err != nil {
		logger.Error("graceful shutdown failed", slog.String("error", err.Error()))
		os.Exit(1)
	}

	logger.Info("carden-api stopped cleanly")
}

func buildMailer(cfg *config.Config, logger *slog.Logger) mailer.Sender {
	if cfg.MailerDriver == "smtp" {
		return mailer.NewSMTPSender(mailer.SMTPConfig{
			Host: cfg.SMTPHost,
			Port: cfg.SMTPPort,
			User: cfg.SMTPUser,
			Pass: cfg.SMTPPass,
			From: cfg.SMTPFrom,
		})
	}
	return mailer.NewLogSender(logger)
}

func buildMediaStorage(cfg *config.Config) media.Storage {
	if cfg.MediaStorageDriver == "s3" || cfg.MediaStorageDriver == "r2" {
		return media.NewS3Storage(media.S3Config{
			Endpoint:      cfg.S3Endpoint,
			Region:        cfg.S3Region,
			Bucket:        cfg.S3Bucket,
			AccessKeyID:   cfg.S3AccessKeyID,
			SecretKey:     cfg.S3SecretAccessKey,
			PublicBaseURL: cfg.MediaPublicBaseURL,
		})
	}
	return media.NewLocalStorage(cfg.MediaLocalDir, cfg.MediaPublicBaseURL)
}

func newLogger(isProduction bool) *slog.Logger {
	opts := &slog.HandlerOptions{Level: slog.LevelInfo}
	if !isProduction {
		opts.Level = slog.LevelDebug
		return slog.New(slog.NewTextHandler(os.Stdout, opts))
	}
	return slog.New(slog.NewJSONHandler(os.Stdout, opts))
}
