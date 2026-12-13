import {useEffect,useRef,useState} from 'react';
import type {Map as MapInstance,Marker as MapMarker,GeoJSONSource} from 'maplibre-gl';
import type {Pin,RoadRoute} from './route';
import {detailedMapsAllowed,setDetailedMapsAllowed,subscribeMaps,mapMode} from './map-policy';
export type {Pin} from './route';
export const AREAS:Record<string,Pin>={'Tel Aviv demo':[34.7818,32.0853],'Herzliya demo':[34.8433,32.1663],'Raanana demo':[34.8713,32.1848]};
type Props={destination:Pin;provider?:Pin;onPick?:(p:Pin)=>void;approximate?:boolean;road?:RoadRoute;routeConsent?:boolean;simulation?:Pin[];simulationRoad?:boolean;publicOnly?:boolean;cityPreview?:Pin;compact?:boolean;searching?:boolean;focusKey?:string};
function line(points:Pin[]){return {type:'FeatureCollection' as const,features:points.length>=2?[{type:'Feature' as const,properties:{},geometry:{type:'LineString' as const,coordinates:points}}]:[]};}
function useMapConsent(){const [allowed,setAllowed]=useState(detailedMapsAllowed);useEffect(()=>subscribeMaps(()=>setAllowed(detailedMapsAllowed())),[]);return allowed;}
export function MapPreference(){const allowed=useMapConsent();return <div className="map-preference"><div><b>Detailed street maps</b><small>Allow OpenStreetMap to receive the visible map area and your IP during this sign-in. Exact booking markers are drawn by AutoGo, not sent as an address.</small></div><button type="button" className="button outline" aria-pressed={allowed} onClick={()=>setDetailedMapsAllowed(!allowed)}>{allowed?'Turn off':'Allow for this session'}</button></div>;}
export function StreetMap({destination,provider,onPick,approximate=false,road,routeConsent=false,simulation,simulationRoad=false,publicOnly=false,cityPreview,compact=false,searching=false,focusKey}:Props){
 const consent=useMapConsent(),mode=mapMode(consent,publicOnly,!!cityPreview),detail=mode==='detail';
 const center=detail?destination:cityPreview;
 const visibleProvider=detail?provider:undefined;
 const visibleRoad=detail?road:undefined,visibleSim=detail?simulation:undefined;
 const container=useRef<HTMLDivElement>(null),map=useRef<MapInstance|null>(null),markers=useRef<{destination:MapMarker;provider:MapMarker}|null>(null);
 const latest=useRef({center,provider:visibleProvider,onPick,approximate,detail,searching});latest.current={center,provider:visibleProvider,onPick,approximate,detail,searching};
 const [ready,setReady]=useState(false),[error,setError]=useState(''),[follow,setFollow]=useState(true),[revision,setRevision]=useState(0);
 const fitted=useRef(false),lastTarget=useRef(''),lastFocus=useRef<string|undefined>(undefined);
 useEffect(()=>{
  if(mode==='off'||!container.current||!latest.current.center)return;let cancelled=false;let observer:ResizeObserver|undefined,watchdog:ReturnType<typeof setTimeout>|undefined;
  setReady(false);setError('');fitted.current=false;lastTarget.current='';lastFocus.current=undefined;
  watchdog=setTimeout(()=>{if(!cancelled)setError('Street map did not finish loading. Retry or check your connection.');},18000);
  void Promise.all([import('maplibre-gl'),import('maplibre-gl/dist/maplibre-gl.css')]).then(([lib])=>{
   if(cancelled||!container.current||!latest.current.center)return;
   const m=new lib.Map({container:container.current,center:latest.current.center,zoom:detail?(latest.current.approximate?13:latest.current.searching?14:16):13,maxZoom:19,minZoom:3,dragRotate:false,pitchWithRotate:false,style:{version:8,sources:{street:{type:'raster',tiles:['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],tileSize:256,maxzoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors'}},layers:[{id:'streets',type:'raster',source:'street',paint:{'raster-saturation':-.52,'raster-contrast':-.08,'raster-brightness-min':.08,'raster-brightness-max':.98,'raster-fade-duration':180}}]},attributionControl:{compact:false}});
   map.current=m;m.addControl(new lib.NavigationControl({showCompass:false,visualizePitch:false}),'top-right');
   function marker(kind:'destination'|'provider',label:string){
    const el=document.createElement('div');el.className=`ag-map-marker ${kind}`;const dot=document.createElement('span');dot.className='ag-marker-dot';
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('width','19');svg.setAttribute('height','19');svg.setAttribute('aria-hidden','true');const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',kind==='destination'?'M12 2a7 7 0 0 1 7 7c0 5-7 12-7 12S5 14 5 9a7 7 0 0 1 7-7z M12 6a3 3 0 1 0 0 6 3 3 0 0 0 0-6z':'M5 11l2-6h10l2 6M5 11h14l2 3v5h-3v-2H6v2H3v-5zM7 14h.01M17 14h.01');path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width','1.8');path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-linejoin','round');path.setAttribute('fill','none');svg.append(path);dot.append(svg);
    const name=document.createElement('span');name.className='ag-marker-name';name.textContent=label;if(kind==='destination'){const radar=document.createElement('span');radar.className='ag-dispatch-radar';radar.setAttribute('aria-hidden','true');for(const cls of ['ag-dispatch-grid','ag-dispatch-wave','ag-dispatch-wave second','ag-dispatch-wave third','ag-dispatch-sweep']){const part=document.createElement('i');part.className=cls;radar.append(part);}el.append(radar);}el.append(dot,name);el.setAttribute('aria-label',label);return new lib.Marker({element:el,anchor:kind==='destination'?'bottom':'center'});
   }
   markers.current={destination:marker('destination','Customer'),provider:marker('provider','Service partner')};
   m.on('load',()=>{if(cancelled)return;clearTimeout(watchdog);
    m.addSource('ag-road',{type:'geojson',data:line([])});m.addLayer({id:'ag-road-casing',type:'line',source:'ag-road',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#ffffff','line-width':10}});m.addLayer({id:'ag-road-main',type:'line',source:'ag-road',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#0878da','line-width':6}});
    m.addSource('ag-estimate',{type:'geojson',data:line([])});m.addLayer({id:'ag-estimate-main',type:'line',source:'ag-estimate',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#145d94','line-width':4,'line-dasharray':[2,2]}});
    setReady(true);m.resize();});
   m.on('error',()=>{if(!cancelled)setError('Street tiles may be unavailable. Tracking updates still work.');});
   m.on('dragstart',e=>{if('originalEvent' in e&&e.originalEvent)setFollow(false);});m.on('zoomstart',e=>{if('originalEvent' in e&&e.originalEvent)setFollow(false);});
   m.on('click',e=>{if(latest.current.detail&&latest.current.onPick){setFollow(false);latest.current.onPick([Number(e.lngLat.lng.toFixed(6)),Number(e.lngLat.lat.toFixed(6))]);}});
   if(typeof ResizeObserver!=='undefined'){observer=new ResizeObserver(()=>m.resize());observer.observe(container.current);}
  }).catch(()=>{if(!cancelled){clearTimeout(watchdog);setError('Street map unavailable (browser graphics or network issue).');}});
  return()=>{cancelled=true;clearTimeout(watchdog);observer?.disconnect();map.current?.remove();map.current=null;markers.current=null;};
 },[mode,revision]);
 useEffect(()=>{
  const m=map.current,ms=markers.current;if(!ready||!m||!ms||!center)return;
  const targetKey=center.join(',')+':'+approximate+':'+searching,changed=lastTarget.current!==targetKey;
  const focusChanged=!!focusKey&&lastFocus.current!==focusKey;lastTarget.current=targetKey;lastFocus.current=focusKey;
  if(!detail){ms.destination.remove();ms.provider.remove();if(!fitted.current||(follow&&changed)){m.jumpTo({center,zoom:13});fitted.current=true;}return;}
  ms.destination.setLngLat(destination);if(!ms.destination.getElement().isConnected)ms.destination.addTo(m);ms.destination.getElement().classList.toggle('searching-marker',searching&&!approximate);const label=ms.destination.getElement().querySelector('.ag-marker-name');if(label)label.textContent=approximate?'Customer area':'Customer';ms.destination.getElement().setAttribute('aria-label',approximate?'Approximate customer area':'Customer location');
  if(visibleProvider){ms.provider.setLngLat(visibleProvider);if(!ms.provider.getElement().isConnected)ms.provider.addTo(m);if(follow&&(!fitted.current||!m.getBounds().contains(visibleProvider)||!m.getBounds().contains(destination))){m.fitBounds([[Math.min(destination[0],visibleProvider[0]),Math.min(destination[1],visibleProvider[1])],[Math.max(destination[0],visibleProvider[0]),Math.max(destination[1],visibleProvider[1])]],{padding:56,maxZoom:15,duration:350});fitted.current=true;}}
  else{ms.provider.remove();if(focusChanged){setFollow(true);m.jumpTo({center:destination,zoom:17});}else if(!fitted.current||(follow&&changed))m.jumpTo({center:destination,zoom:approximate?13:searching?14:15});fitted.current=true;}
  (m.getSource('ag-road') as GeoJSONSource|undefined)?.setData(line(visibleProvider&&visibleRoad?visibleRoad.coordinates:visibleProvider&&simulationRoad&&visibleSim?visibleSim:[]));
  (m.getSource('ag-estimate') as GeoJSONSource|undefined)?.setData(line(visibleProvider&&!visibleRoad&&!simulationRoad?(visibleSim&&visibleSim.length>1?visibleSim:[visibleProvider,destination]):[]));
 },[ready,mode,center?.[0],center?.[1],destination[0],destination[1],visibleProvider?.[0],visibleProvider?.[1],approximate,follow,visibleRoad,visibleSim,simulationRoad,searching,focusKey]);
 const recenter=()=>{setFollow(true);const m=map.current;if(m&&center){if(detail&&visibleProvider)m.fitBounds([[Math.min(center[0],visibleProvider[0]),Math.min(center[1],visibleProvider[1])],[Math.max(center[0],visibleProvider[0]),Math.max(center[1],visibleProvider[1])]],{padding:56,maxZoom:15,duration:350});else m.jumpTo({center,zoom:detail&&!approximate?(onPick?17:searching?14:15):13});fitted.current=true;}};
 return <div className={`map-shell professional-map ${compact?'compact-map':''} ${searching?'is-searching-map':''}`}>
 {mode==='off'?<div className="map-unavailable"><b>Street map</b><p>Allow detailed map tiles to display this location. The visible area and your IP are shared with OpenStreetMap.</p><button type="button" className="button primary" onClick={()=>setDetailedMapsAllowed(true)}>Allow street map</button></div>:<><div className={`ag-map-viewport ${onPick?'is-picking':''}`}><div className="street-map ag-live-map" ref={container} aria-label={detail?'Customer and service partner street map':'Public city street map'}/>{!ready&&!error&&<div className="map-loading" role="status">Loading real streets…</div>}<button className="ag-map-recenter" type="button" onClick={recenter} disabled={!ready} title="Center map on location" aria-label="Center map on location"><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 1v4M12 19v4M1 12h4M19 12h4"/></svg></button></div>{error&&<div className="map-status" role="status"><span>{error}</span><button type="button" className="button outline" onClick={()=>{setFollow(true);setRevision(v=>v+1);}}>Retry map</button></div>}</>}
 {mode==='public'&&<div className="map-public-notice"><div><b>City overview</b><small>Enable detailed street tiles to view the exact location. OpenStreetMap receives the visible map area and your IP.</small></div><button type="button" className="button outline" onClick={()=>setDetailedMapsAllowed(true)}>Show exact location</button></div>}
 {detail&&<div className="map-footer"><span><i className="dot green"/> {approximate?'Customer area':'Customer'}</span>{visibleProvider&&<span><i className="dot blue"/> Service partner</span>}{visibleProvider&&<span>{visibleRoad?'Solid blue: road route':simulationRoad?'Solid blue: simulated road route':visibleSim?'Dashed blue: simulated path, not a road route':'Dashed blue: direct distance'}</span>}{onPick&&<span>Tap the map to place your service pin.</span>}</div>}
 {consent&&<button type="button" className="map-privacy-link" onClick={()=>setDetailedMapsAllowed(false)}>Turn off detailed maps</button>}
 {mode!=='off'&&<p className="small muted ag-map-credit"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a> · <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener noreferrer">Report a map issue</a>{routeConsent?' · Routing uses OSM data':''}</p>}
 </div>;
}
