#!/usr/bin/env bash
# No cloud changes, no database volume deletion. Build/audit before stopping services.
set -Eeuo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
[[ -f .env && -f api/package-lock.json && -f web/package-lock.json ]] || { echo 'Install Platform Experience first.' >&2; exit 1; }
if [[ ${DOCKER_SUDO:-0} == 1 ]]; then sudo -v; fi
source scripts/docker-common.sh
if [[ ${DOCKER_SUDO:-0} == 1 ]]; then DOCKER=(sudo -n docker); fi
# Verify the preceding schema exists before replacing running application containers.
cid=$("${DOCKER[@]}" compose ps -q db)
[[ -n "$cid" ]] || { echo 'Existing database must be running.' >&2; exit 1; }
"${DOCKER[@]}" exec -i "$cid" psql -w -U autogo_admin -d autogo -v ON_ERROR_STOP=1 -Atqc 'SELECT auto_match FROM orders LIMIT 1' >/dev/null
"${DOCKER[@]}" exec -i "$cid" psql -w -U autogo_admin -d autogo -v ON_ERROR_STOP=1 -Atqc 'SELECT id FROM inbox_notifications LIMIT 1' >/dev/null
for d in api web; do
  "${DOCKER[@]}" run --rm --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD/$d/package.json:/app/package.json:ro" -v "$PWD/$d/package-lock.json:/app/package-lock.json:ro" -w /app node:22-bookworm-slim npm audit --audit-level=high
done
printf '\n===== Build API + unit tests + frontend type check =====\n'
"${DOCKER[@]}" compose build api web
if [[ ${DOCKER_SUDO:-0} == 1 ]]; then sudo -v; fi
cid=$("${DOCKER[@]}" compose ps -q db)
[[ -n "$cid" ]] || { echo 'Existing database must be running.' >&2; exit 1; }
printf '\n===== Pause app writes, verify a private database backup =====\n'
"${DOCKER[@]}" compose stop web api
if ! DOCKER_SUDO="${DOCKER_SUDO:-0}" python3 scripts/backup-db.py; then
  echo 'Backup failed; migration not started. Restarting the existing containers.' >&2
  "${DOCKER[@]}" compose start api web || true
  exit 1
fi
if [[ ${DOCKER_SUDO:-0} == 1 ]]; then sudo -v; fi
printf '\n===== Apply transactional guided journey migration =====\n'
if ! timeout 90 "${DOCKER[@]}" exec -i "$cid" psql -w -U autogo_admin -d autogo -v ON_ERROR_STOP=1 < db/007-guided-journey.sql; then
  echo 'Migration failed. The database transaction is rolled back on connection close. Application remains stopped; inspect error before retry.' >&2
  exit 1
fi
printf '\n===== Start updated API and web =====\n'
# Old API cannot safely serve new reservations. Do not automatically downgrade after schema change.
"${DOCKER[@]}" compose up -d --no-build --no-deps --force-recreate --wait --wait-timeout 180 api
"${DOCKER[@]}" compose up -d --no-build --no-deps --force-recreate --wait --wait-timeout 180 web
"${DOCKER[@]}" compose ps
printf '\n===== Readiness check (does not create orders) =====\n'
"${DOCKER[@]}" compose exec -T api node -e "Promise.all([fetch('http://127.0.0.1:3000/api/health'),fetch('http://127.0.0.1:3000/api/services'),fetch('http://127.0.0.1:3000/api/inbox')]).then(async ([h,s,i])=>{if(!h.ok||!s.ok||i.status!==401||!Array.isArray(await s.json()))process.exit(1);console.log('PASS health, catalog and anonymous access denied')}).catch(()=>process.exit(1))"
port=$(sed -n 's/^AUTOGO_PORT=//p' .env)
printf '\nPASS: AutoGo Guided Journey. Open http://localhost:%s and hard refresh.\n' "${port:-8080}"
