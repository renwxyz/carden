package middleware

import (
	"net"
	"net/http"
	"sync"
	"time"

	"github.com/renwxyz/carden-api/internal/pkg/response"
)

type clientBucket struct {
	tokens   float64
	lastSeen time.Time
}

// RateLimiter provides a lightweight per-IP token-bucket rate limiter
// suitable for single-VPS production without external dependencies.
type RateLimiter struct {
	mu      sync.Mutex
	buckets map[string]*clientBucket
	rate    float64 // tokens per second
	burst   float64 // maximum burst capacity
}

// NewRateLimiter creates a per-IP limiter allowing requestsPerMinute with burst capacity.
func NewRateLimiter(requestsPerMinute int, burst int) *RateLimiter {
	rl := &RateLimiter{
		buckets: make(map[string]*clientBucket),
		rate:    float64(requestsPerMinute) / 60.0,
		burst:   float64(burst),
	}

	go rl.cleanupLoop()
	return rl
}

// Handler returns the chi-compatible middleware function.
func (rl *RateLimiter) Handler(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ip := extractIP(r.RemoteAddr)
		if !rl.allow(ip) {
			response.TooManyRequests(w, "Rate limit exceeded, please slow down")
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (rl *RateLimiter) allow(ip string) bool {
	now := time.Now()

	rl.mu.Lock()
	defer rl.mu.Unlock()

	b, exists := rl.buckets[ip]
	if !exists {
		rl.buckets[ip] = &clientBucket{
			tokens:   rl.burst - 1,
			lastSeen: now,
		}
		return true
	}

	elapsed := now.Sub(b.lastSeen).Seconds()
	b.tokens += elapsed * rl.rate
	if b.tokens > rl.burst {
		b.tokens = rl.burst
	}
	b.lastSeen = now

	if b.tokens < 1 {
		return false
	}

	b.tokens -= 1
	return true
}

func (rl *RateLimiter) cleanupLoop() {
	ticker := time.NewTicker(5 * time.Minute)
	defer ticker.Stop()

	for range ticker.C {
		cutoff := time.Now().Add(-10 * time.Minute)
		rl.mu.Lock()
		for ip, b := range rl.buckets {
			if b.lastSeen.Before(cutoff) {
				delete(rl.buckets, ip)
			}
		}
		rl.mu.Unlock()
	}
}

func extractIP(remoteAddr string) string {
	host, _, err := net.SplitHostPort(remoteAddr)
	if err != nil {
		return remoteAddr
	}
	return host
}
