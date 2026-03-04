#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
COMPOSE_FILE="${ROOT_DIR}/docker-compose.yml"

if ! command -v docker >/dev/null 2>&1; then
  echo "docker not found. Install Docker Desktop / Docker Engine."
  exit 1
fi

if ! command -v docker-compose >/dev/null 2>&1 && ! docker compose version >/dev/null 2>&1; then
  echo "docker compose not found. Install Docker Compose."
  exit 1
fi

POSTGRES_PASSWORD="${POSTGRES_PASSWORD:?POSTGRES_PASSWORD must be set to run tests}"
export POSTGRES_PASSWORD
export TEST_DATABASE_URL="postgresql://esports_admin:${POSTGRES_PASSWORD}@localhost:5432/esports_manager"

echo "Starting Postgres..."
docker compose -f "${COMPOSE_FILE}" up -d postgres

echo "Waiting for Postgres to be ready..."
for i in {1..30}; do
  if docker compose -f "${COMPOSE_FILE}" exec -T postgres pg_isready -U esports_admin -d esports_manager >/dev/null 2>&1; then
    echo "Postgres is ready."
    break
  fi
  if [ "$i" -eq 30 ]; then
    echo "Postgres did not become ready in time."
    exit 1
  fi
  sleep 1
done

cd "${ROOT_DIR}/server"

if [ -f package-lock.json ]; then
  npm ci
else
  npm install
fi

npm run coverage
