// Presentation rules. Never changes an order or its server-side deadlines.
export function clock(seconds:number):string {
 const n=Math.max(0,Math.floor(Number.isFinite(seconds)?seconds:0));
 return `${Math.floor(n/60)}:${String(n%60).padStart(2,'0')}`;
}
export const DEMO_WORK_SECONDS=45;
export function workClock(start:string|null|undefined,now:number,demo:boolean,minutes:number|undefined){
 const since=start?Date.parse(start):NaN;
 const elapsed=Number.isFinite(since)?Math.max(0,Math.floor((now-since)/1000)):null;
 const total=demo?DEMO_WORK_SECONDS:Math.max(0,Math.round((minutes??0)*60));
 const left=elapsed===null||!total?null:Math.max(0,total-elapsed);
 const ready=left===0;
 const friendly=(s:number)=>{const m=Math.ceil(s/60);return m>=60?`${Math.floor(m/60)}h${m%60?` ${m%60}m`:''}`:`${Math.max(1,m)} min`;};
 return {elapsed,total,left,ready,progress:elapsed===null||!total?null:Math.min(total,elapsed),label:left===null?'Waiting for update':ready?(demo?'Ready to finish':'Taking a little longer'):demo?clock(left):`About ${friendly(left)}`};
}
export function isImmediateOffer(o:{status:string;scheduled_at?:string|null}){return o.status==='requested'&&!o.scheduled_at;}
export function swipeConfirmed(delta:number,travel:number){return Number.isFinite(delta)&&travel>0&&delta/travel>=.8;}
