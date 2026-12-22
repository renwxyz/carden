#!/usr/bin/env bash
set -euo pipefail

# Daily PostgreSQL backup script for Cardén VPS (retains last 7 days)
BACKUP_DIR="${BACKUP_DIR:-/var/backups/carden}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
mkdir -p "$BACKUP_DIR"

docker exec carden-postgres-prod pg_dump -U "${POSTGRES_USER:-carden}" "${POSTGRES_DB:-carden_db}" \
  | gzip > "${BACKUP_DIR}/carden_${TIMESTAMP}.sql.gz"

find "$BACKUP_DIR" -name "carden_*.sql.gz" -mtime +7 -delete
echo "Backup created: ${BACKUP_DIR}/carden_${TIMESTAMP}.sql.gz"
