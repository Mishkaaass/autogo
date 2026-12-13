// Pure domain rules: minor currency units only, no client-supplied prices.
export type Line={service_id:string;name:string;price_cents:number;duration_minutes:number};
export function cartIds(raw:unknown):string[]{
  if(!Array.isArray(raw)||raw.length<1||raw.length>8||raw.some(id=>typeof id!=='string'||!/^[a-z0-9_-]{1,40}$/.test(id))||new Set(raw).size!==raw.length)throw new Error('Select 1–8 different services');
  return (raw as string[]).slice().sort();
}
export function couponCode(raw:unknown):string|null{
  if(raw===undefined||raw===null||raw==='')return null;
  if(typeof raw!=='string'||! /^[A-Z0-9]{3,24}$/.test(raw.trim().toUpperCase()))throw new Error('Invalid coupon format');
  return raw.trim().toUpperCase();
}
export function calculate(lines:Line[],percent:number,code:string|null){
  if(!lines.length||!Number.isInteger(percent)||percent<0||percent>50||lines.some(x=>!Number.isSafeInteger(x.price_cents)||x.price_cents<1||!Number.isSafeInteger(x.duration_minutes)||x.duration_minutes<1))throw new Error('Invalid catalog pricing');
  const subtotal_cents=lines.reduce((sum,x)=>sum+x.price_cents,0);
  const duration_minutes=lines.reduce((sum,x)=>sum+x.duration_minutes,0);
  if(!Number.isSafeInteger(subtotal_cents)||subtotal_cents>2147483647||!Number.isSafeInteger(duration_minutes))throw new Error('Cart too large');
  const discount_cents=Math.round(subtotal_cents*percent/100),total_cents=subtotal_cents-discount_cents;
  if(total_cents<1)throw new Error('Invalid total');
  const fee_cents=Math.round(total_cents*15/100);
  return {items:lines,subtotal_cents,discount_cents,total_cents,duration_minutes,coupon_code:code,fee_cents,provider_net_cents:total_cents-fee_cents};
}
