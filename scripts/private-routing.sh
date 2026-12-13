#!/usr/bin/env bash
# Explicit local opt-in. Prepares OpenStreetMap road data, no cloud costs or public listeners.
set -Eeuo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
source scripts/docker-common.sh
if [[ ${DOCKER_SUDO:-0} == 1 ]]; then sudo -v; DOCKER=(sudo -n docker); fi
state="${XDG_DATA_HOME:-$HOME/.local/share}/autogo-routing"
image='ghcr.io/project-osrm/osrm-backend:v26.11.0-debian'
reviewed='ghcr.io/project-osrm/osrm-backend@sha256:e1929ae2818226284d7ef007329098a30851c11528ab3712bc9c8d68da78278b'
# A digest-pinned prepared dataset is reused. Never overwrite a live dataset.
mkdir -p -m 700 "$state"
case "${1:-}" in
 up|prepare)
  command -v curl >/dev/null; command -v flock >/dev/null
  exec 8>"$state/.lock"; flock -n 8 || { echo 'Another routing preparation is running.' >&2; exit 1; }
  if [[ ! -s "$state/current" ]]; then
    echo 'Downloading road data and preparing a private routing graph (requires Internet, CPU and disk).'
    # Public image: avoid stale GHCR credentials without touching any existing Docker login.
    if ! "${DOCKER[@]}" image inspect "$reviewed" >/dev/null 2>&1; then
      cfg=$(mktemp -d)
      chmod 700 "$cfg"
      echo 'Pulling pinned official OSRM image with an isolated anonymous Docker config.'
      if ! "${DOCKER[@]}" --config "$cfg" pull "$reviewed"; then
        echo 'Pinned digest pull failed; checking the official release tag.' >&2
        if "${DOCKER[@]}" --config "$cfg" pull "$image"; then
          "${DOCKER[@]}" image inspect --format '{{json .RepoDigests}}' "$image"
        fi
      fi
      rmdir "$cfg" 2>/dev/null || true
      if ! "${DOCKER[@]}" image inspect "$reviewed" >/dev/null 2>&1; then
        echo "Cannot resolve reviewed official image ($image). Digest verification retained; app unchanged." >&2; exit 1
      fi
    fi
    digest="$reviewed"
    [[ "$digest" =~ ^ghcr\.io/project-osrm/osrm-backend@sha256:[a-f0-9]{64}$ ]] || { echo 'Unexpected image digest.' >&2; exit 1; }
    version=$(mktemp -d "$state/data-XXXXXXXX"); chmod 755 "$version"
    url=https://download.geofabrik.de/asia/israel-and-palestine-latest.osm.pbf
    curl --proto '=https' --tlsv1.2 --fail --location --retry 2 --connect-timeout 15 --max-time 600 "$url" -o "$version/region.osm.pbf"
    curl --proto '=https' --tlsv1.2 --fail --location --retry 2 --connect-timeout 15 --max-time 60 "$url.md5" -o "$version/source.md5"
    checksum=$(awk 'NR==1 {print $1}' "$version/source.md5")
    [[ "$checksum" =~ ^[a-fA-F0-9]{32}$ ]] || { echo 'Invalid published checksum.' >&2; exit 1; }
    printf '%s  %s\n' "$checksum" "$version/region.osm.pbf" | md5sum -c -
    sha256sum "$version/region.osm.pbf" > "$version/source.sha256"
    printf '%s\n' "$digest" > "$version/image.digest"
    for stage in extract partition customize; do
      echo "Preparing road graph: $stage"
      if [[ $stage == extract ]]; then args=(-p /opt/car.lua /data/region.osm.pbf); else args=(/data/region.osrm); fi
      if [[ ${DOCKER_SUDO:-0} == 1 ]]; then sudo -v; fi
      "${DOCKER[@]}" run --rm --network none --cap-drop ALL --security-opt no-new-privileges:true --user "$(id -u):$(id -g)" -v "$version:/data" "$digest" "osrm-$stage" --threads 2 "${args[@]}"
    done
    chmod a+r "$version"/region.osrm*
    printf '%s\n' "$(basename "$version")" > "$state/.current.new"
    mv "$state/.current.new" "$state/current"
  fi
  ;;
 status|down) ;;
 *) echo 'Usage: scripts/private-routing.sh prepare|up|status|down'; exit 2;;
