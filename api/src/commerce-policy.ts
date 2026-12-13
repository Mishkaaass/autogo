import type { Actor, OrderState } from './domain';
export type PaymentStatus='authorized'|'captured'|'voided'|'legacy';
export const MAX_PHOTO_BYTES=512*1024;
export function feeFor(amount:number){if(!Number.isSafeInteger(amount)||amount<1||amount>2147483647)throw new Error('Invalid amount');return Math.round(amount*15/100);}
export function previewCoordinate(value:number){return Number((Math.round(value/0.02)*0.02).toFixed(2));}
export function canSeeExact(o:OrderState,u:Actor){return (u.role==='customer'&&o.customer_id===u.id)||(u.role==='provider'&&o.provider_id===u.id&&['accepted','en_route','in_service'].includes(o.status));}
export function canReadPhoto(o:OrderState,u:Actor){return (u.role==='customer'&&o.customer_id===u.id)||(u.role==='provider'&&o.provider_id===u.id&&['in_service','completed'].includes(o.status));}
export function canUploadPhoto(o:OrderState,u:Actor){return u.role==='provider'&&o.provider_id===u.id&&o.status==='in_service';}
export function paymentAfter(status:PaymentStatus,target:string):PaymentStatus{if(status==='legacy')return status;if(status!=='authorized')throw new Error('Payment is not authorized');return target==='completed'?'captured':target==='cancelled'?'voided':status;}
export function photoKind(value:unknown):value is 'before'|'after'{return value==='before'||value==='after';}
