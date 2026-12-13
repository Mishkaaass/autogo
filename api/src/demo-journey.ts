export type Pin=[number,number];
export const DRIVE_SECONDS=60;
// Legacy presentation estimate; not a minimum work duration.
export const WORK_SECONDS=45;
export const seedPartner=(email:string)=>['provider@autogo.test','provider2@autogo.test'].includes(email);
export function demoAllowed(enabled:boolean,email:string,customerEmail:string,scheduled:Date|null){return enabled&&seedPartner(email)&&customerEmail==='customer@autogo.test'&&scheduled===null;}
export function demoDestination(lng:number,lat:number,confirmed:boolean):Pin{return confirmed?[lng,lat]:[Math.round(lng/.02)*.02,Math.round(lat/.02)*.02];}
// A missing road graph is a stationary countdown, not a fabricated drive.
export function demoPath(to:Pin):Pin[]{return [to,to];}
export function meters(a:Pin,b:Pin){return Math.hypot((b[0]-a[0])*Math.cos((a[1]+b[1])/2*Math.PI/180),b[1]-a[1])*111195;}
export function validPath(value:unknown,to:Pin):value is Pin[]{return Array.isArray(value)&&value.length>=2&&value.length<=2000&&value.every(p=>Array.isArray(p)&&p.length===2&&p.every(n=>typeof n==='number'&&Number.isFinite(n))&&Math.abs(p[0])<=180&&Math.abs(p[1])<=90&&meters(p as Pin,to)<=5000)&&meters(value.at(-1) as Pin,to)<=150;}
export function demoFrame(to:Pin,start:number,now:number,stored?:unknown){
 const path=validPath(stored,to)?stored:demoPath(to),lengths=path.slice(1).map((p,i)=>meters(path[i],p)),total=lengths.reduce((a,b)=>a+b,0);
 const ratio=Math.max(0,Math.min(1,(now-start)/(DRIVE_SECONDS*1000))),travel=total*ratio;
 const end=path[path.length-1];let remaining=travel,position:Pin=end,route:Pin[]=[end,end];
 for(let i=0;i<lengths.length;i++){
  const len=lengths[i];if(len>0&&remaining<=len&&ratio<1){const a=path[i],b=path[i+1],t=remaining/len;position=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];route=[position,...path.slice(i+1)];break;}remaining-=len;
 }
 return {position,path,route,distance_m:Math.round(Math.max(0,total-travel)),eta_seconds:Math.max(0,Math.min(DRIVE_SECONDS,Math.ceil((start+DRIVE_SECONDS*1000-now)/1000))),arrived:ratio===1};
}
// Use only actual road geometry from the fixed private OSRM host. The customer
// pin is separate from the snapped road endpoint: never drive through buildings.
export async function demoRoad(to:Pin,enabled:boolean,fetcher:typeof fetch=fetch):Promise<{path:Pin[];road:boolean}>{
 const fallback={path:demoPath(to),road:false};
 if(!enabled)return fallback;
 const starts:Pin[]=[[to[0]+.006,to[1]+.002],[to[0]+.002,to[1]+.006],[to[0]+.004,to[1]-.005]];
 const signal=AbortSignal.timeout(4500);
 async function attempt(start:Pin):Promise<Pin[]|null>{
  try{
   const res=await fetcher(`http://osrm:5000/route/v1/driving/${start.map(n=>n.toFixed(6)).join(',')};${to.map(n=>n.toFixed(6)).join(',')}?overview=full&geometries=geojson&steps=false&alternatives=false&radiuses=150;150`,{signal,redirect:'error'});
   if(!res.ok||!res.body)return null;
   const reader=res.body.getReader(),chunks:Uint8Array[]=[];let size=0;
   while(true){const r=await reader.read();if(r.done)break;size+=r.value.length;if(size>300000){await reader.cancel();return null;}chunks.push(r.value);}
   const result=JSON.parse(Buffer.concat(chunks).toString('utf8')),geometry=result.routes?.[0]?.geometry,points=geometry?.coordinates;
   if(result.code!=='Ok'||geometry?.type!=='LineString'||!validPath(points,to)||meters(points[0],start)>150)return null;
   const length=points.slice(1).reduce((sum,p,i)=>sum+meters(points[i],p),0);
   return length>=180&&length<=10000?points:null;
  }catch{return null;}
 }
 const results=await Promise.all(starts.map(attempt));const path=results.find((p):p is Pin[]=>p!==null);
 return path?{path,road:true}:fallback;
}