esac
if [[ "${1}" == prepare ]]; then
  data=$(<"$state/current")
  [[ "$data" =~ ^data-[A-Za-z0-9]+$ && -s "$state/$data/region.osrm.partition" && -s "$state/$data/region.osm.pbf" && $(<"$state/$data/image.digest") == "$reviewed" ]] || { echo 'Incomplete or incompatible routing graph.' >&2; exit 1; }
  echo 'PASS: compatible private routing graph prepared; no application services changed.'; exit 0
fi
if [[ "${1}" == down ]]; then
  # Base composition removes only the routing flag; retain database and observability services.
  "${DOCKER[@]}" compose up -d --no-build --no-deps --force-recreate --wait --wait-timeout 120 api
  if [[ -s "$state/current" ]]; then
    data=$(cat "$state/current"); [[ "$data" =~ ^data-[A-Za-z0-9]+$ ]] || exit 1
    export AUTOGO_OSRM_DATA="$state/$data" AUTOGO_OSRM_IMAGE="$(cat "$state/$data/image.digest")"
    if [[ ${DOCKER_SUDO:-0} == 1 ]]; then DOCKER=(sudo -n --preserve-env=AUTOGO_OSRM_DATA,AUTOGO_OSRM_IMAGE docker); fi
    "${DOCKER[@]}" compose -f compose.yaml -f compose.private-routing.yaml stop osrm
  fi
  "${DOCKER[@]}" compose up -d --no-build --no-deps --force-recreate --wait --wait-timeout 120 web
  echo 'Private routing disabled; prepared map data retained.'; exit 0
fi
[[ -s "$state/current" ]] || { echo 'No prepared private road data. Run up first.'; exit 1; }
data=$(cat "$state/current"); [[ "$data" =~ ^data-[A-Za-z0-9]+$ ]] || exit 1
export AUTOGO_OSRM_DATA="$state/$data" AUTOGO_OSRM_IMAGE="$(cat "$state/$data/image.digest")"
[[ "$AUTOGO_OSRM_IMAGE" =~ ^ghcr\.io/project-osrm/osrm-backend@sha256:[a-f0-9]{64}$ ]] || exit 1
if [[ ${DOCKER_SUDO:-0} == 1 ]]; then DOCKER=(sudo -n --preserve-env=AUTOGO_OSRM_DATA,AUTOGO_OSRM_IMAGE docker); fi
c=("${DOCKER[@]}" compose -f compose.yaml -f compose.private-routing.yaml)
probe(){ timeout -k 2s 12s "${DOCKER[@]}" exec "$(timeout -k 2s 8s "${DOCKER[@]}" compose ps -q api)" node -e "fetch('http://osrm:5000/route/v1/driving/34.7818,32.0853;34.7900,32.0900?overview=false',{signal:AbortSignal.timeout(4000)}).then(async r=>{const j=await r.json();if(!r.ok||j.code!=='Ok'||!Number.isFinite(j.routes?.[0]?.duration))process.exit(1);console.log('PASS: private road routing, synthetic public coordinates')}).catch(()=>process.exit(1))"; }
if [[ "$1" == status ]]; then "${c[@]}" ps osrm api; probe; exit; fi
if [[ ${DOCKER_SUDO:-0} == 1 ]]; then sudo -v; fi
"${c[@]}" build osrm
"${c[@]}" up -d --no-build --no-deps osrm
ready=0
for i in {1..30}; do if probe; then ready=1; break; fi; sleep 2; done
[[ $ready == 1 ]] || { echo 'Router did not pass probe; API not changed.' >&2; exit 1; }
if ! "${c[@]}" up -d --no-build --no-deps --force-recreate --wait --wait-timeout 120 api; then
 echo 'API startup failed. Restoring base API configuration.' >&2
 "${DOCKER[@]}" compose up -d --no-build --no-deps --force-recreate --wait --wait-timeout 120 api || true
 "${DOCKER[@]}" compose up -d --no-build --no-deps --force-recreate --wait --wait-timeout 120 web || true; exit 1
fi
"${DOCKER[@]}" compose up -d --no-build --no-deps --force-recreate --wait --wait-timeout 120 web
probe
echo 'PASS: private routing enabled. Real device GPS with a confirmed destination can now request road routes. No live traffic data.'
echo 'Base Compose upgrades can reset the flag; run this command again after future upgrades.'
