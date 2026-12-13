import {useEffect,useRef,useState} from 'react';
import {api,ApiError} from './api';
import type {User,Order,Service,Stats,ProviderSummary,ProviderHealth} from './api';
import {uniqueBookings} from './visit-policy';
type Data={orders:Order[];available:Order[];services:Service[];stats:Stats|null;summary:ProviderSummary|null;partners:ProviderHealth[]};
export function useWorkspace(user:User,onLogout:()=>void){
 const [data,setData]=useState<Data>({orders:[],available:[],services:[],stats:null,summary:null,partners:[]});
 const [loaded,setLoaded]=useState(false),[online,setOnline]=useState(false),[live,setLive]=useState(false),[error,setError]=useState('');
 const refreshRef=useRef<()=>Promise<boolean>>(async()=>false);
 useEffect(()=>{
  let stopped=false,again=false,connected=false,attempt=0,running:Promise<boolean>|null=null;
  let socket:WebSocket|undefined,retry:ReturnType<typeof setTimeout>|undefined,poll:ReturnType<typeof setTimeout>|undefined;
  const abort=new AbortController();
  async function load(){
   const [orders,available,services,stats,summary,partners]=await Promise.allSettled([api<Order[]>('/orders','GET',undefined,abort.signal),user.role==='provider'?api<Order[]>('/orders/available','GET',undefined,abort.signal):Promise.resolve([] as Order[]),user.role==='customer'?api<Service[]>('/services','GET',undefined,abort.signal):Promise.resolve([] as Service[]),user.role==='admin'?api<Stats>('/admin/stats','GET',undefined,abort.signal):Promise.resolve(null),user.role==='provider'?api<ProviderSummary>('/provider/summary','GET',undefined,abort.signal):Promise.resolve(null),user.role==='admin'?api<ProviderHealth[]>('/admin/providers','GET',undefined,abort.signal):Promise.resolve([] as ProviderHealth[])] as const);
   if(stopped)return false;
   if([orders,available,services,stats,summary,partners].some(r=>r.status==='rejected'&&r.reason instanceof ApiError&&r.reason.status===401)){onLogout();return false;}
   setData(old=>({orders:orders.status==='fulfilled'?uniqueBookings(orders.value):old.orders,available:available.status==='fulfilled'?uniqueBookings(available.value):[],services:services.status==='fulfilled'?services.value:old.services,stats:stats.status==='fulfilled'?stats.value:old.stats,summary:summary.status==='fulfilled'?summary.value:old.summary,partners:partners.status==='fulfilled'?partners.value:old.partners}));
   const ok=orders.status==='fulfilled';setOnline(ok);if(ok)setLoaded(true);
   const failures=[['job offers',available],['catalog',services],['business totals',stats],['earnings',summary],['partner records',partners]] as const;
   const missing=failures.filter(([,result])=>result.status==='rejected').map(([name])=>name);
   setError(!ok?'Booking updates are temporarily unavailable. Retrying automatically.':missing.length?`Bookings updated. Could not refresh ${missing.join(', ')}; retrying.`:'');return ok;
  }
  function refresh():Promise<boolean>{if(stopped)return Promise.resolve(false);if(running){again=true;return running;}running=(async()=>{let ok=false;do{again=false;ok=await load();}while(again&&!stopped);return ok;})().finally(()=>{running=null;});return running;}
  function connect(){if(stopped)return;const scheme=location.protocol==='https:'?'wss:':'ws:';try{socket=new WebSocket(`${scheme}//${location.host}/api/live`);}catch{retry=setTimeout(connect,5000);return;}
   socket.onmessage=event=>{if(stopped)return;try{const msg=JSON.parse(event.data);if(msg.type==='ready'){connected=true;attempt=0;setLive(true);void refresh();}else if(msg.type==='invalidate'){void refresh();window.dispatchEvent(new Event('autogo:invalidate'));}}catch{/* malformed events are ignored */}};
   socket.onerror=()=>socket?.close();socket.onclose=()=>{if(stopped)return;connected=false;setLive(false);void refresh();retry=setTimeout(connect,Math.min(15000,1000*2**Math.min(attempt++,4))+Math.random()*500);};
  }
  function schedule(){poll=setTimeout(()=>{void refresh();schedule();},connected?8000:3500);}
  refreshRef.current=refresh;void refresh();connect();schedule();
  const visible=()=>{if(document.visibilityState==='visible')void refresh();};document.addEventListener('visibilitychange',visible);
  return()=>{stopped=true;abort.abort();clearTimeout(retry);clearTimeout(poll);socket?.close();document.removeEventListener('visibilitychange',visible);refreshRef.current=async()=>false;};
 },[user.id,user.role,onLogout]);
 return {...data,loaded,online,live,error,refresh:()=>refreshRef.current()};
}
