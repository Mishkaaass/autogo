// Synthetic fixtures only. Fixed internal target; no arbitrary target or external requests.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { request as httpRequest } from 'node:http';
import sharp from 'sharp';
import WebSocket from 'ws';
if(process.env.AUTOGO_TEST_FIXTURES!=='1'||process.env.DEMO_MODE!=='true'||!process.env.DEMO_PASSWORD)throw Error('Dedicated security lab only');
const base='http://web:8080';
const password=process.env.DEMO_PASSWORD;
const sessions=[],sockets=[];
let checks=0,lastHttp=0,lastExpected=0;
if(!process.env.AUTOGO_ISOLATION_PASSWORD||!process.env.AUTOGO_UNAPPROVED_PASSWORD)throw Error('Independent disposable fixture credentials required');
async function call(path,{cookie,method='GET',body,raw,headers={},expect,direct=false}={}){
 const h={...headers};if(cookie)h.cookie=cookie;
 if(method==='POST'){h['x-autogo-request']='1';h['content-type']=h['content-type']??'application/json';}
 const r=await fetch((direct?'http://127.0.0.1:3000':base)+path,{method,headers:h,body:raw??(body===undefined?undefined:JSON.stringify(body)),redirect:'manual',signal:AbortSignal.timeout(10000)});
 if(expect!==undefined){lastHttp=r.status;lastExpected=[expect].flat()[0];assert.ok([expect].flat().includes(r.status),`${method} ${path}: status ${r.status}, expected ${expect}`);checks++;}
 const text=await r.text();let data;try{data=JSON.parse(text);}catch{data=null;}
 return {r,data,text};
}
const get=(path,cookie,expect)=>call('/api'+path,{cookie,expect});
const getDirect=(path,cookie,expect)=>call('/api'+path,{cookie,expect,direct:true});
const post=(path,cookie,body,expect)=>call('/api'+path,{cookie,method:'POST',body,expect});
const postDirect=(path,cookie,body,expect)=>call('/api'+path,{cookie,method:'POST',body,expect,direct:true});
async function login(role,credential=password){const {r}=await post('/auth/login',null,{email:role.includes('@')?role:role+'@autogo.test',password:credential},201);const h=r.headers.get('set-cookie');assert.ok(h&&/HttpOnly/i.test(h)&&/SameSite=Strict/i.test(h));const c=h.split(';')[0];sessions.push(c);return c;}
const report=x=>console.log('PASS '+x);

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function connectLive(cookie){
 const ws=new WebSocket('ws://web:8080/api/live',{origin:'http://localhost:8080',headers:{Host:'localhost:8080',Cookie:cookie},handshakeTimeout:5000});
 sockets.push(ws);const messages=[];let malformed=false;
 ws.on('error',()=>{});ws.on('message',b=>{try{const m=JSON.parse(b.toString());if(Object.keys(m).join(',')!=='type'||!['ready','invalidate'].includes(m.type))malformed=true;messages.push(m.type);}catch{malformed=true;}});
 const wait=async type=>{const end=Date.now()+5000;while(Date.now()<end){assert.equal(malformed,false,'Unexpected private websocket payload');const i=messages.indexOf(type);if(i>=0){messages.splice(i,1);return;}await sleep(25);}throw Error('Expected websocket signal missing: '+type);};
 await wait('ready');return {ws,messages,wait,clean:()=>assert.equal(malformed,false)};
}
async function denyLive(cookie,origin,expected){
 await new Promise((resolve,reject)=>{
  const ws=new WebSocket('ws://web:8080/api/live',{origin,headers:{Host:'localhost:8080',...(cookie?{Cookie:cookie}:{})},handshakeTimeout:5000});
  sockets.push(ws);const timer=setTimeout(()=>{ws.terminate();reject(Error('Websocket rejection timeout'));},6000);
  ws.on('error',()=>{});ws.once('unexpected-response',(_,r)=>{r.resume();clearTimeout(timer);try{assert.equal(r.statusCode,expected);checks++;resolve();}catch(e){reject(e);}ws.terminate();});
  ws.once('open',()=>{clearTimeout(timer);ws.terminate();reject(Error('Unauthorized websocket connected'));});
 });
}
async function deniedSame(path,cookie,method,body,missing){
 // The edge has one shared photo zone. Exercise repeated ownership checks directly
 // against the same private API; keep representative edge checks and test its limit separately.
 const request=method==='GET'?(path.includes('/photos/')?getDirect:get):((p,c,e)=>post(p,c,body,e));
 const a=await request(path,cookie,404);const b=await request(path.replace(/\/orders\/[a-f0-9-]{36}/,'/orders/'+missing),cookie,404);
 assert.deepEqual(a.data,b.data,'Foreign and missing resources must have the same error body');
}
function noPrivate(value,markers){const serialized=JSON.stringify(value);for(const mark of markers)assert.ok(!serialized.includes(mark),'Foreign fixture data returned');}

