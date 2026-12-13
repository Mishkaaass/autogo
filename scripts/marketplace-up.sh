#!/usr/bin/env bash
# Build and audit before touching the running system. No down -v, no password output.
set -Eeuo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
[[ -f .env && -f api/package-lock.json && -f web/package-lock.json ]] || { echo 'Existing local setup and reviewed lockfiles required.' >&2; exit 1; }
if [[ ${DOCKER_SUDO:-0} == 1 ]]; then sudo -v; fi
source scripts/docker-common.sh
if [[ ${DOCKER_SUDO:-0} == 1 ]]; then DOCKER=(sudo -n docker); fi
printf '\n===== Dependency security gate (existing lockfiles) =====\n'
for d in api web; do
  "${DOCKER[@]}" run --rm --user "$(id -u):$(id -g)" -e HOME=/tmp \
    -v "$PWD/$d/package.json:/app/package.json:ro" -v "$PWD/$d/package-lock.json:/app/package-lock.json:ro" \
    -w /app node:22-bookworm-slim npm audit --audit-level=high
done
printf '\n===== Build + unit tests + frontend type check =====\n'
"${DOCKER[@]}" compose build api web
printf '\n===== Verified private database backup =====\n'
DOCKER_SUDO="${DOCKER_SUDO:-0}" python3 scripts/backup-db.py
printf '\n===== Apply additive marketplace migration =====\n'
if [[ ${DOCKER_SUDO:-0} == 1 ]]; then sudo -v; fi
cid=$("${DOCKER[@]}" compose ps -q db)
[[ -n "$cid" ]] || { echo 'Database not running.' >&2; exit 1; }
# pg_dump and migration use the direct container ID, no Compose stdin handling.
timeout 90 "${DOCKER[@]}" exec -i "$cid" psql -w -U autogo_admin -d autogo -v ON_ERROR_STOP=1 < db/004-marketplace.sql
printf '\n===== Replace application containers only =====\n'
"${DOCKER[@]}" compose up -d --no-build --no-deps --wait --wait-timeout 180 api
"${DOCKER[@]}" compose up -d --no-build --no-deps --force-recreate --wait --wait-timeout 180 web
"${DOCKER[@]}" compose ps
printf '\n===== Marketplace smoke test =====\n'
"${DOCKER[@]}" compose exec -T api node marketplace-smoke.mjs
port=$(sed -n 's/^AUTOGO_PORT=//p' .env)
printf '\nPASS: Open http://localhost:%s and refresh the browser.\n' "${port:-8080}"
