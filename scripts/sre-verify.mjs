// Read-only probe inside AutoGo's private network, with a real trace lookup.
import assert from 'node:assert/strict';
const get=url=>fetch(url,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(3000),redirect:'error'});
const start=Date.now()-10000;
const response=await get('http://web:8080/api/health');
assert.equal(response.status,200);await response.arrayBuffer();
const id=response.headers.get('x-request-id');assert.match(id||'',/^[a-f0-9]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
const trace=id.replaceAll('-','');
console.log('PASS: real HTTP request through Nginx; trace_id='+trace);
const qs=new URLSearchParams({query:'{service="autogo-api",environment="local-demo"} |= "'+trace+'"',start:String(BigInt(start)*1000000n),limit:'20'});
let foundLog=false,foundTrace=false,lastError='not yet indexed';
function collectSpans(value,out=[]){if(!value||typeof value!=='object')return out;if(Array.isArray(value)){for(const v of value)collectSpans(v,out);return out;}if(Array.isArray(value.spans))out.push(...value.spans);for(const [key,v] of Object.entries(value))if(key!=='spans')collectSpans(v,out);return out;}
const deadline=Date.now()+90000;
for(let attempt=1;Date.now()<deadline;attempt++){
 try{
  if(!foundLog){const r=await get('http://loki:3100/loki/api/v1/query_range?'+qs);if(r.ok){const j=await r.json();foundLog=(j.data?.result||[]).some(s=>(s.values||[]).some(([,line])=>{try{const v=JSON.parse(line);return v.trace_id===trace&&v.route==='health'&&v.status===200;}catch{return false;}}));}else{lastError='Loki HTTP '+r.status;await r.body?.cancel();}}
  if(!foundTrace){const r=await get('http://tempo:3200/api/traces/'+trace);if(r.ok){const s=collectSpans(await r.json());const root=s.find(v=>v.name==='HTTP GET health');foundTrace=!!root&&s.some(v=>v.name==='db.query'&&v.parentSpanId===root.spanId);}else{lastError='Tempo HTTP '+r.status;await r.body?.cancel();}}
 }catch(e){lastError=e instanceof Error?e.name:'probe_error';}
 console.log(`[${attempt}] matching_log=${foundLog} database_child_span=${foundTrace}`);
 if(foundLog&&foundTrace){console.log('PASS: matching log and trace with real database child span. Trace ID: '+trace);process.exit(0);}
 await new Promise(r=>setTimeout(r,2000));
}
throw Error('Trace/log verification did not complete: '+lastError);
