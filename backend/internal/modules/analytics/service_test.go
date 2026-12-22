package analytics

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"
)

type fakeAnalyticsRepo struct {
	events []Event
}

func (r *fakeAnalyticsRepo) InsertEvent(_ context.Context, ev Event) error {
	r.events = append(r.events, ev)
	return nil
}

func (r *fakeAnalyticsRepo) GetCardSummary(_ context.Context, cardID uuid.UUID, _ time.Time, rangeLabel string) (*CardSummary, error) {
	totals := map[string]int64{}
	for _, ev := range r.events {
		if ev.CardID == cardID {
			totals[ev.EventType]++
		}
	}
	return &CardSummary{CardID: cardID, Range: rangeLabel, Totals: totals}, nil
}

func (r *fakeAnalyticsRepo) CountEventsSince(_ context.Context, _ time.Time) (int64, error) {
	return int64(len(r.events)), nil
}

type fakeCardPort struct {
	slugToID map[string]uuid.UUID
	owner    map[uuid.UUID]uuid.UUID
}

func (p *fakeCardPort) GetPublicCardIDBySlug(_ context.Context, slug string) (uuid.UUID, error) {
	id, ok := p.slugToID[slug]
	if !ok {
		return uuid.Nil, ErrCardNotFound
	}
	return id, nil
}

func (p *fakeCardPort) IsCardOwnedByUser(_ context.Context, cardID, userID uuid.UUID) (bool, error) {
	return p.owner[cardID] == userID, nil
}

type fakePlatformStats struct{}

func (fakePlatformStats) GetUserCounts(_ context.Context) (UserCounts, error) {
	return UserCounts{Total: 10, Active: 9, Suspended: 1, Free: 7, Premium: 3}, nil
}

func (fakePlatformStats) GetCardCounts(_ context.Context) (CardCounts, error) {
	return CardCounts{Total: 15, Personal: 8, Business: 7, Published: 12}, nil
}

func (fakePlatformStats) GetTotalPaidRevenueIDR(_ context.Context) (int64, error) {
	return 580000, nil
}

func TestTrackEventSummaryAndAdminOverview(t *testing.T) {
	cardID := uuid.New()
	ownerID := uuid.New()
	otherUserID := uuid.New()

	repo := &fakeAnalyticsRepo{}
	cards := &fakeCardPort{
		slugToID: map[string]uuid.UUID{"nadia": cardID},
		owner:    map[uuid.UUID]uuid.UUID{cardID: ownerID},
	}
	svc := NewService(repo, cards, fakePlatformStats{})
	ctx := context.Background()

	// Track public view event with URL referrer & mobile UA
	err := svc.TrackPublicEvent(ctx, "nadia", TrackEventRequest{
		EventType:    "view",
		ReferrerHost: "https://Instagram.com/nadiakusuma",
	}, "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)")
	if err != nil {
		t.Fatalf("TrackPublicEvent failed: %v", err)
	}
	if len(repo.events) != 1 || repo.events[0].DeviceType != "mobile" || repo.events[0].ReferrerHost != "instagram.com" {
		t.Fatalf("unexpected tracked event: %+v", repo.events)
	}

	// Non-owner cannot view card analytics
	if _, err := svc.GetCardAnalytics(ctx, otherUserID, cardID, "30d"); !errors.Is(err, ErrCardNotFound) {
		t.Fatalf("expected ErrCardNotFound for non-owner, got %v", err)
	}

	// Invalid range rejected
	if _, err := svc.GetCardAnalytics(ctx, ownerID, cardID, "365d"); !errors.Is(err, ErrInvalidRange) {
		t.Fatalf("expected ErrInvalidRange, got %v", err)
	}

	// Owner gets summary
	sum, err := svc.GetCardAnalytics(ctx, ownerID, cardID, "7d")
	if err != nil || sum.Totals["view"] != 1 || sum.Range != "7d" {
		t.Fatalf("unexpected analytics summary: %+v err=%v", sum, err)
	}

	// Admin overview aggregates all 4 domains cleanly
	ov, err := svc.GetAdminOverview(ctx)
	if err != nil {
		t.Fatalf("GetAdminOverview failed: %v", err)
	}
	if ov.TotalUsers != 10 || ov.PublishedCards != 12 || ov.EventsLast30d != 1 || ov.TotalRevenueIDR != 580000 {
		t.Fatalf("unexpected admin overview: %+v", ov)
	}
}
