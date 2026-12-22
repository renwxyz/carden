package config

import (
	"errors"
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/joho/godotenv"
)

// Config holds all runtime configuration loaded from environment variables.
type Config struct {
	AppPort         string
	AppEnv          string
	AppBaseURL      string
	PublicWebURL    string
	EnableAPIDocs   bool
	OpenAPISpecPath string

	DatabaseURL string

	JWTAccessSecret  string
	JWTRefreshSecret string
	JWTAccessTTL     time.Duration
	JWTRefreshTTL    time.Duration

	CORSAllowedOrigins []string

	MediaStorageDriver string
	MediaLocalDir      string
	MediaPublicBaseURL string
	S3Endpoint         string
	S3Region           string
	S3Bucket           string
	S3AccessKeyID      string
	S3SecretAccessKey  string

	PaymentProvider      string
	PaymentIsProduction  bool
	PaymentServerKey     string
	PaymentWebhookSecret string

	MailerDriver string
	SMTPHost     string
	SMTPPort     int
	SMTPUser     string
	SMTPPass     string
	SMTPFrom     string
}

// Load reads optional .env file and parses environment variables into Config.
func Load() (*Config, error) {
	// Ignore missing .env so container/VPS environments can inject env vars directly.
	_ = godotenv.Load()

	accessTTLMinutes := getEnvInt("JWT_ACCESS_TTL_MINUTES", 15)
	refreshTTLDays := getEnvInt("JWT_REFRESH_TTL_DAYS", 30)

	appEnv := strings.ToLower(getEnv("APP_ENV", "development"))
	cfg := &Config{
		AppPort:              getEnv("APP_PORT", "8080"),
		AppEnv:               appEnv,
		AppBaseURL:           strings.TrimRight(getEnv("APP_BASE_URL", "http://localhost:8080"), "/"),
		PublicWebURL:         strings.TrimRight(getEnv("PUBLIC_WEB_URL", "http://localhost:3000"), "/"),
		EnableAPIDocs:        getEnvBool("ENABLE_API_DOCS", appEnv != "production"),
		OpenAPISpecPath:      getEnv("OPENAPI_SPEC_PATH", "../docs/openapi.yaml"),
		DatabaseURL:          getEnv("DATABASE_URL", ""),
		JWTAccessSecret:      getEnv("JWT_ACCESS_SECRET", ""),
		JWTRefreshSecret:     getEnv("JWT_REFRESH_SECRET", ""),
		JWTAccessTTL:         time.Duration(accessTTLMinutes) * time.Minute,
		JWTRefreshTTL:        time.Duration(refreshTTLDays) * 24 * time.Hour,
		CORSAllowedOrigins:   parseCSV(getEnv("CORS_ALLOWED_ORIGINS", "http://localhost:3000")),
		MediaStorageDriver:   strings.ToLower(getEnv("MEDIA_STORAGE_DRIVER", "local")),
		MediaLocalDir:        getEnv("MEDIA_LOCAL_DIR", "./uploads"),
		MediaPublicBaseURL:   strings.TrimRight(getEnv("MEDIA_PUBLIC_BASE_URL", "http://localhost:8080/uploads"), "/"),
		S3Endpoint:           strings.TrimRight(getEnv("S3_ENDPOINT", ""), "/"),
		S3Region:             getEnv("S3_REGION", "auto"),
		S3Bucket:             getEnv("S3_BUCKET", "carden-media"),
		S3AccessKeyID:        getEnv("S3_ACCESS_KEY_ID", ""),
		S3SecretAccessKey:    getEnv("S3_SECRET_ACCESS_KEY", ""),
		PaymentProvider:      strings.ToLower(getEnv("PAYMENT_PROVIDER", "mock")),
		PaymentIsProduction:  getEnvBool("PAYMENT_IS_PRODUCTION", false),
		PaymentServerKey:     getEnv("PAYMENT_SERVER_KEY", ""),
		PaymentWebhookSecret: getEnv("PAYMENT_WEBHOOK_SECRET", ""),
		MailerDriver:         strings.ToLower(getEnv("MAILER_DRIVER", "log")),
		SMTPHost:             getEnv("SMTP_HOST", ""),
		SMTPPort:             getEnvInt("SMTP_PORT", 587),
		SMTPUser:             getEnv("SMTP_USER", ""),
		SMTPPass:             getEnv("SMTP_PASS", ""),
		SMTPFrom:             getEnv("SMTP_FROM", "Cardén <no-reply@carden.id>"),
	}

	if err := cfg.validate(); err != nil {
		return nil, err
	}

	return cfg, nil
}

