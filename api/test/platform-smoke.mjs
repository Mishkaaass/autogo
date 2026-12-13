import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
const base='http://127.0.0.1:3000/api',password=process.env.DEMO_PASSWORD;if(!password||process.env.DEMO_MODE!=='true')throw Error('Demo API only');
async function http(path,cookie,body,expected=body===undefined?200:201){const headers=cookie?{cookie}:{};if(body!==undefined){headers['content-type']='application/json';headers['x-autogo-request']='1';}const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});const data=await r.json();assert.equal(r.status,expected,`${path}: HTTP ${r.status}, expected ${expected}`);return {data,cookie:r.headers.get('set-cookie')?.split(';')[0]};}
async function login(name){return (await http('/auth/login',undefined,{email:`${name}@autogo.test`,password})).cookie;}
const [c,p,p2,a]=await Promise.all(['customer','provider','provider2','admin'].map(login));const ids=[];let old;const profileFields=({available,auto_accept,area,services})=>({available,auto_accept,area,services});
try{
 await http('/garage',p,undefined,403);await http('/admin/business',c,undefined,403);await http('/provider/profile',c,undefined,403);
 const vehicle=(await http('/garage/vehicles',c,{label:'Smoke vehicle',details:'Fictional car'})).data;ids.push(['vehicles',vehicle.id]);assert.ok((await http('/garage',c)).data.vehicles.some(v=>v.id===vehicle.id));
 const address=(await http('/garage/addresses',c,{label:'Smoke location',address:'Fictional test address',area:'Tel Aviv demo'})).data;ids.push(['addresses',address.id]);assert.ok((await http('/garage',c)).data.addresses.some(v=>v.id===address.id));
 const business=(await http('/admin/business',a)).data;assert.ok(business.services.length);assert.ok(business.coupons.length);assert.ok(business.partners.length);
 await http('/admin/coupons',p,{code:'SMOKE10',percent_off:10,active:true,expires_at:null},403);
 await http('/auth/register',undefined,{email:'not-admin@example.invalid',name:'Test',password:'very-long-test-password',role:'admin'},400);
 await http('/auth/activate',undefined,{email:'absent@example.invalid',code:'a'.repeat(64)},400);
 old=(await http('/provider/profile',p)).data;const existing=(await http('/orders',p)).data;if(existing.some(o=>['accepted','en_route','in_service'].includes(o.status)))throw Error('Use isolated CI stack or a demo provider without active or future jobs');
 const p2profile=(await http('/provider/profile',p2)).data;if(p2profile.available&&p2profile.auto_accept)throw Error('Disable partner 2 auto-accept before this test');
 await http('/provider/profile',p,{available:true,auto_accept:true,area:'Tel Aviv demo',services:['wash']});
 const quote=(await http('/orders/quote',c,{service_ids:['wash']})).data;
 const order=(await http('/orders',c,{service_ids:['wash'],expected_total_cents:quote.total_cents,address:'Platform smoke fictional address',area:'Tel Aviv demo',scheduled_at:new Date(Date.now()+26*86400000).toISOString(),request_key:randomUUID(),auto_match:true})).data;ids.push(['order',order.id]);
 assert.equal((await http('/orders',c)).data.find(o=>o.id===order.id)?.status,'accepted');assert.ok((await http('/orders',p)).data.some(o=>o.id===order.id));
 await http(`/orders/${order.id}/messages`,p2,undefined,404);await http(`/orders/${order.id}/messages`,a,undefined,403);await http(`/orders/${order.id}/messages`,c,{message:'Fictional test message',request_key:randomUUID()});
 const key=randomUUID();const first=(await http(`/orders/${order.id}/messages`,p,{message:'Test reply',request_key:key})).data;assert.equal((await http(`/orders/${order.id}/messages`,p,{message:'Test reply',request_key:key})).data.id,first.id);
 assert.equal((await http(`/orders/${order.id}/messages`,c)).data.length,2);assert.ok((await http('/inbox',c)).data.some(n=>n.order_id===order.id&&n.kind==='message'));await http(`/orders/${order.id}/route`,p2,undefined,404);
 await http(`/orders/${order.id}/status`,c,{status:'cancelled'});await http(`/orders/${order.id}/messages`,p,{message:'Not allowed',request_key:randomUUID()},404);assert.equal((await http(`/orders/${order.id}/messages`,p)).data.length,2);
 console.log('PASS: garage, role authorization, auto assignment, chat ownership, idempotency, inbox, cancellation and private route authorization');
}finally{for(const [kind,id] of ids.reverse()){if(kind==='order')await http(`/orders/${id}/status`,c,{status:'cancelled'}).catch(()=>{});else await http(`/garage/${kind}/${id}/remove`,c,{}).catch(()=>{});}if(old)await http('/provider/profile',p,profileFields(old)).catch(()=>{});for(const cookie of [c,p,p2,a])await http('/auth/logout',cookie,{}).catch(()=>{});}
