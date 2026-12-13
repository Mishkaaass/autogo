#!/usr/bin/env bash
# Additive schema, private backup, preserve app data and restore former images on runtime failure.
set -Eeuo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
[[ -f .env && -f api/package-lock.json && -f web/package-lock.json ]] || { echo 'Install the preceding AutoGo releases first.' >&2; exit 1; }
if [[ ${DOCKER_SUDO:-0} == 1 ]]; then sudo -v; fi
source scripts/docker-common.sh
if [[ ${DOCKER_SUDO:-0} == 1 ]]; then DOCKER=(sudo -n docker); fi
cid=$("${DOCKER[@]}" compose ps -q db)
[[ -n "$cid" ]] || { echo 'Start the existing database before rollout.' >&2; exit 1; }
"${DOCKER[@]}" exec -i "$cid" psql -w -U autogo_admin -d autogo -v ON_ERROR_STOP=1 -Atqc 'SELECT event_id FROM service_outbox LIMIT 1' >/dev/null
for d in api web; do
  old_cid=$("${DOCKER[@]}" compose ps -q "$d")
  [[ -n "$old_cid" ]] || { echo "Existing $d service must be running before upgrade." >&2; exit 1; }
  old_ref=$("${DOCKER[@]}" inspect --format '{{.Config.Image}}' "$old_cid")
  [[ "$old_ref" == "autogo-$d" || "$old_ref" == "autogo-$d:latest" ]] || { echo "Unexpected image reference: $d" >&2; exit 1; }
  old_id=$("${DOCKER[@]}" inspect --format '{{.Image}}' "$old_cid")
  if [[ $d == api ]]; then api_old=$old_id; api_ref=$old_ref; else web_old=$old_id; web_ref=$old_ref; fi
  "${DOCKER[@]}" run --rm --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD/$d/package.json:/app/package.json:ro" -v "$PWD/$d/package-lock.json:/app/package-lock.json:ro" -w /app node:22-bookworm-slim npm audit --audit-level=high
done
printf '\n===== Visit experience, privacy and event contract checks =====\n'
"${DOCKER[@]}" run --rm --network none -v "$PWD:/app:ro" -w /app node:22-bookworm-slim node --experimental-strip-types --test scripts/test-edge-policy.mjs scripts/test-flow-policy.mjs scripts/test-service-ops.mjs scripts/test-visit-policy.mjs
(cd events && PYTHONDONTWRITEBYTECODE=1 python3 -m unittest test_contract)
printf '\n===== Build API, unit tests and frontend typecheck =====\n'
"${DOCKER[@]}" compose build api web
if [[ ${DOCKER_SUDO:-0} == 1 ]]; then sudo -v; fi
printf '\n===== Pause app writes and verify database archive =====\n'
"${DOCKER[@]}" compose stop web api
if ! DOCKER_SUDO="${DOCKER_SUDO:-0}" python3 scripts/backup-db.py; then
  echo 'Backup failed; no migration was started. Restarting prior containers.' >&2
  "${DOCKER[@]}" compose start api web || true; exit 1
fi
if [[ ${DOCKER_SUDO:-0} == 1 ]]; then sudo -v; fi
printf '\n===== Add visit fields and optional Kafka ledgers (additive) =====\n'
if ! timeout 90 "${DOCKER[@]}" exec -i "$cid" psql -w -U autogo_admin -d autogo -v ON_ERROR_STOP=1 < db/010-visit-experience.sql || ! timeout 90 "${DOCKER[@]}" exec -i "$cid" psql -w -U autogo_admin -d autogo -v ON_ERROR_STOP=1 < db/011-kafka-stream.sql || ! timeout 90 "${DOCKER[@]}" exec -i "$cid" psql -w -U autogo_admin -d autogo -v ON_ERROR_STOP=1 < db/012-visit-workflow.sql || ! timeout 90 "${DOCKER[@]}" exec -i "$cid" psql -w -U autogo_admin -d autogo -v ON_ERROR_STOP=1 < db/013-pin-sharing.sql; then
  echo 'Migration failed. Restarting prior containers; inspect the SQL error.' >&2
  "${DOCKER[@]}" compose start api web || true; exit 1
fi
rollback(){
 echo 'New runtime did not pass readiness. Restoring previous application images; additive columns and database records are retained.' >&2
 if "${DOCKER[@]}" image tag "$api_old" "$api_ref" && "${DOCKER[@]}" image tag "$web_old" "$web_ref" && "${DOCKER[@]}" compose up -d --no-build --no-deps --force-recreate --wait --wait-timeout 180 api && "${DOCKER[@]}" compose up -d --no-build --no-deps --force-recreate --wait --wait-timeout 180 web; then
  echo 'Previous application containers restored. New source remains installed for diagnosis.' >&2
 else echo "Rollback incomplete: prior API $api_old / web $web_old" >&2; fi
}
printf '\n===== Launch and verify the updated app =====\n'
if ! "${DOCKER[@]}" compose up -d --no-build --no-deps --force-recreate --wait --wait-timeout 180 api || ! "${DOCKER[@]}" compose up -d --no-build --no-deps --force-recreate --wait --wait-timeout 180 web; then rollback; exit 1; fi
web_cid=$("${DOCKER[@]}" compose ps -q web)
if ! "${DOCKER[@]}" exec "$web_cid" wget -q -O /dev/null http://127.0.0.1:8080/ || ! "${DOCKER[@]}" exec "$web_cid" wget -q -O /dev/null http://127.0.0.1:8080/api/health || ! "${DOCKER[@]}" compose exec -T api node -e "Promise.all([fetch('http://127.0.0.1:3000/api/health'),fetch('http://127.0.0.1:3000/api/orders/available'),fetch('http://127.0.0.1:3000/api/admin/service-events'),fetch('http://127.0.0.1:3000/api/contact/preferences')]).then(([h,a,b,c])=>{if(!h.ok||a.status!==401||b.status!==401||c.status!==401)process.exit(1);console.log('PASS health and anonymous access denied')}).catch(()=>process.exit(1))"; then rollback; exit 1; fi
"${DOCKER[@]}" compose ps
port=$(sed -n 's/^AUTOGO_PORT=//p' .env)
printf '\nPASS: AutoGo Product Reliability installed. Open http://localhost:%s and hard refresh.\n' "${port:-8080}"
printf 'Optional demo integration test: DOCKER_SUDO=1 bash scripts/test.sh (creates and closes test bookings).\n'
