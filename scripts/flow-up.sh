#!/usr/bin/env bash
# Frontend-only rollout: no migrations, no data reset, no secret printing.
set -Eeuo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
[[ -f .env && -f web/package-lock.json && -f db/007-guided-journey.sql ]] || { echo 'Complete the Guided Journey setup first.' >&2; exit 1; }
if [[ ${DOCKER_SUDO:-0} == 1 ]]; then sudo -v; fi
source scripts/docker-common.sh
if [[ ${DOCKER_SUDO:-0} == 1 ]]; then DOCKER=(sudo -n docker); fi
api_cid=$("${DOCKER[@]}" compose ps -q api)
[[ -n "$api_cid" ]] || { echo 'Start the existing AutoGo API before rollout.' >&2; exit 1; }
if ! "${DOCKER[@]}" exec "$api_cid" node -e "if(!require('fs').existsSync('/app/dist/demo-runner.js'))process.exit(1);fetch('http://127.0.0.1:3000/api/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"; then
  echo 'Guided Journey API is not running. Complete scripts/journey-up.sh first.' >&2
  exit 1
fi
old_cid=$("${DOCKER[@]}" compose ps -q web)
[[ -n "$old_cid" ]] || { echo 'Existing web service must be running before upgrade.' >&2; exit 1; }
old_status=$("${DOCKER[@]}" inspect --format '{{.State.Health.Status}}' "$old_cid")
[[ "$old_status" == healthy ]] || { echo 'Existing web service is not healthy. Fix it before rollout.' >&2; exit 1; }
old_id=$("${DOCKER[@]}" inspect --format '{{.Image}}' "$old_cid")
old_ref=$("${DOCKER[@]}" inspect --format '{{.Config.Image}}' "$old_cid")
[[ "$old_ref" == autogo-web || "$old_ref" == autogo-web:latest ]] || { echo 'Unexpected web image name. Refusing automatic rollout.' >&2; exit 1; }
printf '\n===== Frontend dependency security gate =====\n'
"${DOCKER[@]}" run --rm --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -v "$PWD/web/package.json:/app/package.json:ro" -v "$PWD/web/package-lock.json:/app/package-lock.json:ro" \
  -w /app node:22-bookworm-slim npm audit --audit-level=high
printf '\n===== UX logic regression tests =====\n'
"${DOCKER[@]}" run --rm --network none --user "$(id -u):$(id -g)" -v "$PWD/scripts/test-flow-policy.mjs:/app/scripts/test-flow-policy.mjs:ro" -v "$PWD/web/src/flow-policy.ts:/app/web/src/flow-policy.ts:ro" -w /app node:22-bookworm-slim node --experimental-strip-types --test scripts/test-flow-policy.mjs
printf '\n===== Frontend TypeScript check + production build =====\n'
"${DOCKER[@]}" compose build web
if [[ ${DOCKER_SUDO:-0} == 1 ]]; then sudo -v; fi
printf '\n===== Replace only the web container =====\n'
if ! "${DOCKER[@]}" compose up -d --no-build --no-deps --force-recreate --wait --wait-timeout 120 web; then
  echo 'New web service failed its health check. Restoring the previous image.' >&2
  if "${DOCKER[@]}" image tag "$old_id" "$old_ref" && "${DOCKER[@]}" compose up -d --no-build --no-deps --force-recreate --wait --wait-timeout 120 web; then
    echo 'Previous web service restored. New source files remain installed for debugging.' >&2
  else
    echo 'Automatic runtime rollback failed. Previous image ID:' "$old_id" >&2
  fi
  exit 1
fi
printf '\n===== Verify running frontend and proxied API =====\n'
web_cid=$("${DOCKER[@]}" compose ps -q web)
"${DOCKER[@]}" exec "$web_cid" wget -q -O /dev/null http://127.0.0.1:8080/
"${DOCKER[@]}" exec "$web_cid" wget -q -O /dev/null http://127.0.0.1:8080/api/health
"${DOCKER[@]}" compose ps
port=$(sed -n 's/^AUTOGO_PORT=//p' .env)
printf '\nPASS: Flow Experience installed. Open http://localhost:%s and hard refresh.\n' "${port:-8080}"
