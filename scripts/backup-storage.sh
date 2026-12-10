#!/usr/bin/env bash
set -euo pipefail
umask 077

# Backup diário encriptado em streaming dos volumes de ficheiros privados
# (Alvarás, NIF, BI, talões IBAN) e logótipos públicos da EduLink Angola.
# Uso típico em cron (host):
#   30 2 * * * /srv/edulink/scripts/backup-storage.sh >> /var/log/edulink-backup.log 2>&1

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

BACKUP_DIR="${BACKUP_DIR:-$ROOT_DIR/backups/storage}"
PROJECT_PREFIX="${COMPOSE_PROJECT_NAME:-edulink}"
PRIVATE_VOLUME="${EDULINK_PRIVATE_VOLUME:-${PROJECT_PREFIX}_private_storage_data}"
MEDIA_VOLUME="${EDULINK_MEDIA_VOLUME:-${PROJECT_PREFIX}_media_data}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

CURRENT_TMP=""
cleanup_on_failure() {
  local rc=$?
  if [[ $rc -ne 0 && -n "$CURRENT_TMP" && -f "$CURRENT_TMP" ]]; then
    rm -f "$CURRENT_TMP"
  fi
}
trap cleanup_on_failure EXIT INT TERM

backup_volume() {
  local volume_name="$1"
  local label="$2"

  if ! docker volume inspect "$volume_name" >/dev/null 2>&1; then
    echo "AVISO: Volume Docker '$volume_name' não encontrado; a ignorar $label."
    return 0
  fi

  echo "[$(date -Iseconds)] A arquivar volume '$volume_name'..."
  local target_file
  if [[ -n "${BACKUP_ENCRYPTION_KEY:-}" ]]; then
    if ! command -v openssl >/dev/null 2>&1; then
      echo "ERRO: openssl necessário quando BACKUP_ENCRYPTION_KEY está definido." >&2
      exit 1
    fi
    target_file="$BACKUP_DIR/edulink_${label}_${TIMESTAMP}.tar.gz.enc"
    CURRENT_TMP="${target_file}.part"
    docker run --rm -v "${volume_name}:/source:ro" alpine:3.20 tar -cz -C /source . \
      | openssl enc -aes-256-cbc -pbkdf2 -salt -out "$CURRENT_TMP" -pass env:BACKUP_ENCRYPTION_KEY
    mv "$CURRENT_TMP" "$target_file"
    CURRENT_TMP=""
    chmod 600 "$target_file"
  else
    target_file="$BACKUP_DIR/edulink_${label}_${TIMESTAMP}.tar.gz"
    CURRENT_TMP="${target_file}.part"
    docker run --rm -v "${volume_name}:/source:ro" alpine:3.20 tar -cz -C /source . > "$CURRENT_TMP"
    mv "$CURRENT_TMP" "$target_file"
    CURRENT_TMP=""
    chmod 600 "$target_file"
    echo "AVISO: BACKUP_ENCRYPTION_KEY não definida; arquivo '$label' guardado apenas comprimido (.tar.gz)." >&2
  fi

  echo "[$(date -Iseconds)] Backup $label concluído: $target_file ($(du -h "$target_file" | cut -f1))"
}

backup_volume "$PRIVATE_VOLUME" "private_storage"
backup_volume "$MEDIA_VOLUME" "media"

find "$BACKUP_DIR" -type f \( -name 'edulink_*.tar.gz' -o -name 'edulink_*.tar.gz.enc' \) -mtime +"$RETENTION_DAYS" -delete
echo "[$(date -Iseconds)] Rotação de backups de ficheiros aplicada (>${RETENTION_DAYS} dias)."
