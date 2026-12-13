import type {Order} from './api';
export type JobGroup='live'|'upcoming'|'completed'|'cancelled';
export function jobGroup(o:Order,now=Date.now()):JobGroup{
  if(o.status==='completed'||o.status==='cancelled')return o.status;
  return (o.status==='requested'||o.status==='accepted')&&!!o.scheduled_at&&Date.parse(o.scheduled_at)>now+30*60000?'upcoming':'live';
}
export function appointment(value?:string|null){return value?new Intl.DateTimeFormat('en-IL',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jerusalem'}).format(new Date(value))+' (Israel time)':'As soon as possible';}
export function elapsed(start?:string|null,end=Date.now()){return start?Math.max(0,Math.floor((end-Date.parse(start))/60000)):null;}
export function localDateTime(value:number){const d=new Date(value);return new Date(value-d.getTimezoneOffset()*60000).toISOString().slice(0,16);}
