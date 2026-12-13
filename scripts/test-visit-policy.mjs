import {test} from 'node:test';import assert from 'node:assert/strict';
import {offerPreview,VEHICLE_MAKES as serverMakes} from '../api/src/visit-policy.ts';
import {VEHICLE_MAKES,buildingValid,splitAddress,splitVehicle,uniqueBookings,durationLabel} from '../web/src/visit-policy.ts';
import {WORK_SECONDS} from '../api/src/demo-journey.ts';import {DEMO_WORK_SECONDS,workClock} from '../web/src/flow-policy.ts';
test('building is exposed only after explicit consent',()=>{assert.equal(offerPreview('Herzl','12',true,'Toyota').offerAddress,'Herzl 12');assert.equal(offerPreview('Herzl','12',false,'Toyota').offerAddress,null);assert.throws(()=>offerPreview(null,'12',true,'Toyota'));for(const n of ['12/5','12 apartment 3','55555','12\nsecret'])assert.throws(()=>offerPreview('Herzl',n,true,'Toyota'));});
test('brand dropdown and server policy agree',()=>{assert.deepEqual(VEHICLE_MAKES,serverMakes);for(const make of VEHICLE_MAKES)assert.equal(offerPreview(null,null,false,make).vehicleMake,make);assert.throws(()=>offerPreview(null,null,false,'private data'));assert.deepEqual(splitVehicle('Mercedes-Benz C200'),{vehicleMake:'Mercedes-Benz',vehicle:'C200'});});
test('saved address and building parsing',()=>{assert.deepEqual(splitAddress('Herzl 12'),{publicStreet:'Herzl',houseNumber:'12'});assert.deepEqual(splitAddress('12 Herzl'),{publicStreet:'Herzl',houseNumber:'12'});assert.ok(buildingValid('12A'));assert.ok(!buildingValid('12 apartment 3'));});
test('repeated bookings have stable unique IDs',()=>{assert.deepEqual(uniqueBookings([{id:'1',status:'old'},{id:'2'},{id:'1',status:'new'}]),[{id:'1',status:'new'},{id:'2'}]);});
test('demo service 45 seconds, real estimate unaffected',()=>{assert.equal(WORK_SECONDS,45);assert.equal(DEMO_WORK_SECONDS,WORK_SECONDS);const n=Date.now();assert.equal(workClock(new Date(n-44000).toISOString(),n,true,105).left,1);assert.ok(workClock(new Date(n-45000).toISOString(),n,true,105).ready);assert.equal(durationLabel(30),'30 min');assert.equal(durationLabel(105),'1h 45m');});

