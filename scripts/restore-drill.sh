#!/usr/bin/env bash
# Restore into a disposable, network-isolated container, never the live database.
set -Eeuo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
[[ $# == 1 && -f "$1" ]] || { echo 'Usage: scripts/restore-drill.sh /absolute/private/backup.dump' >&2; exit 1; }
archive=$(realpath "$1")
[[ $(head -c 5 "$archive") == PGDMP ]] || { echo 'Invalid archive' >&2; exit 1; }
source scripts/docker-common.sh
cid=$("${DOCKER[@]}" compose ps -q db)
[[ -n "$cid" ]] || { echo 'Database not running' >&2; exit 1; }
image=$("${DOCKER[@]}" inspect --format '{{.Image}}' "$cid")
name="autogo-restore-drill-$(python3 -c 'import secrets; print(secrets.token_hex(6))')"
created=0
cleanup(){ if [[ $created == 1 ]]; then "${DOCKER[@]}" rm -f -v "$name" >/dev/null 2>&1 || true; fi; }
trap cleanup EXIT
"${DOCKER[@]}" run --pull=never --network none --name "$name" -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_DB=restore_check -d "$image" >/dev/null
created=1
for i in {1..45}; do if "${DOCKER[@]}" exec "$name" pg_isready -h 127.0.0.1 -U postgres -d restore_check >/dev/null 2>&1; then break; fi; sleep 1; done
"${DOCKER[@]}" exec "$name" pg_isready -h 127.0.0.1 -U postgres -d restore_check >/dev/null
# Keep private records off stdout. Restore complete schema and data, skip source ownership/ACLs.
timeout 180 "${DOCKER[@]}" exec -i "$name" pg_restore -w -U postgres -d restore_check --no-owner --no-acl --exit-on-error < "$archive"
"${DOCKER[@]}" exec "$name" psql -w -U postgres -d restore_check -v ON_ERROR_STOP=1 -Atc "SELECT count(*) FROM orders; SELECT count(*) FROM users; SELECT count(*) FROM inbox_notifications; SELECT count(*) FROM service_outbox; SELECT count(*) FROM support_cases;" >/dev/null
echo 'PASS: full schema/data restored into isolated temporary PostgreSQL; live database untouched.'
