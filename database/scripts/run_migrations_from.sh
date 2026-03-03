#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/../.." && pwd)"
MIGRATIONS_DIR="${ROOT_DIR}/database/migrations"

MODE="${MODE:-docker}"      # docker | local
FROM="${FROM:-}"
TO="${TO:-}"
DRY_RUN="${DRY_RUN:-0}"     # 1 to print only

usage() {
  cat <<'EOF'
Run database migrations from a starting migration number.

Usage:
  database/scripts/run_migrations_from.sh --from <number> [--to <number>] [--mode docker|local] [--dry-run]

Examples:
  database/scripts/run_migrations_from.sh --from 67
  FROM=67 database/scripts/run_migrations_from.sh
  database/scripts/run_migrations_from.sh --from 67 --to 70 --dry-run
  database/scripts/run_migrations_from.sh --from 1 --mode local

Notes:
  - In docker mode, this uses: docker exec -i esports-postgres psql ...
  - In local mode, this uses: psql ...
EOF
}

is_int() {
  [[ "${1:-}" =~ ^[0-9]+$ ]]
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --from)
      FROM="${2:-}"
      shift 2
      ;;
    --to)
      TO="${2:-}"
      shift 2
      ;;
    --mode)
      MODE="${2:-}"
      shift 2
      ;;
    --dry-run)
      DRY_RUN=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown argument: $1" >&2
      usage
      exit 1
      ;;
  esac
done

if ! is_int "${FROM}"; then
  echo "Error: --from <number> is required (or set FROM=<number>)." >&2
  exit 1
fi

if [[ -n "${TO}" ]] && ! is_int "${TO}"; then
  echo "Error: --to must be a number." >&2
  exit 1
fi

if [[ "${MODE}" != "docker" && "${MODE}" != "local" ]]; then
  echo "Error: --mode must be 'docker' or 'local'." >&2
  exit 1
fi

if [[ ! -d "${MIGRATIONS_DIR}" ]]; then
  echo "Error: migrations directory not found: ${MIGRATIONS_DIR}" >&2
  exit 1
fi

run_file() {
  local file="$1"
  if [[ "${DRY_RUN}" == "1" ]]; then
    echo "[dry-run] Would run: ${file}"
    return 0
  fi

  echo "Running ${file}..."
  if [[ "${MODE}" == "docker" ]]; then
    docker exec -i esports-postgres psql -v ON_ERROR_STOP=1 -U esports_admin -d esports_manager < "${file}"
  else
    psql -v ON_ERROR_STOP=1 -U esports_admin -d esports_manager -f "${file}"
  fi
}

ran_any=0
shopt -s nullglob
for file in "${MIGRATIONS_DIR}"/[0-9]*.sql; do
  base="$(basename "${file}")"
  num="${base%%_*}"

  if ! is_int "${num}"; then
    continue
  fi

  num_val=$((10#${num}))
  from_val=$((10#${FROM}))

  if (( num_val < from_val )); then
    continue
  fi

  if [[ -n "${TO}" ]]; then
    to_val=$((10#${TO}))
    if (( num_val > to_val )); then
      continue
    fi
  fi

  run_file "${file}"
  ran_any=1
done

if [[ "${ran_any}" == "0" ]]; then
  echo "No migrations matched your range (from=${FROM}${TO:+, to=${TO}})."
  exit 1
fi

echo "Done."
