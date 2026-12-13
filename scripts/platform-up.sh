#!/usr/bin/env bash
# The latest additive release supersedes the older platform migration routine.
set -Eeuo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
exec bash journey-up.sh "$@"
