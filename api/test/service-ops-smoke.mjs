import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
if(process.env.AUTOGO_TEST_FIXTURES!=='1'||process.env.DEMO_MODE!=='true')throw Error('Only run on isolated demo stack');
const base='http://127.0.0.1:3000/api',password=process.env.DEMO_PASSWORD;
async function http(path,cookie,body,expected=body===undefined?200:201){const headers=cookie?{cookie}:{};if(body!==undefined){headers['content-type']='application/json';headers['x-autogo-request']='1';}const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});assert.equal(r.status,expected,`${path}: HTTP ${r.status} expected ${expected}`);return {data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};}
async function login(name){return (await http('/auth/login',undefined,{email:`${name}@autogo.test`,password})).cookie;}
const [c,p,p2,a]=await Promise.all(['customer','provider','provider2','admin'].map(login));let id,oldC,oldP;
try{
 await http('/admin/service-events',c,undefined,403);await http('/contact/preferences',a,undefined,403);
 oldC=(await http('/contact/preferences',c)).data;oldP=(await http('/contact/preferences',p)).data;
 await http('/contact/preferences',c,{phone:'+12025550101',share_phone:true});await http('/contact/preferences',p,{phone:'+12025550102',share_phone:true});
 const quote=(await http('/orders/quote',c,{service_ids:['wash']})).data;
 const o=(await http('/orders',c,{service_ids:['wash'],expected_total_cents:quote.total_cents,address:'Operations fixture address',area:'Tel Aviv demo',scheduled_at:new Date(Date.now()+27*86400000).toISOString(),request_key:randomUUID(),auto_match:false})).data;id=o.id;
 await http(`/orders/${id}/contact`,p,undefined,404);await http(`/orders/${id}/status`,p,{status:'accepted'});await http(`/orders/${id}/contact`,p2,undefined,404);await http(`/orders/${id}/contact`,a,undefined,403);
 assert.equal((await http(`/orders/${id}/contact`,p)).data.phone,'+12025550101');assert.equal((await http(`/orders/${id}/contact`,c)).data.phone,'+12025550102');
 await http('/contact/preferences',c,{phone:'+12025550101',share_phone:false});assert.equal((await http(`/orders/${id}/contact`,p)).data.phone,null);
 await http(`/orders/${id}/support`,p2,undefined,404);await http(`/orders/${id}/support`,c,{category:'service',description:'Fictional support case for integration'});
 await http(`/orders/${id}/support`,c,{category:'service',description:'Duplicate fixture support request'},409);
 const ticket=(await http(`/orders/${id}/support`,c)).data[0];assert.equal(ticket.state,'open');assert.equal((await http(`/orders/${id}/support`,p)).data.length,0);
 await http(`/admin/support/${ticket.id}/resolve`,p,{resolution:'Forbidden'},403);await http(`/admin/support/${ticket.id}/resolve`,a,{resolution:'Fixture request resolved'});assert.equal((await http(`/orders/${id}/support`,c)).data[0].state,'resolved');
 await http(`/orders/${id}/status`,c,{status:'cancelled'});await http(`/orders/${id}/contact`,p,undefined,404);
 for(let i=0;i<20;i++){const s=(await http('/admin/service-events',a)).data;if(s.worker_ok&&s.pending===0&&s.processed>0){assert.ok(s.events.some(e=>e.event_type==='cancelled'));console.log('PASS contact consent, assignment isolation, support workflow and persisted event processing');break;}if(i===19)throw Error('Event worker did not drain queue');await new Promise(r=>setTimeout(r,1000));}
}finally{if(id)await http(`/orders/${id}/status`,c,{status:'cancelled'}).catch(()=>{});if(oldC)await http('/contact/preferences',c,oldC).catch(()=>{});if(oldP)await http('/contact/preferences',p,oldP).catch(()=>{});for(const x of [c,p,p2,a])await http('/auth/logout',x,{}).catch(()=>{});}
