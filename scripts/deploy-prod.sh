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

set -a
# shellcheck disable=SC1091
source .env
set +a

INSECURE_VARS=()
[[ "${SECRET_KEY:-}" == "" || "${SECRET_KEY}" == "edulink-dev-insecure-secret-key-angola-2026" ]] && INSECURE_VARS+=("SECRET_KEY")
[[ "${POSTGRES_PASSWORD:-}" == "" || "${POSTGRES_PASSWORD}" == "dev_password_123" ]] && INSECURE_VARS+=("POSTGRES_PASSWORD")
[[ "${EDULINK_FERNET_KEY:-}" == "" || "${EDULINK_FERNET_KEY}" == "dGhpcy1pcy1hLTMyLWJ5dGUtc2VjcmV0LWtleS1mb3ItZGV2IQ==" ]] && INSECURE_VARS+=("EDULINK_FERNET_KEY")
[[ "${EDULINK_JWT_SECRET:-}" == "" || "${EDULINK_JWT_SECRET}" == "edulink-passport-jwt-secret-signature-2026" ]] && INSECURE_VARS+=("EDULINK_JWT_SECRET")
[[ "${KWANZA_GATEWAY_WEBHOOK_SECRET:-}" == "" || "${KWANZA_GATEWAY_WEBHOOK_SECRET}" == "edulink-kwanza-dev-secret" ]] && INSECURE_VARS+=("KWANZA_GATEWAY_WEBHOOK_SECRET")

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
docker exec edulink_backend curl -fsS http://localhost:8000/health/
echo ""
echo "Deploy EduLink concluído com sucesso."
