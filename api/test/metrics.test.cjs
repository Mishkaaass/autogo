const {test} = require('node:test');
const assert = require('node:assert/strict');
const {EventEmitter} = require('node:events');
const {Metrics,routeLabel,methodLabel,statusLabel,startMetrics} = require('../dist/metrics.js');
function hit(m,url,method='GET',status=200,aborted=false){
  const res=new EventEmitter();res.setHeader=()=>{};res.statusCode=status;res.writableFinished=!aborted;
  let passed=false;m.observe({url,method},res,()=>passed=true);assert.equal(passed,true);
  if(!aborted)res.emit('finish');res.emit('close');
}
test('route labels never contain order IDs, coordinates, or query data',()=>{
  assert.equal(routeLabel('/api/orders/11111111-2222-3333-4444-555555555555/location?lat=31'), 'location');
  assert.equal(routeLabel('/private/customer@example.com'),'other');
  assert.equal(methodLabel('SECRET'),'OTHER');assert.equal(statusLabel(503),'5xx');
});
test('one completion per request, histogram and bounded labels',()=>{
  const m=new Metrics(()=>3);hit(m,'/api/health');hit(m,'/secret?a=123','GET',404);
  const out=m.render();assert.match(out,/route="health",status="2xx"} 1/);assert.match(out,/route="other",status="4xx"} 1/);
  assert.match(out,/route="health",le="\+Inf"} 1/);assert.match(out,/autogo_http_in_flight 0/);assert.match(out,/autogo_websocket_connections 3/);
  assert.doesNotMatch(out,/secret|a=123/);
});
test('aborted requests are counted once and do not leak the active gauge',()=>{
  const m=new Metrics();hit(m,'/api/orders','POST',200,true);
  assert.match(m.render(),/status="aborted"} 1/);assert.match(m.render(),/autogo_http_in_flight 0/);
});
test('unknown URLs do not create unbounded series',()=>{
  const m=new Metrics();for(let i=0;i<500;i++)hit(m,`/private/${i}`,'ODD',404);
  assert.equal(m.render().match(/^autogo_http_requests_total\{/gm).length,1);
  assert.match(m.render(),/method="OTHER",route="other",status="4xx"} 500/);
});
test('private listener serves metrics only',async()=>{
  const s=await startMetrics(new Metrics(),0,'127.0.0.1');
  try{const base=`http://127.0.0.1:${s.address().port}`;const r=await fetch(base+'/metrics');assert.equal(r.status,200);assert.match(await r.text(),/autogo_http_in_flight/);assert.equal((await fetch(base+'/private')).status,404);assert.equal((await fetch(base+'/metrics',{method:'POST'})).status,404);}
  finally{s.closeAllConnections();await new Promise(resolve=>s.close(resolve));}
});
