export type Pin=[number,number];
export const DRIVE_SECONDS=60;
// Legacy presentation estimate; not a minimum work duration.
export const WORK_SECONDS=45;
export const seedPartner=(email:string)=>['provider@autogo.test','provider2@autogo.test'].includes(email);
export function demoAllowed(enabled:boolean,email:string,customerEmail:string,scheduled:Date|null){return enabled&&seedPartner(email)&&customerEmail==='customer@autogo.test'&&scheduled===null;}
export function demoDestination(lng:number,lat:number,confirmed:boolean):Pin{return confirmed?[lng,lat]:[Math.round(lng/.02)*.02,Math.round(lat/.02)*.02];}
// Illustrative fallback only, never represented as a road or a real GPS report.
export function demoPath(to:Pin):Pin[]{const [x,y]=to;return [[x+.005,y+.002],[x+.003,y+.002],[x+.003,y],[x,y]];}
export function meters(a:Pin,b:Pin){return Math.hypot((b[0]-a[0])*Math.cos((a[1]+b[1])/2*Math.PI/180),b[1]-a[1])*111195;}
export function validPath(value:unknown,to:Pin):value is Pin[]{return Array.isArray(value)&&value.length>=2&&value.length<=2000&&value.every(p=>Array.isArray(p)&&p.length===2&&p.every(n=>typeof n==='number'&&Number.isFinite(n))&&Math.abs(p[0])<=180&&Math.abs(p[1])<=90&&meters(p as Pin,to)<=5000)&&meters(value.at(-1) as Pin,to)<1;}
export function demoFrame(to:Pin,start:number,now:number,stored?:unknown){
 const path=validPath(stored,to)?stored:demoPath(to),lengths=path.slice(1).map((p,i)=>meters(path[i],p)),total=lengths.reduce((a,b)=>a+b,0);
 const ratio=Math.max(0,Math.min(1,(now-start)/(DRIVE_SECONDS*1000))),travel=total*ratio;
 let remaining=travel,position:Pin=to,route:Pin[]=[to,to];
 for(let i=0;i<lengths.length;i++){
  const len=lengths[i];if(len>0&&remaining<=len&&ratio<1){const a=path[i],b=path[i+1],t=remaining/len;position=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];route=[position,...path.slice(i+1)];break;}remaining-=len;
 }
 return {position,path,route,distance_m:Math.round(Math.max(0,total-travel)),eta_seconds:Math.max(0,Math.min(DRIVE_SECONDS,Math.ceil((start+DRIVE_SECONDS*1000-now)/1000))),arrived:ratio===1};
}
// Use the existing private OSRM graph. Fixed host; no arbitrary URLs or third-party requests.
// Start inland, snap both ends to the road, then animate the exact returned geometry.
export async function demoRoad(to:Pin,enabled:boolean,fetcher:typeof fetch=fetch):Promise<{path:Pin[];road:boolean}>{
 if(!enabled)return {path:demoPath(to),road:false};
 const start:Pin=[to[0]+.006,to[1]+.002];
 try{
  const res=await fetcher(`http://osrm:5000/route/v1/driving/${start.map(n=>n.toFixed(6)).join(',')};${to.map(n=>n.toFixed(6)).join(',')}?overview=full&geometries=geojson&steps=false&alternatives=false&radiuses=150;150`,{signal:AbortSignal.timeout(4000),redirect:'error'});
  if(!res.ok||!res.body)throw Error('route unavailable');
  const reader=res.body.getReader(),chunks:Uint8Array[]=[];let size=0;
  while(true){const r=await reader.read();if(r.done)break;size+=r.value.length;if(size>300000){await reader.cancel();throw Error('route too large');}chunks.push(r.value);}
  const result=JSON.parse(Buffer.concat(chunks).toString('utf8')),points=result.routes?.[0]?.geometry?.coordinates;
  if(result.code!=='Ok'||!Array.isArray(points)||points.length<2||points.length>=2000||!points.every((p:unknown)=>Array.isArray(p)&&p.length===2&&p.every(n=>typeof n==='number'&&Number.isFinite(n))))throw Error('invalid route');
  if(meters(points[0],start)>150||meters(points.at(-1),to)>150)throw Error('pin outside road network');
  const path:Pin[]=[...points,to];if(!validPath(path,to))throw Error('invalid route geometry');
  return {path,road:true};
 }catch{return {path:[to,to],road:false};}
}
