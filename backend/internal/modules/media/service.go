package media

import (
	"context"
	"fmt"
	"log/slog"
	"net/http"
	"strings"

	"github.com/google/uuid"
)

// Service handles secure image validation, storage upload/delete, and DB tracking.
type Service struct {
	repo    Repository
	storage Storage
	cards   CardOwnershipChecker
	logger  *slog.Logger
}

func NewService(repo Repository, storage Storage, cards CardOwnershipChecker, logger *slog.Logger) *Service {
	return &Service{
		repo:    repo,
		storage: storage,
		cards:   cards,
		logger:  logger,
	}
}

// Upload validates magic-byte MIME, size, and card ownership before persisting.
func (s *Service) Upload(ctx context.Context, userID uuid.UUID, purpose string, cardID *uuid.UUID, data []byte) (*Asset, error) {
	purpose = strings.ToLower(strings.TrimSpace(purpose))
	if purpose != PurposeAvatar && purpose != PurposeBrandLogo && purpose != PurposeCover {
		return nil, ErrInvalidPurpose
	}

	if len(data) == 0 {
		return nil, ErrEmptyFile
	}
	if int64(len(data)) > MaxUploadBytes {
		return nil, ErrFileTooLarge
	}

	// Sniff actual magic bytes rather than trusting client Content-Type or filename.
	mimeType := http.DetectContentType(data)
	ext, ok := extensionForMIME(mimeType)
	if !ok {
		return nil, ErrUnsupportedMIME
	}

	if cardID != nil && s.cards != nil {
		owned, err := s.cards.IsCardOwnedByUser(ctx, *cardID, userID)
		if err != nil {
			return nil, fmt.Errorf("verify card ownership: %w", err)
		}
		if !owned {
			return nil, ErrCardNotOwned
		}
	}

	storageKey := fmt.Sprintf("u/%s/%s/%s%s", userID.String(), purpose, uuid.NewString(), ext)
	publicURL, err := s.storage.Put(ctx, storageKey, mimeType, data)
	if err != nil {
		return nil, fmt.Errorf("store uploaded file: %w", err)
	}

	asset, err := s.repo.Create(ctx, &Asset{
		UserID:     userID,
		CardID:     cardID,
		Purpose:    purpose,
		StorageKey: storageKey,
		PublicURL:  publicURL,
		MimeType:   mimeType,
		SizeBytes:  int64(len(data)),
	})
	if err != nil {
		// Clean up object so failed DB writes don't leave orphaned files.
		if delErr := s.storage.Delete(ctx, storageKey); delErr != nil {
			s.logger.Warn("failed to clean up orphaned media object",
				slog.String("storage_key", storageKey),
				slog.String("error", delErr.Error()),
			)
		}
		return nil, err
	}

	return asset, nil
}

func (s *Service) ListMine(ctx context.Context, userID uuid.UUID) ([]Asset, error) {
	return s.repo.ListByUser(ctx, userID)
}

func (s *Service) DeleteMine(ctx context.Context, userID, assetID uuid.UUID) error {
	asset, err := s.repo.GetByIDForUser(ctx, assetID, userID)
	if err != nil {
		return err
	}

	if err := s.repo.DeleteForUser(ctx, assetID, userID); err != nil {
		return err
	}

	if err := s.storage.Delete(ctx, asset.StorageKey); err != nil {
		s.logger.Warn("failed to delete object from storage after DB delete",
			slog.String("storage_key", asset.StorageKey),
			slog.String("error", err.Error()),
		)
	}
	return nil
}

func extensionForMIME(mimeType string) (string, bool) {
	switch mimeType {
	case "image/jpeg":
		return ".jpg", true
	case "image/png":
		return ".png", true
	case "image/webp":
		return ".webp", true
	default:
		return "", false
	}
}
