package main

import (
	"context"
	"log/slog"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	chimw "github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"

	"github.com/renwxyz/carden-api/config"
	"github.com/renwxyz/carden-api/internal/middleware"
	"github.com/renwxyz/carden-api/internal/modules/analytics"
	"github.com/renwxyz/carden-api/internal/modules/auth"
	"github.com/renwxyz/carden-api/internal/modules/card"
	"github.com/renwxyz/carden-api/internal/modules/media"
	"github.com/renwxyz/carden-api/internal/modules/subscription"
	"github.com/renwxyz/carden-api/internal/modules/theme"
	"github.com/renwxyz/carden-api/internal/modules/user"
	"github.com/renwxyz/carden-api/internal/pkg/apidocs"
	"github.com/renwxyz/carden-api/internal/pkg/jwt"
	"github.com/renwxyz/carden-api/internal/pkg/response"
)

// RouterDeps holds all HTTP handlers and cross-cutting dependencies required to assemble the API router.
type RouterDeps struct {
	Config           *config.Config
	Logger           *slog.Logger
	JWTManager       *jwt.Manager
	HealthCheck      func(ctx context.Context) error
	AuthHandler      *auth.Handler
	UserHandler      *user.Handler
	ThemeHandler     *theme.Handler
	SubHandler       *subscription.Handler
	CardHandler      *card.Handler
	MediaHandler     *media.Handler
	AnalyticsHandler *analytics.Handler
}

// NewRouter constructs the complete production chi router (shared by main.go and HTTP integration tests).
func NewRouter(d RouterDeps) chi.Router {
	router := chi.NewRouter()
	router.Use(chimw.RequestID)
	router.Use(chimw.RealIP)
	router.Use(middleware.SecurityHeaders)
	router.Use(middleware.RequestLogger(d.Logger))
	router.Use(chimw.Recoverer)
	router.Use(chimw.Timeout(30 * time.Second))
	router.Use(cors.Handler(cors.Options{
		AllowedOrigins:   d.Config.CORSAllowedOrigins,
		AllowedMethods:   []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type", "X-Request-ID"},
		ExposedHeaders:   []string{"Link", "Content-Disposition"},
		AllowCredentials: true,
		MaxAge:           300,
	}))

	// Global baseline rate limiter (120 req/min per IP, burst 40)
	globalLimiter := middleware.NewRateLimiter(120, 40)
	router.Use(globalLimiter.Handler)

	// Health check endpoint (used by VPS reverse proxy / uptime monitor)
	router.Get("/healthz", func(w http.ResponseWriter, r *http.Request) {
		if d.HealthCheck != nil {
			pingCtx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
			defer cancel()
			if err := d.HealthCheck(pingCtx); err != nil {
				response.Error(w, http.StatusServiceUnavailable, "DB_UNAVAILABLE", "Database connection check failed", nil)
				return
			}
		}

		response.OK(w, map[string]any{
			"status":  "ok",
			"service": "carden-api",
			"env":     d.Config.AppEnv,
		})
	})

	// Interactive Swagger UI & OpenAPI spec (enabled in dev or when ENABLE_API_DOCS=true)
	if d.Config.EnableAPIDocs {
		apidocs.RegisterRoutes(router, d.Config.OpenAPISpecPath)
	}

	// Serve uploaded files directly when using local disk storage driver
	if d.Config.MediaStorageDriver == "local" {
		fileServer := http.StripPrefix("/uploads/", http.FileServer(http.Dir(d.Config.MediaLocalDir)))
		router.Handle("/uploads/*", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
			fileServer.ServeHTTP(w, r)
		}))
	}

	// Versioned API routes (/api/v1)
	router.Route("/api/v1", func(r chi.Router) {
		r.Get("/ping", func(w http.ResponseWriter, _ *http.Request) {
			response.OK(w, map[string]string{"message": "pong"})
		})

		// Public routes
		d.AuthHandler.RegisterPublicRoutes(r)
		d.ThemeHandler.RegisterPublicRoutes(r)
		d.SubHandler.RegisterPublicRoutes(r)
		d.CardHandler.RegisterPublicRoutes(r)
		d.AnalyticsHandler.RegisterPublicRoutes(r)

		// Authenticated user routes
		r.Group(func(r chi.Router) {
			r.Use(middleware.Authenticate(d.JWTManager))
			d.UserHandler.RegisterProtectedRoutes(r)
			d.SubHandler.RegisterProtectedRoutes(r)
			d.CardHandler.RegisterProtectedRoutes(r)
			d.MediaHandler.RegisterProtectedRoutes(r)
			d.AnalyticsHandler.RegisterProtectedRoutes(r)
		})

		// Administrator routes
		r.Route("/admin", func(r chi.Router) {
			r.Use(middleware.Authenticate(d.JWTManager))
			r.Use(middleware.RequireAdmin)
			d.AnalyticsHandler.RegisterAdminRoutes(r)
			d.UserHandler.RegisterAdminRoutes(r)
			d.ThemeHandler.RegisterAdminRoutes(r)
			d.SubHandler.RegisterAdminRoutes(r)
			d.CardHandler.RegisterAdminRoutes(r)
		})
	})

	return router
}
