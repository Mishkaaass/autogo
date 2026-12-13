#!/usr/bin/env bash
set -Eeuo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
source scripts/docker-common.sh
"${DOCKER[@]}" compose exec -T api node smoke.mjs

"${DOCKER[@]}" compose exec -T api node live-smoke.mjs

"${DOCKER[@]}" compose exec -T api node marketplace-smoke.mjs
