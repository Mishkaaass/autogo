export type Destination={address?:string|null;area:string;pin_confirmed?:boolean;lat?:number;lng?:number};
export function navigationLinks(o:Destination){
 const pin=o.pin_confirmed&&typeof o.lat==='number'&&typeof o.lng==='number'&&Number.isFinite(o.lat)&&Number.isFinite(o.lng)&&Math.abs(o.lat)<=90&&Math.abs(o.lng)<=180?`${o.lat.toFixed(6)},${o.lng.toFixed(6)}`:null;
 const address=o.address?.trim();
 if(!pin&&!address)return null;
 const destination=pin??`${address}, ${o.area.replace(/ demo$/,'')}, Israel`;
 const google=new URL('https://www.google.com/maps/dir/');google.search=new URLSearchParams({api:'1',destination,travelmode:'driving',dir_action:'navigate'}).toString();
 const waze=new URL('https://waze.com/ul');waze.search=new URLSearchParams({... (pin?{ll:pin}:{q:destination}),navigate:'yes',utm_source:'autogo'}).toString();
 return {google:google.toString(),waze:waze.toString(),confirmed:!!pin};
}
export const phoneLink=(phone:unknown)=>typeof phone==='string'&&/^\+[1-9][0-9]{7,14}$/.test(phone)?`tel:${phone}`:null;
