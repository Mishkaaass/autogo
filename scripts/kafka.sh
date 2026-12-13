#!/usr/bin/env bash
# Optional local single-broker event stack; no public port, no cloud, no volume removal.
set -Eeuo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
source scripts/docker-common.sh
if [[ ${DOCKER_SUDO:-0} == 1 ]]; then sudo -v; DOCKER=(sudo -n docker); fi
state="$HOME/.local/state/autogo-kafka"
case "${1:-}" in up|down|status|verify) ;; *) echo 'Usage: scripts/kafka.sh up|status|verify|down';exit 2;; esac
if [[ "$1" == up ]]; then
  (umask 077; mkdir -p "$state"; chmod 700 "$state"; [[ -s "$state/password" ]] || openssl rand -hex 32 > "$state/password"; [[ -s "$state/cluster" ]] || python3 -c 'import uuid,base64; print(base64.urlsafe_b64encode(uuid.uuid4().bytes).decode().rstrip("="))' > "$state/cluster")
fi
[[ -s "$state/password" && -s "$state/cluster" ]] || { echo 'Run kafka.sh up first.';exit 1; }
[[ ! -L "$state/password" && ! -L "$state/cluster" ]] || exit 1
export AUTOGO_EVENT_UID="$(id -u)" AUTOGO_EVENT_GID="$(id -g)" AUTOGO_EVENT_PASSWORD_FILE="$state/password" AUTOGO_KAFKA_CLUSTER="$(cat "$state/cluster")"
# sudo strips the environment: explicitly forward only non-secret configuration.
if [[ ${DOCKER_SUDO:-0} == 1 ]]; then DOCKER=(sudo -n --preserve-env=AUTOGO_EVENT_UID,AUTOGO_EVENT_GID,AUTOGO_EVENT_PASSWORD_FILE,AUTOGO_KAFKA_CLUSTER docker); fi
c=("${DOCKER[@]}" compose -f compose.yaml -f compose.events.yaml)
psql(){ "${DOCKER[@]}" compose exec -T db psql -w -U autogo_admin -d autogo -v ON_ERROR_STOP=1 "$@"; }
# Read-only queries use non-interactive docker exec and bounded execution.
read_db(){
  local db_id
  db_id=$(timeout -k 2s 10s "${DOCKER[@]}" compose ps -q db) || return 1
  [[ -n "$db_id" && "$db_id" != *$'\n'* ]] || { echo 'Expected exactly one running DB container.' >&2; return 1; }
  timeout -k 2s 12s "${DOCKER[@]}" exec -e 'PGOPTIONS=-c statement_timeout=5000 -c lock_timeout=3000' "$db_id" psql -X -w -P pager=off -U autogo_admin -d autogo -v ON_ERROR_STOP=1 "$@" </dev/null
}
status(){
  timeout -k 2s 15s "${c[@]}" ps -a kafka event-relay event-audit event-analytics
  read_db -c "SELECT worker,now()-last_seen AS heartbeat_age FROM kafka_worker_status ORDER BY worker; SELECT (SELECT count(*) FROM service_outbox) AS source_events,(SELECT count(*) FROM kafka_delivery WHERE published_at IS NOT NULL) AS published,(SELECT count(*) FROM kafka_receipts WHERE consumer='audit') AS audit,(SELECT count(*) FROM kafka_receipts WHERE consumer='analytics') AS analytics,(SELECT count(*) FROM kafka_dead_letters) AS rejected;"
}
worker_logs(){
  echo 'Recent event worker logs:' >&2
  timeout -k 2s 15s "${c[@]}" logs --no-color --tail=12 event-relay event-audit event-analytics || true
}
verify(){
  local result enabled total published audit analytics workers rejected i
  echo 'Verifying Kafka: source -> broker ACK -> audit + analytics (read-only).'
  for i in {1..30}; do
    if ! result=$(read_db -Atqc "SELECT (SELECT enabled FROM kafka_config),(SELECT count(*) FROM service_outbox),(SELECT count(*) FROM kafka_delivery WHERE published_at IS NOT NULL),(SELECT count(*) FROM kafka_receipts WHERE consumer='audit'),(SELECT count(*) FROM kafka_receipts WHERE consumer='analytics'),(SELECT count(*) FROM kafka_worker_status WHERE last_seen>now()-interval '30 seconds'),(SELECT count(*) FROM kafka_dead_letters)"); then
      echo 'FAIL: database query failed or timed out.' >&2; worker_logs; return 1
    fi
    if [[ ! "$result" =~ ^[tf]\|[0-9]+\|[0-9]+\|[0-9]+\|[0-9]+\|[0-9]+\|[0-9]+$ ]]; then
      echo 'FAIL: unexpected verification result.' >&2; return 1
    fi
    IFS='|' read -r enabled total published audit analytics workers rejected <<< "$result"
    printf '[%02d/30] source=%s published=%s audit=%s analytics=%s live_workers=%s/3 DLQ=%s enabled=%s\n' "$i" "$total" "$published" "$audit" "$analytics" "$workers" "$rejected" "$enabled"
    if [[ "$enabled" != t ]]; then echo 'Kafka transport disabled. Run kafka.sh up.' >&2; return 1; fi
    if (( total > 0 && published == total && audit == total && analytics == total && workers == 3 )); then
      echo 'PASS: all persisted booking events acknowledged by Kafka and both durable consumers.'
      if (( rejected > 0 )); then echo 'NOTICE: historical DLQ entries exist; investigate them.'; fi
      status; return
    fi
    if (( total == 0 && workers == 3 )); then echo 'No booking events yet. Create a demo booking and retry.' >&2; return 1; fi
    if (( i < 30 )); then sleep 2; fi
  done
  status || true
  worker_logs
  echo 'FAIL: event delivery not caught up or workers unhealthy. See counts and logs above.' >&2; return 1
}

