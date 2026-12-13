// Explicit permission for external detailed map tiles is scoped to this login session.
// Public city previews do not use private booking or device coordinates.
const EVENT='autogo:map-preference';
let consent=false;
let preferenceKey:string|null=null;
export const isDemoMapUser=(email:string)=>['customer@autogo.test','provider@autogo.test','provider2@autogo.test'].includes(email);
export function initMapPreference(user:{id:string;email:string},choice?:boolean){
 preferenceKey='autogo.maps.'+user.id;
 let stored:string|null=null;try{stored=window.sessionStorage.getItem(preferenceKey);}catch{/* storage may be disabled */}
 setDetailedMapsAllowed(choice??(stored===null?isDemoMapUser(user.email):stored==='yes'));
}
export function clearMapPreference(){consent=false;preferenceKey=null;window.dispatchEvent(new Event(EVENT));}

export function detailedMapsAllowed(){return consent;}
export function setDetailedMapsAllowed(value:boolean){consent=value;if(preferenceKey)try{window.sessionStorage.setItem(preferenceKey,value?'yes':'no');}catch{/* storage optional */}window.dispatchEvent(new Event(EVENT));}
export function subscribeMaps(fn:()=>void){window.addEventListener(EVENT,fn);return()=>window.removeEventListener(EVENT,fn);}
export function mapMode(detailed:boolean,publicOnly:boolean,hasCity:boolean):'detail'|'public'|'off'{return detailed||publicOnly?'detail':hasCity?'public':'off';}
