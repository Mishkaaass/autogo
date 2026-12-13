const test=require('node:test');const assert=require('node:assert/strict');
const {demoAllowed,demoDestination,demoFrame,demoPath,DRIVE_SECONDS,WORK_SECONDS}=require('../dist/demo-journey.js');
const to=[34.78,32.08],start=1000000;
const fixturePath=[[34.786,32.082],[34.783,32.082],[34.783,32.08],to];
test('demo eligibility is limited to exact seeded account pair and immediate visits',()=>{
 assert.ok(demoAllowed(true,'provider@autogo.test','customer@autogo.test',null));
 assert.ok(demoAllowed(true,'provider2@autogo.test','customer@autogo.test',null));
 for(const args of [[false,'provider@autogo.test','customer@autogo.test',null],[true,'real@company.test','customer@autogo.test',null],[true,'provider@autogo.test','real@company.test',null],[true,'provider@autogo.test','customer@autogo.test',new Date()],[true,'admin@autogo.test','customer@autogo.test',null]])assert.equal(demoAllowed(...args),false);
});
test('demo destination preserves confirmed pin or uses coarse area only',()=>{
 assert.deepEqual(demoDestination(34.7818,32.0853,true),[34.7818,32.0853]);
 assert.ok(Math.abs(demoDestination(34.7818,32.0853,false)[0]-34.78)<1e-9);
 assert.ok(Math.abs(demoDestination(34.7818,32.0853,false)[1]-32.08)<1e-9);
});
test('drive starts exactly at first path point with 60 seconds remaining',()=>{
 const f=demoFrame(to,start,start,fixturePath);assert.equal(f.eta_seconds,60);assert.deepEqual(f.position,fixturePath[0]);assert.equal(f.arrived,false);assert.ok(f.distance_m>400);assert.equal(DRIVE_SECONDS,60);assert.equal(WORK_SECONDS,45);
});
test('positions progress continuously along route with decreasing distance and ETA',()=>{
 let prev=demoFrame(to,start,start,fixturePath);for(let i=1;i<60;i++){const f=demoFrame(to,start,start+i*1000,fixturePath);assert.equal(f.eta_seconds,60-i);assert.ok(f.distance_m<=prev.distance_m);assert.deepEqual(f.route[0],f.position);assert.deepEqual(f.route.at(-1),to);assert.ok(Math.hypot(f.position[0]-prev.position[0],f.position[1]-prev.position[1])<.001);prev=f;}
});
test('arrival is exact after one minute, even if the browser or server restarts',()=>{
 assert.equal(demoFrame(to,start,start+59999).arrived,false);for(const t of [60000,60001,9999999]){const f=demoFrame(to,start,start+t);assert.equal(f.arrived,true);assert.deepEqual(f.position,to);assert.equal(f.distance_m,0);assert.equal(f.eta_seconds,0);}
});
test('clock before departure is clamped',()=>assert.deepEqual(demoFrame(to,start,start-5000),demoFrame(to,start,start)));
test('stored polyline used and stationary fallback',()=>{assert.deepEqual(demoPath(to),[to,to]);const path=[[34.783,32.08],[34.782,32.081],to];assert.deepEqual(demoFrame(to,start,start,path).position,path[0]);assert.deepEqual(demoFrame(to,start,start+60000,path).position,to);});
test('OSRM geometry used, failed private route does not fabricate a path',async()=>{const {demoRoad}=require('../dist/demo-journey.js');const snapped=[34.7803,32.0802],points=[[34.786,32.082],[34.782,32.081],snapped];const fetcher=async url=>{assert.match(url,/^http:\/\/osrm:5000\/route\/v1\/driving\//);return new Response(JSON.stringify({code:'Ok',routes:[{geometry:{type:'LineString',coordinates:points}}]}));};const good=await demoRoad(to,true,fetcher);assert.equal(good.road,true);assert.deepEqual(good.path,points);assert.deepEqual(demoFrame(to,start,start+60000,good.path).position,snapped);const bad=await demoRoad(to,true,async()=>new Response('',{status:500}));assert.equal(bad.road,false);assert.deepEqual(bad.path,[to,to]);});

test('no routing service means stationary countdown, not a fake road',async()=>{const {demoRoad}=require('../dist/demo-journey.js');const trip=await demoRoad(to,false,async()=>{throw Error('Unexpected network call');});assert.equal(trip.road,false);assert.deepEqual(trip.path,[to,to]);for(const t of [0,10000,30000,60000]){const f=demoFrame(to,start,start+t,trip.path);assert.deepEqual(f.position,to);assert.equal(f.distance_m,0);}});
