import { telemetry } from './telemetry';
import { Injectable, ServiceUnavailableException, NotFoundException, ConflictException, HttpException } from '@nestjs/common';
import { Db } from './db';
import type { User } from './auth';
import { AttemptGuard } from './platform-policy';
@Injectable()
export class PrivateRoute {
 private readonly rate=new AttemptGuard(8,60000,4096);
 constructor(private readonly db:Db){}
 async route(u:User,id:string){
  if(!['customer','provider'].includes(u.role))throw new NotFoundException();
  const o=(await this.db.query<{lng:number;lat:number;provider_lng:number|null;provider_lat:number|null}>(`SELECT lng,lat,provider_lng,provider_lat FROM orders WHERE id=$1 AND (CASE WHEN $3='customer' THEN customer_id=$2 ELSE provider_id=$2 END) AND status='en_route' AND demo_started_at IS NULL AND location_source='device' AND pin_confirmed AND location_updated_at>now()-interval '2 minutes'`,[id,u.id,u.role])).rows[0];
  if(!o||o.provider_lng===null||o.provider_lat===null)throw new NotFoundException('Route not available for this booking');
  if(process.env.AUTOGO_PRIVATE_ROUTING!=='true')throw new ServiceUnavailableException('Private routing service not configured');
  if(!this.rate.allow(u.id))throw new HttpException('Route refresh limit',429);
  const from=[o.provider_lng,o.provider_lat],to=[o.lng,o.lat];if(![...from,...to].every(Number.isFinite))throw new ConflictException('Invalid route coordinates');
  // Fixed internal DNS target, operator must attach self-hosted OSRM to the application network.
  const url=`http://osrm:5000/route/v1/driving/${from.map(n=>n.toFixed(5)).join(',')};${to.map(n=>n.toFixed(5)).join(',')}?overview=full&geometries=geojson&steps=false&alternatives=false`;
  try{return await telemetry.span('routing.request',async()=>{const res=await fetch(url,{signal:AbortSignal.timeout(5000),redirect:'error'});if(!res.ok||!res.body)throw Error('routing error');const reader=res.body.getReader();let bytes=0;const chunks:Uint8Array[]=[];while(true){const r=await reader.read();if(r.done)break;bytes+=r.value.length;if(bytes>800000){await reader.cancel();throw Error('route too large');}chunks.push(r.value);}const value=JSON.parse(Buffer.concat(chunks).toString('utf8'));const r=value?.routes?.[0],coordinates=r?.geometry?.coordinates;if(value.code!=='Ok'||!Number.isFinite(r?.duration)||r.duration<0||!Number.isFinite(r?.distance)||r.distance<0||r?.geometry?.type!=='LineString'||!Array.isArray(coordinates)||coordinates.length<2||coordinates.length>20000||!coordinates.every((p:unknown)=>Array.isArray(p)&&p.length===2&&typeof p[0]==='number'&&typeof p[1]==='number'&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&Math.abs(p[0])<=180&&Math.abs(p[1])<=90))throw Error('invalid route');return {code:'Ok',routes:[{distance:r.distance,duration:r.duration,geometry:{type:'LineString',coordinates}}]};});}catch{throw new ServiceUnavailableException('Private road route unavailable');}
 }
}
