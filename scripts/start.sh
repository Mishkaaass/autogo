#!/usr/bin/env bash
set -Eeuo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
source scripts/docker-common.sh
if [[ ! -e .env ]]; then
  command -v openssl >/dev/null || { echo 'openssl is required to generate local secrets.' >&2; exit 1; }
  (umask 077; set -o noclobber; printf 'DB_ADMIN_PASSWORD=%s\nDB_APP_PASSWORD=%s\nDEMO_PASSWORD=%s\nAUTOGO_PORT=8080\n' "$(openssl rand -hex 24)" "$(openssl rand -hex 24)" "$(openssl rand -hex 16)" > .env)
fi
chmod 600 .env
for d in api web; do
  [[ -f "$d/package-lock.json" ]] || { echo "Missing reviewed lock: $d" >&2; exit 1; }
done
echo 'Building API and web before interrupting the running stack...'
"${DOCKER[@]}" compose build db api web
echo 'Preparing database and applying additive migrations...'
"${DOCKER[@]}" compose up -d --no-build --wait --wait-timeout 180 db
"${DOCKER[@]}" compose stop web api
db_id=$("${DOCKER[@]}" compose ps -q db)
[[ -n "$db_id" ]] || { echo 'Database container not found' >&2; exit 1; }
for migration in db/003-commerce.sql db/004-marketplace.sql db/005-scheduling.sql db/006-platform.sql db/007-guided-journey.sql db/008-offer-details.sql db/009-service-operations.sql db/010-visit-experience.sql db/011-kafka-stream.sql db/012-visit-workflow.sql db/013-pin-sharing.sql; do
  timeout 90 "${DOCKER[@]}" exec -i "$db_id" psql -w -U autogo_admin -d autogo -v ON_ERROR_STOP=1 < "$migration"
done
echo 'Building and starting AutoGo (loopback only)...'
"${DOCKER[@]}" compose up --no-build -d --wait --wait-timeout 180
"${DOCKER[@]}" compose ps
port=$(sed -n 's/^AUTOGO_PORT=//p' .env)
printf '\nOpen: http://localhost:%s\n' "${port:-8080}"
if [[ "${AUTOGO_NO_PRINT:-1}" != 1 ]]; then
  echo 'Demo accounts: customer@autogo.test / provider@autogo.test / provider2@autogo.test / admin@autogo.test'
  printf 'Generated local demo password: %s\n' "$(sed -n 's/^DEMO_PASSWORD=//p' .env)"
fi
