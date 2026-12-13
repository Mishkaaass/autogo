import {useEffect,useRef,useState} from 'react';
import {api} from './api';
import type {Order} from './api';
import {AREAS,StreetMap} from './map';
import {Icon} from './ui';
import {km,parseRoadRoute,advanceAlongRoute} from './route';
import type {Pin,RoadRoute} from './route';
import {clock,workClock} from './flow-policy';
import {durationLabel} from './visit-policy';
export function TrackingMap({order:o,role}:{order:Order;role:'customer'|'provider'|'admin'}){
 const [now,setNow]=useState(Date.now()),[road,setRoad]=useState<RoadRoute>(),[routeState,setRouteState]=useState('');
 const demo=!!o.demo_started_at,arrived=o.status==='in_service',to:Pin|undefined=o.lat!=null&&o.lng!=null?[o.lng,o.lat]:undefined;
 const age=o.location_updated_at?Math.max(0,Math.floor((now-Date.parse(o.location_updated_at))/1000)):Infinity;
 const fresh=age<20,usable=age<120;
 const noDemoRoad=demo&&!o.demo_road&&!arrived;
 const etaBase=useRef({sample:'',seconds:0,received:0});const sample=o.location_updated_at??'';if(etaBase.current.sample!==sample){etaBase.current={sample,seconds:o.demo_eta_seconds??0,received:Date.now()};}
 const rendered=demo&&o.demo_road&&fresh&&o.demo_route?advanceAlongRoute(o.demo_route,Math.min(2500,Math.max(0,now-etaBase.current.received))/Math.max(1000,etaBase.current.seconds*1000)):undefined;
 const from:Pin|undefined=noDemoRoad?undefined:rendered?.position??(usable&&o.provider_lat!=null&&o.provider_lng!=null?[o.provider_lng,o.provider_lat]:undefined);
 const routeEligible=!demo&&o.location_source==='device'&&o.status==='en_route'&&!!o.pin_confirmed&&!!from&&!!to;
 const latest=useRef(from);latest.current=from;
 useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),demo&&o.demo_road&&!arrived?200:1000);return()=>clearInterval(t);},[demo,o.demo_road,arrived]);
 useEffect(()=>{setRoad(undefined);setRouteState('');if(!routeEligible)return;let stopped=false;let ctrl:AbortController|undefined;
  async function update(){if(stopped||!latest.current||document.visibilityState!=='visible'||ctrl)return;const point=latest.current;ctrl=new AbortController();try{const r=await api(`/orders/${o.id}/route`,'GET',undefined,AbortSignal.any([ctrl.signal,AbortSignal.timeout(8000)]));if(!stopped){setRoad(parseRoadRoute(r,point));setRouteState('');}}catch{if(!stopped){setRoad(undefined);setRouteState('Road ETA is unavailable.');}}finally{ctrl=undefined;}}
  void update();const timer=setInterval(()=>void update(),30000);return()=>{stopped=true;ctrl?.abort();clearInterval(timer);};
 },[o.id,routeEligible]);
 if(!to)return <section className="guided-tracking"><h2>Tracking not available yet</h2><p>Your booking is still active. Waiting for the service location.</p></section>;
 const activeRoad=routeEligible&&road&&from&&now-road.at<90000&&km(road.from,from)<.5?road:undefined;
 const countdown=demo&&fresh&&typeof o.demo_eta_seconds==='number'?Math.max(0,etaBase.current.seconds-Math.max(0,Math.floor((now-etaBase.current.received)/1000))):null;
 const work=workClock(o.work_started_at,now,demo,o.duration_minutes);

 const heading=arrived?(o.work_finished_at?'Work finished · final photo pending':o.work_started_at?'Working on your car':'Your partner has arrived'):o.status==='accepted'?(role==='provider'?'Ready to start your journey':'Your partner is getting ready'):demo?(role==='provider'?'You are on the way (demo)':'Your partner is on the way (demo)'):from?(role==='provider'?'You are on the way':'Your partner is on the way'):(role==='provider'?'Share your location':'Waiting for location');
 const value=o.status==='accepted'?'Getting ready':demo?(countdown===null?'Connecting…':countdown===0?'Arriving…':clock(countdown)):activeRoad?`~${Math.max(1,Math.ceil(activeRoad.duration/60))} min`:'Waiting for ETA';
 const distance=noDemoRoad?null:demo&&fresh&&o.demo_distance_m!=null?o.demo_distance_m/1000:activeRoad?activeRoad.distance/1000:from&&!demo?km(to,from):null;
 const remaining=demo&&o.demo_road&&fresh?(rendered?.remaining??o.demo_route):undefined;
 const publicDemo=demo&&!o.pin_confirmed&&o.location_source==='simulation';
 const stage=o.status==='accepted'?0:arrived?2:1;
 return <section className={`guided-tracking ${arrived?'work-view':'trip-view'}`} aria-label="Live booking tracking">
 <div className="journey-top"><div><span className="journey-kicker">{demo?'SIMULATED VISIT · LOCAL DEMO':'YOUR LIVE VISIT'}</span><h2>{heading}</h2><p>{role==='provider'?'Your customer':o.provider_name??'Your service partner'}</p>{o.address&&<p className="journey-address"><Icon name="pin" size={17}/> {o.address} · {o.area.replace(' demo','')}</p>}</div><span className={`journey-signal ${fresh||arrived?'on':''}`}>{arrived?'At the car':fresh?(demo?'Demo live':'Live'):from?'Last known':'Waiting'}</span></div>
 <ol className="trip-steps" aria-label="Visit progress">{['Accepted','On the way','At the car','Done'].map((text,i)=><li key={text} className={i<=stage?'reached':''} aria-current={i===stage?'step':undefined}><i>{i<stage?<Icon name="check" size={13}/>:i+1}</i><span>{text}</span></li>)}</ol>
 {arrived?<div className="work-hero"><span className="work-icon"><Icon name="car" size={35}/></span><span className="offer-eyebrow">{o.work_finished_at?'FINAL CHECK':o.work_started_at?'WORK IN PROGRESS':'AT THE CAR'}</span><strong className="work-time">{o.work_finished_at?'Finishing up':o.work_started_at?(demo?'In progress':work.label):'Preparing your car'}</strong><p>{o.work_finished_at?'Your partner is documenting the completed work.':o.work_started_at?'Your partner has started the service. We’ll let you know when it is complete.':'Your partner is taking the before photo, then work will begin.'}</p></div>:<>
 <div className="trip-eta"><div><small>{o.status==='accepted'?'Next step':demo?'Arriving in':'Estimated arrival'}</small><strong>{value}</strong></div>{distance!==null&&<div><small>{demo?'Demo distance left':activeRoad?'Road distance':'Direct distance'}</small><b>{distance.toFixed(2)} km</b></div>}</div>
 <StreetMap destination={to} provider={from} approximate={!o.pin_confirmed} road={activeRoad} simulation={remaining} simulationRoad={!!o.demo_road} publicOnly={publicDemo} cityPreview={AREAS[o.area]}/>
 {demo&&<p className="journey-note">{o.demo_road?'Simulated drive along the private road graph to the closest mapped road. The customer pin stays at the exact service location. Demo time is compressed; no real GPS.':noDemoRoad?'Road route unavailable. Arrival countdown continues without a fabricated route.':'Road route unavailable. No vehicle movement is shown.'}</p>}
 {routeState&&!demo&&<p className="journey-note">{routeState} Showing direct distance if available.</p>}</>}
 <div className="journey-foot"><Icon name="shield" size={16}/><span>{demo?'Simulation only · no real GPS or payment.':arrived?'Arrival reported by your partner.':from?`Last location update ${age}s ago. ${o.location_source==='device'?'Device GPS, not independently verified.':'Reported location.'}`:'Waiting for your partner to share their location.'}</span></div>
 </section>;
}
