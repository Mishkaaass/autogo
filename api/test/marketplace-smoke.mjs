import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
const base='http://127.0.0.1:3000/api';const password=process.env.DEMO_PASSWORD;if(!password)throw Error('Run inside local demo API');
async function http(path,cookie,body,expected=body===undefined?200:201){const headers=cookie?{cookie}:{};if(body!==undefined){headers['content-type']='application/json';headers['x-autogo-request']='1';}const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});const data=await r.json();assert.equal(r.status,expected,`${path}: ${JSON.stringify(data)}`);return {data,cookie:r.headers.get('set-cookie')?.split(';')[0]};}
async function login(name){return (await http('/auth/login',undefined,{email:`${name}@autogo.test`,password})).cookie;}
const [c,p,a]=await Promise.all(['customer','provider','admin'].map(login));let id;
try{
 const cart={service_ids:['wash','detail'],coupon_code:'AUTOGO10'};
 await http('/orders/quote',p,cart,403);await http('/orders/quote',c,{...cart,coupon_code:'INVALID'},400);await http('/orders/quote',c,{service_ids:['wash','wash']},400);
 const {data:q}=await http('/orders/quote',c,cart);assert.equal(q.items.length,2);assert.equal(q.discount_cents,Math.round(q.subtotal_cents*.1));assert.equal(q.total_cents,q.subtotal_cents-q.discount_cents);assert.equal(q.fee_cents+q.provider_net_cents,q.total_cents);
 const req={...cart,expected_total_cents:q.total_cents,address:'Dizengoff Street 12',area:'Tel Aviv demo',vehicle:'Toyota Corolla',service_notes:'Demo parking',public_street:'Dizengoff Street',house_number:'12',share_address:true,lat:32.085123,lng:34.782456,vehicle_make:'Toyota',vehicle_type:'suv',request_key:randomUUID()};
 await http('/orders',c,{...req,expected_total_cents:1},409);
 await http('/orders',c,{...req,price_cents:1},400);
 await http('/orders',c,{...req,public_street:'Dizengoff 42'},400);await http('/orders',c,{...req,vehicle_type:'unvalidated text'},400);
 const results=await Promise.all([http('/orders',c,req),http('/orders',c,{...req,service_ids:['detail','wash']})]);id=results[0].data.id;assert.equal(id,results[1].data.id);assert.equal(results.filter(r=>!r.data.replayed).length,1);
 const find=async(path,cookie)=>(await http(path,cookie)).data.find(o=>o.id===id);
 const own=await find('/orders',c),job=await find('/orders/available',p),admin=await find('/orders',a);assert.equal(own.items.length,2);assert.equal(own.vehicle,'Toyota Corolla');assert.equal(job.offer_address,'Dizengoff Street 12');if(job.demo_eligible){assert.equal(job.preview_pin_confirmed,true);assert.equal(job.preview_lat,req.lat);assert.equal(job.preview_lng,req.lng);}assert.equal(job.vehicle_make,'Toyota');assert.equal(own.public_street,'Dizengoff Street');assert.equal(job.public_street,'Dizengoff Street');assert.equal(job.vehicle_type,'suv');assert.equal(own.price_cents,q.total_cents);assert.equal(own.discount_cents,q.discount_cents);assert.equal(job.provider_net_cents,q.provider_net_cents);assert.ok(!('lat' in job)&&!('lng' in job));assert.ok(!('vehicle' in job)&&!('service_notes' in job)&&!('address' in job));assert.equal(admin.vehicle,null);assert.equal(admin.service_notes,null);
 await http('/orders',c,{...req,public_street:'Herzl Street'},409);
 await http(`/orders/${id}/status`,c,{status:'cancelled'});assert.equal((await find('/orders',c)).payment_status,'voided');id=undefined;console.log('PASS cart, coupons, server quote, tamper rejection, concurrent retry, public street and vehicle preview, private details, idempotency, cancellation');
}finally{if(id)await http(`/orders/${id}/status`,c,{status:'cancelled'}).catch(()=>{});for(const cookie of [c,p,a])await http('/auth/logout',cookie,{}).catch(()=>{});}
