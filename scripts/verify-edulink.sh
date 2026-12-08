#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "==> [1/4] Verificar higiene do repositório Git..."
if git status --porcelain | grep -E '(\.env$|db\.sqlite3$)' >/dev/null; then
  echo "ERRO: Ficheiro sensível (.env ou db.sqlite3) detetado no git status." >&2
  exit 1
fi

echo "==> [2/4] Validar configuração Docker Compose (Local + Produção) e Topologia..."
docker compose config >/dev/null
PROD_RENDERED="$(docker compose -f docker-compose.yml -f docker-compose.prod.yml config)"

if grep -qE '\.localhost' infra/caddy/Caddyfile; then
  echo "ERRO: infra/caddy/Caddyfile de produção não deve conter hosts .localhost (use Caddyfile.local)." >&2
  exit 1
fi

for forbidden_port in "published: \"80\"" "published: \"443\"" "published: \"5432\"" "published: \"8080\"" "published: \"3000\""; do
  if echo "$PROD_RENDERED" | grep -qF "$forbidden_port"; then
    echo "ERRO: Porta proibida exposta no Compose de produção ($forbidden_port)." >&2
    exit 1
  fi
done

echo "==> [3/4] Executar checks, migrações e suíte de testes Django..."
if command -v docker >/dev/null 2>&1 && docker ps --format '{{.Names}}' | grep -qx "edulink_backend"; then
  docker compose exec -T backend python manage.py check
  docker compose exec -T backend python manage.py makemigrations --check --dry-run
  docker compose exec -T backend python manage.py test -v 2
else
  (
    cd backend
    DJANGO_SETTINGS_MODULE=config.settings_local python3 manage.py check
    DJANGO_SETTINGS_MODULE=config.settings_local python3 manage.py makemigrations --check --dry-run
    DJANGO_SETTINGS_MODULE=config.settings_local python3 manage.py test -v 2
  )
fi

echo "==> [4/4] Executar build de produção Next.js..."
(
  cd frontend
  npm ci
  npm run build
)

echo "Checklist pré-deploy EduLink concluído com sucesso."
