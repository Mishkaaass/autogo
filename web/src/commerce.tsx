import {useState} from 'react';
import {api} from './api';
import type {Order,User} from './api';
import {createReceiptPdf} from './receipt-pdf';
import type {ReceiptData} from './receipt-pdf';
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
  const [show,setShow]=useState(o.status==='completed');
  async function receipt(){setBusy(true);setError('');try{
    const receiptData=role==='provider'?undefined:await api<ReceiptData>(`/orders/${o.id}/receipt`);
    const blob=await createReceiptPdf(o,role,receiptData);
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`autogo-${role==='provider'?'service-report':'test-receipt'}-${o.id.slice(0,8)}.pdf`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }catch(e){setError(e instanceof Error?e.message:'PDF unavailable. Please try again.');}finally{setBusy(false);}}
  const evidence=role!=='admin'&&['in_service','completed'].includes(o.status),completed=o.status==='completed';
  return <section className={`commerce-panel ${completed?'completed-summary':''}`}>
    {completed&&<header className="completed-summary-head"><span className="offer-eyebrow">VISIT COMPLETE</span><h3>Service summary</h3><p>Review the completed service, photos and payment record.</p></header>}
    <div className="commerce-head"><span className="eyebrow">PAYMENT / TEST MODE</span><span className={`pay-tag ${o.payment_status??'legacy'}`}>{payLabels[o.payment_status??'legacy']}</span></div>
    {completed&&<div className="receipt-lines">{(o.items?.length?o.items:[{service_id:o.service_id,name:o.service_name,price_cents:o.price_cents}]).map(i=><div className="commerce-line" key={i.service_id}><span>{i.name}</span><b>{money(i.price_cents)}</b></div>)}{!!o.discount_cents&&<div className="commerce-line"><span>Discount {o.coupon_code??''}</span><b>−{money(o.discount_cents)}</b></div>}<div className="commerce-line receipt-total"><span>Customer total (test)</span><b>{money(o.price_cents)}</b></div></div>}
    {role==='provider'&&o.provider_net_cents!=null&&o.payment_status!=='legacy'&&<div className="commerce-line"><span>{o.payment_status==='captured'?'Recorded partner earnings':'Estimated partner earnings'}</span><b>{money(o.provider_net_cents)}</b></div>}
    {role==='admin'&&o.fee_cents!=null&&o.payment_status!=='legacy'&&<div className="commerce-line"><span>Platform fee (test)</span><b>{money(o.fee_cents)}</b></div>}
    {evidence&&<div className="evidence"><div className="commerce-line"><b>Before &amp; after</b><button className="button text-button" type="button" onClick={()=>setShow(v=>!v)}>{show?'Hide photos':'View photos'} ({Number(!!o.has_before)+Number(!!o.has_after)}/2)</button></div>{show&&<div className="evidence-grid">{(['before','after'] as const).map(kind=>{const exists=kind==='before'?o.has_before:o.has_after;const src=`/api/orders/${o.id}/photos/${kind}?v=${encodeURIComponent((kind==='before'?o.before_at:o.after_at)??'')}`;return <div className="evidence-tile" key={kind}><b>{kind==='before'?'Before service':'After service'}</b>{exists?<><a href={src} target="_blank" rel="noopener noreferrer" aria-label={`Open ${kind} photo`}><img src={src} alt={`${kind} service evidence`} loading="lazy"/></a><a className="button outline evidence-download" href={src} download={`autogo-${o.id.slice(0,8)}-${kind}.jpg`}>Download photo</a></>:<div className="photo-placeholder">No photo yet</div>}</div>})}</div>}</div>}
    {o.payment_status==='captured'&&<><button type="button" className="button primary full receipt-download" disabled={busy} onClick={()=>void receipt()}>{busy?'Preparing PDF…':role==='provider'?'Download service report · PDF':'Download test receipt · PDF'}</button><small className="subtle">Simulation only — not a tax invoice. {role==='admin'?'Payment record only.':'Includes saved service photos when available.'}</small></>}
    {error&&<p role="alert" className="notice error">{error}</p>}
  </section>;
}