case "$1" in
 up)
  psql -Atqc 'SELECT count(*) FROM kafka_config' >/dev/null
  # Build/audit before making changes. Only the new optional services are built.
  "${c[@]}" config --quiet
  "${c[@]}" build kafka event-relay
  if [[ ${DOCKER_SUDO:-0} == 1 ]]; then sudo -v; fi
  password=$(cat "$state/password");[[ "$password" =~ ^[a-f0-9]{64}$ ]] || exit 1
  # The password travels via private stdin, never a process argument or a repository file.
  { cat <<'SQL'
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='autogo_event_worker') THEN CREATE ROLE autogo_event_worker LOGIN; END IF; END $$;
SQL
  printf "ALTER ROLE autogo_event_worker WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS PASSWORD '%s';\n" "$password"
  cat <<'SQL'
GRANT CONNECT ON DATABASE autogo TO autogo_event_worker;
GRANT USAGE ON SCHEMA public TO autogo_event_worker;
GRANT SELECT ON service_outbox TO autogo_event_worker;
GRANT SELECT,INSERT,UPDATE ON kafka_delivery,kafka_worker_status TO autogo_event_worker;
GRANT SELECT,INSERT ON kafka_receipts,kafka_dead_letters TO autogo_event_worker;
SQL
  } | psql -q
  unset password
  "${c[@]}" up -d --no-deps --no-build --wait --wait-timeout 240 kafka
  "${c[@]}" run --rm --no-deps event-relay topics
  psql -c 'UPDATE kafka_config SET enabled=true'
  "${c[@]}" up -d --no-deps --no-build event-relay event-audit event-analytics
  verify;;
 status)status;;
 verify)verify;;
 down)psql -c 'UPDATE kafka_config SET enabled=false';"${c[@]}" stop event-relay event-audit event-analytics kafka;echo 'Stopped optional Kafka stack. Volumes and events retained.';;
esac
