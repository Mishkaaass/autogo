#!/usr/bin/env bash
set -Eeuo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
[[ -f .env ]] || { echo 'Start Phase 3 first.' >&2; exit 1; }
state="$HOME/.local/state/autogo-monitoring"
umask 077
mkdir -p "$state"
chmod 700 "$state"
secret="$state/grafana.env"
[[ ! -L "$secret" ]] || { echo 'Unsafe secret file.' >&2; exit 1; }
if [[ ! -f "$secret" ]]; then
  (set -o noclobber; printf 'AUTOGO_GRAFANA_PASSWORD=%s\n' "$(openssl rand -hex 24)" > "$secret")
fi
chmod 600 "$secret"
if [[ ${1:-up} == password ]]; then
  sed -n 's/^AUTOGO_GRAFANA_PASSWORD=//p' "$secret"
  exit 0
fi
if [[ ${DOCKER_SUDO:-0} == 1 ]]; then sudo -v; fi
source scripts/docker-common.sh
compose=("${DOCKER[@]}" compose --env-file .env --env-file "$secret" -f compose.yaml -f compose.monitoring.yaml)
case "${1:-up}" in
  up)
    echo 'Validating Compose and pulling monitoring images (local only)...'
    "${compose[@]}" config --quiet
    "${compose[@]}" pull prometheus grafana
    "${compose[@]}" run --rm --no-deps --entrypoint /usr/bin/promtool prometheus check config /etc/prometheus/prometheus.yml
    echo 'Building instrumented API before restarting anything...'
    "${compose[@]}" build api
    echo 'Starting API without changing database schema or volumes...'
    "${compose[@]}" up -d --no-build --wait --wait-timeout 180 db api
    # Restart proxy so it resolves the updated API address.
    "${compose[@]}" up -d --no-build --force-recreate web
    "${compose[@]}" up -d --no-build --wait --wait-timeout 180 prometheus grafana web
    python3 scripts/verify-monitoring.py
    printf '\nAutoGo dashboard: http://localhost:13000/d/autogo-operations/autogo-live-operations\nPrometheus: http://localhost:19090/alerts\nGrafana user: admin\nPassword: bash scripts/monitoring.sh password\n'
    ;;
  verify) python3 scripts/verify-monitoring.py ;;
  stop) "${compose[@]}" stop grafana prometheus ;;
  status) "${compose[@]}" ps ;;
  *) echo 'Usage: bash scripts/monitoring.sh {up|verify|password|stop|status}' >&2; exit 2 ;;
esac
