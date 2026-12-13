import type {Order,Role} from './api';

export type ReceiptData={reference:string;order_id:string;service_name:string;amount_cents:number;subtotal_cents?:number;discount_cents?:number;coupon_code?:string|null;settled_at:string};
const enc=new TextEncoder();
// A single-page PDF embedding a locally rendered RGB JPEG. Byte offsets are
// calculated from actual encoded bytes. No external library, upload or network.
export function jpegPdf(jpeg:Uint8Array,width:number,height:number):Uint8Array{
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>4096||height>4096||jpeg.length<4||jpeg.length>12*1024*1024||jpeg[0]!==255||jpeg[1]!==216||jpeg.at(-2)!==255||jpeg.at(-1)!==217)throw Error('Invalid receipt image');
 const parts:Uint8Array[]=[],offsets=[0];let length=0;
 const add=(value:string|Uint8Array)=>{const bytes=typeof value==='string'?enc.encode(value):value;parts.push(bytes);length+=bytes.length;};
 const obj=(id:number,body:string)=>{offsets[id]=length;add(id+' 0 obj\n'+body+'\nendobj\n');};
 add('%PDF-1.4\n');
 add(new Uint8Array([37,226,227,207,211,10]));
 obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
 obj(2,'<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
 obj(3,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>');
 offsets[4]=length;
 add('4 0 obj\n<< /Type /XObject /Subtype /Image /Width '+width+' /Height '+height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpeg.length+' >>\nstream\n');
 add(jpeg);add('\nendstream\nendobj\n');
 const content='q\n595 0 0 842 0 0 cm\n/Im0 Do\nQ\n';
 offsets[5]=length;add('5 0 obj\n<< /Length '+enc.encode(content).length+' >>\nstream\n'+content+'endstream\nendobj\n');
 const xref=length;add('xref\n0 6\n0000000000 65535 f \n');
 for(let i=1;i<=5;i++)add(String(offsets[i]).padStart(10,'0')+' 00000 n \n');
 add('trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
 const result=new Uint8Array(length);let at=0;for(const part of parts){result.set(part,at);at+=part.length;}return result;
}
async function imageFor(order:Order,kind:'before'|'after'){
 const response=await fetch('/api/orders/'+encodeURIComponent(order.id)+'/photos/'+kind,{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(10000)});
 if(!response.ok||!response.headers.get('content-type')?.startsWith('image/jpeg'))throw Error('Service photo unavailable. Retry the PDF download.');
 const blob=await response.blob();if(blob.size>1024*1024)throw Error('Unexpected photo size');return createImageBitmap(blob);
}
const cash=(c:number)=>'ILS '+(c/100).toFixed(2);
export async function createReceiptPdf(order:Order,role:Role,receipt?:ReceiptData):Promise<Blob>{
 if(order.status!=='completed'||order.payment_status!=='captured')throw Error('No completed test payment');
 if(role!=='provider'&&(!receipt||receipt.order_id!==order.id||!Number.isSafeInteger(receipt.amount_cents)))throw Error('Receipt not confirmed');
 const partner=role==='provider',total=receipt?.amount_cents??order.price_cents;
 const items=order.items?.length?order.items:[{name:receipt?.service_name??order.service_name,price_cents:total}];
 const canvas=document.createElement('canvas');canvas.width=1240;canvas.height=1754;const g=canvas.getContext('2d',{alpha:false});
 if(!g)throw Error('PDF rendering unavailable');
 const W=canvas.width,H=canvas.height,L=84,R=W-84;
 const text=(value:string,x:number,y:number,size=28,weight=400,color='#20343e',max=R-x)=>{g.font=weight+' '+size+'px Arial, sans-serif';g.fillStyle=color;g.textAlign='left';g.fillText(value,x,y,Math.max(1,max));};
 const right=(value:string,y:number,size=28,weight=400,color='#20343e')=>{g.font=weight+' '+size+'px Arial, sans-serif';g.fillStyle=color;g.textAlign='right';g.fillText(value,R,y,360);g.textAlign='left';};
 const line=(y:number)=>{g.strokeStyle='#dce5e6';g.lineWidth=2;g.beginPath();g.moveTo(L,y);g.lineTo(R,y);g.stroke();};
 g.fillStyle='#ffffff';g.fillRect(0,0,W,H);
 g.fillStyle='#13765e';g.fillRect(0,0,W,18);
 text('AutoGo',L,104,58,800,'#146e58');text(partner?'Partner service report':'Test payment receipt',L,170,40,700);
 right('SIMULATION ONLY',100,24,700,'#146e58');right('NOT A TAX INVOICE',142,23,700,'#52636b');
 line(208);
 text('BOOKING',L,260,21,700,'#657680');text(order.id,L,299,27,500);
 if(receipt)text('Reference: '+receipt.reference,L,341,23,400);
 const when=receipt?.settled_at??order.payment_settled_at??order.completed_at??order.updated_at??order.created_at;
 text('Completed: '+new Date(when).toLocaleString('en-GB'),L,384,25,500);
 text('Vehicle: '+(order.vehicle??order.vehicle_make??'Not recorded'),L,426,25);
 text('Service area: '+order.area.replace(' demo',''),L,468,25);
 line(494);text('SERVICE',L,535,21,700,'#657680');right('AMOUNT',535,21,700,'#657680');
 let y=581;
 for(const item of items.slice(0,8)){text(item.name,L,y,26,500,'#20343e',R-L-300);right(cash(item.price_cents),y,26,600);line(y+18);y+=53;}
 y+=20;
 text('Subtotal',L,y,24,500);right(cash(receipt?.subtotal_cents??order.subtotal_cents??total),y,25,500);y+=42;
 text('Discount'+((receipt?.coupon_code??order.coupon_code)?' ('+(receipt?.coupon_code??order.coupon_code)+')':''),L,y,24);right(cash(receipt?.discount_cents??order.discount_cents??0),y,25);y+=48;
 g.fillStyle='#edf8f3';g.fillRect(L,y-29,R-L,59);text('Test amount captured',L+16,y+9,29,700,'#146e58');g.font='700 32px Arial';g.fillStyle='#146e58';g.textAlign='right';g.fillText(cash(total),R-16,y+9);g.textAlign='left';y+=66;
 if(partner&&order.provider_net_cents!=null){text('Partner earnings (test)',L,y,24,600);right(cash(order.provider_net_cents),y,25,700);y+=42;}
 if(role!=='admin'&&(order.has_before||order.has_after)){
  text('SERVICE EVIDENCE',L,y+22,22,700,'#657680');y+=47;
  const gap=24,ww=(R-L-gap)/2,hh=Math.max(115,Math.min(325,1640-y-43));
  for(const [index,kind] of (['before','after'] as const).entries()){
   const x=L+index*(ww+gap),exists=kind==='before'?order.has_before:order.has_after;
   g.fillStyle='#f0f4f4';g.fillRect(x,y,ww,hh);
   if(exists){const im=await imageFor(order,kind);try{const scale=Math.min(ww/im.width,hh/im.height);g.drawImage(im,x+(ww-im.width*scale)/2,y+(hh-im.height*scale)/2,im.width*scale,im.height*scale);}finally{im.close();}}
   else text('No photo recorded',x+16,y+40,21,400,'#657680',ww-30);
   text(kind==='before'?'Before service':'After service',x,y+hh+31,24,600,'#52636b',ww);
  }
 }
 line(1663);text('AutoGo local evaluation | No real payment was processed.',L,1705,23,500,'#657680');right('1 / 1',1705,23,500,'#657680');
 const jpg=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('PDF image encoding failed')),'image/jpeg',.93));
 const bytes=jpegPdf(new Uint8Array(await jpg.arrayBuffer()),W,H);return new Blob([new Uint8Array(bytes)],{type:'application/pdf'});
}