try{
 const root=await call('/',{expect:200});assert.match(root.r.headers.get('content-security-policy'),/frame-ancestors 'none'/);assert.match(root.r.headers.get('x-frame-options'),/deny/i);assert.equal(root.r.headers.get('x-content-type-options'),'nosniff');report('CSP, framing, MIME protection');
 const unknownHost=await new Promise((resolve,reject)=>{const req=httpRequest(base+'/api/health',{headers:{Host:'untrusted.example.invalid'},timeout:5000},res=>{res.resume();resolve(res.statusCode);});req.on('timeout',()=>req.destroy(new Error('fixture timeout')));req.on('error',reject);req.end();});assert.equal(unknownHost,421);report('untrusted Host rejected at local edge');
 for(const file of ['/.env','/.git/config','/private.dump','/source.js.map'])await call(file,{expect:404});report('sensitive paths not served by SPA');
 // Synthetic SQL-shaped and HTML-shaped input must never grant authentication.
 await post('/auth/login',null,{email:"fixture' OR '1'='1",password:'wrong-fixture-password'},[400,401]);
 await post('/auth/login',null,{email:'<b>fixture</b>',password:'wrong-fixture-password'},[400,401]);
 await post('/auth/register',null,{email:'invalid-admin@fixture.invalid',name:'Fixture',password:'NotARealPassword123',role:'admin'},400);report('SQL-shaped input and public role escalation rejected');
 const c=await login('customer'),p=await login('provider'),p2=await login('provider2');
 const c2=await login('second-customer@fixture.invalid',process.env.AUTOGO_ISOLATION_PASSWORD),a=await login('admin'),pendingPartner=await login('unapproved-partner@fixture.invalid',process.env.AUTOGO_UNAPPROVED_PASSWORD);
 await get('/admin/stats',c,403);await get('/admin/business',p,403);await get('/orders',c+'; '+c,401);await get('/orders','autogo_session='+'f'.repeat(64),401);report('RBAC and ambiguous/forged session rejection');

 // Distinct accounts, own credentials, read-only identities, and anonymous/vertical access.
 const identities=await Promise.all([c,c2,p,p2,a,pendingPartner].map(async s=>(await get('/auth/me',s,200)).data));
 assert.equal(new Set(identities.map(u=>u.id)).size,6);
 assert.deepEqual(identities.map(u=>u.role),['customer','customer','provider','provider','admin','provider']);
 for(const u of identities)assert.deepEqual(Object.keys(u).sort(),['email','id','name','role']);
 const protectedReads=['/auth/me','/orders','/orders/available','/garage','/inbox','/contact/preferences','/provider/profile','/provider/summary','/admin/stats','/admin/providers','/admin/business','/admin/support','/admin/service-events'];
 for(const endpoint of protectedReads)await get(endpoint,null,401);
 for(const s of [c,c2,p,p2,pendingPartner])for(const endpoint of ['/admin/stats','/admin/providers','/admin/business','/admin/support','/admin/service-events'])await get(endpoint,s,403);
 for(const s of [c,c2])for(const endpoint of ['/provider/profile','/provider/summary','/orders/available'])await get(endpoint,s,403);
 for(const s of [p,p2,pendingPartner])await get('/garage',s,403);
 for(const s of [c,c2,p,p2,pendingPartner]){
  await post('/admin/services/wash',s,{price_cents:1},403);
  await post('/admin/coupons',s,{code:'FIXTURE90',percent_off:90,active:true},403);
  await post('/admin/partners/'+identities[5].id+'/approval',s,{approved:true},403);
  await post('/admin/support/'+randomUUID()+'/resolve',s,{resolution:'Not authorized'},403);
 }
 assert.equal((await get('/provider/profile',pendingPartner,200)).data.approved,false);
 await post('/provider/profile',pendingPartner,{available:true,auto_accept:true,area:'Tel Aviv demo',services:['wash']},403);
 assert.deepEqual((await get('/orders/available',pendingPartner,200)).data,[]);
 await post('/provider/profile',p2,{available:false,auto_accept:false,area:'Tel Aviv demo',services:['wash'],approved:true},400);
 const mA='fixture-customer-a-'+randomUUID(),mB='fixture-customer-b-'+randomUUID();
 const garageA=(await post('/garage/addresses',c,{label:'Fixture A',address:mA,area:'Tel Aviv demo'},201)).data.id;
 const garageB=(await post('/garage/addresses',c2,{label:'Fixture B',address:mB,area:'Tel Aviv demo'},201)).data.id;
 const vehicleA=(await post('/garage/vehicles',c,{label:'Fixture A',details:mA},201)).data.id;
 const vehicleB=(await post('/garage/vehicles',c2,{label:'Fixture B',details:mB},201)).data.id;
 for(const [s,ownAddr,ownVehicle,foreign,foreignAddr,foreignVehicle] of [[c,garageA,vehicleA,mB,garageB,vehicleB],[c2,garageB,vehicleB,mA,garageA,vehicleA]]){
  const data=(await get('/garage',s,200)).data;assert.ok(data.addresses.some(x=>x.id===ownAddr));assert.ok(data.vehicles.some(x=>x.id===ownVehicle));noPrivate(data,[foreign,foreignAddr,foreignVehicle]);
  await post('/garage/addresses/'+foreignAddr+'/remove',s,{},404);await post('/garage/vehicles/'+foreignVehicle+'/remove',s,{},404);
 }
 assert.ok((await get('/garage',c,200)).data.addresses.some(x=>x.id===garageA));
 assert.ok((await get('/garage',c2,200)).data.vehicles.some(x=>x.id===vehicleB));
 report('six distinct users; role boundaries; saved record isolation; mass assignment rejection');

 for(const raw of ['{"__proto__":{"fixture":true}}','{"service_ids":[{"constructor":{"prototype":{"fixture":true}}}]}','{"value":'+ '['.repeat(15)+'0'+']'.repeat(15)+'}', '{"x":1e999}', '{"broken":']){
  const res=await call('/api/orders/quote',{cookie:c,method:'POST',raw,expect:400});assert.ok(!/stack|fixture.*true/i.test(res.text));
 }
 await call('/api/orders/quote',{cookie:c,method:'POST',raw:'plain text',headers:{'content-type':'text/plain'},expect:415});
 await call('/api/orders/quote',{cookie:c,method:'POST',body:{service_ids:['wash']},headers:{origin:'https://example.invalid'},expect:403});
 for(const value of [null,{},[],[null],[1],['wash','wash']])await post('/orders/quote',c,{service_ids:value},400);
 await post('/orders/quote',c,{service_ids:['fixture-not-a-service']},404);
 await post('/orders/quote',c,{service_ids:['wash'],url:'http://example.invalid/'},400);report('bounded fuzz, prototype keys, media type, CSRF and unexpected URL fields');
 // SQL-shaped strings must remain data, including the garage's fixed table selection.
 const label="Fixture O'Brien",details="synthetic ' OR '1'='1";
 const garage=(await post('/garage/vehicles',c,{label,details},201)).data;
 assert.ok((await get('/garage',c,200)).data.vehicles.some(v=>v.id===garage.id&&v.label===label&&v.details===details));
 await post('/garage/not-a-table',c,{},404);await get('/garage',p,403);
 await post('/garage/vehicles/'+garage.id+'/remove',c,{},201);
 await get('/orders/not-a-uuid/events',c,400);report('SQL-shaped values stay data and arbitrary table/ID selection rejected');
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

 // Separate address consent from exact-coordinate consent, even for built-in demo accounts.
 const noPin=(await post('/orders',c,{...fixture,share_pin:false,request_key:randomUUID()},201)).data.id;
 for(const s of [p,p2]){const offer=(await get('/orders/available',s,200)).data.find(o=>o.id===noPin);assert.ok(offer);assert.equal(offer.offer_address,'Fixture Street 12');assert.equal(offer.preview_pin_confirmed,false);assert.notEqual(offer.preview_lat,fixture.lat);assert.notEqual(offer.preview_lng,fixture.lng);}
 await post('/orders/'+noPin+'/status',c,{status:'cancelled'},201);
 report('explicit pin consent cannot be bypassed by the demo-account exception');

 const pair=await Promise.all([post('/orders',c,fixture,201),post('/orders',c,fixture,201)]);const id=pair[0].data.id;assert.equal(pair[1].data.id,id);assert.equal(pair.filter(x=>!x.data.replayed).length,1);
 const preview=(await get('/orders/available',p,200)).data.find(o=>o.id===id);assert.ok(preview.preview_pin_confirmed);assert.equal(preview.preview_lat,fixture.lat);assert.equal(preview.preview_lng,fixture.lng);
 await post('/orders/'+id+'/status',p,{status:'accepted'},201);
 const assigned=(await get('/orders',p,200)).data.find(o=>o.id===id);const own=(await get('/orders',c,200)).data.find(o=>o.id===id);assert.equal(assigned.lat,fixture.lat);assert.equal(assigned.lng,fixture.lng);assert.equal(own.lat,assigned.lat);assert.equal(own.lng,assigned.lng);assert.equal(assigned.pin_confirmed,true);report('same confirmed demo pin on offer and assigned job');

 // A second customer creates a different booking with the same request key.
 const otherFixture={...fixture,address:mB,vehicle:mB,service_notes:mB,lat:32.091234,lng:34.793456,share_address:false,share_pin:false};
 const otherId=(await post('/orders',c2,otherFixture,201)).data.id;assert.notEqual(otherId,id);
 assert.equal((await post('/orders',c2,otherFixture,201)).data.id,otherId);
 const absent=randomUUID();
 for(const s of [p,p2]){
  const offer=(await get('/orders/available',s,200)).data.find(o=>o.id===otherId);
  assert.ok(offer);assert.equal(offer.offer_address,null);assert.equal(offer.preview_pin_confirmed,false);assert.notEqual(offer.preview_lat,otherFixture.lat);assert.notEqual(offer.preview_lng,otherFixture.lng);
  for(const k of ['address','lat','lng','customer_id','vehicle','service_notes','email','phone','provider_lat','provider_lng'])assert.ok(!(k in offer),'Offer leaked a private field');
  noPrivate(offer,[mB]);
 }
 assert.deepEqual((await get('/orders/available',pendingPartner,200)).data,[]);
 for(const oid of [otherId,absent])await post('/orders/'+oid+'/status',pendingPartner,{status:'accepted'},403);
 await post('/orders/'+otherId+'/status',p2,{status:'accepted'},201);
 for(const [s,own,foreign,foreignMarker] of [[c,id,otherId,mB],[c2,otherId,id,fixture.address],[p,id,otherId,mB],[p2,otherId,id,fixture.address]]){
  const rows=(await get('/orders',s,200)).data;assert.ok(rows.some(x=>x.id===own));assert.ok(!rows.some(x=>x.id===foreign));noPrivate(rows,[foreignMarker]);
  for(const resource of ['events','messages','contact','support','route','photos/before','photos/after','receipt'])await deniedSame('/orders/'+foreign+'/'+resource,s,'GET',undefined,absent);
  await deniedSame('/orders/'+foreign+'/messages',s,'POST',{message:'Rejected fixture message',request_key:randomUUID()},absent);
  await deniedSame('/orders/'+foreign+'/support',s,'POST',{category:'service',description:'Rejected fixture support request'},absent);
  await deniedSame('/orders/'+foreign+'/status',s,'POST',{status:'cancelled'},absent);
 }
 for(const [s,foreign] of [[c,otherId],[c2,id]]){
  await deniedSame('/orders/'+foreign+'/match',s,'POST',{},absent);
  await deniedSame('/orders/'+foreign+'/review',s,'POST',{stars:5},absent);
  await post('/orders/'+foreign+'/location',s,{lat:32.08,lng:34.78},403);
 }
 for(const [s,foreign] of [[p,otherId],[p2,id]]){
  for(const status of ['accepted','en_route','in_service','completed'])await deniedSame('/orders/'+foreign+'/status',s,'POST',{status},absent);
  for(const step of ['start','finish'])await deniedSame('/orders/'+foreign+'/work/'+step,s,'POST',{},absent);
  await deniedSame('/orders/'+foreign+'/location',s,'POST',{lat:32.08,lng:34.78},absent);
 }
 for(const endpoint of ['events','messages','contact','support','route','photos/before','photos/after','receipt'])await (endpoint.startsWith('photos/')?getDirect:get)('/orders/'+id+'/'+endpoint,null,401);
 const adminRows=(await get('/orders',a,200)).data;assert.ok(adminRows.some(x=>x.id===id)&&adminRows.some(x=>x.id===otherId));assert.equal(adminRows.find(x=>x.id===otherId).address,null);assert.equal(adminRows.find(x=>x.id===otherId).vehicle,null);assert.equal(adminRows.find(x=>x.id===otherId).service_notes,null);
 await get('/orders/'+id+'/events',a,200);await get('/orders/'+id+'/messages',a,403);await get('/orders/'+id+'/contact',a,403);
 await post('/contact/preferences',c,{phone:'+12025550101',share_phone:true},201);await post('/contact/preferences',c2,{phone:'+12025550102',share_phone:true},201);
 assert.equal((await get('/orders/'+id+'/contact',p,200)).data.phone,'+12025550101');
 assert.equal((await get('/orders/'+otherId+'/contact',p2,200)).data.phone,'+12025550102');
 await post('/contact/preferences',c,{phone:'+12025550101',share_phone:false},201);
 assert.equal((await get('/orders/'+id+'/contact',p,200)).data.phone,null);
 await post('/orders/'+id+'/support',c,{category:'service',description:'Private support '+mA},201);
 assert.equal((await get('/orders/'+id+'/support',p,200)).data.length,0);
 assert.equal((await get('/orders/'+id+'/support',c,200)).data.length,1);
 await denyLive(null,'http://localhost:8080',401);await denyLive(c,'http://foreign.invalid',403);
 const liveClients=await Promise.all([c,p,c2,p2,a,pendingPartner].map(connectLive));
 await post('/orders/'+id+'/messages',c,{message:'Private chat '+mA,request_key:randomUUID()},201);
 await Promise.all([liveClients[0],liveClients[1],liveClients[4]].map(x=>x.wait('invalidate')));
 await sleep(500);
 for(const i of [2,3,5])assert.equal(liveClients[i].messages.length,0,'Unrelated account received private booking invalidation');
 for(const x of liveClients){x.clean();x.ws.terminate();}
 assert.ok((await get('/orders/'+id+'/messages',p,200)).data.some(x=>x.message==='Private chat '+mA));
 const inboxB=(await get('/inbox',c2,200)).data;assert.ok(inboxB.some(x=>x.order_id===otherId));assert.ok(!inboxB.some(x=>x.order_id===id));
 const inboxA=(await get('/inbox',c,200)).data;assert.ok(!inboxA.some(x=>x.order_id===otherId));
 await post('/inbox/read',c2,{},201);assert.deepEqual((await get('/inbox',c,200)).data,inboxA);
 report('two simultaneous private bookings, same-key isolation, direct object authorization, consent revocation, private support/inbox and six-session WebSocket audience');

 const marker='<b>synthetic-security-text</b>';
 await post('/orders/'+id+'/messages',c,{message:marker,request_key:randomUUID()},201);
 const msg=await get('/orders/'+id+'/messages',p,200);assert.match(msg.r.headers.get('content-type'),/^application\/json/);assert.ok(msg.data.some(row=>row.message===marker));report('HTML-shaped chat remains JSON text (browser execution still needs browser QA)');
 for(const path of ['events','messages','contact','support','route','photos/before','receipt'])await get('/orders/'+id+'/'+path,p2,404);
 await post('/orders/'+id+'/location',p2,{lat:32.08,lng:34.78},404);
 await post('/orders/'+id+'/status',p,{status:'en_route'},201);await post('/orders/'+id+'/status',p,{status:'in_service'},201);
 for(const jpeg of ['PHN2Zz48L3N2Zz4=','/9j/2Q==','not-base64'])await postDirect('/orders/'+id+'/photos/before',p,{jpeg},400);
 const valid=(await sharp({create:{width:16,height:16,channels:3,background:'#333333'}}).jpeg().toBuffer()).toString('base64');
 await postDirect('/orders/'+id+'/photos/before',p2,{jpeg:valid},404);await post('/orders/'+id+'/photos/before',p,{jpeg:valid},201);
 await postDirect('/orders/'+id+'/photos/after',p,{jpeg:valid},409);
 await post('/orders/'+id+'/work/start',p2,{},404);
 await post('/orders/'+id+'/work/finish',p,{},409);
 await post('/orders/'+id+'/work/start',p,{},201);
 await post('/orders/'+id+'/work/start',p,{},201);
 await postDirect('/orders/'+id+'/photos/after',p,{jpeg:valid},409);
 await post('/orders/'+id+'/work/finish',p2,{},404);
 await post('/orders/'+id+'/work/finish',p,{},201);
 await post('/orders/'+id+'/status',p,{status:'completed'},409);
 await post('/orders/'+id+'/photos/after',p,{jpeg:valid},201);
 await post('/orders/'+id+'/status',p,{status:'completed'},201);
 const complete=(await get('/orders',c,200)).data.find(o=>o.id===id);assert.equal(complete.status,'completed');assert.ok(complete.work_started_at&&complete.work_finished_at&&complete.has_after);assert.equal(complete.payment_status,'captured');
 report('assigned-only explicit start and finish, after photo and completion');
 const photo=await fetch(base+'/api/orders/'+id+'/photos/before',{headers:{cookie:c},signal:AbortSignal.timeout(10000)});assert.equal(photo.status,200);assert.match(photo.headers.get('content-type'),/^image\/jpeg/);await photo.arrayBuffer();report('object authorization, pricing, idempotency and invalid/valid image fixtures');
 for(const kind of ['before','after']){const path='/orders/'+id+'/photos/'+kind;for(const [session,expected] of [[c,200],[p,200],[p2,404]]){const pic=await fetch('http://127.0.0.1:3000/api'+path,{headers:{cookie:session},signal:AbortSignal.timeout(10000)});assert.equal(pic.status,expected);if(expected===200)assert.match(pic.headers.get('content-type'),/^image\/jpeg/);await pic.arrayBuffer();}}
 const payment=(await get('/orders/'+id+'/receipt',c,200)).data;assert.equal(payment.order_id,id);assert.equal(payment.amount_cents,q.total_cents);await get('/orders/'+id+'/receipt',p,404);await get('/orders/'+id+'/receipt',p2,404);report('completed photo access limited to participants; authoritative receipt remains customer/admin only');

 // Cross-account photo/receipt reads must remain denied even once real fixture bytes exist.
 for(const s of [c2,p2,pendingPartner,a])for(const kind of ['before','after'])await getDirect('/orders/'+id+'/photos/'+kind,s,404);
 for(const s of [c2,p2,pendingPartner])await get('/orders/'+id+'/receipt',s,404);
 assert.equal((await get('/orders/'+id+'/receipt',a,200)).data.order_id,id);
 const ownEarnings=(await get('/provider/summary',p,200)).data,otherEarnings=(await get('/provider/summary',p2,200)).data;
 assert.equal(ownEarnings.completed,1);assert.ok(Number(ownEarnings.lifetime_cents)>0);
 assert.equal(otherEarnings.completed,0);assert.equal(Number(otherEarnings.lifetime_cents),0);
 assert.ok(Number(otherEarnings.pending_cents)>0);
 assert.equal((await get('/orders',c2,200)).data.find(o=>o.id===otherId).status,'accepted');
 assert.equal((await get('/orders',p2,200)).data.find(o=>o.id===otherId).address,mB);
 const originalIdentity=(await get('/auth/me',c2,200)).data;
 const rotated=await post('/auth/login',c2,{email:'second-customer@fixture.invalid',password:process.env.AUTOGO_ISOLATION_PASSWORD},201);
 const fresh=rotated.r.headers.get('set-cookie').split(';')[0];sessions.push(fresh);assert.notEqual(fresh,c2);
 await get('/auth/me',c2,401);assert.deepEqual((await get('/auth/me',fresh,200)).data,originalIdentity);
 await post('/auth/logout',fresh,{},201);await get('/orders',fresh,401);
 report('captured receipt and photo isolation; independent earnings; session rotation and logout');
 // A finite edge-only probe verifies the actual shared photo rate limit.
 let photoLimited=false;
 for(let i=0;i<16;i++){const result=await get('/orders/'+id+'/photos/before',c,[200,429]);if(result.r.status===429){photoLimited=true;break;}}
 assert.ok(photoLimited,'Expected bounded edge photo rate limit');
 await getDirect('/orders/'+id+'/photos/before',c,200);
 report('edge photo rate limit and private API authorization independently verified');

 await post('/auth/logout',c,{},201);await get('/orders',c,401);report('session invalidation');
 // Finite test of existing per-account guard via direct internal API to avoid proxy burst from normal tests.
 let limited=false;
 for(let i=0;i<10;i++){const r=await fetch('http://127.0.0.1:3000/api/auth/login',{method:'POST',headers:{'content-type':'application/json','x-autogo-request':'1'},body:JSON.stringify({email:'rate-fixture@fixture.invalid',password:'wrong-fixture-password'}),signal:AbortSignal.timeout(10000)});assert.ok([401,429].includes(r.status));await r.text();if(r.status===429){limited=true;break;}}
 assert.ok(limited);report('bounded per-account authentication rate limit');
 const met=await fetch('http://127.0.0.1:9464/metrics',{signal:AbortSignal.timeout(5000)});assert.ok(met.ok);assert.match(await met.text(),/autogo_security_http_outcomes_total\{code="403"\} [1-9]\d*/);report('real security rejection metrics');
 console.log('PASS authorization/security HTTP and handshake status assertions: '+checks);
}catch(error){
 // Safe numeric diagnostics only. Never emit a cookie, fixture contents, or exception text.
 const line=Array.from(String(error?.stack||'').matchAll(/security-lab\.mjs:(\d+):\d+/g)).map(m=>Number(m[1])).filter(n=>n>0&&n<1000).slice(-1)[0]||0;
 console.error(`AUTOGO_FIXTURE_FAILURE check=${checks} line=${line} actual=${lastHttp} expected=${lastExpected} kind=${error?.code==='ERR_ASSERTION'?'assertion':'runtime'}`);
 process.exitCode=1;
}finally{for(const ws of sockets)ws.terminate();for(const cookie of sessions)try{await post('/auth/logout',cookie,{},[201,429]);}catch{/* isolated volumes discarded */}}
