import {useEffect,useRef,useState} from 'react';
import {api} from './api';
import type {Order} from './api';
type Mode='off'|'device';
export function LocationControls({order,refresh}:{order:Order;refresh:()=>void}){
  const [mode,setMode]=useState<Mode>('off'),[state,setState]=useState(''),[busy,setBusy]=useState(false);
  const active=useRef(false),pending=useRef<Promise<void>|null>(null),last=useRef(0),refreshRef=useRef(refresh),orderRef=useRef(order);refreshRef.current=refresh;orderRef.current=order;
  useEffect(()=>{
    if(mode==='off')return;
    if(mode==='device'&&(!navigator.geolocation||!window.isSecureContext)){setState('GPS requires HTTPS or localhost and location permission.');setMode('off');return;}
    active.current=true;last.current=0;
    let watch:number|undefined;
    function send(data:{lat:number;lng:number;source:'device'|'simulation';accuracy_m?:number}){
      if(!active.current||pending.current||document.visibilityState!=='visible'||Date.now()-last.current<4500)return;
      last.current=Date.now();const task=api(`/orders/${order.id}/location`,'POST',data,AbortSignal.timeout(8000)).then(()=>{if(active.current){setState(data.source==='device'?`Device GPS reported · accuracy ±${data.accuracy_m} m`:'Demo movement · automatic updates every 5 seconds');refreshRef.current();}}).catch(e=>{if(active.current){setState(e instanceof Error?`Sharing stopped: ${e.message}`:'Sharing stopped');setMode('off');}}).finally(()=>{pending.current=null;});pending.current=task;
    }
    if(mode==='device')watch=navigator.geolocation.watchPosition(p=>send({lat:p.coords.latitude,lng:p.coords.longitude,source:'device',accuracy_m:Math.min(100000,Math.max(0,Math.round(p.coords.accuracy)))}),e=>{setState(e.code===1?'Location permission denied.':'Position unavailable. Sharing stopped.');setMode('off');},{enableHighAccuracy:true,maximumAge:5000,timeout:15000});
    return()=>{active.current=false;if(watch!==undefined)navigator.geolocation.clearWatch(watch);};
  },[mode,order.id]);
  useEffect(()=>{const pause=()=>{active.current=false;setMode('off');setState('Sharing paused while the mobile app is in the background. Start sharing again when ready.');};document.addEventListener('autogo-mobile-background',pause);return()=>document.removeEventListener('autogo-mobile-background',pause);},[]);
  async function stop(){active.current=false;setMode('off');setBusy(true);try{await pending.current;await api(`/orders/${order.id}/location`,'POST',{clear:true},AbortSignal.timeout(8000));setState('Sharing stopped. Last location cleared.');refreshRef.current();}catch{setState('Sharing stopped locally. Last position expires within two minutes.');}finally{setBusy(false);}}
  return <div className="gps-controls"><div className="commerce-line"><b>Live location sharing</b><span className="gps-mode">{mode==='device'?'GPS on':'Off'}</span></div><div className="actions">{mode==='off'?<><button type="button" className="button outline" disabled={busy} onClick={()=>{if(window.confirm('Share your real device location with the assigned customer while this screen is open?')){setState('Waiting for location permission…');setMode('device');}}}>Share device GPS</button>{order.provider_lat!=null&&<button type="button" className="button text-button" disabled={busy} onClick={()=>void stop()}>Clear last position</button>}</>:<button type="button" className="button outline" disabled={busy} onClick={()=>void stop()}>Stop sharing and clear position</button>}</div><p className="small muted" role="status">{state||'Share location to let your customer follow the trip. Updates pause when the page is hidden.'}</p><p className="small muted">Keep the provider app open and visible. You may switch workspace tabs; signing out or closing the app stops updates. The last position expires within two minutes.</p></div>
}
