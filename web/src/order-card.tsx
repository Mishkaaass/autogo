import {useEffect,useRef,useState} from 'react';
import {api} from './api';
import type {User,Order,Event,Status} from './api';
import {money,labels,Icon,errorText,StatusTag,Progress} from './ui';
import {OfferSummary,AssignedDetails} from './offer-summary';
import {TrackingMap} from './journey-map';
import {OrderChat} from './platform';
import {CommercePanel} from './commerce';
import {appointment,jobGroup,elapsed} from './booking';
import {MatchingSearch,PartnerMatched,JobWork} from './visit-experience';
import {durationLabel} from './visit-policy';
import {ContactActions,BookingSupport,PartnerNavigation} from './service-tools';
import {AREAS,StreetMap} from './map';
const headings:Record<Status,string>={requested:'Looking for a service partner',accepted:'Partner assigned',en_route:'On the way',in_service:'Service in progress',completed:'Service complete',cancelled:'Booking cancelled'};
export function OrderCard({order:o,role,mutate,refresh,acceptDisabled=false}:{order:Order;role:User['role'];mutate:(path:string,data:unknown)=>Promise<boolean>;refresh:()=>void;acceptDisabled?:boolean}){
 const [events,setEvents]=useState<Event[]|null>(null),[historyError,setHistoryError]=useState(''),[busy,setBusy]=useState(false),[now,setNow]=useState(Date.now()),[actionError,setActionError]=useState('');
 const actionLock=useRef(false);
 useEffect(()=>{setEvents(null);setHistoryError('');},[o.status]);
 useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(t);},[]);
 async function action(path:string,data:unknown){if(actionLock.current)return false;actionLock.current=true;setBusy(true);setActionError('');try{const ok=await mutate(path,data);if(ok)setEvents(null);else setActionError('Action not confirmed. Check your connection or the latest booking status, then retry.');return ok;}catch(e){setActionError(errorText(e));return false;}finally{actionLock.current=false;setBusy(false);}}
 const change=(status:Status,demo=false)=>action(`/orders/${o.id}/status`,{status,...(demo?{demo:true}:{})});
 async function history(){if(events){setEvents(null);return;}setHistoryError('');try{setEvents(await api<Event[]>(`/orders/${o.id}/events`));}catch(e){setHistoryError(errorText(e));}}
 const provider=role==='provider',available=provider&&o.status==='requested'&&!o.address,upcoming=jobGroup(o,now)==='upcoming',closed=o.status==='completed'||o.status==='cancelled',tracking=!upcoming&&['accepted','en_route','in_service'].includes(o.status)&&!available&&role!=='admin';
 const demo=!!o.demo_started_at;
 const blocked=busy||(acceptDisabled&&!o.scheduled_at)||!!(o.scheduled_at&&Date.parse(o.scheduled_at)<now),canDemo=!!o.demo_eligible&&!o.scheduled_at;
 const serviceMinutes=elapsed(o.work_started_at??o.before_at??o.service_started_at,o.completed_at?Date.parse(o.completed_at):now);
 const recordedDuration=demo?`Demo visit · estimated real service ${durationLabel(o.duration_minutes)}`:serviceMinutes!==null?`Service time · ${serviceMinutes} min`:null;
 const canChat=tracking&&(provider||!!o.provider_name);
 const matching=role==='customer'&&o.status==='requested'&&!upcoming;
 return <article id={`booking-${o.id}`} tabIndex={-1} className={`order-card guided-order ${tracking?'guided-active':''} ${provider?'partner-card':role==='customer'?'customer-card':''} ${available?'offer-card':''} ${matching?'dispatch-order':''}`}>
  {!tracking&&!(role==='customer'&&o.status==='requested'&&!upcoming)&&<div className="order-head"><span className="service-icon"><Icon name={o.service_id} size={25}/></span><div className="grow"><span className="eyebrow">{available?'NEW JOB':closed?'BOOKING RECORD':upcoming?'UPCOMING VISIT':headings[o.status]}</span><h3>{o.service_name}</h3><span className="muted small">#{o.id.slice(0,8).toUpperCase()}</span></div><StatusTag status={o.status}/></div>}
  {role==='customer'&&tracking&&['accepted','en_route'].includes(o.status)&&<PartnerMatched order={o}/>}
  {tracking&&!(provider&&o.status==='in_service')&&<TrackingMap order={o} role={role}/>}
  {tracking&&!provider&&<ContactActions order={o} role={role}/>}
  {provider&&tracking&&o.status!=='in_service'&&<PartnerNavigation order={o}/>} 
  {matching&&<MatchingSearch order={o} now={now}/>}
  {role==='customer'&&o.status==='completed'&&<div className="visit-complete"><span className="offer-icon"><Icon name="check" size={30}/></span><h2>Your car is ready</h2><p>Thanks for booking with AutoGo.</p></div>}
  {demo&&role==='admin'&&<div className="inline-info">Simulated visit · {headings[o.status]} · not a real location report.</div>}
  {available?<OfferSummary order={o}/>:provider&&tracking&&o.status!=='in_service'?<AssignedDetails order={o}/>:provider&&!tracking&&o.provider_net_cents!=null&&o.status!=='cancelled'&&<div className="partner-job-money"><span>{o.payment_status==='captured'?'Earned after fees (test)':o.payment_status==='legacy'?'Booking value':'You earn after fees (test)'}</span><b>{money(o.provider_net_cents)}</b></div>}
  {!available&&!tracking&&!(role==='customer'&&o.status==='requested'&&!upcoming)&&<div className="order-details"><div className="location-line"><Icon name="pin" size={20}/><div><b>{o.area.replace(' demo','')}</b><small>{o.address??o.public_street??'Private service address'}</small></div></div>{!provider&&<strong>{money(o.price_cents)}</strong>}</div>}
  {!tracking&&!available&&!(role==='customer'&&o.status==='requested'&&!upcoming)&&<div className="job-facts"><span><Icon name="clock" size={15}/>{appointment(o.scheduled_at)}</span>{o.status==='completed'&&recordedDuration&&<span>{recordedDuration}</span>}{o.duration_minutes!=null&&<span>~{o.duration_minutes} min</span>}{o.provider_name&&<span>{o.provider_name}{o.provider_rating!=null?` · ★ ${o.provider_rating.toFixed(1)} (${o.provider_review_count})`:''}</span>}</div>}
  {actionError&&<div className="notice error" role="alert">{actionError}<button type="button" className="button outline" onClick={()=>{setActionError('');refresh();}}>Refresh booking</button></div>}
  {available&&<div className="guided-primary"><button type="button" className="button primary full job-main-action" disabled={blocked} onClick={()=>void change('accepted',canDemo)}>Accept job <Icon name="arrow"/></button>{canDemo&&<p className="small muted">Demo: automatic arrival in about 1 minute.</p>}{acceptDisabled&&!o.scheduled_at&&<p className="small muted">Finish your current job before accepting another.</p>}</div>}
  {provider&&!available&&!closed&&!upcoming&&o.status==='accepted'&&<div className="guided-primary"><button type="button" className="button primary full job-main-action" disabled={busy} onClick={()=>void change('en_route',canDemo)}>Start driving <Icon name="arrow"/></button>{canDemo&&<p className="small muted">Demo: automatic arrival in about 1 minute.</p>}</div>}
  {provider&&o.status==='en_route'&&!demo&&<div className="guided-primary"><button type="button" className="button primary full job-main-action" disabled={busy} onClick={()=>void change('in_service')}>I’ve arrived <Icon name="check"/></button><p className="small muted">Only confirm once you have reached the car.</p></div>}
  {provider&&o.status==='en_route'&&demo&&<div className="finish-wait"><Icon name="clock" size={18}/> Automatic arrival · Your customer sees this trip.</div>}
  {provider&&upcoming&&!available&&o.pin_confirmed&&typeof o.lng==='number'&&typeof o.lat==='number'&&<StreetMap destination={[o.lng,o.lat]} cityPreview={AREAS[o.area]} compact/>}
  {upcoming&&!available&&<div className="guided-next"><Icon name="clock"/><div><b>Your booking is scheduled</b><p>Journey controls become available 30 minutes before the appointment.</p></div></div>}

  {role==='customer'&&o.status==='requested'&&o.auto_match&&<button type="button" className="button outline full" disabled={busy} onClick={()=>void action(`/orders/${o.id}/match`,{})}>Try matching again</button>}
  {provider&&o.status==='in_service'&&<JobWork order={o} busy={busy} action={action}/>}
  {role==='customer'&&o.status==='completed'&&o.stars==null&&<div className="rating"><b>How was your service?</b><div>{[1,2,3,4,5].map(s=><button className="button outline" key={s} disabled={busy} aria-label={`${s} stars`} onClick={()=>void action(`/orders/${o.id}/review`,{stars:s})}>{s} ★</button>)}</div></div>}{o.stars!=null&&<p className="small muted">Customer rating: {o.stars} / 5 ★</p>}
  {o.status==='completed'&&!available&&<CommercePanel order={o} role={role}/>}
  {!available&&<details className="guided-details"><summary>Booking details &amp; payment</summary>
   {tracking&&<>{/* Full order summary is available on demand. */}<div className="order-head"><span className="service-icon"><Icon name={o.service_id} size={25}/></span><div className="grow"><span className="eyebrow">{available?'NEW JOB':closed?'BOOKING RECORD':upcoming?'UPCOMING VISIT':headings[o.status]}</span><h3>{o.service_name}</h3><span className="muted small">#{o.id.slice(0,8).toUpperCase()}</span></div><StatusTag status={o.status}/></div><div className="order-details"><div className="location-line"><Icon name="pin" size={20}/><div><b>{o.area.replace(' demo','')}</b><small>{o.address??(available?'Approximate service area':'Private service address')}</small></div></div>{!provider&&<strong>{money(o.price_cents)}</strong>}</div><div className="job-facts"><span><Icon name="clock" size={15}/>{appointment(o.scheduled_at)}</span>{o.status==='completed'&&recordedDuration&&<span>{recordedDuration}</span>}{o.duration_minutes!=null&&<span>~{o.duration_minutes} min</span>}{o.provider_name&&<span>{o.provider_name}{o.provider_rating!=null?` · ★ ${o.provider_rating.toFixed(1)} (${o.provider_review_count})`:''}</span>}</div>{provider&&o.provider_net_cents!=null&&<div className="partner-job-money"><span>Expected earnings after fees (test)</span><b>{money(o.provider_net_cents)}</b></div>}</>}
   {!!o.items?.length&&<div className="order-items">{o.items.map(i=><div key={i.service_id}><span>{i.name}</span><b>{money(i.price_cents)}</b></div>)}{!!o.discount_cents&&<div className="saving"><span>Discount {o.coupon_code}</span><b>−{money(o.discount_cents)}</b></div>}</div>}
   {(o.vehicle||o.service_notes)&&<div className="job-instructions">{o.vehicle&&<p><b>Vehicle:</b> {o.vehicle}</p>}{o.service_notes&&<p><b>Access notes:</b> {o.service_notes}</p>}</div>}
   {!available&&o.status!=='completed'&&<CommercePanel order={o} role={role}/>}
   {provider&&tracking&&<ContactActions order={o} role={role} showNavigation={false}/>}
   {canChat&&<OrderChat key={o.id} order={o} role={role}/>}
   {!available&&!tracking&&o.status!=='cancelled'&&<Progress status={o.status}/>}
   {!available&&<button type="button" className="button text-button" onClick={()=>void history()}><Icon name="clock" size={17}/>{events?'Hide timeline':'View timeline'}</button>}
   {historyError&&<p className="notice error">{historyError}</p>}{events&&<ol className="timeline">{events.map((e,i)=><li key={i}><b>{labels[e.to_status]}{e.demo_generated?' · automated demo':''}</b><small>{new Date(e.created_at).toLocaleString()}</small></li>)}</ol>}
  </details>}

  {role==='customer'&&(o.status==='requested'||(o.status==='accepted'&&upcoming))&&<button type="button" className="button text-button guided-cancel" disabled={busy} onClick={()=>{if(window.confirm('Cancel this booking?'))void change('cancelled');}}>Cancel booking</button>}
  {!available&&role!=='admin'&&<BookingSupport key={o.id} order={o}/>}
 </article>
}
