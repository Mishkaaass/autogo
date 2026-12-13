import sharp from 'sharp';
const jpeg=(await sharp({create:{width:16,height:16,channels:3,background:'#345678'}}).jpeg().toBuffer()).toString('base64');
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import WebSocket from 'ws';
const base='http://127.0.0.1:3000/api';
const wsUrl='ws://web:8080/api/live'; // Exercises the Nginx Upgrade path, not just the API.
const origin='http://localhost:8080';
const password=process.env.DEMO_PASSWORD;
if(!password)throw new Error('Run inside the demo API container');
async function http(path,{cookie,body,expected=200}={}){
 const headers=cookie?{cookie}:{};
 if(body!==undefined){headers['content-type']='application/json';headers['x-autogo-request']='1';}
 const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body)});
 const data=await r.json();assert.equal(r.status,expected,`${path}: ${JSON.stringify(data)}`);
 return {data,cookie:r.headers.get('set-cookie')?.split(';')[0]};
}
async function login(name){return (await http('/auth/login',{body:{email:`${name}@autogo.test`,password},expected:201})).cookie;}
function denied(cookie,from,expected){return new Promise((resolve,reject)=>{
 const ws=new WebSocket(wsUrl,{origin:from,headers:{Host:'localhost:8080',...(cookie?{Cookie:cookie}:{})},handshakeTimeout:5000});
 ws.on('unexpected-response',(_,r)=>{r.resume();try{assert.equal(r.statusCode,expected);resolve();}catch(e){reject(e);}ws.terminate();});
 ws.on('open',()=>{ws.terminate();reject(new Error('Unauthorized websocket opened'));});
 ws.on('error',()=>{});
 setTimeout(()=>{ws.terminate();reject(new Error('No rejection from websocket server'));},6000).unref();
});}
const sockets=[];
async function client(cookie){
 const ws=new WebSocket(wsUrl,{origin,headers:{Host:'localhost:8080',Cookie:cookie},handshakeTimeout:5000});sockets.push(ws);
 const messages=[];ws.on('message',b=>messages.push(JSON.parse(b.toString())));ws.on('error',()=>{});
 async function next(type,timeout=5000){const deadline=Date.now()+timeout;while(Date.now()<deadline){const idx=messages.findIndex(m=>m.type===type);if(idx>=0){const [m]=messages.splice(idx,1);assert.deepEqual(Object.keys(m),['type']);return;}await new Promise(r=>setTimeout(r,25));}throw new Error(`No websocket ${type} received`);}
 await next('ready');return {ws,messages,next};
}
try{
 const [c,p1,p2,a]=await Promise.all(['customer','provider','provider2','admin'].map(login));
 await denied(undefined,origin,401);await denied(c,'http://other.example',403);console.log('PASS websocket authentication and origin checks through Nginx');
 const [customer,provider,other,admin]=await Promise.all([c,p1,p2,a].map(client));
 const req={service_id:'wash',area:'Tel Aviv demo',address:'Phase 2 test fictional address',request_key:randomUUID(),lat:32.09,lng:34.79};
 await http('/orders',{cookie:c,body:{...req,lat:0},expected:400});
 const {data}=await http('/orders',{cookie:c,body:req,expected:201});const id=data.id;
 await Promise.all([customer,provider,other,admin].map(x=>x.next('invalidate')));
 const own=(await http('/orders',{cookie:c})).data.find(o=>o.id===id);assert.equal(own.lat,req.lat);assert.equal(own.lng,req.lng);
 console.log('PASS booking pin persisted and marketplace changes pushed to authorized clients');
 await http(`/orders/${id}/status`,{cookie:p1,body:{status:'accepted'},expected:201});await Promise.all([customer,provider,other,admin].map(x=>x.next('invalidate')));
 await http(`/orders/${id}/status`,{cookie:p1,body:{status:'en_route'},expected:201});await Promise.all([customer,provider,admin].map(x=>x.next('invalidate')));
 await http(`/orders/${id}/location`,{cookie:p1,body:{lat:32.08,lng:34.78,source:'simulation'},expected:201});await Promise.all([customer,provider,admin].map(x=>x.next('invalidate')));
 await new Promise(r=>setTimeout(r,350));assert.equal(other.messages.filter(m=>m.type==='invalidate').length,0,'Unassigned provider must not receive private changes');
 const tracked=(await http('/orders',{cookie:c})).data.find(o=>o.id===id);assert.equal(tracked.location_source,'simulation');assert.ok(tracked.provider_name);assert.ok(tracked.location_updated_at);const adminTracked=(await http('/orders',{cookie:a})).data.find(o=>o.id===id);assert.equal(adminTracked.location_source,null);assert.equal(adminTracked.provider_lat,null);console.log('PASS private tracking invalidations and explicit location source');
 await http(`/orders/${id}/status`,{cookie:p1,body:{status:'in_service'},expected:201});await Promise.all([customer,provider,admin].map(x=>x.next('invalidate')));
 for(const [part,body] of [['photos/before',{jpeg}],['work/start',{}],['work/finish',{}],['photos/after',{jpeg}]]){await http(`/orders/${id}/${part}`,{cookie:p1,body,expected:201});await Promise.all([customer,provider,admin].map(x=>x.next('invalidate')));}
 await http(`/orders/${id}/status`,{cookie:p1,body:{status:'completed'},expected:201});await Promise.all([customer,provider,admin].map(x=>x.next('invalidate')));
 const completed=(await http('/orders',{cookie:c})).data.find(o=>o.id===id);assert.equal(completed.provider_lat,null);assert.equal(completed.location_source,null);
 console.log('PASS live lifecycle and location cleanup');
 for(const cookie of [c,p1,p2,a])await http('/auth/logout',{cookie,body:{},expected:201});
}finally{for(const ws of sockets)ws.terminate();}
