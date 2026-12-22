package media

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"sort"
	"strings"
	"time"
)

// Storage abstracts object persistence for Local disk and S3-compatible providers (Cloudflare R2 / MinIO).
type Storage interface {
	Put(ctx context.Context, key, contentType string, data []byte) (publicURL string, err error)
	Delete(ctx context.Context, key string) error
}

// ----------------------------------------------------------------------------
// 1. LocalStorage (Development / Single-VPS Disk Fallback)
// ----------------------------------------------------------------------------
type LocalStorage struct {
	baseDir       string
	publicBaseURL string
}

func NewLocalStorage(baseDir, publicBaseURL string) *LocalStorage {
	return &LocalStorage{
		baseDir:       filepath.Clean(baseDir),
		publicBaseURL: strings.TrimRight(publicBaseURL, "/"),
	}
}

func (s *LocalStorage) Put(_ context.Context, key, _ string, data []byte) (string, error) {
	fullPath, err := s.safeJoin(key)
	if err != nil {
		return "", err
	}
	if err := os.MkdirAll(filepath.Dir(fullPath), 0o755); err != nil {
		return "", fmt.Errorf("create media directory: %w", err)
	}
	if err := os.WriteFile(fullPath, data, 0o644); err != nil {
		return "", fmt.Errorf("write local media file: %w", err)
	}
	return s.publicBaseURL + "/" + strings.TrimLeft(key, "/"), nil
}

func (s *LocalStorage) Delete(_ context.Context, key string) error {
	fullPath, err := s.safeJoin(key)
	if err != nil {
		return err
	}
	if err := os.Remove(fullPath); err != nil && !os.IsNotExist(err) {
		return fmt.Errorf("delete local media file: %w", err)
	}
	return nil
}

func (s *LocalStorage) safeJoin(key string) (string, error) {
	cleaned := filepath.Clean(filepath.FromSlash(strings.TrimLeft(key, "/")))
	if strings.HasPrefix(cleaned, "..") || filepath.IsAbs(cleaned) {
		return "", fmt.Errorf("invalid storage key")
	}
	full := filepath.Join(s.baseDir, cleaned)
	absBase, err := filepath.Abs(s.baseDir)
	if err != nil {
		return "", err
	}
	absFull, err := filepath.Abs(full)
	if err != nil {
		return "", err
	}
	if !strings.HasPrefix(absFull, absBase+string(filepath.Separator)) && absFull != absBase {
		return "", fmt.Errorf("path traversal blocked")
	}
	return full, nil
}

// ----------------------------------------------------------------------------
// 2. S3Storage (Cloudflare R2, MinIO, AWS S3, Backblaze B2 via AWS SigV4)
// ----------------------------------------------------------------------------
type S3Config struct {
	Endpoint      string
	Region        string
	Bucket        string
	AccessKeyID   string
	SecretKey     string
	PublicBaseURL string
}

type S3Storage struct {
	cfg        S3Config
	httpClient *http.Client
}

func NewS3Storage(cfg S3Config) *S3Storage {
	region := strings.TrimSpace(cfg.Region)
	if region == "" {
		region = "auto"
	}
	cfg.Region = region
	cfg.Endpoint = strings.TrimRight(strings.TrimSpace(cfg.Endpoint), "/")
	cfg.PublicBaseURL = strings.TrimRight(strings.TrimSpace(cfg.PublicBaseURL), "/")
	return &S3Storage{
		cfg:        cfg,
		httpClient: &http.Client{Timeout: 20 * time.Second},
	}
}

func (s *S3Storage) Put(ctx context.Context, key, contentType string, data []byte) (string, error) {
	objectURL, canonicalURI, host, err := s.buildObjectURL(key)
	if err != nil {
		return "", err
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPut, objectURL, bytes.NewReader(data))
	if err != nil {
		return "", fmt.Errorf("create s3 put request: %w", err)
	}
	req.ContentLength = int64(len(data))
	req.Header.Set("Content-Type", contentType)
	req.Header.Set("Cache-Control", "public, max-age=31536000, immutable")

	s.signRequest(req, host, canonicalURI, data, time.Now().UTC())

	resp, err := s.httpClient.Do(req)
	if err != nil {
		return "", fmt.Errorf("s3 put request failed: %w", err)
	}
	defer func() { _ = resp.Body.Close() }()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		body, _ := io.ReadAll(io.LimitReader(resp.Body, 4096))
		return "", fmt.Errorf("s3 put failed (%d): %s", resp.StatusCode, strings.TrimSpace(string(body)))
	}

	return s.cfg.PublicBaseURL + "/" + strings.TrimLeft(key, "/"), nil
}

