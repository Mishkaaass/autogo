#!/usr/bin/env bash
# Source from scripts that use Docker. Never silently elevate privileges.
if [[ "${DOCKER_SUDO:-0}" == 1 ]]; then DOCKER=(sudo docker); else DOCKER=(docker); fi
if ! command -v docker >/dev/null 2>&1; then echo 'Docker with the Compose plugin is required.' >&2; exit 1; fi
if ! "${DOCKER[@]}" info >/dev/null 2>&1; then echo 'Docker daemon unavailable. Start Docker, or on Linux explicitly use DOCKER_SUDO=1 if needed.' >&2; exit 1; fi
"${DOCKER[@]}" compose version >/dev/null
