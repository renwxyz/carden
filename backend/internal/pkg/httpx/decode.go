package httpx

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strconv"
)

const DefaultMaxJSONBytes int64 = 1 << 20 // 1 MiB

var (
	ErrPayloadTooLarge = errors.New("request body exceeds maximum allowed size")
	ErrInvalidJSON     = errors.New("request body must contain valid JSON")
)

// DecodeJSON enforces a max body limit, decodes a single JSON object,
// and rejects malformed or trailing garbage.
func DecodeJSON(w http.ResponseWriter, r *http.Request, dst any) error {
	r.Body = http.MaxBytesReader(w, r.Body, DefaultMaxJSONBytes)

	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()

	if err := dec.Decode(dst); err != nil {
		var maxBytesErr *http.MaxBytesError
		if errors.As(err, &maxBytesErr) {
			return ErrPayloadTooLarge
		}
		if errors.Is(err, io.EOF) {
			return ErrInvalidJSON
		}
		return ErrInvalidJSON
	}

	// Ensure no trailing second JSON value.
	if err := dec.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		return ErrInvalidJSON
	}

	return nil
}

// Pagination holds normalized page & limit query parameters.
type Pagination struct {
	Page   int
	Limit  int
	Offset int
}

// PaginationMeta is returned inside response.OKWithMeta for paginated lists.
type PaginationMeta struct {
	Page       int   `json:"page"`
	Limit      int   `json:"limit"`
	Total      int64 `json:"total"`
	TotalPages int64 `json:"total_pages"`
}

// ParsePagination parses ?page=1&limit=20 with safe bounds (limit 1..100).
func ParsePagination(r *http.Request) Pagination {
	page := parsePositiveInt(r.URL.Query().Get("page"), 1)
	limit := parsePositiveInt(r.URL.Query().Get("limit"), 20)
	if limit > 100 {
		limit = 100
	}
	return Pagination{
		Page:   page,
		Limit:  limit,
		Offset: (page - 1) * limit,
	}
}

// NewPaginationMeta builds a PaginationMeta response struct.
func NewPaginationMeta(p Pagination, total int64) PaginationMeta {
	totalPages := int64(0)
	if total > 0 {
		totalPages = (total + int64(p.Limit) - 1) / int64(p.Limit)
	}
	return PaginationMeta{
		Page:       p.Page,
		Limit:      p.Limit,
		Total:      total,
		TotalPages: totalPages,
	}
}

func parsePositiveInt(raw string, fallback int) int {
	if raw == "" {
		return fallback
	}
	v, err := strconv.Atoi(raw)
	if err != nil || v < 1 {
		return fallback
	}
	return v
}
