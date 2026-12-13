export const activeStatuses=['accepted','en_route','in_service'] as const;
export function contactPeer(o:{customer_id:string;provider_id:string|null;status:string},u:{id:string;role:string}):string|null{
 if(!activeStatuses.some(s=>s===o.status)||!o.provider_id)return null;
 if(u.role==='customer'&&u.id===o.customer_id)return o.provider_id;
 if(u.role==='provider'&&u.id===o.provider_id)return o.customer_id;
 return null;
}
export function validPhone(p:unknown):p is string{return typeof p==='string'&&/^\+[1-9][0-9]{7,14}$/.test(p);}
export function supportMember(o:{customer_id:string;provider_id:string|null;cancelled_provider_id:string|null},u:{id:string;role:string}):boolean{
 return (u.role==='customer'&&u.id===o.customer_id)||(u.role==='provider'&&(u.id===o.provider_id||u.id===o.cancelled_provider_id));
}
