#!/usr/bin/env bash
set -euo pipefail

# Backup diário encriptado da base de dados PostgreSQL EduLink Angola.
# Uso típico em cron (host):
#   0 2 * * * /srv/edulink/scripts/backup-postgres.sh >> /var/log/edulink-backup.log 2>&1

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [[ -f "$ROOT_DIR/.env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "$ROOT_DIR/.env"
  set +a
fi

BACKUP_DIR="${BACKUP_DIR:-$ROOT_DIR/backups}"
DB_CONTAINER="${EDULINK_DB_CONTAINER:-edulink_db}"
POSTGRES_DB="${POSTGRES_DB:-edulink}"
POSTGRES_USER="${POSTGRES_USER:-edulink_admin}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

DUMP_FILE="$BACKUP_DIR/edulink_${POSTGRES_DB}_${TIMESTAMP}.sql.gz"

echo "[$(date -Iseconds)] A iniciar pg_dump de '${POSTGRES_DB}'..."
if command -v docker >/dev/null 2>&1 && docker ps --format '{{.Names}}' | grep -qx "$DB_CONTAINER"; then
  docker exec "$DB_CONTAINER" pg_dump -U "$POSTGRES_USER" --no-owner --no-acl "$POSTGRES_DB" | gzip -9 > "$DUMP_FILE"
else
  PGPASSWORD="${POSTGRES_PASSWORD:-}" pg_dump -h "${POSTGRES_HOST:-127.0.0.1}" -p "${POSTGRES_PORT:-5432}" -U "$POSTGRES_USER" --no-owner --no-acl "$POSTGRES_DB" | gzip -9 > "$DUMP_FILE"
fi

if [[ -n "${BACKUP_ENCRYPTION_KEY:-}" ]]; then
  if ! command -v openssl >/dev/null 2>&1; then
    echo "ERRO: openssl necessário quando BACKUP_ENCRYPTION_KEY está definido." >&2
    rm -f "$DUMP_FILE"
    exit 1
  fi
  ENC_FILE="${DUMP_FILE}.enc"
  openssl enc -aes-256-cbc -pbkdf2 -salt -in "$DUMP_FILE" -out "$ENC_FILE" -pass env:BACKUP_ENCRYPTION_KEY
  rm -f "$DUMP_FILE"
  chmod 600 "$ENC_FILE"
  TARGET_FILE="$ENC_FILE"
else
  chmod 600 "$DUMP_FILE"
  TARGET_FILE="$DUMP_FILE"
  echo "AVISO: BACKUP_ENCRYPTION_KEY não definida; backup guardado apenas comprimido (.gz)." >&2
fi

echo "[$(date -Iseconds)] Backup concluído: $TARGET_FILE ($(du -h "$TARGET_FILE" | cut -f1))"

# Limpeza de backups antigos
find "$BACKUP_DIR" -type f \( -name 'edulink_*.sql.gz' -o -name 'edulink_*.sql.gz.enc' \) -mtime +"$RETENTION_DAYS" -delete
echo "[$(date -Iseconds)] Rotação aplicada (>${RETENTION_DAYS} dias)."
