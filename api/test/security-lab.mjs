// Synthetic fixtures only. Fixed internal target; no arbitrary target or external requests.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { request as httpRequest } from 'node:http';
import sharp from 'sharp';
if(process.env.AUTOGO_TEST_FIXTURES!=='1'||process.env.DEMO_MODE!=='true'||!process.env.DEMO_PASSWORD)throw Error('Dedicated security lab only');
const base='http://web:8080';
const password=process.env.DEMO_PASSWORD;
const sessions=[];
async function call(path,{cookie,method='GET',body,raw,headers={},expect}={}){
 const h={...headers};if(cookie)h.cookie=cookie;
 if(method==='POST'){h['x-autogo-request']='1';h['content-type']=h['content-type']??'application/json';}
 const r=await fetch(base+path,{method,headers:h,body:raw??(body===undefined?undefined:JSON.stringify(body)),redirect:'manual',signal:AbortSignal.timeout(10000)});
 if(expect!==undefined)assert.ok([expect].flat().includes(r.status),`${method} ${path}: status ${r.status}, expected ${expect}`);
 const text=await r.text();let data;try{data=JSON.parse(text);}catch{data=null;}
 return {r,data,text};
}
const get=(path,cookie,expect)=>call('/api'+path,{cookie,expect});
const post=(path,cookie,body,expect)=>call('/api'+path,{cookie,method:'POST',body,expect});
async function login(role){const {r}=await post('/auth/login',null,{email:role+'@autogo.test',password},201);const h=r.headers.get('set-cookie');assert.ok(h&&/HttpOnly/i.test(h)&&/SameSite=Strict/i.test(h));const c=h.split(';')[0];sessions.push(c);return c;}
const pass=x=>console.log('PASS '+x);
try{
 const root=await call('/',{expect:200});assert.match(root.r.headers.get('content-security-policy'),/frame-ancestors 'none'/);assert.match(root.r.headers.get('x-frame-options'),/deny/i);assert.equal(root.r.headers.get('x-content-type-options'),'nosniff');pass('CSP, framing, MIME protection');
 const unknownHost=await new Promise((resolve,reject)=>{const req=httpRequest(base+'/api/health',{headers:{Host:'untrusted.example.invalid'},timeout:5000},res=>{res.resume();resolve(res.statusCode);});req.on('timeout',()=>req.destroy(new Error('fixture timeout')));req.on('error',reject);req.end();});assert.equal(unknownHost,421);pass('untrusted Host rejected at local edge');
 for(const file of ['/.env','/.git/config','/private.dump','/source.js.map'])await call(file,{expect:404});pass('sensitive paths not served by SPA');
 // Synthetic SQL-shaped and HTML-shaped input must never grant authentication.
 await post('/auth/login',null,{email:"fixture' OR '1'='1",password:'wrong-fixture-password'},[400,401]);
 await post('/auth/login',null,{email:'<b>fixture</b>',password:'wrong-fixture-password'},[400,401]);
 await post('/auth/register',null,{email:'invalid-admin@fixture.invalid',name:'Fixture',password:'NotARealPassword123',role:'admin'},400);pass('SQL-shaped input and public role escalation rejected');
 const c=await login('customer'),p=await login('provider'),p2=await login('provider2');
 await get('/admin/stats',c,403);await get('/admin/business',p,403);await get('/orders',c+'; '+c,401);await get('/orders','autogo_session='+'f'.repeat(64),401);pass('RBAC and ambiguous/forged session rejection');
 for(const raw of ['{"__proto__":{"fixture":true}}','{"service_ids":[{"constructor":{"prototype":{"fixture":true}}}]}','{"value":'+ '['.repeat(15)+'0'+']'.repeat(15)+'}', '{"x":1e999}', '{"broken":']){
  const res=await call('/api/orders/quote',{cookie:c,method:'POST',raw,expect:400});assert.ok(!/stack|fixture.*true/i.test(res.text));
 }
 await call('/api/orders/quote',{cookie:c,method:'POST',raw:'plain text',headers:{'content-type':'text/plain'},expect:415});
 await call('/api/orders/quote',{cookie:c,method:'POST',body:{service_ids:['wash']},headers:{origin:'https://example.invalid'},expect:403});
 for(const value of [null,{},[],[null],[1],['wash','wash']])await post('/orders/quote',c,{service_ids:value},400);
 await post('/orders/quote',c,{service_ids:['fixture-not-a-service']},404);
 await post('/orders/quote',c,{service_ids:['wash'],url:'http://example.invalid/'},400);pass('bounded fuzz, prototype keys, media type, CSRF and unexpected URL fields');
 // SQL-shaped strings must remain data, including the garage's fixed table selection.
 const label="Fixture O'Brien",details="synthetic ' OR '1'='1";
 const garage=(await post('/garage/vehicles',c,{label,details},201)).data;
 assert.ok((await get('/garage',c,200)).data.vehicles.some(v=>v.id===garage.id&&v.label===label&&v.details===details));
 await post('/garage/not-a-table',c,{},404);await get('/garage',p,403);
 await post('/garage/vehicles/'+garage.id+'/remove',c,{},201);
 await get('/orders/not-a-uuid/events',c,400);pass('SQL-shaped values stay data and arbitrary table/ID selection rejected');
 const q=(await post('/orders/quote',c,{service_ids:['wash']},201)).data;
 const fixture={service_ids:['wash'],expected_total_cents:q.total_cents,address:'Fixture Street 12',public_street:'Fixture Street',house_number:'12',share_address:true,share_pin:true,lat:32.085123,lng:34.782456,area:'Tel Aviv demo',request_key:randomUUID(),auto_match:false};
 await post('/orders',c,{...fixture,share_address:false},400);
 await post('/orders',c,{...fixture,lat:undefined,lng:undefined},400);
 await post('/orders',c,{...fixture,share_pin:'true'},400);
 const hidden=(await post('/orders',c,{...fixture,share_address:false,share_pin:false,request_key:randomUUID()},201)).data.id;
 const hiddenPreview=(await get('/orders/available',p,200)).data.find(o=>o.id===hidden);
 assert.equal(hiddenPreview.preview_pin_confirmed,false);assert.notEqual(hiddenPreview.preview_lat,fixture.lat);
 await post('/orders/'+hidden+'/status',c,{status:'cancelled'},201);
 await post('/orders',c,{...fixture,expected_total_cents:1},409);await post('/orders',c,{...fixture,price_cents:1},400);
 const pair=await Promise.all([post('/orders',c,fixture,201),post('/orders',c,fixture,201)]);const id=pair[0].data.id;assert.equal(pair[1].data.id,id);assert.equal(pair.filter(x=>!x.data.replayed).length,1);
 const preview=(await get('/orders/available',p,200)).data.find(o=>o.id===id);assert.ok(preview.preview_pin_confirmed);assert.equal(preview.preview_lat,fixture.lat);assert.equal(preview.preview_lng,fixture.lng);
 await post('/orders/'+id+'/status',p,{status:'accepted'},201);
 const assigned=(await get('/orders',p,200)).data.find(o=>o.id===id);const own=(await get('/orders',c,200)).data.find(o=>o.id===id);assert.equal(assigned.lat,fixture.lat);assert.equal(assigned.lng,fixture.lng);assert.equal(own.lat,assigned.lat);assert.equal(own.lng,assigned.lng);assert.equal(assigned.pin_confirmed,true);pass('same confirmed demo pin on offer and assigned job');
 const marker='<b>synthetic-security-text</b>';
 await post('/orders/'+id+'/messages',c,{message:marker,request_key:randomUUID()},201);
 const msg=await get('/orders/'+id+'/messages',p,200);assert.match(msg.r.headers.get('content-type'),/^application\/json/);assert.ok(msg.data.some(row=>row.message===marker));pass('HTML-shaped chat remains JSON text (browser execution still needs browser QA)');
 for(const path of ['events','messages','contact','support','route','photos/before','receipt'])await get('/orders/'+id+'/'+path,p2,404);
 await post('/orders/'+id+'/location',p2,{lat:32.08,lng:34.78},404);
 await post('/orders/'+id+'/status',p,{status:'en_route'},201);await post('/orders/'+id+'/status',p,{status:'in_service'},201);
 for(const jpeg of ['PHN2Zz48L3N2Zz4=','/9j/2Q==','not-base64'])await post('/orders/'+id+'/photos/before',p,{jpeg},400);
 const valid=(await sharp({create:{width:16,height:16,channels:3,background:'#333333'}}).jpeg().toBuffer()).toString('base64');
 await post('/orders/'+id+'/photos/before',p2,{jpeg:valid},404);await post('/orders/'+id+'/photos/before',p,{jpeg:valid},201);
 await post('/orders/'+id+'/photos/after',p,{jpeg:valid},409);
 await post('/orders/'+id+'/work/start',p2,{},404);
 await post('/orders/'+id+'/work/finish',p,{},409);
 await post('/orders/'+id+'/work/start',p,{},201);
 await post('/orders/'+id+'/work/start',p,{},201);
 await post('/orders/'+id+'/photos/after',p,{jpeg:valid},409);
 await post('/orders/'+id+'/work/finish',p2,{},404);
 await post('/orders/'+id+'/work/finish',p,{},201);
 await post('/orders/'+id+'/status',p,{status:'completed'},409);
 await post('/orders/'+id+'/photos/after',p,{jpeg:valid},201);
 await post('/orders/'+id+'/status',p,{status:'completed'},201);
 const complete=(await get('/orders',c,200)).data.find(o=>o.id===id);assert.equal(complete.status,'completed');assert.ok(complete.work_started_at&&complete.work_finished_at&&complete.has_after);assert.equal(complete.payment_status,'captured');
 pass('assigned-only explicit start and finish, after photo and completion');
 const photo=await fetch(base+'/api/orders/'+id+'/photos/before',{headers:{cookie:c},signal:AbortSignal.timeout(10000)});assert.equal(photo.status,200);assert.match(photo.headers.get('content-type'),/^image\/jpeg/);await photo.arrayBuffer();pass('object authorization, pricing, idempotency and invalid/valid image fixtures');
 for(const kind of ['before','after']){const path='/orders/'+id+'/photos/'+kind;for(const [session,expected] of [[c,200],[p,200],[p2,404]]){const pic=await fetch('http://127.0.0.1:3000/api'+path,{headers:{cookie:session},signal:AbortSignal.timeout(10000)});assert.equal(pic.status,expected);if(expected===200)assert.match(pic.headers.get('content-type'),/^image\/jpeg/);await pic.arrayBuffer();}}
 const payment=(await get('/orders/'+id+'/receipt',c,200)).data;assert.equal(payment.order_id,id);assert.equal(payment.amount_cents,q.total_cents);await get('/orders/'+id+'/receipt',p,404);await get('/orders/'+id+'/receipt',p2,404);pass('completed photo access limited to participants; authoritative receipt remains customer/admin only');
 await post('/auth/logout',c,{},201);await get('/orders',c,401);pass('session invalidation');
 // Finite test of existing per-account guard via direct internal API to avoid proxy burst from normal tests.
 let limited=false;
 for(let i=0;i<10;i++){const r=await fetch('http://127.0.0.1:3000/api/auth/login',{method:'POST',headers:{'content-type':'application/json','x-autogo-request':'1'},body:JSON.stringify({email:'rate-fixture@fixture.invalid',password:'wrong-fixture-password'}),signal:AbortSignal.timeout(10000)});assert.ok([401,429].includes(r.status));await r.text();if(r.status===429){limited=true;break;}}
 assert.ok(limited);pass('bounded per-account authentication rate limit');
 const met=await fetch('http://127.0.0.1:9464/metrics',{signal:AbortSignal.timeout(5000)});assert.ok(met.ok);assert.match(await met.text(),/autogo_security_http_outcomes_total\{code="403"\} [1-9]\d*/);pass('real security rejection metrics');
}finally{for(const cookie of sessions)try{await post('/auth/logout',cookie,{},[201,429]);}catch{/* isolated volumes discarded */}}
