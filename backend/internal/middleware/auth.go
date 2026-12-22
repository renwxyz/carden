package middleware

import (
	"context"
	"net/http"
	"strings"

	"github.com/google/uuid"

	"github.com/renwxyz/carden-api/internal/pkg/jwt"
	"github.com/renwxyz/carden-api/internal/pkg/response"
)

type contextKey string

const authUserKey contextKey = "carden_auth_user"

// AuthUser holds the authenticated user identity extracted from the access JWT.
type AuthUser struct {
	UserID   uuid.UUID
	Role     string
	PlanTier string
}

// Authenticate validates the Authorization Bearer token and injects AuthUser into context.
func Authenticate(jwtManager *jwt.Manager) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			authHeader := strings.TrimSpace(r.Header.Get("Authorization"))
			if authHeader == "" {
				response.Unauthorized(w, "Missing authorization header")
				return
			}

			parts := strings.SplitN(authHeader, " ", 2)
			if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") || strings.TrimSpace(parts[1]) == "" {
				response.Unauthorized(w, "Invalid authorization header format")
				return
			}

			claims, err := jwtManager.ParseAccessToken(strings.TrimSpace(parts[1]))
			if err != nil {
				response.Unauthorized(w, "Invalid or expired access token")
				return
			}

			user := AuthUser{
				UserID:   claims.UserID,
				Role:     claims.Role,
				PlanTier: claims.PlanTier,
			}

			ctx := context.WithValue(r.Context(), authUserKey, user)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

// RequireAdmin ensures the authenticated user has role == "admin".
func RequireAdmin(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		user, ok := UserFromContext(r.Context())
		if !ok {
			response.Unauthorized(w, "Authentication required")
			return
		}
		if user.Role != "admin" {
			response.Forbidden(w, "Administrator privileges required")
			return
		}
		next.ServeHTTP(w, r)
	})
}

// UserFromContext retrieves the authenticated user from request context.
func UserFromContext(ctx context.Context) (AuthUser, bool) {
	u, ok := ctx.Value(authUserKey).(AuthUser)
	return u, ok
}
