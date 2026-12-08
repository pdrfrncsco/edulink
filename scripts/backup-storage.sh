#!/usr/bin/env bash
set -euo pipefail

# Backup diário encriptado dos volumes de ficheiros privados (Alvarás, NIF, BI, talões IBAN)
# e logótipos públicos da EduLink Angola.
# Uso típico em cron (host):
#   30 2 * * * /srv/edulink/scripts/backup-storage.sh >> /var/log/edulink-backup.log 2>&1

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [[ -f "$ROOT_DIR/.env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "$ROOT_DIR/.env"
  set +a
fi

BACKUP_DIR="${BACKUP_DIR:-$ROOT_DIR/backups/storage}"
PROJECT_PREFIX="${COMPOSE_PROJECT_NAME:-edulink}"
PRIVATE_VOLUME="${EDULINK_PRIVATE_VOLUME:-${PROJECT_PREFIX}_private_storage_data}"
MEDIA_VOLUME="${EDULINK_MEDIA_VOLUME:-${PROJECT_PREFIX}_media_data}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

backup_volume() {
  local volume_name="$1"
  local label="$2"

  if ! docker volume inspect "$volume_name" >/dev/null 2>&1; then
    echo "AVISO: Volume Docker '$volume_name' não encontrado; a ignorar $label."
    return 0
  fi

  local archive_file="$BACKUP_DIR/edulink_${label}_${TIMESTAMP}.tar.gz"
  echo "[$(date -Iseconds)] A arquivar volume '$volume_name'..."
  docker run --rm \
    -v "${volume_name}:/source:ro" \
    -v "${BACKUP_DIR}:/backup" \
    alpine:3.20 \
    tar -czf "/backup/$(basename "$archive_file")" -C /source .

  local target_file="$archive_file"
  if [[ -n "${BACKUP_ENCRYPTION_KEY:-}" ]]; then
    if ! command -v openssl >/dev/null 2>&1; then
      echo "ERRO: openssl necessário quando BACKUP_ENCRYPTION_KEY está definido." >&2
      rm -f "$archive_file"
      exit 1
    fi
    local enc_file="${archive_file}.enc"
    openssl enc -aes-256-cbc -pbkdf2 -salt -in "$archive_file" -out "$enc_file" -pass env:BACKUP_ENCRYPTION_KEY
    rm -f "$archive_file"
    chmod 600 "$enc_file"
    target_file="$enc_file"
  else
    chmod 600 "$archive_file"
    echo "AVISO: BACKUP_ENCRYPTION_KEY não definida; arquivo '$label' guardado apenas comprimido (.tar.gz)." >&2
  fi

  echo "[$(date -Iseconds)] Backup $label concluído: $target_file ($(du -h "$target_file" | cut -f1))"
}

backup_volume "$PRIVATE_VOLUME" "private_storage"
backup_volume "$MEDIA_VOLUME" "media"

find "$BACKUP_DIR" -type f \( -name 'edulink_*.tar.gz' -o -name 'edulink_*.tar.gz.enc' \) -mtime +"$RETENTION_DAYS" -delete
echo "[$(date -Iseconds)] Rotação de backups de ficheiros aplicada (>${RETENTION_DAYS} dias)."
