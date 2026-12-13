export const areas=['Tel Aviv demo','Herzliya demo','Raanana demo'] as const;
export function normalizeEmail(raw:unknown):string {
 if(typeof raw!=='string'||raw.length>200||! /^[A-Za-z0-9._+%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,63}$/.test(raw.trim()))throw Error('Enter a valid email address');
 return raw.trim().toLowerCase();
}
export function strongPassword(raw:unknown):string {
 if(typeof raw!=='string'||raw.length<12||raw.length>128)throw Error('Use a password of 12–128 characters');return raw;
}
export function canChat(o:{customer_id:string;provider_id:string|null;cancelled_provider_id:string|null;status:string},u:{id:string;role:string},write:boolean):boolean{
 if(write&&!['accepted','en_route','in_service'].includes(o.status))return false;
 return (u.role==='customer'&&o.customer_id===u.id&&!!(o.provider_id||o.cancelled_provider_id))||(u.role==='provider'&&(o.provider_id===u.id||(!write&&o.cancelled_provider_id===u.id)));
}
export type Candidate={id:string;upcoming:number;rating:number;completed:number};
export function rankCandidates(rows:Candidate[]):Candidate[]{return [...rows].sort((a,b)=>a.upcoming-b.upcoming||b.rating-a.rating||b.completed-a.completed||a.id.localeCompare(b.id));}
// Bounded, single-process guard for local demo authentication. No unbounded IP/email map.
export class AttemptGuard {
 private slots=new Map<string,{count:number;until:number}>();
 constructor(private max=8,private window=60000,private capacity=4096){}
 allow(key:string,now=Date.now()):boolean{
  for(const [k,v] of this.slots)if(v.until<=now)this.slots.delete(k);
  const item=this.slots.get(key);if(item){if(item.count>=this.max)return false;item.count++;return true;}
  if(this.slots.size>=this.capacity)return false;this.slots.set(key,{count:1,until:now+this.window});return true;
 }
}
