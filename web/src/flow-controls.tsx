import {useEffect,useRef,useState} from 'react';
import type {PointerEvent} from 'react';
import type {Order} from './api';
import {Icon,errorText} from './ui';
import {OfferSummary} from './offer-summary';
import {swipeConfirmed} from './flow-policy';

// A deliberate drag, with an equally available keyboard/tap action. Pointer
// cancellation and a failed server request reset the control.
export function SwipeAction({label,onConfirm,disabled=false}:{label:string;onConfirm:()=>Promise<boolean>|boolean;disabled?:boolean}){
 const [progress,setProgress]=useState(0),[pending,setPending]=useState(false);
 const track=useRef<HTMLDivElement>(null),gesture=useRef<{id:number;x:number;travel:number}|null>(null),lock=useRef(false);
 async function confirm(){if(disabled||lock.current)return;lock.current=true;setPending(true);setProgress(1);try{await onConfirm();}catch{/* Caller presents an actionable error. */}finally{lock.current=false;setPending(false);setProgress(0);}}
 function down(e:PointerEvent<HTMLDivElement>){if(disabled||lock.current||!e.isPrimary||e.button!==0||!track.current)return;const rect=track.current.getBoundingClientRect();if(e.clientX>rect.left+76)return;gesture.current={id:e.pointerId,x:e.clientX,travel:Math.max(1,rect.width-64)};e.currentTarget.setPointerCapture(e.pointerId);}
 function move(e:PointerEvent<HTMLDivElement>){const g=gesture.current;if(g?.id===e.pointerId)setProgress(Math.max(0,Math.min(1,(e.clientX-g.x)/g.travel)));}
 function end(e:PointerEvent<HTMLDivElement>,cancel=false){const g=gesture.current;if(g?.id!==e.pointerId)return;gesture.current=null;const ok=!cancel&&swipeConfirmed(e.clientX-g.x,g.travel);setProgress(0);if(ok)void confirm();}
 return <div className="swipe-action"><div ref={track} className={`swipe-track ${disabled||pending?'swipe-disabled':''}`} aria-hidden="true" onPointerDown={down} onPointerMove={move} onPointerUp={e=>end(e)} onPointerCancel={e=>end(e,true)} onLostPointerCapture={e=>end(e,true)}><div className="swipe-fill" style={{width:`${progress*100}%`}}/><span>{pending?'Updating…':label}</span><div className="swipe-thumb" style={{left:`calc(${progress*100}% + ${4-progress*60}px)`}}><Icon name={pending?'check':'arrow'} size={24}/></div></div><button type="button" className="swipe-alternative" disabled={disabled||pending} onClick={()=>void confirm()}>{pending?'Updating…':`Tap to ${label.replace(/^Slide to /,'').toLowerCase()}`}</button></div>;
}

export function JobOffer({order:o,onAccept,onDismiss}:{order:Order;onAccept:()=>Promise<boolean>;onDismiss:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');const pending=useRef(false);
 useEffect(()=>{const el=dialog.current;if(el&&!el.open)el.showModal();return()=>{if(el?.open)el.close();};},[]);
 async function accept(){if(pending.current)return false;pending.current=true;setBusy(true);setError('');try{const ok=await onAccept();if(!ok)setError('Could not accept this job. It may no longer be available. Try again or close this offer.');return ok;}catch(e){setError(errorText(e));return false;}finally{pending.current=false;setBusy(false);}}
 return <dialog ref={dialog} className="offer-dialog" aria-labelledby="offer-title" onCancel={e=>{e.preventDefault();if(!pending.current)onDismiss();}}><div className="offer-top"><span className="offer-icon"><Icon name="car" size={28}/></span><button className="round-control" type="button" aria-label="Dismiss offer" disabled={busy} onClick={onDismiss}><Icon name="close"/></button></div><span className="offer-eyebrow">NEW SERVICE REQUEST</span><h2 id="offer-title">New job for you</h2><p className="offer-reference">#{o.id.slice(0,8).toUpperCase()} · {o.scheduled_at?'Scheduled visit':'Immediate booking'}</p><OfferSummary order={o}/>{o.demo_eligible&&!o.scheduled_at&&<p className="offer-demo-note">Demo trip starts immediately after acceptance. Arrival in about 1 minute.</p>}<div className="offer-actions">{error&&<p role="alert" className="notice error">{error}</p>}<button type="button" className="button primary full job-main-action" disabled={busy} onClick={()=>void accept()}>{busy?'Accepting…':'Accept job'} <Icon name="arrow"/></button><button className="button outline full offer-later" type="button" disabled={busy} onClick={onDismiss}>Not now</button></div></dialog>;
}
