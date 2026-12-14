import { Injectable, Controller, Get, Post, Req, Body, Param, BadRequestException, ForbiddenException, NotFoundException, ConflictException, HttpException } from '@nestjs/common';
import type { Request } from 'express';
import type { PoolClient } from 'pg';
import { createHash } from 'node:crypto';
import { Db } from './db';
import { Auth, User } from './auth';
import { Live } from './live';
import type { Audience } from './live-policy';
import { body, text, uuid } from './input';
import { paymentAfter, type PaymentStatus } from './commerce-policy';
import { canTransition, canTrack, canReview, validCoordinates, Decision, Status, OrderState } from './domain';
import { demoAllowed, demoDestination, demoFrame, seedPartner, DRIVE_SECONDS, demoRoad } from './demo-journey';
import { rankCandidates, AttemptGuard } from './platform-policy';
import { parseSchedule, windowsOverlap, type BookingWindow } from './schedule';
import { cartIds, couponCode, calculate, type Line } from './pricing';
import { offerDetails } from './offer-policy';
import { offerPreview } from './visit-policy';
import {workDecision} from './work-policy';
type Order=OrderState & {id:string;request_fingerprint:string;scheduled_at:Date|null;cancelled_provider_id?:string|null;demo_started_at:Date|null;lat:number;lng:number;pin_confirmed:boolean;work_started_at:Date|null;work_finished_at:Date|null;demo_route_points:unknown;demo_road:boolean};
// Location is projected by the server, never merely hidden in the browser.
const exact=`($2='customer' OR ($2='provider' AND (o.status IN ('en_route','in_service') OR (o.status='accepted' AND (o.scheduled_at IS NULL OR o.scheduled_at<=now()+interval '30 minutes')))))`;
const sharedAssigned="($2='provider' AND o.provider_id=$1 AND o.status='accepted' AND o.offer_pin_shared)";
const pinExact= `(${exact} OR ${sharedAssigned})`;
const coarse=(column:string)=>`(round(o.${column}::numeric / 0.02) * 0.02)::float8`;
const itemName=`COALESCE((SELECT string_agg(i.name, ' + ' ORDER BY i.service_id) FROM order_items i WHERE i.order_id=o.id),s.name)`;
const cartFields=`${itemName} AS service_name,
COALESCE((SELECT jsonb_agg(jsonb_build_object('service_id',i.service_id,'name',i.name,'price_cents',i.price_cents,'duration_minutes',i.duration_minutes) ORDER BY i.service_id) FROM order_items i WHERE i.order_id=o.id),'[]'::jsonb) AS items,
COALESCE(o.subtotal_cents,o.price_cents) AS subtotal_cents,COALESCE(o.discount_cents,0) AS discount_cents,o.coupon_code,
COALESCE((SELECT sum(i.duration_minutes)::integer FROM order_items i WHERE i.order_id=o.id),s.duration_minutes) AS duration_minutes`;
const fields=`o.id,o.service_id,${cartFields},o.status,o.price_cents,o.area,o.public_street,o.vehicle_type,o.vehicle_make,o.offer_address,
CASE WHEN ${exact} THEN o.vehicle END AS vehicle, CASE WHEN ${exact} THEN o.service_notes END AS service_notes,
CASE WHEN $2 IN ('customer','admin') THEN (SELECT u.name FROM users u WHERE u.id=COALESCE(o.provider_id,o.cancelled_provider_id)) END AS provider_name,
CASE WHEN $2='customer' THEN (SELECT round(avg(rv.stars),1)::float8 FROM reviews rv JOIN orders ro ON ro.id=rv.order_id WHERE ro.provider_id=o.provider_id) END AS provider_rating,
CASE WHEN $2='customer' THEN (SELECT count(*)::integer FROM reviews rv JOIN orders ro ON ro.id=rv.order_id WHERE ro.provider_id=o.provider_id) END AS provider_review_count,
CASE WHEN $2='admin' OR o.location_updated_at<now()-interval '2 minutes' THEN NULL ELSE o.location_source END AS location_source,
CASE WHEN $2='admin' OR o.location_updated_at<now()-interval '2 minutes' THEN NULL ELSE o.location_accuracy_m END AS location_accuracy_m,
CASE WHEN ${exact} THEN o.address WHEN ${sharedAssigned} THEN o.offer_address END AS address,
CASE WHEN ${pinExact} AND o.pin_confirmed THEN o.lat ELSE ${coarse('lat')} END AS lat,
CASE WHEN ${pinExact} AND o.pin_confirmed THEN o.lng ELSE ${coarse('lng')} END AS lng,
(${pinExact} AND o.pin_confirmed) AS pin_confirmed,
CASE WHEN $2='admin' OR o.location_updated_at<now()-interval '2 minutes' THEN NULL ELSE o.provider_lat END AS provider_lat,
CASE WHEN $2='admin' OR o.location_updated_at<now()-interval '2 minutes' THEN NULL ELSE o.provider_lng END AS provider_lng,
CASE WHEN $2='admin' OR o.location_updated_at<now()-interval '2 minutes' THEN NULL ELSE o.location_updated_at END AS location_updated_at,
o.created_at,o.updated_at,o.scheduled_at,o.auto_match,o.demo_started_at,o.work_started_at,o.work_finished_at,CASE WHEN $2<>'admin' THEN o.demo_route_points END AS demo_route_points,o.demo_road,($2='provider' AND o.scheduled_at IS NULL AND EXISTS(SELECT 1 FROM users dc WHERE dc.id=o.customer_id AND dc.email='customer@autogo.test')) AS demo_customer,p.settled_at AS payment_settled_at,
(SELECT min(e.created_at) FROM order_events e WHERE e.order_id=o.id AND e.to_status='en_route') AS journey_started_at,
(SELECT min(e.created_at) FROM order_events e WHERE e.order_id=o.id AND e.to_status='in_service') AS service_started_at,
(SELECT min(e.created_at) FROM order_events e WHERE e.order_id=o.id AND e.to_status='completed') AS completed_at,
r.stars,p.status AS payment_status,p.fee_cents,p.amount_cents-p.fee_cents AS provider_net_cents,
EXISTS(SELECT 1 FROM service_photos f WHERE f.order_id=o.id AND f.kind='before') AS has_before,
EXISTS(SELECT 1 FROM service_photos f WHERE f.order_id=o.id AND f.kind='after') AS has_after,
(SELECT uploaded_at FROM service_photos f WHERE f.order_id=o.id AND f.kind='before') AS before_at,
(SELECT uploaded_at FROM service_photos f WHERE f.order_id=o.id AND f.kind='after') AS after_at`;
const joined=`FROM orders o JOIN services s ON s.id=o.service_id LEFT JOIN reviews r ON r.order_id=o.id JOIN payments p ON p.order_id=o.id`;
const areas:Record<string,[number,number]>={'Tel Aviv demo':[32.0853,34.7818],'Herzliya demo':[32.1663,34.8433],'Raanana demo':[32.1848,34.8713]};
function enforce(d:Decision){if(d==='forbidden') throw new ForbiddenException('Not permitted for this order'); if(d==='conflict') throw new ConflictException('Action not valid in current state');}
async function lock(c:PoolClient,id:string):Promise<Order>{const {rows}=await c.query<Order>('SELECT * FROM orders WHERE id=$1 FOR UPDATE',[id]);if(!rows[0])throw new NotFoundException('Order not found');return rows[0];}
function activeConflict(e:unknown){return (e as {code?:string;constraint?:string})?.code==='23505'&&(e as {constraint?:string}).constraint==='one_active_job_per_provider';}
@Injectable()
export class Orders {
  private readonly matchingRate=new AttemptGuard(8,60000,4096);
  constructor(private readonly db:Db,private readonly live:Live){}
  async catalog(){return (await this.db.query('SELECT id,name,description,price_cents,duration_minutes FROM services WHERE active ORDER BY price_cents')).rows;}
  async list(u:User){
    const filter=u.role==='admin'?'$1::uuid IS NOT NULL':u.role==='customer'?'o.customer_id=$1':'(o.provider_id=$1 OR o.cancelled_provider_id=$1)';
    const rows=(await this.db.query(`SELECT ${fields} ${joined} WHERE ${filter} ORDER BY CASE WHEN o.status IN ('requested','accepted','en_route','in_service') THEN 0 ELSE 1 END, o.created_at DESC LIMIT 100`,[u.id,u.role])).rows;
    return rows.map(({demo_customer,demo_route_points,...o})=>{
      const demo_eligible=process.env.DEMO_MODE==='true'&&u.role==='provider'&&seedPartner(u.email)&&demo_customer===true;
      if(u.role==='admin'||!o.demo_started_at||o.status!=='en_route'||o.location_source!=='simulation'||!o.location_updated_at)return {...o,demo_eligible};
      const start=new Date(o.demo_started_at).getTime(),sample=new Date(o.location_updated_at).getTime();
      const frame=demoFrame([o.lng,o.lat],start,sample,demo_route_points);
      return {...o,demo_eligible,demo_path:frame.path,demo_route:frame.route,demo_distance_m:frame.distance_m,demo_eta_seconds:Math.max(0,Math.ceil((start+DRIVE_SECONDS*1000-Date.now())/1000))};
    });
  }
  async available(u:User){if(u.role!=='provider') throw new ForbiddenException();const allowed=(await this.db.query<{approved:boolean}>('SELECT approved FROM partner_profiles WHERE user_id=$1',[u.id])).rows[0];if(!allowed?.approved)return [];return (await this.db.query(`SELECT o.id,o.service_id,${cartFields},o.status,o.price_cents,o.area,o.public_street,o.vehicle_type,o.vehicle_make,o.offer_address,o.created_at,o.scheduled_at,CASE WHEN o.pin_confirmed AND o.offer_address IS NOT NULL AND o.offer_pin_shared THEN o.lat ELSE ${coarse('lat')} END AS preview_lat,CASE WHEN o.pin_confirmed AND o.offer_address IS NOT NULL AND o.offer_pin_shared THEN o.lng ELSE ${coarse('lng')} END AS preview_lng,(o.pin_confirmed AND o.offer_address IS NOT NULL AND o.offer_pin_shared) AS preview_pin_confirmed,(o.price_cents-p.fee_cents) AS provider_net_cents,($1::boolean AND o.scheduled_at IS NULL AND EXISTS(SELECT 1 FROM users dc WHERE dc.id=o.customer_id AND dc.email='customer@autogo.test')) AS demo_eligible FROM orders o JOIN payments p ON p.order_id=o.id JOIN services s ON s.id=o.service_id WHERE o.status='requested' ORDER BY o.created_at LIMIT 100`,[process.env.DEMO_MODE==='true'&&seedPartner(u.email)])).rows;}
  private parseCart(raw:unknown,code:unknown){try{return {ids:cartIds(raw),code:couponCode(code)};}catch(e){throw new BadRequestException((e as Error).message);}}
  private async price(c:PoolClient,ids:string[],code:string|null){
    const {rows}=await c.query<Line&{percent_off:number|null}>(`SELECT id AS service_id,name,price_cents,duration_minutes,(SELECT percent_off FROM coupons WHERE code=$2 AND active AND (expires_at IS NULL OR expires_at>now())) AS percent_off FROM services WHERE id=ANY($1::text[]) AND active ORDER BY id`,[ids,code]);
    if(rows.length!==ids.length)throw new NotFoundException('One or more services are unavailable');
    const percent=rows[0].percent_off;
    if(code&&percent===null)throw new BadRequestException('Coupon is invalid or expired');
    return calculate(rows.map(({percent_off,...line})=>line),percent??0,code);
  }
  async quote(u:User,raw:unknown){
    if(u.role!=='customer')throw new ForbiddenException();
    const b=body(raw,['service_ids','coupon_code']);const {ids,code}=this.parseCart(b.service_ids,b.coupon_code);
    return this.db.tx(c=>this.price(c,ids,code));
  }
  async create(u:User,raw:unknown){
    if(u.role!=='customer')throw new ForbiddenException();
    const b=body(raw,['service_id','service_ids','coupon_code','expected_total_cents','vehicle','service_notes','address','area','request_key','lat','lng','scheduled_at','auto_match','public_street','vehicle_type','vehicle_make','house_number','share_address','share_pin']);
    if(b.auto_match!==undefined&&typeof b.auto_match!=='boolean')throw new BadRequestException('Invalid auto match choice');
    const auto=b.auto_match===true;
    const modern=b.service_ids!==undefined;
    let scheduled:string|null;try{scheduled=parseSchedule(b.scheduled_at);}catch(e){throw new BadRequestException((e as Error).message);}
    if((scheduled||auto)&&!modern)throw new BadRequestException('Scheduled service requires cart checkout');
    if(modern&&b.service_id!==undefined||!modern&&['coupon_code','expected_total_cents','vehicle','service_notes','public_street','vehicle_type','vehicle_make','house_number','share_address','share_pin'].some(k=>k in b))throw new BadRequestException('Use the cart checkout contract');
    const {ids,code}=this.parseCart(modern?b.service_ids:[text(b.service_id,1,40)],b.coupon_code);
    const vehicle=b.vehicle===undefined||b.vehicle===''?null:text(b.vehicle,1,80),notes=b.service_notes===undefined||b.service_notes===''?null:text(typeof b.service_notes==='string'?b.service_notes.replace(/\r?\n/g,' '):b.service_notes,1,240);
    let details:ReturnType<typeof offerDetails>;try{details=offerDetails(b.public_street,b.vehicle_type);}catch(e){throw new BadRequestException((e as Error).message);}
    let preview:ReturnType<typeof offerPreview>;try{preview=offerPreview(details.publicStreet,b.house_number,b.share_address,b.vehicle_make);}catch(e){throw new BadRequestException((e as Error).message);}
    if(modern&&(!Number.isSafeInteger(b.expected_total_cents)||Number(b.expected_total_cents)<1))throw new BadRequestException('Confirm the quoted total');
    const service=ids[0],address=text(b.address,3,160),area=text(b.area,3,50),key=uuid(b.request_key);
    if(!Object.hasOwn(areas,area))throw new BadRequestException('Choose a demo area');
    const hasPin=b.lat!==undefined||b.lng!==undefined;
    if(b.share_pin!==undefined&&typeof b.share_pin!=='boolean')throw new BadRequestException('Invalid pin sharing choice');
    const sharePin=b.share_pin===true;
    if(sharePin&&(!hasPin||!preview.offerAddress||b.share_address!==true))throw new BadRequestException('Explicit address consent and a service pin are required to share the pin');
    if(hasPin&&!validCoordinates(b.lat,b.lng))throw new BadRequestException('Invalid service pin');
    const [lat,lng]=hasPin?[b.lat as number,b.lng as number]:areas[area];
    if(hasPin&&(Math.abs(lat-areas[area][0])>.12||Math.abs(lng-areas[area][1])>.12))throw new BadRequestException('Pin must be near the selected demo area');
    const fp=createHash('sha256').update(JSON.stringify(modern?{ids,code,expected:b.expected_total_cents,vehicle,notes,address,area,pin:hasPin?[lat,lng]:null,...(scheduled?{scheduled_at:scheduled}:{}),...(auto?{auto_match:true}:{}),...(details.publicStreet?{public_street:details.publicStreet}:{}),...(details.vehicleType?{vehicle_type:details.vehicleType}:{}),...(preview.offerAddress?{offer_address:preview.offerAddress}:{}),...(preview.vehicleMake?{vehicle_make:preview.vehicleMake}:{}),...(sharePin?{share_pin:true}:{})}:hasPin?[service,address,area,lat,lng]:[service,address,area])).digest('hex');
    const result=await this.db.tx(async c=>{
      // Serialize the same customer's retries before reading prices or coupon validity.
      await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[u.id+':'+key]);
      const prior=await c.query<Order>('SELECT id,request_fingerprint FROM orders WHERE customer_id=$1 AND request_key=$2',[u.id,key]);
      if(prior.rows[0]){if(prior.rows[0].request_fingerprint!==fp)throw new ConflictException('Request key already used for a different booking');return {id:prior.rows[0].id,replayed:true};}
      if(scheduled){const delta=Date.parse(scheduled)-Date.now();if(delta<3600000||delta>30*86400000)throw new BadRequestException('Choose a time 1 hour to 30 days ahead');}
      const q=await this.price(c,ids,code);
      if(modern&&q.total_cents!==b.expected_total_cents)throw new ConflictException('Price changed. Refresh the quote and confirm again.');
      const inserted=await c.query<{id:string}>(`INSERT INTO orders(customer_id,service_id,price_cents,address,area,lat,lng,request_key,request_fingerprint,pin_confirmed,subtotal_cents,discount_cents,coupon_code,vehicle,service_notes,scheduled_at,auto_match,public_street,vehicle_type,offer_address,vehicle_make,offer_pin_shared) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22) RETURNING id`,[u.id,service,q.total_cents,address,area,lat,lng,key,fp,hasPin,q.subtotal_cents,q.discount_cents,code,vehicle,notes,scheduled,auto,details.publicStreet,details.vehicleType,preview.offerAddress,preview.vehicleMake,sharePin]);
      const id=inserted.rows[0].id;
      for(const item of q.items)await c.query('INSERT INTO order_items(order_id,service_id,name,price_cents,duration_minutes) VALUES($1,$2,$3,$4,$5)',[id,item.service_id,item.name,item.price_cents,item.duration_minutes]);
      await c.query("INSERT INTO payments(order_id,amount_cents,fee_cents,status) VALUES($1,$2,$3,'authorized')",[id,q.total_cents,q.fee_cents]);
      await c.query("INSERT INTO order_events(order_id,actor_id,to_status) VALUES($1,$2,'requested')",[id,u.id]);return {id,replayed:false};
    });
    if(!result.replayed)this.live.invalidate({ids:[u.id],available:true});
    // An assignment failure must never turn a committed customer booking into a failed checkout.
    if(auto&&!result.replayed){try{await this.match(u,result.id);}catch{console.warn('Automatic match unavailable; manual marketplace remains open');}}
    return result;
  }
  async match(u:User,id:string){
    if(u.role!=='customer')throw new ForbiddenException();
    const order=(await this.db.query<{status:string;auto_match:boolean}>('SELECT status,auto_match FROM orders WHERE id=$1 AND customer_id=$2',[id,u.id])).rows[0];
    if(!order)throw new NotFoundException();if(order.status!=='requested'||!order.auto_match)return {matched:false};
    if(!this.matchingRate.allow(u.id))throw new HttpException('Matching busy. Retry in one minute.',429);
    const candidates=(await this.db.query<{id:string;email:string;name:string;upcoming:number;rating:number;completed:number}>(`SELECT u.id,u.email,u.name,
      count(j.id) FILTER(WHERE j.status='accepted')::integer AS upcoming,
      COALESCE(avg(r.stars),0)::float8 AS rating,count(j.id) FILTER(WHERE j.status='completed')::integer AS completed
      FROM orders o JOIN partner_profiles pp ON pp.area=o.area AND pp.approved AND pp.available AND pp.auto_accept AND pp.updated_at>now()-interval '15 minutes'
      JOIN users u ON u.id=pp.user_id AND u.role='provider' AND u.verified_at IS NOT NULL
      LEFT JOIN orders j ON j.provider_id=u.id LEFT JOIN reviews r ON r.order_id=j.id
      WHERE o.id=$1 AND o.status='requested' AND o.auto_match AND NOT EXISTS(SELECT 1 FROM order_items i WHERE i.order_id=o.id AND NOT(i.service_id=ANY(pp.services))) AND o.service_id=ANY(pp.services)
      GROUP BY u.id,u.email,u.name ORDER BY upcoming ASC,rating DESC,completed DESC,u.id LIMIT 4`,[id])).rows;
    for(const candidate of rankCandidates(candidates)){
      const p=candidates.find(c=>c.id===candidate.id)!;
      try{await this.transition({id:p.id,email:p.email,name:p.name,role:'provider'},id,{status:'accepted'},true);return {matched:true};}
      catch(e){if(!(e instanceof ConflictException||e instanceof ForbiddenException||e instanceof NotFoundException))throw e;}
    }
    return {matched:false};
  }
  async transition(u:User,id:string,raw:unknown,automatic=false){
    const b=body(raw,['status','demo']);const target=b.status;
    if(b.demo!==undefined&&(typeof b.demo!=='boolean'||(b.demo&&target!=='accepted'&&target!=='en_route')))throw new BadRequestException('Invalid demo choice');
    const demo=b.demo===true;
    if(typeof target!=='string'||!['accepted','en_route','in_service','completed','cancelled'].includes(target))throw new BadRequestException('Unknown transition');
    try{const result=await this.db.tx(async c=>{
      // Approval is checked before looking up an offer, and rechecked under lock below.
      if(u.role==='provider'&&target==='accepted'){
        const approval=(await c.query<{approved:boolean}>('SELECT approved FROM partner_profiles WHERE user_id=$1',[u.id])).rows[0];
        if(!approval?.approved)throw new ForbiddenException('Partner approval required');
      }
      const o=await lock(c,id);
      // A foreign booking and a nonexistent booking must be indistinguishable.
      if(u.role==='customer'&&o.customer_id!==u.id)throw new NotFoundException();
      if(u.role==='provider'&&o.provider_id!==u.id&&!(o.status==='requested'&&target==='accepted'))throw new NotFoundException();
      const futureCancellation=target==='cancelled'&&u.role==='customer'&&o.customer_id===u.id&&o.status==='accepted'&&o.scheduled_at!==null&&o.scheduled_at.getTime()>Date.now()+30*60000;
      if(!futureCancellation)enforce(canTransition(o,u,target as Status));
      if(o.demo_started_at&&o.status==='en_route'&&target==='in_service')throw new ConflictException('Demo drive is still running. Arrival is automatic.');
      if(demo){const customer=(await c.query<{email:string}>('SELECT email FROM users WHERE id=$1',[o.customer_id])).rows[0];if(automatic||u.role!=='provider'||!customer||!demoAllowed(process.env.DEMO_MODE==='true',u.email,customer.email,o.scheduled_at))throw new ForbiddenException('Demo drive is for local demo accounts and immediate bookings only');}
      if(u.role==='provider'&&(target==='accepted'||target==='en_route')){
        // All assignments and starts for a provider serialize; the partial unique index is a second guard.
        await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,17))',[u.id]);
        if(target==='accepted'){
          const p=(await c.query<{approved:boolean;available:boolean;auto_accept:boolean;fresh:boolean;area:string;services:string[]}>("SELECT approved,available,auto_accept,updated_at>now()-interval '15 minutes' AS fresh,area,services FROM partner_profiles WHERE user_id=$1 FOR UPDATE",[u.id])).rows[0];
          if(!p?.approved)throw new ForbiddenException('Partner approval required');
          if(automatic){const eligibility=(await c.query<{ok:boolean}>(`SELECT o.auto_match AND o.area=$2 AND o.service_id=ANY($3::text[]) AND NOT EXISTS(SELECT 1 FROM order_items i WHERE i.order_id=o.id AND NOT(i.service_id=ANY($3::text[]))) AS ok FROM orders o WHERE o.id=$1`,[id,p.area,p.services])).rows[0];if(!p.available||!p.auto_accept||!p.fresh||!eligibility?.ok)throw new ConflictException('Partner no longer eligible');}
        }
        const {rows}=await c.query<{id:string;status:Status;scheduled_at:Date|null;duration_minutes:number}>(`SELECT o.id,o.status,o.scheduled_at,COALESCE((SELECT sum(i.duration_minutes)::integer FROM order_items i WHERE i.order_id=o.id),s.duration_minutes) AS duration_minutes FROM orders o JOIN services s ON s.id=o.service_id WHERE o.id=$1 OR (o.provider_id=$2 AND o.status IN ('accepted','en_route','in_service'))`,[id,u.id]);
        const candidate=rows.find(r=>r.id===id)!;const now=Date.now();
        const start=candidate.scheduled_at?.getTime()??now;
        if(target==='en_route'&&start>now+30*60000)throw new ConflictException('Journey can start 30 minutes before the appointment');
        if(target==='accepted'&&candidate.scheduled_at&&start<now)throw new ConflictException('Appointment time has passed; ask the customer to rebook');
        const next:BookingWindow={start:target==='en_route'?now:Math.max(now,start),minutes:candidate.duration_minutes};
        for(const r of rows.filter(r=>r.id!==id)){
          const live=r.status!=='accepted'||!r.scheduled_at;
          if(live&&(target==='en_route'||!candidate.scheduled_at))throw new ConflictException('Finish your active job first');
          const other:BookingWindow={start:live?now:Math.max(now,r.scheduled_at!.getTime()),minutes:r.duration_minutes};
          if(windowsOverlap(next,other))throw new ConflictException('This booking overlaps your current job or another appointment (30 minute buffer)');
        }
      }
      const provider=target==='accepted'?u.id:target==='cancelled'?null:o.provider_id;
      if(target==='completed'||target==='cancelled'){
        const pay=await c.query<{status:PaymentStatus}>('SELECT status FROM payments WHERE order_id=$1 FOR UPDATE',[id]);
        const current=pay.rows[0]?.status;if(!current)throw new ConflictException('Payment record missing');
        if(target==='completed'){
          const photos=await c.query<{kind:string}>('SELECT kind FROM service_photos WHERE order_id=$1',[id]);
          const state={...o,has_before:photos.rows.some(p=>p.kind==='before'),has_after:photos.rows.some(p=>p.kind==='after')};
          if(workDecision(state,'complete')!=='ok')throw new ConflictException('Start work, finish work and save both photos before closing the job');
        }
        const updated=paymentAfter(current,target);
        if(updated!==current)await c.query('UPDATE payments SET status=$2,settled_at=now() WHERE order_id=$1',[id,updated]);
      }
      await c.query(`UPDATE orders SET status=$2,provider_id=$3,cancelled_provider_id=CASE WHEN $2='cancelled' THEN provider_id ELSE cancelled_provider_id END,updated_at=now(),provider_lat=CASE WHEN $2='completed' THEN NULL ELSE provider_lat END,provider_lng=CASE WHEN $2='completed' THEN NULL ELSE provider_lng END,location_updated_at=CASE WHEN $2='completed' THEN NULL ELSE location_updated_at END,location_source=CASE WHEN $2='completed' THEN NULL ELSE location_source END,location_accuracy_m=CASE WHEN $2='completed' THEN NULL ELSE location_accuracy_m END WHERE id=$1`,[id,target,provider]);
      await c.query('INSERT INTO order_events(order_id,actor_id,from_status,to_status,demo_generated) VALUES($1,$2,$3,$4,$5)',[id,u.id,o.status,target,demo&&target==='en_route']);
      if(demo){const destination=demoDestination(o.lng,o.lat,o.pin_confirmed);const trip=await demoRoad(destination,process.env.AUTOGO_PRIVATE_ROUTING==='true');const f=demoFrame(destination,0,0,trip.path);await c.query("UPDATE orders SET status='en_route',demo_started_at=clock_timestamp(),provider_lng=$2,provider_lat=$3,location_source='simulation',location_accuracy_m=NULL,location_updated_at=clock_timestamp(),updated_at=clock_timestamp(),demo_route_points=$4::jsonb,demo_road=$5 WHERE id=$1",[id,...f.position,JSON.stringify(trip.path),trip.road]);
        if(target==='accepted')await c.query("INSERT INTO order_events(order_id,actor_id,from_status,to_status,demo_generated) VALUES($1,$2,'accepted','en_route',true)",[id,u.id]);}
      return {id,status:demo?'en_route':target,audience:{ids:[o.customer_id,...((provider??o.provider_id)?[(provider??o.provider_id)!]:[])],available:o.status==='requested'} satisfies Audience};
    });const {audience,...payload}=result;this.live.invalidate(audience);return payload;}catch(e){if(activeConflict(e))throw new ConflictException('Finish your active job first');throw e;}
  }
  async work(u:User,id:string,step:string,raw:unknown){
    body(raw,[]);if(step!=='start'&&step!=='finish')throw new BadRequestException('Unknown work action');
    const customer=await this.db.tx(async c=>{
      const o=await lock(c,id);if(u.role!=='provider'||o.provider_id!==u.id)throw new NotFoundException();
      const photos=await c.query<{kind:string}>('SELECT kind FROM service_photos WHERE order_id=$1',[id]);
      const decision=workDecision({...o,has_before:photos.rows.some(p=>p.kind==='before'),has_after:photos.rows.some(p=>p.kind==='after')},step);
      if(decision==='conflict')throw new ConflictException(step==='start'?'Arrive and save the before photo first':'Start work before finishing it');
      if(decision==='ok')await c.query(step==='start'?'UPDATE orders SET work_started_at=clock_timestamp(),updated_at=clock_timestamp() WHERE id=$1':'UPDATE orders SET work_finished_at=clock_timestamp(),updated_at=clock_timestamp() WHERE id=$1',[id]);
      return o.customer_id;
    });this.live.invalidate({ids:[customer,u.id]});return {ok:true};
  }
  async location(u:User,id:string,raw:unknown){
    const b=body(raw,['lat','lng','clear','source','accuracy_m']);const clear=b.clear===true&&Object.keys(b).length===1;if(!clear&&('clear' in b||!validCoordinates(b.lat,b.lng)))throw new BadRequestException('Invalid coordinates');
    const source=b.source??'unspecified';const accuracy=b.accuracy_m??null;if(!clear&&(!['device','simulation','unspecified'].includes(source as string)||(accuracy!==null&&(source!=='device'||!Number.isInteger(accuracy)||Number(accuracy)<0||Number(accuracy)>100000))))throw new BadRequestException('Invalid location metadata');
    const customerId=await this.db.tx(async c=>{const o=await lock(c,id);if(o.provider_id!==u.id)throw new NotFoundException();enforce(canTrack(o,u));if(o.demo_started_at)throw new ConflictException('This order uses the server-controlled demo journey');if(clear)await c.query('UPDATE orders SET provider_lat=NULL,provider_lng=NULL,location_updated_at=NULL,location_source=NULL,location_accuracy_m=NULL WHERE id=$1',[id]);else await c.query('UPDATE orders SET provider_lat=$2,provider_lng=$3,location_updated_at=now(),location_source=$4,location_accuracy_m=$5 WHERE id=$1',[id,b.lat,b.lng,source,accuracy]);return o.customer_id;});
    this.live.invalidate({ids:[customerId,u.id]});return {ok:true};
  }
  async events(u:User,id:string){
    const {rows}=await this.db.query<Order>('SELECT id,customer_id,provider_id,cancelled_provider_id,status FROM orders WHERE id=$1',[id]);const o=rows[0];if(!o||!(u.role==='admin'||(u.role==='customer'&&o.customer_id===u.id)||(u.role==='provider'&&(o.provider_id===u.id||o.cancelled_provider_id===u.id))))throw new NotFoundException();
    return (await this.db.query('SELECT from_status,to_status,created_at,demo_generated FROM order_events WHERE order_id=$1 ORDER BY id',[id])).rows;
  }
  async review(u:User,id:string,raw:unknown){
    const b=body(raw,['stars']);if(typeof b.stars!=='number'||!Number.isInteger(b.stars)||b.stars<1||b.stars>5)throw new BadRequestException('Stars must be an integer from 1 to 5');
    const result=await this.db.tx(async c=>{const o=await lock(c,id);if(o.customer_id!==u.id)throw new NotFoundException();enforce(canReview(o,u));const r=await c.query('INSERT INTO reviews(order_id,customer_id,stars) VALUES($1,$2,$3) ON CONFLICT(order_id) DO NOTHING RETURNING stars',[id,u.id,b.stars]);if(!r.rows[0])throw new ConflictException('Already reviewed');return {review:r.rows[0],provider:o.provider_id};});
    this.live.invalidate({ids:[u.id,...(result.provider?[result.provider]:[])]});return result.review;
  }
  async providerSummary(u:User){if(u.role!=='provider')throw new ForbiddenException();return (await this.db.query(`SELECT count(*) FILTER(WHERE o.status='completed')::integer AS completed,
    count(*) FILTER(WHERE o.status='accepted' AND o.scheduled_at>now()+interval '30 minutes')::integer AS upcoming,
    count(*) FILTER(WHERE o.status IN ('en_route','in_service') OR (o.status='accepted' AND (o.scheduled_at IS NULL OR o.scheduled_at<=now()+interval '30 minutes')))::integer AS active,
    COALESCE(sum(p.amount_cents-p.fee_cents) FILTER(WHERE p.status='captured'),0)::text AS lifetime_cents,
    COALESCE(sum(p.amount_cents-p.fee_cents) FILTER(WHERE p.status='captured' AND p.settled_at>=date_trunc('day',now() AT TIME ZONE 'Asia/Jerusalem') AT TIME ZONE 'Asia/Jerusalem'),0)::text AS today_cents,
    COALESCE(sum(p.amount_cents-p.fee_cents) FILTER(WHERE p.status='captured' AND p.settled_at>=date_trunc('week',now() AT TIME ZONE 'Asia/Jerusalem') AT TIME ZONE 'Asia/Jerusalem'),0)::text AS week_cents,
    COALESCE(sum(p.amount_cents-p.fee_cents) FILTER(WHERE p.status='captured' AND p.settled_at>=date_trunc('month',now() AT TIME ZONE 'Asia/Jerusalem') AT TIME ZONE 'Asia/Jerusalem'),0)::text AS month_cents,
    COALESCE(sum(p.fee_cents) FILTER(WHERE p.status='captured'),0)::text AS fees_cents,
    COALESCE(sum(p.amount_cents) FILTER(WHERE p.status='captured'),0)::text AS gross_cents,
    COALESCE(sum(p.amount_cents-p.fee_cents) FILTER(WHERE p.status='authorized' AND o.status IN ('accepted','en_route','in_service')),0)::text AS pending_cents,
    round(avg(r.stars),1)::float8 AS rating,count(r.stars)::integer AS reviews
    FROM orders o JOIN payments p ON p.order_id=o.id LEFT JOIN reviews r ON r.order_id=o.id WHERE o.provider_id=$1`,[u.id])).rows[0];}
  async adminProviders(u:User){if(u.role!=='admin')throw new ForbiddenException();return (await this.db.query(`SELECT u.id,u.name,
    count(o.id) FILTER(WHERE o.status IN ('en_route','in_service') OR (o.status='accepted' AND (o.scheduled_at IS NULL OR o.scheduled_at<=now()+interval '30 minutes')))::integer AS active,
    count(o.id) FILTER(WHERE o.status='accepted' AND o.scheduled_at>now()+interval '30 minutes')::integer AS upcoming,
    count(o.id) FILTER(WHERE o.status='completed')::integer AS completed,
    count(o.id) FILTER(WHERE o.status='en_route' AND (o.location_updated_at IS NULL OR o.location_updated_at<now()-interval '2 minutes'))::integer AS stale_tracking,
    COALESCE(sum(p.amount_cents-p.fee_cents) FILTER(WHERE p.status='captured'),0)::text AS net_cents,
    round(avg(r.stars),1)::float8 AS rating,count(r.stars)::integer AS reviews
    FROM users u LEFT JOIN orders o ON o.provider_id=u.id LEFT JOIN payments p ON p.order_id=o.id LEFT JOIN reviews r ON r.order_id=o.id WHERE u.role='provider' GROUP BY u.id,u.name ORDER BY u.name LIMIT 100`)).rows;}
  async stats(u:User){if(u.role!=='admin')throw new ForbiddenException();return (await this.db.query(`SELECT count(*)::integer AS total,count(*) FILTER(WHERE status IN ('en_route','in_service') OR (status='accepted' AND (scheduled_at IS NULL OR scheduled_at<=now()+interval '30 minutes')))::integer AS active,count(*) FILTER(WHERE status IN ('requested','accepted') AND scheduled_at>now()+interval '30 minutes')::integer AS upcoming,count(*) FILTER(WHERE status='requested' AND (scheduled_at IS NULL OR scheduled_at<=now()+interval '30 minutes') AND GREATEST(created_at,COALESCE(scheduled_at-interval '30 minutes',created_at))<now()-interval '10 minutes')::integer AS waiting,count(*) FILTER(WHERE status='en_route' AND (location_updated_at IS NULL OR location_updated_at<now()-interval '2 minutes'))::integer AS stale_tracking,count(*) FILTER(WHERE status='cancelled')::integer AS cancelled,count(*) FILTER(WHERE status='requested')::integer AS unassigned,count(*) FILTER(WHERE status='completed')::integer AS completed,COALESCE(sum(price_cents) FILTER(WHERE o.status='completed'),0)::text AS completed_value_cents,COALESCE(sum(discount_cents) FILTER(WHERE o.status='completed'),0)::text AS discount_cents,(SELECT COALESCE(sum(amount_cents),0)::text FROM payments WHERE status='captured') AS captured_cents,(SELECT COALESCE(sum(fee_cents),0)::text FROM payments WHERE status='captured') AS fee_cents FROM orders o`)).rows[0];}
}
@Controller()
export class OrderController {
  constructor(private readonly auth:Auth,private readonly orders:Orders,private readonly db:Db){}
  @Get('health') async health(){await this.db.query('SELECT o.scheduled_at,o.cancelled_provider_id,o.auto_match,o.demo_started_at,o.public_street,o.vehicle_type,o.offer_address,o.vehicle_make,o.work_started_at,o.work_finished_at,o.demo_route_points,o.offer_pin_shared FROM orders o LEFT JOIN payments p ON p.order_id=o.id LEFT JOIN order_items i ON i.order_id=o.id LIMIT 1');await this.db.query('SELECT event_id FROM service_outbox LIMIT 1');await this.db.query('SELECT enabled FROM kafka_config');return {status:'ok'};}
  @Get('services') services(){return this.orders.catalog();}
  @Get('orders') async list(@Req() r:Request){return this.orders.list(await this.auth.user(r));}
  @Get('orders/available') async available(@Req() r:Request){return this.orders.available(await this.auth.user(r,['provider']));}
  @Post('orders/quote') async quote(@Req() r:Request,@Body() data:unknown){return this.orders.quote(await this.auth.user(r,['customer']),data);}
  @Post('orders') async create(@Req() r:Request,@Body() data:unknown){return this.orders.create(await this.auth.user(r,['customer']),data);}
  @Post('orders/:id/match') async match(@Req() r:Request,@Param('id') id:string){return this.orders.match(await this.auth.user(r,['customer']),uuid(id));}
  @Post('orders/:id/status') async status(@Req() r:Request,@Param('id') id:string,@Body() data:unknown){return this.orders.transition(await this.auth.user(r,['customer','provider']),uuid(id),data);}
  @Post('orders/:id/work/:step') async work(@Req() r:Request,@Param('id') id:string,@Param('step') step:string,@Body() data:unknown){return this.orders.work(await this.auth.user(r,['provider']),uuid(id),step,data);}
  @Post('orders/:id/location') async location(@Req() r:Request,@Param('id') id:string,@Body() data:unknown){return this.orders.location(await this.auth.user(r,['provider']),uuid(id),data);}
  @Get('orders/:id/events') async events(@Req() r:Request,@Param('id') id:string){return this.orders.events(await this.auth.user(r),uuid(id));}
  @Post('orders/:id/review') async review(@Req() r:Request,@Param('id') id:string,@Body() data:unknown){return this.orders.review(await this.auth.user(r,['customer']),uuid(id),data);}
  @Get('provider/summary') async providerSummary(@Req() r:Request){return this.orders.providerSummary(await this.auth.user(r,['provider']));}
  @Get('admin/providers') async adminProviders(@Req() r:Request){return this.orders.adminProviders(await this.auth.user(r,['admin']));}
  @Get('admin/stats') async stats(@Req() r:Request){return this.orders.stats(await this.auth.user(r,['admin']));}
}
