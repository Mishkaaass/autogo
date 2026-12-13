import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import sharp from 'sharp';
import {setTimeout as sleep} from 'node:timers/promises';
if(process.env.AUTOGO_TEST_FIXTURES!=='1')throw Error('Use an isolated CI demo stack, not your everyday database. This creates an active test booking.');
const base='http://127.0.0.1:3000/api';
async function request(path,cookie,body,expected=body===undefined?200:201){const headers=cookie?{cookie}:{};if(body!==undefined){headers['content-type']='application/json';headers['x-autogo-request']='1';}const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(10000)});const data=await r.json();assert.equal(r.status,expected,`${path}: ${r.status} expected ${expected}`);return {data,cookie:r.headers.get('set-cookie')?.split(';')[0]};}
const password=process.env.DEMO_PASSWORD;assert.ok(password);
const login=async email=>(await request('/auth/login',undefined,{email,password})).cookie;
const [c,p,p2]=await Promise.all(['customer','provider','provider2'].map(name=>login(name+'@autogo.test')));
try{
 assert.ok(!(await request('/orders',p)).data.some(o=>['accepted','en_route','in_service'].includes(o.status)),'Provider must be idle');
 const q=(await request('/orders/quote',c,{service_ids:['wash']})).data;
 const id=(await request('/orders',c,{service_ids:['wash'],expected_total_cents:q.total_cents,address:'Fictional demo journey',area:'Tel Aviv demo',request_key:randomUUID()})).data.id;
 assert.equal((await request('/orders/available',p)).data.find(o=>o.id===id).demo_eligible,true);
 await request(`/orders/${id}/status`,c,{status:'accepted',demo:true},403);
 assert.equal((await request(`/orders/${id}/status`,p,{status:'accepted',demo:true})).data.status,'en_route');
 const first=(await request('/orders',c)).data.find(o=>o.id===id);assert.ok(first.demo_started_at&&first.demo_route.length>=2);assert.equal(first.location_source,'simulation');assert.ok(first.demo_eta_seconds>0&&first.demo_eta_seconds<=60);
 await request(`/orders/${id}/location`,p,{lat:32.08,lng:34.78,source:'device'},409);
 await request(`/orders/${id}/status`,p,{status:'in_service'},409);
 assert.ok(!(await request('/orders',p2)).data.some(o=>o.id===id));
 await request(`/orders/${id}/events`,p2,undefined,404);
 let last=first,moved=false;const deadline=Date.now()+72000;
 while(Date.now()<deadline){await sleep(2500);last=(await request('/orders',c)).data.find(o=>o.id===id);if(last.status==='in_service')break;assert.equal(last.status,'en_route');if(last.demo_distance_m<first.demo_distance_m&&(last.provider_lat!==first.provider_lat||last.provider_lng!==first.provider_lng))moved=true;assert.ok(last.demo_eta_seconds<=first.demo_eta_seconds);}
 if(first.demo_road)assert.ok(moved,'Server must publish movement along a road before arrival');else{assert.equal(first.demo_distance_m,0,'Missing road graph must not invent movement');assert.equal(moved,false);}assert.equal(last.status,'in_service','Server must arrive without a browser');assert.ok(last.service_started_at);assert.ok(Date.parse(last.service_started_at)-Date.parse(first.demo_started_at)>=60000);
 const events=(await request(`/orders/${id}/events`,c)).data;assert.equal(events.filter(e=>e.to_status==='in_service'&&e.demo_generated).length,1);assert.ok((await request('/inbox',c)).data.some(n=>n.order_id===id&&n.title.startsWith('Demo: partner arrived')));
 await request(`/orders/${id}/status`,p,{status:'completed'},409);
 const jpeg=(await sharp({create:{width:16,height:16,channels:3,background:'#345678'}}).jpeg().toBuffer()).toString('base64');
 await request(`/orders/${id}/photos/after`,p,{jpeg},409);
 await request(`/orders/${id}/photos/before`,p,{jpeg});
 await request(`/orders/${id}/photos/after`,p,{jpeg},409);
 await request(`/orders/${id}/work/start`,p,{});
 await request(`/orders/${id}/photos/after`,p,{jpeg},409);
 await request(`/orders/${id}/work/finish`,p,{});
 await request(`/orders/${id}/photos/after`,p,{jpeg});
 await request(`/orders/${id}/status`,p,{status:'completed'});
 const final=(await request('/orders',c)).data.find(o=>o.id===id);assert.equal(final.status,'completed');assert.ok(final.has_before&&final.has_after);assert.equal(final.payment_status,'captured');
 console.log('PASS server journey, timed arrival, before photo, explicit start and finish, after photo, completion and capture');
}finally{for(const cookie of [c,p,p2])await request('/auth/logout',cookie,{}).catch(()=>{});}
