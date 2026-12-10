#!/usr/bin/env bash
set -euo pipefail
umask 077

# Backup diário encriptado em streaming da base de dados PostgreSQL EduLink Angola.
# Uso típico em cron (host):
#   0 2 * * * /srv/edulink/scripts/backup-postgres.sh >> /var/log/edulink-backup.log 2>&1

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

load_dotenv() {
  local env_file="$1"
  local line key val
  while IFS= read -r line || [[ -n "$line" ]]; do
    line="${line%$'\r'}"
    [[ -z "${line//[[:space:]]/}" || "$line" =~ ^[[:space:]]*# ]] && continue
    line="${line#export }"
    if [[ "$line" =~ ^([A-Za-z_][A-Za-z0-9_]*)=(.*)$ ]]; then
      key="${BASH_REMATCH[1]}"
      val="${BASH_REMATCH[2]}"
      if [[ "$val" =~ ^\"(.*)\"$ ]]; then
        val="${BASH_REMATCH[1]}"
      elif [[ "$val" =~ ^\'(.*)\'$ ]]; then
        val="${BASH_REMATCH[1]}"
      fi
      export "$key=$val"
    fi
  done < "$env_file"
}

if [[ -f "$ROOT_DIR/.env" ]]; then
  load_dotenv "$ROOT_DIR/.env"
fi

BACKUP_DIR="${BACKUP_DIR:-$ROOT_DIR/backups}"
DB_CONTAINER="${EDULINK_DB_CONTAINER:-edulink_db}"
POSTGRES_DB="${POSTGRES_DB:-edulink}"
POSTGRES_USER="${POSTGRES_USER:-edulink_admin}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

TARGET_FILE=""
TMP_FILE=""
cleanup_on_failure() {
  local rc=$?
  if [[ $rc -ne 0 && -n "$TMP_FILE" && -f "$TMP_FILE" ]]; then
    rm -f "$TMP_FILE"
  fi
}
trap cleanup_on_failure EXIT INT TERM

run_pg_dump() {
  if command -v docker >/dev/null 2>&1 && docker ps --format '{{.Names}}' | grep -qx "$DB_CONTAINER"; then
    docker exec "$DB_CONTAINER" pg_dump -U "$POSTGRES_USER" --no-owner --no-acl "$POSTGRES_DB"
  else
    PGPASSWORD="${POSTGRES_PASSWORD:-}" pg_dump -h "${POSTGRES_HOST:-127.0.0.1}" -p "${POSTGRES_PORT:-5432}" -U "$POSTGRES_USER" --no-owner --no-acl "$POSTGRES_DB"
  fi
}

echo "[$(date -Iseconds)] A iniciar pg_dump de '${POSTGRES_DB}'..."
if [[ -n "${BACKUP_ENCRYPTION_KEY:-}" ]]; then
  if ! command -v openssl >/dev/null 2>&1; then
    echo "ERRO: openssl necessário quando BACKUP_ENCRYPTION_KEY está definido." >&2
    exit 1
  fi
  TARGET_FILE="$BACKUP_DIR/edulink_${POSTGRES_DB}_${TIMESTAMP}.sql.gz.enc"
  TMP_FILE="${TARGET_FILE}.part"
  run_pg_dump | gzip -9 | openssl enc -aes-256-cbc -pbkdf2 -salt -out "$TMP_FILE" -pass env:BACKUP_ENCRYPTION_KEY
  mv "$TMP_FILE" "$TARGET_FILE"
  TMP_FILE=""
  chmod 600 "$TARGET_FILE"
else
  TARGET_FILE="$BACKUP_DIR/edulink_${POSTGRES_DB}_${TIMESTAMP}.sql.gz"
  TMP_FILE="${TARGET_FILE}.part"
  run_pg_dump | gzip -9 > "$TMP_FILE"
  mv "$TMP_FILE" "$TARGET_FILE"
  TMP_FILE=""
  chmod 600 "$TARGET_FILE"
  echo "AVISO: BACKUP_ENCRYPTION_KEY não definida; backup guardado apenas comprimido (.gz)." >&2
fi

echo "[$(date -Iseconds)] Backup concluído: $TARGET_FILE ($(du -h "$TARGET_FILE" | cut -f1))"

find "$BACKUP_DIR" -type f \( -name 'edulink_*.sql.gz' -o -name 'edulink_*.sql.gz.enc' \) -mtime +"$RETENTION_DAYS" -delete
echo "[$(date -Iseconds)] Rotação aplicada (>${RETENTION_DAYS} dias)."
