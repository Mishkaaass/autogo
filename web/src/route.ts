export type Pin=[number,number];
export type RoadRoute={coordinates:Pin[];distance:number;duration:number;from:Pin;at:number};
export function km(a:Pin,b:Pin){const r=Math.PI/180;const x=Math.sin((b[1]-a[1])*r/2)**2+Math.cos(a[1]*r)*Math.cos(b[1]*r)*Math.sin((b[0]-a[0])*r/2)**2;return 6371*2*Math.asin(Math.sqrt(Math.min(1,x)));}
function isPin(p:unknown):p is Pin{return Array.isArray(p)&&p.length===2&&p.every(n=>typeof n==='number'&&Number.isFinite(n))&&Math.abs(p[0])<=180&&Math.abs(p[1])<=90;}
export function parseRoadRoute(payload:unknown,from:Pin,now=Date.now()):RoadRoute{
  const p=payload as {code?:string;routes?:{geometry?:{type?:string;coordinates?:unknown};distance?:number;duration?:number}[]}|null;
  const r=p?.routes?.[0],coords=r?.geometry?.coordinates;
  if(p?.code!=='Ok'||!r||r.geometry?.type!=='LineString'||!Array.isArray(coords)||coords.length<2||coords.length>20000||!coords.every(isPin)||typeof r.distance!=='number'||!Number.isFinite(r.distance)||r.distance<0||typeof r.duration!=='number'||!Number.isFinite(r.duration)||r.duration<0)throw Error('No road route available');
  return {coordinates:coords as Pin[],distance:r.distance,duration:r.duration,from,at:now};
}
export const routeUrl=(from:Pin,to:Pin)=>`https://routing.openstreetmap.de/routed-car/route/v1/driving/${from.map(v=>v.toFixed(5)).join(',')};${to.map(v=>v.toFixed(5)).join(',')}?overview=full&geometries=geojson&steps=false&alternatives=false`;