// IsProduction returns true when APP_ENV is set to production.
func (c *Config) IsProduction() bool {
	return c.AppEnv == "production"
}

func (c *Config) validate() error {
	if c.DatabaseURL == "" {
		return errors.New("DATABASE_URL is required")
	}
	if c.JWTAccessSecret == "" {
		return errors.New("JWT_ACCESS_SECRET is required")
	}
	if c.IsProduction() {
		if len(c.JWTAccessSecret) < 32 || strings.HasPrefix(c.JWTAccessSecret, "replace_with_") {
			return fmt.Errorf("JWT_ACCESS_SECRET must be a strong secret (>=32 chars) in production")
		}
		switch c.PaymentProvider {
		case "midtrans":
			if c.PaymentServerKey == "" {
				return fmt.Errorf("PAYMENT_SERVER_KEY must be configured when PAYMENT_PROVIDER=midtrans in production")
			}
		case "xendit":
			if c.PaymentServerKey == "" || c.PaymentWebhookSecret == "" || strings.HasPrefix(c.PaymentWebhookSecret, "replace_with_") {
				return fmt.Errorf("PAYMENT_SERVER_KEY and PAYMENT_WEBHOOK_SECRET must be configured when PAYMENT_PROVIDER=xendit in production")
			}
		case "tripay":
			if c.PaymentServerKey == "" || c.PaymentWebhookSecret == "" || strings.HasPrefix(c.PaymentWebhookSecret, "replace_with_") {
				return fmt.Errorf("PAYMENT_SERVER_KEY and PAYMENT_WEBHOOK_SECRET must be configured when PAYMENT_PROVIDER=tripay in production")
			}
		}
		if c.MailerDriver == "smtp" && (c.SMTPHost == "" || c.SMTPFrom == "") {
			return fmt.Errorf("SMTP_HOST and SMTP_FROM must be configured when MAILER_DRIVER=smtp")
		}
		if (c.MediaStorageDriver == "s3" || c.MediaStorageDriver == "r2") &&
			(c.S3Endpoint == "" || c.S3Bucket == "" || c.S3AccessKeyID == "" || c.S3SecretAccessKey == "") {
			return fmt.Errorf("S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY are required when MEDIA_STORAGE_DRIVER=s3/r2")
		}
	}
	return nil
}

func getEnvBool(key string, fallback bool) bool {
	val := strings.ToLower(getEnv(key, ""))
	if val == "" {
		return fallback
	}
	return val == "true" || val == "1" || val == "yes"
}

func getEnv(key, fallback string) string {
	if val, ok := os.LookupEnv(key); ok && strings.TrimSpace(val) != "" {
		return strings.TrimSpace(val)
	}
	return fallback
}

func getEnvInt(key string, fallback int) int {
	val := getEnv(key, "")
	if val == "" {
		return fallback
	}
	parsed, err := strconv.Atoi(val)
	if err != nil || parsed <= 0 {
		return fallback
	}
	return parsed
}

func parseCSV(raw string) []string {
	parts := strings.Split(raw, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		trimmed := strings.TrimSpace(p)
		if trimmed != "" {
			out = append(out, trimmed)
		}
	}
	return out
}
