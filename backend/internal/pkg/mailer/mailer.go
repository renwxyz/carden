package mailer

import (
	"context"
	"crypto/tls"
	"fmt"
	"log/slog"
	"net"
	"net/mail"
	"net/smtp"
	"strings"
	"time"
)

// Sender defines transactional email capabilities used by domain modules.
type Sender interface {
	SendPasswordReset(ctx context.Context, toEmail, fullName, resetURL string, expiresAt time.Time) error
}

// LogSender logs outbound emails in development without requiring an SMTP server.
type LogSender struct {
	logger *slog.Logger
}

func NewLogSender(logger *slog.Logger) *LogSender {
	return &LogSender{logger: logger}
}

func (s *LogSender) SendPasswordReset(_ context.Context, toEmail, fullName, resetURL string, expiresAt time.Time) error {
	s.logger.Info("dev mailer: password reset email",
		slog.String("to", toEmail),
		slog.String("full_name", fullName),
		slog.String("reset_url", resetURL),
		slog.Time("expires_at", expiresAt),
	)
	return nil
}

// SMTPConfig holds settings for standard SMTP/STARTTLS delivery (Resend, Brevo, Mailgun, Postmark, etc.).
type SMTPConfig struct {
	Host string
	Port int
	User string
	Pass string
	From string
}

// SMTPSender sends real transactional emails over SMTP with STARTTLS/TLS.
type SMTPSender struct {
	cfg SMTPConfig
}

func NewSMTPSender(cfg SMTPConfig) *SMTPSender {
	return &SMTPSender{cfg: cfg}
}

func (s *SMTPSender) SendPasswordReset(ctx context.Context, toEmail, fullName, resetURL string, expiresAt time.Time) error {
	subject := "Reset Kata Sandi Akun Cardén"
	body := fmt.Sprintf(
		"Halo %s,\r\n\r\n"+
			"Kami menerima permintaan untuk mengatur ulang kata sandi akun Cardén Anda.\r\n"+
			"Buka tautan berikut sebelum %s:\r\n\r\n"+
			"%s\r\n\r\n"+
			"Jika Anda tidak meminta pengaturan ulang ini, abaikan email ini.\r\n\r\n"+
			"— Tim Cardén",
		sanitizeHeader(fullName),
		expiresAt.UTC().Format("2006-01-02 15:04 UTC"),
		resetURL,
	)

	return s.sendMail(ctx, toEmail, subject, body)
}

func (s *SMTPSender) sendMail(ctx context.Context, toEmail, subject, body string) error {
	fromAddr := s.cfg.From
	envelopeFrom := fromAddr
	if parsed, err := mail.ParseAddress(fromAddr); err == nil {
		envelopeFrom = parsed.Address
	}

	addr := fmt.Sprintf("%s:%d", s.cfg.Host, s.cfg.Port)
	dialer := &net.Dialer{Timeout: 10 * time.Second}
	conn, err := dialer.DialContext(ctx, "tcp", addr)
	if err != nil {
		return fmt.Errorf("smtp dial: %w", err)
	}

	var client *smtp.Client
	if s.cfg.Port == 465 {
		tlsConn := tls.Client(conn, &tls.Config{ServerName: s.cfg.Host, MinVersion: tls.VersionTLS12})
		client, err = smtp.NewClient(tlsConn, s.cfg.Host)
		if err != nil {
			_ = conn.Close()
			return fmt.Errorf("smtp tls client: %w", err)
		}
	} else {
		client, err = smtp.NewClient(conn, s.cfg.Host)
		if err != nil {
			_ = conn.Close()
			return fmt.Errorf("smtp client: %w", err)
		}
		if ok, _ := client.Extension("STARTTLS"); ok {
			if err := client.StartTLS(&tls.Config{ServerName: s.cfg.Host, MinVersion: tls.VersionTLS12}); err != nil {
				_ = client.Close()
				return fmt.Errorf("smtp starttls: %w", err)
			}
		}
	}
	defer func() { _ = client.Close() }()

	if s.cfg.User != "" {
		auth := smtp.PlainAuth("", s.cfg.User, s.cfg.Pass, s.cfg.Host)
		if err := client.Auth(auth); err != nil {
			return fmt.Errorf("smtp auth: %w", err)
		}
	}

	if err := client.Mail(envelopeFrom); err != nil {
		return fmt.Errorf("smtp MAIL FROM: %w", err)
	}
	if err := client.Rcpt(toEmail); err != nil {
		return fmt.Errorf("smtp RCPT TO: %w", err)
	}

	wc, err := client.Data()
	if err != nil {
		return fmt.Errorf("smtp DATA: %w", err)
	}

	msg := strings.Join([]string{
		"From: " + fromAddr,
		"To: " + sanitizeHeader(toEmail),
		"Subject: " + sanitizeHeader(subject),
		"MIME-Version: 1.0",
		"Content-Type: text/plain; charset=UTF-8",
		"",
		body,
	}, "\r\n")

	if _, err := wc.Write([]byte(msg)); err != nil {
		_ = wc.Close()
		return fmt.Errorf("smtp write: %w", err)
	}
	if err := wc.Close(); err != nil {
		return fmt.Errorf("smtp close data: %w", err)
	}

	return client.Quit()
}

func sanitizeHeader(v string) string {
	return strings.NewReplacer("\r", "", "\n", "").Replace(strings.TrimSpace(v))
}
