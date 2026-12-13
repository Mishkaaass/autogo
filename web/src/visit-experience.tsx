import {useRef,useState} from 'react';
import type {Order} from './api';
import {AREAS,StreetMap} from './map';
import type {Pin} from './map';
import {Icon,errorText} from './ui';
import {jpeg} from './commerce';
export function MatchingSearch({order:o}:{order:Order}){
 const destination:Pin=typeof o.lng==='number'&&typeof o.lat==='number'?[o.lng,o.lat]:(AREAS[o.area]??AREAS['Tel Aviv demo']);
 return <section className="match-experience matching-v2 matching-v3" aria-label="Finding a service partner">
  <header className="match-top" role="status"><span className="match-live"><i/> BOOKING CONFIRMED</span><h2>Finding a nearby service partner</h2><p>Searching for a match in {o.area.replace(' demo','')}.</p></header>
  <div className="match-dispatch-card"><div className="match-search-orbit" aria-hidden="true"><i/><i/><i/><span className="match-sweep"/><span className="match-search-core"><Icon name="pin" size={25}/></span></div><div><span className="match-dispatch-kicker">MATCHING IN PROGRESS</span><b>Waiting for a partner to accept</b><p>Your request is available to approved partners. We'll take you to live tracking as soon as someone accepts.</p></div></div>
  <div className="match-map-wrap"><StreetMap destination={destination} approximate={!o.pin_confirmed} cityPreview={AREAS[o.area]} searching/></div>
  <div className="match-booking-summary"><span className="match-summary-icon"><Icon name="car" size={22}/></span><div><small>YOUR BOOKING</small><b>{o.service_name}</b><span>{o.address??o.area.replace(' demo','')}</span></div></div>
  <div className="match-progress"><span className="done"><Icon name="check" size={14}/> Booked</span><span className="current">Matching</span><span>On the way</span></div>
  <small className="radar-disclaimer">Search animation indicates a pending request, not live positions of unassigned partners.</small>
 </section>;
}
export function JobWork({order:o,busy,action}:{order:Order;busy:boolean;action:(path:string,data:unknown)=>Promise<boolean>}){
 const [uploading,setUploading]=useState(false),[error,setError]=useState('');const uploadLock=useRef(false);
 const stage=!o.has_before?0:!o.work_started_at?1:!o.work_finished_at?2:!o.has_after?3:4;
 const kind=stage===0?'before':'after';const uploadStage=stage===0||stage===3;const pending=busy||uploading;
 const headings=['Take a before photo','Ready to start?','Work on the car','Take an after photo','All done?'];
 const instructions=['Photograph the car before you touch it.','The before photo is saved. Tap the button when you begin.','Complete the requested services. Tap when the work is finished.','Photograph the completed work.','Both photos are saved. Close the job to record completion.'];
 async function upload(file:File){if(uploadLock.current)return;uploadLock.current=true;setUploading(true);setError('');try{if(!await action(`/orders/${o.id}/photos/${kind}`,{jpeg:await jpeg(file)}))setError('Photo not confirmed. Please try again.');}catch(e){setError(errorText(e));}finally{uploadLock.current=false;setUploading(false);}}
 return <section className="job-work" aria-label="Service steps"><div className="job-work-heading"><span className="job-work-label">AT THE CAR · STEP {stage+1} OF 5</span><h2>{headings[stage]}</h2><p>{instructions[stage]}</p></div>
 <div className="job-car-summary"><Icon name="car" size={27}/><div><b>{o.vehicle||o.vehicle_make||'Customer car'}</b><small>{o.address??o.area.replace(' demo','')}</small><small>{o.service_name}</small>{o.service_notes&&<small>{o.service_notes}</small>}</div></div>
 <ol className="job-work-progress" aria-label="Service progress">{['Before photo','Start','Finish work','After photo','Complete'].map((t,i)=><li key={t} className={i<stage?'done':i===stage?'current':''} aria-current={i===stage?'step':undefined}><span>{i<stage?<Icon name="check" size={14}/>:i+1}</span><small>{t}</small></li>)}</ol>
 {uploadStage?<div className="job-photo-step"><span className="job-photo-symbol"><Icon name="inspection" size={34}/></span><label className={`button primary full job-main-action job-file-button ${pending?'is-disabled':''}`}>{uploading?'Saving photo…':stage===0?'Take before photo':'Take after photo'}<input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" disabled={pending} onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value='';if(f)void upload(f);}}/></label><p className="small muted">Camera or gallery · avoid faces and license plates.</p></div>:<><div className="job-photo-confirmed"><Icon name="check" size={20}/><span>{stage===4?'Before and after photos saved':'Before photo saved'}</span></div><button type="button" disabled={pending} className="button primary full job-main-action" onClick={()=>void action(stage===1?`/orders/${o.id}/work/start`:stage===2?`/orders/${o.id}/work/finish`:`/orders/${o.id}/status`,stage===4?{status:'completed'}:{})}>{busy?'Saving…':stage===1?'I started working':stage===2?'I finished the work':'Complete job'}<Icon name={stage===1?'arrow':'check'} size={22}/></button></>}
 {error&&<p className="notice error" role="alert">{error}</p>}
 </section>;
}