import {lookupAddress,normalizeStreet,modelOptions,streetOptions,houseOptions} from '../web/src/catalog-policy.ts';
import {readFileSync} from 'node:fs';
test('local lookup uses exact address, rejects another city and ambiguous buildings',()=>{
 const center=[34.7818,32.0853],area='Tel Aviv demo',row=[area,'dizengoff','12',34.782456,32.085123];
 assert.deepEqual(lookupAddress([row],area,'Dizengoff Street','12',center),[34.782456,32.085123]);
 assert.equal(lookupAddress([row],area,'Dizengoff Street','13',center),null);
 assert.equal(lookupAddress([row],'Herzliya demo','Dizengoff Street','12',center),null);
 assert.equal(lookupAddress([row,[area,'dizengoff','12',34.790,32.085]],area,'Dizengoff','12',center),null);
 assert.equal(lookupAddress([[area,'dizengoff','12',0,0]],area,'Dizengoff','12',center),null);
 assert.equal(normalizeStreet('רחוב דיזנגוף'),'דיזנגוף');
});
test('model catalog merges brand-specific suggestions without requiring a lookup',()=>{
 assert.ok(modelOptions('Toyota').includes('Corolla'));assert.ok(!modelOptions('Toyota').includes('Civic'));
 assert.ok(modelOptions('Toyota',{Toyota:['New model','Corolla']}).includes('New model'));
 assert.equal(modelOptions('Toyota',{Toyota:['Corolla']}).filter(m=>m==='Corolla').length,1);
 assert.deepEqual(modelOptions('__proto__'),[]);
});
test('map search pulse is anchored to marker, navigation is visible without expanding details',()=>{
 const map=readFileSync(new URL('../web/src/map.tsx',import.meta.url),'utf8');
 const search=readFileSync(new URL('../web/src/visit-experience.tsx',import.meta.url),'utf8');
 const order=readFileSync(new URL('../web/src/order-card.tsx',import.meta.url),'utf8');
 assert.match(map,/classList\.toggle\('searching-marker'/);assert.doesNotMatch(search,/className="match-radar"/);
 assert.match(order,/<PartnerNavigation order=\{o\}\/>/);assert.ok(order.indexOf('<PartnerNavigation')<order.indexOf('<details className="guided-details"'));
});

test('address suggestions are city scoped and use mapped building numbers',()=>{
 const rows=[['Tel Aviv demo','dizengoff','12',34.782,32.08],['Tel Aviv demo','dizengoff','20',34.783,32.08],['Herzliya demo','dizengoff','30',34.84,32.16]];
 assert.deepEqual(streetOptions(rows,'Tel Aviv demo','Diz'),['dizengoff']);assert.deepEqual(houseOptions(rows,'Tel Aviv demo','Dizengoff Street'),['12','20']);
});
test('checkout exposes explicit model select and pin selection, maps use dedicated compact control',()=>{
 const checkout=readFileSync(new URL('../web/src/checkout.tsx',import.meta.url),'utf8');
 const map=readFileSync(new URL('../web/src/map.tsx',import.meta.url),'utf8');
 assert.match(checkout,/Car model<select/);assert.match(checkout,/Choose exact point on map/);assert.match(map,/className="ag-map-recenter"/);assert.doesNotMatch(map,/>Recenter</);
});

test('checkout omits early exact-location sharing and preserves explicit pin selection',()=>{
 const checkout=readFileSync(new URL('../web/src/checkout.tsx',import.meta.url),'utf8');
 assert.doesNotMatch(checkout,/shareAddress|Share my exact address|share_pin:true/);
 assert.match(checkout,/share_address:false/);
 assert.match(checkout,/Choose exact point on map/);
});
test('matching shows an animated search state without imaginary partner markers',()=>{
 const search=readFileSync(new URL('../web/src/visit-experience.tsx',import.meta.url),'utf8');
 const css=readFileSync(new URL('../web/src/visit-experience.css',import.meta.url),'utf8');
 assert.match(search,/className="match-search-orbit(?: [^"]*)?"/);
 assert.match(search,/not live positions of unassigned partners/);
 assert.match(css,/animation:match-orbit-wave/);
 assert.match(css,/prefers-reduced-motion:reduce/);
});
test('customer alerts remain in inbox; one on-demand chat lives inside booking details',()=>{
 const store=readFileSync(new URL('../web/src/storefront.tsx',import.meta.url),'utf8');
 const chat=readFileSync(new URL('../web/src/platform.tsx',import.meta.url),'utf8');
 const card=readFileSync(new URL('../web/src/order-card.tsx',import.meta.url),'utf8');
 assert.match(store,/<Inbox onOpen=\{openOrder\} browserAlerts=\{false\}/);
 assert.match(chat,/if\(browserAlerts&&seen\.current&&notifying\.current/);
 assert.doesNotMatch(chat,/Message partner/);
 assert.equal((card.match(/<OrderChat /g)||[]).length,1);
 assert.ok(card.indexOf('<OrderChat ')>card.indexOf('<details className="guided-details"'));
});
test('earnings separates captured net from pending and has selectable periods',()=>{
 const s=readFileSync(new URL('../web/src/operations.tsx',import.meta.url),'utf8');
 assert.match(s,/aria-label="Earnings period"/);assert.match(s,/money\(amounts\[period\]\)/);
 assert.match(s,/money\(s\.pending_cents\)/);assert.match(s,/money\(s\.fees_cents\)/);
 assert.match(s,/money\(s\.lifetime_cents\)/);assert.match(s,/No real funds or payouts/);
});

test('dispatch uses confirmed server receipt and real booking state, not timed fake assignment',()=>{
 const store=readFileSync(new URL('../web/src/storefront.tsx',import.meta.url),'utf8');
 const view=readFileSync(new URL('../web/src/visit-experience.tsx',import.meta.url),'utf8');
 const card=readFileSync(new URL('../web/src/order-card.tsx',import.meta.url),'utf8');
 const map=readFileSync(new URL('../web/src/map.tsx',import.meta.url),'utf8');
 const css=readFileSync(new URL('../web/src/visit-experience.css',import.meta.url),'utf8');
 assert.match(store,/function booked\(id:string\)\{receivedBooking\.current=id/);
 assert.match(store,/receivedBooking\.current===orderId\?<BookingReceived/);
 assert.match(card,/const matching=role==='customer'&&o\.status==='requested'&&!upcoming/);
 assert.match(card,/\['accepted','en_route'\]\.includes\(o\.status\)&&<PartnerMatched/);
 assert.match(view,/className="dispatch-matched"/);assert.match(view,/requestAge\(o\.created_at,now\)/);
 assert.match(map,/radar\.className='ag-dispatch-radar'/);assert.match(css,/\.searching-marker \.ag-dispatch-radar/);
 assert.match(css,/animation:ag-spin 3\.8s/);assert.match(css,/prefers-reduced-motion:reduce/);
});

test('checkout only animates while a real submission is pending; scheduled bookings keep their separate view',()=>{
 const checkout=readFileSync(new URL('../web/src/checkout.tsx',import.meta.url),'utf8');
 const card=readFileSync(new URL('../web/src/order-card.tsx',import.meta.url),'utf8');
 assert.match(checkout,/busy&&step===2&&<div className="dispatch-submit-feedback"/);
 assert.match(card,/matching&&<MatchingSearch order=\{o\} now=\{now\}/);
});
