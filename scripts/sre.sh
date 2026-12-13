#!/usr/bin/env bash
# Local optional diagnostics. Keeps data, Kafka, routing and environment intact.
set -Eeuo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
[[ -f .env && -f api/package-lock.json && -f compose.events.yaml ]] || { echo 'Install Product Reliability first.' >&2; exit 1; }
if [[ ${DOCKER_SUDO:-0} == 1 ]]; then sudo -v; fi
source scripts/docker-common.sh
if [[ ${DOCKER_SUDO:-0} == 1 ]]; then DOCKER=(sudo -n docker); fi
api_cid=$("${DOCKER[@]}" compose ps -q api)
[[ -n "$api_cid" ]] || { echo 'Start the existing API first.' >&2; exit 1; }
verify(){
 echo 'Verifying a real API request in logs and traces...'
 timeout 110 "${DOCKER[@]}" compose exec -T api node --input-type=module - < scripts/sre-verify.mjs || return 1
 python3 scripts/verify-monitoring.py || return 1
 echo 'PASS: SRE verification complete. Grafana: http://localhost:13000/d/autogo-sre/'
}
security=0
case "${1:-}" in
 verify) verify; exit;;
 status) "${DOCKER[@]}" ps --filter label=com.docker.compose.project=autogo; exit;;
 up) ;;
 security-up) security=1;;
 *) echo 'Usage: scripts/sre.sh up|security-up|verify|status'; exit 2;;
esac
secret="$HOME/.local/state/autogo-monitoring/grafana.env"
[[ -f "$secret" && ! -L "$secret" ]] || { echo 'Start the existing monitoring stack first.' >&2; exit 1; }
routing=$("${DOCKER[@]}" exec "$api_cid" node -e 'console.log(process.env.AUTOGO_PRIVATE_ROUTING==="true"?"true":"false")')
files=(-f compose.yaml)
if [[ "$routing" == true ]]; then
 state="${XDG_DATA_HOME:-$HOME/.local/share}/autogo-routing"
 [[ -s "$state/current" ]] || { echo 'Routing enabled but dataset pointer missing; no changes.' >&2; exit 1; }
 data=$(cat "$state/current"); [[ "$data" =~ ^data-[A-Za-z0-9]+$ ]] || exit 1
 export AUTOGO_OSRM_DATA="$state/$data" AUTOGO_OSRM_IMAGE="$(cat "$state/$data/image.digest")"
 [[ -f "$AUTOGO_OSRM_DATA/region.osrm.partition" && "$AUTOGO_OSRM_IMAGE" =~ ^ghcr\.io/project-osrm/osrm-backend@sha256:[a-f0-9]{64}$ ]] || { echo 'Prepared route data invalid.' >&2; exit 1; }
 if [[ ${DOCKER_SUDO:-0} == 1 ]]; then DOCKER=(sudo -n --preserve-env=AUTOGO_OSRM_DATA,AUTOGO_OSRM_IMAGE docker); fi
 files+=(-f compose.private-routing.yaml)
fi
was_sre=$("${DOCKER[@]}" exec "$api_cid" node -e 'console.log(process.env.AUTOGO_SRE==="true"?"true":"false")')
base=("${DOCKER[@]}" compose --env-file .env --env-file "$secret" "${files[@]}" -f compose.monitoring.yaml)
new=("${base[@]}" -f compose.sre.yaml)
prior=("${base[@]}")
if [[ "$was_sre" == true ]]; then prior+=(-f compose.sre.yaml); fi
# Respect the actual running Grafana/Prometheus image references.
images=$("${base[@]}" config --images)
for svc in prometheus grafana; do
 cid=$("${base[@]}" ps -q "$svc")
 [[ -n "$cid" ]] || { echo "$svc must be running first." >&2; exit 1; }
 ref=$("${DOCKER[@]}" inspect --format '{{.Config.Image}}' "$cid")
 grep -Fxq "$ref" <<< "$images" || { echo "$svc image differs from Compose; no rollout." >&2; exit 1; }
