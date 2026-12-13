export type BookingWindow={start:number;minutes:number};
export function parseSchedule(value:unknown):string|null{
  if(value===undefined||value===null)return null;
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value))throw Error('Invalid appointment timestamp');
  const ms=Date.parse(value);if(!Number.isFinite(ms)||new Date(ms).toISOString()!==value)throw Error('Invalid appointment timestamp');return value;
}
export function windowsOverlap(a:BookingWindow,b:BookingWindow):boolean{
  const end=(v:BookingWindow)=>v.start+(v.minutes+30)*60000;
  return a.start<end(b)&&b.start<end(a);
}
