#!/usr/bin/env bash
set -euo pipefail

# Script de deploy seguro em produção EduLink Angola.
# Uso: ./scripts/deploy-prod.sh

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [[ ! -f .env ]]; then
  echo "ERRO: Ficheiro .env ausente. Copie .env.example para .env e defina segredos fortes." >&2
  exit 1
fi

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

load_dotenv ".env"

INSECURE_VARS=()
[[ "${DEBUG:-False}" =~ ^([Tt][Rr][Uu][Ee]|1|[Yy][Ee][Ss])$ ]] && INSECURE_VARS+=("DEBUG(deve ser False)")
[[ "${SECRET_KEY:-}" == "" || "${SECRET_KEY}" == "edulink-dev-insecure-secret-key-angola-2026" || "${SECRET_KEY}" == "edulink-insecure-dev-key-change-in-production-2026-ao" ]] && INSECURE_VARS+=("SECRET_KEY")
[[ "${ALLOWED_HOSTS:-*}" == "*" ]] && INSECURE_VARS+=("ALLOWED_HOSTS")
[[ "${POSTGRES_PASSWORD:-}" == "" || "${POSTGRES_PASSWORD}" == "dev_password_123" ]] && INSECURE_VARS+=("POSTGRES_PASSWORD")
[[ "${EDULINK_FERNET_KEY:-}" == "" || "${EDULINK_FERNET_KEY}" == "dGhpcy1pcy1hLTMyLWJ5dGUtc2VjcmV0LWtleS1mb3ItZGV2IQ==" ]] && INSECURE_VARS+=("EDULINK_FERNET_KEY")
[[ "${EDULINK_JWT_SECRET:-}" == "" || "${EDULINK_JWT_SECRET}" == "edulink-passport-jwt-secret-signature-2026" ]] && INSECURE_VARS+=("EDULINK_JWT_SECRET")
[[ "${KWANZA_GATEWAY_WEBHOOK_SECRET:-}" == "" || "${KWANZA_GATEWAY_WEBHOOK_SECRET}" == "edulink-kwanza-dev-secret" ]] && INSECURE_VARS+=("KWANZA_GATEWAY_WEBHOOK_SECRET")
[[ "${KEYCLOAK_ADMIN_PASSWORD:-}" == "" || "${KEYCLOAK_ADMIN_PASSWORD}" == "edulink_kc_admin_2026" ]] && INSECURE_VARS+=("KEYCLOAK_ADMIN_PASSWORD")

if [[ ${#INSECURE_VARS[@]} -gt 0 ]]; then
  echo "ERRO: Variáveis de produção não configuradas ou com defaults de desenvolvimento: ${INSECURE_VARS[*]}" >&2
  exit 1
fi

echo "==> [1/4] Validar configuração Compose de produção..."
docker compose -f docker-compose.yml -f docker-compose.prod.yml config --quiet

echo "==> [2/4] Construir e iniciar contentores de produção..."
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build --remove-orphans

echo "==> [3/4] Aplicar migrações Django e validar configuração de produção..."
docker exec edulink_backend python manage.py migrate --noinput
docker exec edulink_backend python manage.py makemigrations --check --dry-run
docker exec edulink_backend python manage.py check --deploy

echo "==> [4/4] Verificar endpoint /health/ do backend..."
docker exec edulink_backend curl -fsS -H "Host: localhost" http://localhost:8000/health/
echo ""
echo "NOTA: Certifique-se de que o bloco Nginx stream do host (infra/nginx/host-edulink-stream.conf)"
echo "      está sincronizado (proxy_protocol on) e recarregado: sudo nginx -t && sudo systemctl reload nginx"
echo "Deploy EduLink concluído com sucesso."
