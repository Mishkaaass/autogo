import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
const base='http://127.0.0.1:3000/api';const password=process.env.DEMO_PASSWORD;if(!password)throw Error('Local demo API only');
async function http(path,cookie,body,expected=body===undefined?200:201){const headers=cookie?{cookie}:{};if(body!==undefined){headers['content-type']='application/json';headers['x-autogo-request']='1';}const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});const data=await r.json();assert.equal(r.status,expected,`${path}: ${JSON.stringify(data)}`);return {data,cookie:r.headers.get('set-cookie')?.split(';')[0]};}
async function login(name){return (await http('/auth/login',undefined,{email:`${name}@autogo.test`,password})).cookie;}
const [c,p,p2,a]=await Promise.all(['customer','provider','provider2','admin'].map(login));const ids=[];let accepted;
try{
 const quote=(await http('/orders/quote',c,{service_ids:['wash']})).data;const start=Date.now()+20*86400000;
 const req={service_ids:['wash'],expected_total_cents:quote.total_cents,address:'Scheduling smoke fictional address',area:'Tel Aviv demo',lat:32.0853,lng:34.7818};
 await http('/orders',c,{...req,request_key:randomUUID(),scheduled_at:new Date(Date.now()-3600000).toISOString()},400);
 await http('/provider/summary',c,undefined,403);await http('/admin/providers',p,undefined,403);
 const first={...req,request_key:randomUUID(),scheduled_at:new Date(start).toISOString()};
 const b=(await http('/orders',c,first)).data;ids.push(b.id);const replay=(await http('/orders',c,first)).data;assert.equal(replay.id,b.id);assert.equal(replay.replayed,true);
 const b2=(await http('/orders',c,{...req,request_key:randomUUID(),scheduled_at:new Date(start+15*60000).toISOString()})).data;ids.push(b2.id);
 const race=await Promise.all([b.id,b2.id].map(id=>fetch(base+`/orders/${id}/status`,{method:'POST',headers:{cookie:p,'content-type':'application/json','x-autogo-request':'1'},body:JSON.stringify({status:'accepted'}),signal:AbortSignal.timeout(15000)}).then(async r=>({id,status:r.status,data:await r.json()}))));assert.deepEqual(race.map(r=>r.status).sort(),[201,409]);accepted=race.find(r=>r.status===201).id;
 const own=(await http('/orders',p)).data.find(o=>o.id===accepted);assert.equal(own.status,'accepted');assert.ok(own.scheduled_at);assert.equal(own.address,null);assert.equal(own.pin_confirmed,false);
 assert.ok(!(await http('/orders',p2)).data.some(o=>o.id===accepted));await http(`/orders/${accepted}/status`,p,{status:'en_route'},409);
 const summary=(await http('/provider/summary',p)).data;assert.ok(summary.upcoming>=1);assert.equal(typeof summary.month_cents,'string');assert.ok((await http('/admin/providers',a)).data.some(x=>x.upcoming>=1));
 await http(`/orders/${accepted}/status`,c,{status:'cancelled'});const cancelled=(await http('/orders',p)).data.find(o=>o.id===accepted);assert.equal(cancelled.status,'cancelled');assert.equal(cancelled.address,null);assert.equal(cancelled.payment_status,'voided');
 console.log('PASS: scheduling, idempotency, concurrent overlapping assignment rejection, privacy, early-start rejection, earnings and admin authorization, cancellation history');
}finally{for(const id of ids)await http(`/orders/${id}/status`,c,{status:'cancelled'}).catch(()=>{});for(const cookie of [c,p,p2,a])await http('/auth/logout',cookie,{}).catch(()=>{});}
