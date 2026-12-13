import {test} from 'node:test';import assert from 'node:assert/strict';
import {mapMode} from '../web/src/map-policy.ts';
import {offerDetails} from '../api/src/offer-policy.ts';
import {workClock} from '../web/src/flow-policy.ts';
import {readFileSync} from 'node:fs';
test('private markers stay off public tiles before permission',()=>{assert.equal(mapMode(false,false,true),'public');assert.equal(mapMode(false,false,false),'off');assert.equal(mapMode(true,false,true),'detail');assert.equal(mapMode(false,true,true),'detail');});
test('optional street is explicit, no address number or contact details',()=>{assert.equal(offerDetails('Dizengoff Street','suv').publicStreet,'Dizengoff Street');assert.equal(offerDetails(undefined,undefined).publicStreet,null);for(const v of ['Street 42','contact@example.com','Street\n123'])assert.throws(()=>offerDetails(v,null));assert.throws(()=>offerDetails(null,'secret registration'));});
test('short demo clock remains bounded; real visit uses truthful time estimate',()=>{const n=Date.now();const start=new Date(n-20000).toISOString();assert.equal(workClock(start,n,true,105).label,'0:25');assert.equal(workClock(start,n,false,105).label,'About 1h 45m');assert.equal(workClock(new Date(n-120000).toISOString(),n,true,105).label,'Ready to finish');});
test('live tracking uses street component, no fabricated street grid',()=>{const s=readFileSync(new URL('../web/src/journey-map.tsx',import.meta.url),'utf8');assert.match(s,/<StreetMap/);assert.doesNotMatch(s,/function Schematic|<svg/);});
test('available job projection contains opted-in fields but not address or notes',()=>{const s=readFileSync(new URL('../api/src/orders.ts',import.meta.url),'utf8');const select=s.slice(s.indexOf('async available('),s.indexOf('private parseCart'));assert.match(select,/o\.public_street,o\.vehicle_type/);assert.doesNotMatch(select,/o\.address|o\.service_notes|o\.vehicle[, ]|o\.provider_lat|o\.provider_lng/);});

import {advanceAlongRoute} from '../web/src/route.ts';
import {jpegPdf} from '../web/src/receipt-pdf.ts';
test('road animation preserves bends instead of cutting corners',()=>{
 const path=[[34.78,32.08],[34.78,32.09],[34.79,32.09]];
 const a=advanceAlongRoute(path,.25);assert.equal(a.position[0],34.78);assert.deepEqual(a.remaining.at(-1),path[2]);
 const b=advanceAlongRoute(path,.85);assert.equal(b.position[1],32.09);assert.deepEqual(advanceAlongRoute(path,1).position,path[2]);
});
test('receipt PDF uses real byte offsets and rejects invalid image headers',()=>{
 const fake=new Uint8Array([255,216,37,10,255,217]),bytes=jpegPdf(fake,1240,1754),s=Buffer.from(bytes).toString('latin1');
 assert.ok(s.startsWith('%PDF-1.4'));assert.match(s,/\/Type \/Page /);assert.match(s,/\/Filter \/DCTDecode/);const offset=Number(s.match(/startxref\n(\d+)\n/)[1]);assert.equal(s.slice(offset,offset+4),'xref');
 const lines=s.slice(offset).split('\n');for(let id=1;id<=5;id++){const at=Number(lines[2+id].slice(0,10));assert.equal(s.slice(at,at+7),id+' 0 obj');}
 assert.throws(()=>jpegPdf(new Uint8Array([1,2,3,4]),1240,1754));
});
test('completed booking shows service summary outside collapsed details',()=>{
 const s=readFileSync(new URL('../web/src/order-card.tsx',import.meta.url),'utf8');
 const c=readFileSync(new URL('../web/src/commerce.tsx',import.meta.url),'utf8');
 assert.match(s,/\{o\.status==='completed'&&!available&&<CommercePanel/);assert.match(c,/Download service report · PDF/);assert.match(c,/Download test receipt · PDF/);
});
