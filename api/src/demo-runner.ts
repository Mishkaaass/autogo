import {Injectable,OnModuleInit,OnModuleDestroy} from '@nestjs/common';
import {Db} from './db';
import {Live} from './live';
import {demoAllowed,demoDestination,demoFrame} from './demo-journey';
type Trip={id:string;customer_id:string;provider_id:string;customer_email:string;partner_email:string;scheduled_at:Date|null;demo_started_at:Date;lat:number;lng:number;pin_confirmed:boolean;sample_at:Date;demo_route_points:unknown};
@Injectable()
export class DemoRunner implements OnModuleInit,OnModuleDestroy{
 private timer?:ReturnType<typeof setInterval>;private busy=false;private stopping=false;private lastError=0;
 constructor(private readonly db:Db,private readonly live:Live){}
 onModuleInit(){if(process.env.DEMO_MODE==='true'){this.timer=setInterval(()=>void this.tick(),2000);this.timer.unref();}}
 onModuleDestroy(){this.stopping=true;clearInterval(this.timer);}
 // One database transaction locks each eligible active trip. Multi-process ticks cannot duplicate arrival events.
 async tick(){if(this.busy||this.stopping||process.env.DEMO_MODE!=='true')return;this.busy=true;
  try{
   const changes=await this.db.tx(async c=>{
    const {rows}=await c.query<Trip>(`SELECT o.id,o.customer_id,o.provider_id,o.scheduled_at,o.demo_started_at,o.lat,o.lng,o.pin_confirmed,o.demo_route_points,cust.email AS customer_email,p.email AS partner_email,now() AS sample_at
      FROM orders o JOIN users cust ON cust.id=o.customer_id JOIN users p ON p.id=o.provider_id
      WHERE o.status='en_route' AND o.demo_started_at IS NOT NULL AND o.scheduled_at IS NULL
      AND cust.email='customer@autogo.test' AND p.email IN ('provider@autogo.test','provider2@autogo.test')
      ORDER BY o.id LIMIT 8 FOR UPDATE OF o SKIP LOCKED`);
    const changed:{ids:string[]}[]=[];
    for(const o of rows){if(!demoAllowed(true,o.partner_email,o.customer_email,o.scheduled_at))continue;
     const f=demoFrame(demoDestination(o.lng,o.lat,o.pin_confirmed),o.demo_started_at.getTime(),o.sample_at.getTime(),o.demo_route_points);
     await c.query(`UPDATE orders SET provider_lng=$2,provider_lat=$3,location_source='simulation',location_accuracy_m=NULL,location_updated_at=$4,
       status=CASE WHEN $5::boolean THEN 'in_service' ELSE status END,updated_at=CASE WHEN $5::boolean THEN $4 ELSE updated_at END WHERE id=$1`,[o.id,...f.position,o.sample_at,f.arrived]);
     if(f.arrived)await c.query("INSERT INTO order_events(order_id,actor_id,from_status,to_status,demo_generated) VALUES($1,$2,'en_route','in_service',true)",[o.id,o.provider_id]);
     changed.push({ids:[o.customer_id,o.provider_id]});
    }return changed;
   });for(const audience of changes)this.live.invalidate(audience);
  }catch{if(Date.now()-this.lastError>30000){console.warn('Demo journey update failed; will retry');this.lastError=Date.now();}}finally{this.busy=false;}
 }
}
