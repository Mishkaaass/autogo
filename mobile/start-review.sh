#!/usr/bin/env bash
# Start an independent synthetic core stack, never the existing AutoGo project.
set -euo pipefail
cd -- "$(dirname -- "$0")/.."
if [[ -e .env || -L .env ]]; then echo 'Use a NEW, separate checkout. Existing .env not changed.' >&2; exit 1; fi
if [[ -n "${COMPOSE_PROJECT_NAME:-}${COMPOSE_FILE:-}${AUTOGO_PORT:-}${COMPOSE_ENV_FILES:-}" ]]; then
  echo 'Unset Compose project/file/port overrides before starting the isolated review.' >&2; exit 1
fi
command -v python3 >/dev/null
python3 - <<'PY'
import os,secrets,socket
from pathlib import Path
os.umask(0o077)
with socket.socket() as probe:
    probe.bind(('127.0.0.1',18080))
project='autogo-mobile-review-'+secrets.token_hex(5)
with Path('.env').open('x') as f:
    f.write('COMPOSE_PROJECT_NAME='+project+'\nAUTOGO_PORT=18080\n')
    for name,size in [('DB_ADMIN_PASSWORD',24),('DB_APP_PASSWORD',24),('DEMO_PASSWORD',16)]:
        f.write(name+'='+secrets.token_hex(size)+'\n')
print('Separate Compose project:',project)
PY
AUTOGO_NO_PRINT=1 bash scripts/start.sh
echo 'Mobile review server: http://127.0.0.1:18080 (fictional data, separate DB)'
echo 'Android: adb -s SERIAL reverse tcp:8080 tcp:18080'
echo 'Read the demo password privately from this checkout .env.'
