#!/usr/bin/env bash
set -Eeuo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
source scripts/docker-common.sh
"${DOCKER[@]}" compose ps
"${DOCKER[@]}" compose exec -T api node - <<'JS'
(async()=>{const base='http://127.0.0.1:3000/api';const [h,e,c]=await Promise.all([fetch(base+'/health'),fetch(base+'/admin/service-events'),fetch(base+'/contact/preferences')]);if(!h.ok||e.status!==401||c.status!==401)throw Error('Health or authorization check failed');const m=await fetch('http://127.0.0.1:9464/metrics');const s=await m.text();if(!m.ok||!/^autogo_event_worker_up 1$/m.test(s))throw Error('Event worker unhealthy or warming up');for(const name of ['autogo_event_pending','autogo_event_processed','autogo_event_worker_failures_total']){if(!s.includes(name+' '))throw Error('Missing metric '+name);}console.log('PASS health, anonymous access denied, event worker and metrics');})().catch(e=>{console.error(e.message);process.exit(1)});
JS