done
old_ref=$("${DOCKER[@]}" inspect --format '{{.Config.Image}}' "$api_cid")
[[ "$old_ref" == autogo-api || "$old_ref" == autogo-api:latest ]] || { echo 'Unexpected API image.' >&2; exit 1; }
old_id=$("${DOCKER[@]}" inspect --format '{{.Image}}' "$api_cid")
web_cid=$("${DOCKER[@]}" compose ps -q web)
[[ -n "$web_cid" ]] || { echo 'Web must be running first.' >&2; exit 1; }
old_web_ref=$("${DOCKER[@]}" inspect --format '{{.Config.Image}}' "$web_cid")
[[ "$old_web_ref" == autogo-web || "$old_web_ref" == autogo-web:latest ]] || { echo 'Unexpected web image.' >&2; exit 1; }
old_web_id=$("${DOCKER[@]}" inspect --format '{{.Image}}' "$web_cid")
# Docker's containerd store may no longer resolve an untagged running image.
# Refuse replacement if the exact previous images cannot be retained.
rollback_api=""; rollback_web=""
if [[ "$security" == 1 ]]; then
 stamp=$(python3 -c 'import secrets; print(secrets.token_hex(6))')
 rollback_api="autogo-api:rollback-$stamp"; rollback_web="autogo-web:rollback-$stamp"
 for id in "$old_id" "$old_web_id"; do
   if ! "${DOCKER[@]}" image inspect "$id" >/dev/null 2>&1; then
     echo "BLOCKED: old running image is not available for rollback: $id. Leave running containers untouched; run security-lab.py candidates separately." >&2; exit 1
   fi
 done
 "${DOCKER[@]}" image tag "$old_id" "$rollback_api"
 "${DOCKER[@]}" image tag "$old_web_id" "$rollback_web"
 echo "Preserved rollback tags: $rollback_api $rollback_web"
fi
restore_tags(){
 if [[ ${DOCKER_SUDO:-0} == 1 ]]; then sudo -v || return 1; fi
 "${DOCKER[@]}" image tag "${rollback_api:-$old_id}" "$old_ref" && "${DOCKER[@]}" image tag "${rollback_web:-$old_web_id}" "$old_web_ref"
}
"${new[@]}" config --quiet
printf '\n===== Pinned diagnostic images =====\n'
"${new[@]}" pull loki tempo
printf '\n===== Existing dependency audit and API build =====\n'
"${DOCKER[@]}" run --rm --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD/api/package.json:/app/package.json:ro" -v "$PWD/api/package-lock.json:/app/package-lock.json:ro" -w /app node:22-bookworm-slim npm audit --audit-level=high
if [[ "$security" == 1 ]]; then
 printf '\n===== Build patched app candidates, scan exact image IDs before rollout =====\n'
 if ! "${new[@]}" build api web; then restore_tags; exit 1; fi
 if [[ ${DOCKER_SUDO:-0} == 1 ]]; then sudo -v; fi
 candidate_api=$("${DOCKER[@]}" image inspect --format '{{.Id}}' "$old_ref")
 candidate_web=$("${DOCKER[@]}" image inspect --format '{{.Id}}' "$old_web_ref")
 if ! python3 scripts/security-scan.py --candidate "api=$candidate_api" --candidate "web=$candidate_web"; then
   restore_tags || echo 'WARN: rollback tags could not be restored; existing containers were not replaced.' >&2; echo 'BLOCKED: app candidate scan; existing containers unchanged.' >&2; exit 1
 fi
 [[ $("${DOCKER[@]}" image inspect --format '{{.Id}}' "$old_ref") == "$candidate_api" && $("${DOCKER[@]}" image inspect --format '{{.Id}}' "$old_web_ref") == "$candidate_web" ]] || { restore_tags; exit 1; }
else
 "${new[@]}" build api
