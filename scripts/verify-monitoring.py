#!/usr/bin/env python3
"""Bounded, read-only end-to-end monitoring check. Does not create bookings."""
import json, time, urllib.request, urllib.parse, urllib.error
from pathlib import Path
opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
def get(url):
    with opener.open(url,timeout=3) as r:
        return r.status,r.read()
def query(expr):
    url='http://127.0.0.1:19090/api/v1/query?'+urllib.parse.urlencode({'query':expr})
    status,body=get(url); payload=json.loads(body)
    if status!=200 or payload.get('status')!='success': raise RuntimeError('Prometheus query failed')
    return [float(x['value'][1]) for x in payload['data']['result']]
def wait(name,fn,timeout=90):
    deadline=time.monotonic()+timeout
    while time.monotonic()<deadline:
        try:
            if fn(): print('PASS: '+name,flush=True); return
        except (OSError,ValueError,RuntimeError,KeyError): pass
        time.sleep(2)
    raise SystemExit('FAIL: '+name+' (timeout)')
port='8080'
for line in Path('.env').read_text().splitlines():
    if line.startswith('AUTOGO_PORT='):port=line.split('=',1)[1]
if not port.isdecimal() or not 1<=int(port)<=65535:raise SystemExit('Unexpected AUTOGO_PORT value')
base=f'http://127.0.0.1:{port}'
wait('Phase 3 API and database ready',lambda:get(base+'/api/health')[0]==200)
wait('Grafana health',lambda:get('http://127.0.0.1:13000/api/health')[0]==200)
wait('Prometheus scrape',lambda:query('up{job="autogo-api"}')==[1.0])
for _ in range(3):get(base+'/api/health')
try:get(base+'/api/phase4-not-a-route')
except urllib.error.HTTPError as e:
    if e.code!=404:raise SystemExit(f'Expected HTTP 404; got {e.code}')
else:raise SystemExit('Unexpected successful unknown API route')
try:get(base+'/api/metrics')
except urllib.error.HTTPError as e:
    if e.code!=404:raise SystemExit(f'Unexpected public metrics route: {e.code}')
else:raise SystemExit('Private metrics exposed through public API')
print('PASS: private metrics are not exposed through Nginx API',flush=True)
wait('Real HTTP request counter',lambda:sum(query('autogo_http_requests_total{job="autogo-api",route="health",status="2xx"}'))>=3,45)
wait('Real HTTP latency histogram',lambda:sum(query('autogo_http_request_duration_seconds_count{job="autogo-api",route="health"}'))>=3,45)
wait('WebSocket gauge',lambda:bool(query('autogo_websocket_connections{job="autogo-api"}')),45)
print('PASS: monitoring verification complete; no business records created.',flush=True)
