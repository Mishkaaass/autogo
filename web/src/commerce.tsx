import {useState} from 'react';
import {api} from './api';
import type {Order,User} from './api';
const money=(c:number)=>new Intl.NumberFormat('en-IL',{style:'currency',currency:'ILS'}).format(c/100);
const payLabels:Record<string,string>={authorized:'Test payment authorized',captured:'Test payment captured',voided:'Test authorization released',legacy:'Previous demo booking'};
// Decode and redraw, discarding original image metadata. Limit browser memory and upload size.
export async function jpeg(file:File){
  if(file.size>12*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('Choose a JPEG, PNG or WebP image under 12 MB.');
  const image=await createImageBitmap(file);try{
    if(image.width*image.height>40_000_000)throw new Error('Image dimensions are too large.');
    const scale=Math.min(1,1200/Math.max(image.width,image.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Image processing not available.');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
    for(const quality of [.82,.64,.45,.28]){const encoded=canvas.toDataURL('image/jpeg',quality).split(',')[1];if(encoded&&encoded.length<=4*Math.ceil(524288/3))return encoded;}
    throw new Error('Image is still too large. Choose a smaller image.');
  }finally{image.close();}
}
export function CommercePanel({order:o,role}:{order:Order;role:User['role']}){
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const [show,setShow]=useState(false);
  async function receipt(){setBusy(true);setError('');try{
    const r=await api<{reference:string;order_id:string;service_name:string;amount_cents:number;subtotal_cents?:number;discount_cents?:number;coupon_code?:string|null;settled_at:string}>(`/orders/${o.id}/receipt`);
    const content=['AUTOGO / TEST RECEIPT','SIMULATION ONLY — NOT A TAX INVOICE','No real payment was processed.','',`Reference: ${r.reference}`,`Order: ${r.order_id}`,`Service: ${r.service_name}`,`Subtotal: ${money(r.subtotal_cents??r.amount_cents)}`,`Discount: ${money(r.discount_cents??0)} ${r.coupon_code??''}`,`Amount: ${money(r.amount_cents)}`,`Captured: ${new Date(r.settled_at).toISOString()}`].join('\n');
    const url=URL.createObjectURL(new Blob([content],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=`autogo-test-receipt-${o.id.slice(0,8)}.txt`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch(e){setError(e instanceof Error?e.message:'Receipt unavailable');}finally{setBusy(false);}}
  const evidence=role!=='admin'&&['in_service','completed'].includes(o.status);
  return <section className="commerce-panel"><div className="commerce-head"><span className="eyebrow">PAYMENT / TEST MODE</span><span className={`pay-tag ${o.payment_status??'legacy'}`}>{payLabels[o.payment_status??'legacy']}</span></div>{role==='provider'&&o.provider_net_cents!=null&&o.payment_status!=='legacy'&&<div className="commerce-line"><span>{o.payment_status==='captured'?'Recorded partner earnings':'Estimated partner earnings'}</span><b>{money(o.provider_net_cents)}</b></div>}{role==='admin'&&o.fee_cents!=null&&o.payment_status!=='legacy'&&<div className="commerce-line"><span>Platform fee (test)</span><b>{money(o.fee_cents)}</b></div>}{o.payment_status==='captured'&&role!=='provider'&&<button type="button" className="button outline" disabled={busy} onClick={()=>void receipt()}>Download test receipt</button>}{evidence&&<div className="evidence"><div className="commerce-line"><b>Service evidence</b><button className="button text-button" type="button" onClick={()=>setShow(v=>!v)}>{show?'Hide photos':'View photos'} ({Number(!!o.has_before)+Number(!!o.has_after)}/2)</button></div>{show&&<div className="evidence-grid">{(['before','after'] as const).map(kind=>{const exists=kind==='before'?o.has_before:o.has_after;return <div className="evidence-tile" key={kind}><b>{kind==='before'?'Before service':'After service'}</b>{exists?<img src={`/api/orders/${o.id}/photos/${kind}?v=${encodeURIComponent((kind==='before'?o.before_at:o.after_at)??'')}`} alt={`${kind} service evidence`} loading="lazy"/>:<div className="photo-placeholder">No photo yet</div>}</div>})}</div>}</div>}{error&&<p role="alert" className="notice error">{error}</p>}</section>;
}