fi
if [[ ${DOCKER_SUDO:-0} == 1 ]]; then sudo -v; fi
printf '\n===== Start private log and trace backends =====\n'
"${new[@]}" up -d --no-build --pull never --no-deps loki tempo
ready=0
for i in {1..45}; do
 if "${DOCKER[@]}" exec "$api_cid" node -e "Promise.all(['http://loki:3100/ready','http://tempo:3200/ready'].map(u=>fetch(u,{signal:AbortSignal.timeout(2000)}))).then(rs=>{if(!rs.every(r=>r.ok))process.exit(1)}).catch(()=>process.exit(1))"; then ready=1; break; fi
 if ((i%5==0)); then printf 'Waiting for diagnostic backends (%s/45)\n' "$i"; fi
 sleep 2
done
[[ "$ready" == 1 ]] || { if [[ "$security" == 1 ]]; then restore_tags; fi; echo 'Loki or Tempo not ready; running API unchanged.' >&2; "${new[@]}" logs --tail 30 loki tempo; exit 1; }
printf '\n===== Validate monitoring rules =====\n'
if ! "${new[@]}" run --rm --no-deps --pull never --entrypoint /usr/bin/promtool prometheus check config /etc/prometheus/prometheus.yml; then
 if [[ "$security" == 1 ]]; then restore_tags; fi; exit 1
fi
if ! "${new[@]}" up -d --no-build --pull never --no-deps --force-recreate prometheus grafana; then
 if [[ "$security" == 1 ]]; then restore_tags; fi; exit 1
fi
if [[ ${DOCKER_SUDO:-0} == 1 ]]; then sudo -v; fi
rollback(){
 echo 'Application or route readiness failed; restoring previous API image and overlay.' >&2
 restore_tags && "${prior[@]}" up -d --no-build --pull never --no-deps --force-recreate --wait --wait-timeout 120 api && "${prior[@]}" up -d --no-build --pull never --no-deps --force-recreate --wait --wait-timeout 120 web || echo 'Rollback incomplete; inspect API/web logs.' >&2
}
printf '\n===== Replace API and reload reverse proxy; no schema changes =====\n'
if ! "${new[@]}" up -d --no-build --pull never --no-deps --force-recreate --wait --wait-timeout 120 api || ! "${new[@]}" up -d --no-build --pull never --no-deps --force-recreate --wait --wait-timeout 120 web; then rollback; exit 1; fi
if [[ "$routing" == true ]]; then
 if ! "${new[@]}" exec -T api node -e "if(process.env.AUTOGO_PRIVATE_ROUTING!=='true')process.exit(1);fetch('http://osrm:5000/route/v1/driving/34.7818,32.0853;34.7900,32.0900?overview=false',{signal:AbortSignal.timeout(4000)}).then(async r=>{const j=await r.json();if(!r.ok||j.code!=='Ok')process.exit(1)}).catch(()=>process.exit(1))"; then rollback; exit 1; fi
 echo 'PASS: private road routing preserved.'
fi
if ! "${new[@]}" exec -T api node -e "Promise.all([fetch('http://web:8080/api/health',{signal:AbortSignal.timeout(5000)}),fetch('http://web:8080/api/admin/service-events',{signal:AbortSignal.timeout(5000)})]).then(([h,a])=>{if(!h.ok||a.status!==401)process.exit(1)}).catch(()=>process.exit(1))"; then rollback; exit 1; fi
if [[ "$security" == 1 ]]; then
 for svc in api web; do
   expected=$candidate_api; [[ "$svc" == web ]] && expected=$candidate_web
   cid=$("${new[@]}" ps -q "$svc")
   if [[ $("${DOCKER[@]}" inspect --format '{{.Image}}' "$cid") != "$expected" ]]; then rollback; exit 1; fi
 done
fi
if ! verify; then rollback; exit 1; fi
if [[ "$security" == 1 ]]; then
 if ! python3 scripts/security-check.py --full; then rollback; exit 1; fi
 echo 'PASS: locally promoted exact API/web candidates; not full-stack production clearance.'
fi
printf '\nPASS: SRE enabled; existing DB, Kafka, passwords, and routes retained.\n'
echo 'Re-run scripts/sre.sh up if a future base-Compose deployment disables the optional telemetry flag.'
