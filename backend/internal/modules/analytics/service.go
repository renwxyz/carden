package analytics

import (
	"context"
	"encoding/json"
	"net/url"
	"strings"
	"time"

	"github.com/google/uuid"
)

// Service encapsulates event ingestion, owner analytics summaries, and admin overview metrics.
type Service struct {
	repo     Repository
	cards    CardPort
	overview PlatformStatsPort
}

func NewService(repo Repository, cards CardPort, overview PlatformStatsPort) *Service {
	return &Service{
		repo:     repo,
		cards:    cards,
		overview: overview,
	}
}

// TrackPublicEvent records an interaction for a published, active card identified by slug.
func (s *Service) TrackPublicEvent(ctx context.Context, slug string, req TrackEventRequest, userAgent string) error {
	cardID, err := s.cards.GetPublicCardIDBySlug(ctx, slug)
	if err != nil {
		return ErrCardNotFound
	}

	device := strings.ToLower(strings.TrimSpace(req.DeviceType))
	if device == "" || device == "unknown" {
		device = detectDeviceFromUA(userAgent)
	}

	refHost := normalizeReferrerHost(req.ReferrerHost)

	meta := req.Metadata
	if len(meta) == 0 || !json.Valid(meta) {
		meta = json.RawMessage(`{}`)
	}

	return s.repo.InsertEvent(ctx, Event{
		CardID:       cardID,
		EventType:    req.EventType,
		TargetID:     req.TargetID,
		ReferrerHost: refHost,
		DeviceType:   device,
		Metadata:     meta,
	})
}

// GetCardAnalytics verifies card ownership and returns aggregated metrics for 7d/30d/90d.
func (s *Service) GetCardAnalytics(ctx context.Context, userID, cardID uuid.UUID, rangeParam string) (*CardSummary, error) {
	owned, err := s.cards.IsCardOwnedByUser(ctx, cardID, userID)
	if err != nil {
		return nil, err
	}
	if !owned {
		return nil, ErrCardNotFound
	}

	days, label, err := parseRange(rangeParam)
	if err != nil {
		return nil, err
	}

	since := time.Now().UTC().AddDate(0, 0, -days)
	return s.repo.GetCardSummary(ctx, cardID, since, label)
}

// GetAdminOverview composes global platform metrics from each module's own table via ports (FR-AD-01).
func (s *Service) GetAdminOverview(ctx context.Context) (*AdminOverview, error) {
	userCounts, err := s.overview.GetUserCounts(ctx)
	if err != nil {
		return nil, err
	}
	cardCounts, err := s.overview.GetCardCounts(ctx)
	if err != nil {
		return nil, err
	}
	revenue, err := s.overview.GetTotalPaidRevenueIDR(ctx)
	if err != nil {
		return nil, err
	}
	events30d, err := s.repo.CountEventsSince(ctx, time.Now().UTC().AddDate(0, 0, -30))
	if err != nil {
		return nil, err
	}

	return &AdminOverview{
		TotalUsers:      userCounts.Total,
		ActiveUsers:     userCounts.Active,
		SuspendedUsers:  userCounts.Suspended,
		FreeUsers:       userCounts.Free,
		PremiumUsers:    userCounts.Premium,
		TotalCards:      cardCounts.Total,
		PersonalCards:   cardCounts.Personal,
		BusinessCards:   cardCounts.Business,
		PublishedCards:  cardCounts.Published,
		EventsLast30d:   events30d,
		TotalRevenueIDR: revenue,
	}, nil
}

func parseRange(raw string) (days int, label string, err error) {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "", "30d":
		return 30, "30d", nil
	case "7d":
		return 7, "7d", nil
	case "90d":
		return 90, "90d", nil
	default:
		return 0, "", ErrInvalidRange
	}
}

func detectDeviceFromUA(ua string) string {
	lower := strings.ToLower(ua)
	switch {
	case strings.Contains(lower, "ipad"), strings.Contains(lower, "tablet"):
		return "tablet"
	case strings.Contains(lower, "mobile"), strings.Contains(lower, "android"), strings.Contains(lower, "iphone"):
		return "mobile"
	case lower != "":
		return "desktop"
	default:
		return "unknown"
	}
}

func normalizeReferrerHost(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return ""
	}
	if strings.Contains(trimmed, "://") {
		if u, err := url.Parse(trimmed); err == nil && u.Hostname() != "" {
			return strings.ToLower(u.Hostname())
		}
	}
	host := strings.ToLower(strings.Split(trimmed, "/")[0])
	if len(host) > 255 {
		return host[:255]
	}
	return host
}
