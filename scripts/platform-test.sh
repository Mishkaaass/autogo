#!/usr/bin/env bash
set -Eeuo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
[[ ${AUTOGO_TEST_FIXTURES:-0} == 1 ]] || { echo 'This creates fictional test orders and notifications. Run on an isolated demo stack (CI) with AUTOGO_TEST_FIXTURES=1.' >&2; exit 1; }
source scripts/docker-common.sh
"${DOCKER[@]}" compose exec -T api node platform-smoke.mjs