func (s *S3Storage) Delete(ctx context.Context, key string) error {
	objectURL, canonicalURI, host, err := s.buildObjectURL(key)
	if err != nil {
		return err
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodDelete, objectURL, nil)
	if err != nil {
		return fmt.Errorf("create s3 delete request: %w", err)
	}

	s.signRequest(req, host, canonicalURI, nil, time.Now().UTC())

	resp, err := s.httpClient.Do(req)
	if err != nil {
		return fmt.Errorf("s3 delete request failed: %w", err)
	}
	defer func() { _ = resp.Body.Close() }()

	if resp.StatusCode != http.StatusNoContent && resp.StatusCode != http.StatusOK && resp.StatusCode != http.StatusNotFound {
		body, _ := io.ReadAll(io.LimitReader(resp.Body, 4096))
		return fmt.Errorf("s3 delete failed (%d): %s", resp.StatusCode, strings.TrimSpace(string(body)))
	}
	return nil
}

func (s *S3Storage) buildObjectURL(key string) (fullURL, canonicalURI, host string, err error) {
	u, err := url.Parse(s.cfg.Endpoint)
	if err != nil || u.Host == "" {
		return "", "", "", fmt.Errorf("invalid s3 endpoint %q", s.cfg.Endpoint)
	}

	cleanKey := strings.TrimLeft(path.Clean("/"+key), "/")
	escapedParts := make([]string, 0)
	escapedParts = append(escapedParts, url.PathEscape(s.cfg.Bucket))
	for _, seg := range strings.Split(cleanKey, "/") {
		if seg != "" {
			escapedParts = append(escapedParts, url.PathEscape(seg))
		}
	}

	canonicalURI = "/" + strings.Join(escapedParts, "/")
	fullURL = fmt.Sprintf("%s://%s%s", u.Scheme, u.Host, canonicalURI)
	return fullURL, canonicalURI, u.Host, nil
}

// signRequest implements standard AWS Signature Version 4 (compatible with R2, MinIO, AWS S3).
func (s *S3Storage) signRequest(req *http.Request, host, canonicalURI string, payload []byte, now time.Time) {
	amzDate := now.Format("20060102T150405Z")
	dateStamp := now.Format("20060102")
	payloadHash := sha256Hex(payload)

	req.Header.Set("Host", host)
	req.Header.Set("x-amz-date", amzDate)
	req.Header.Set("x-amz-content-sha256", payloadHash)

	headersToSign := map[string]string{
		"host":                 host,
		"x-amz-content-sha256": payloadHash,
		"x-amz-date":           amzDate,
	}
	if ct := req.Header.Get("Content-Type"); ct != "" {
		headersToSign["content-type"] = ct
	}

	keys := make([]string, 0, len(headersToSign))
	for k := range headersToSign {
		keys = append(keys, k)
	}
	sort.Strings(keys)

	var canonicalHeaders strings.Builder
	for _, k := range keys {
		canonicalHeaders.WriteString(k)
		canonicalHeaders.WriteString(":")
		canonicalHeaders.WriteString(strings.TrimSpace(headersToSign[k]))
		canonicalHeaders.WriteString("\n")
	}
	signedHeaders := strings.Join(keys, ";")

	canonicalRequest := strings.Join([]string{
		req.Method,
		canonicalURI,
		"", // empty canonical query string
		canonicalHeaders.String(),
		signedHeaders,
		payloadHash,
	}, "\n")

	credentialScope := fmt.Sprintf("%s/%s/s3/aws4_request", dateStamp, s.cfg.Region)
	stringToSign := strings.Join([]string{
		"AWS4-HMAC-SHA256",
		amzDate,
		credentialScope,
		sha256Hex([]byte(canonicalRequest)),
	}, "\n")

	kDate := hmacSHA256([]byte("AWS4"+s.cfg.SecretKey), dateStamp)
	kRegion := hmacSHA256(kDate, s.cfg.Region)
	kService := hmacSHA256(kRegion, "s3")
	kSigning := hmacSHA256(kService, "aws4_request")
	signature := hex.EncodeToString(hmacSHA256(kSigning, stringToSign))

	authHeader := fmt.Sprintf("AWS4-HMAC-SHA256 Credential=%s/%s, SignedHeaders=%s, Signature=%s",
		s.cfg.AccessKeyID, credentialScope, signedHeaders, signature)
	req.Header.Set("Authorization", authHeader)
}

func sha256Hex(b []byte) string {
	sum := sha256.Sum256(b)
	return hex.EncodeToString(sum[:])
}

func hmacSHA256(key []byte, data string) []byte {
	mac := hmac.New(sha256.New, key)
	_, _ = mac.Write([]byte(data))
	return mac.Sum(nil)
}
