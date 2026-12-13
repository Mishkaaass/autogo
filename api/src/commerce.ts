import { Injectable, Controller, Get, Post, Req, Res, Param, Body, BadRequestException, NotFoundException, ConflictException } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Auth, User } from './auth';
import { Db } from './db';
import { Live } from './live';
import { body, uuid } from './input';
import {normalizeJpeg} from './photo-codec';
import {workDecision} from './work-policy';
import { canReadPhoto, canUploadPhoto, photoKind, MAX_PHOTO_BYTES } from './commerce-policy';
import type { OrderState } from './domain';
@Injectable()
export class Commerce {
  constructor(private readonly db:Db,private readonly live:Live){}
  async upload(u:User,id:string,kind:string,raw:unknown){
    if(!photoKind(kind))throw new BadRequestException('Unknown photo type');
    const b=body(raw,['jpeg']);const value=b.jpeg;
    if(typeof value!=='string'||value.length>4*Math.ceil(MAX_PHOTO_BYTES/3)||value.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(value))throw new BadRequestException('Invalid JPEG or file too large');
    const bytes=Buffer.from(value,'base64');
    if(bytes.length<4||bytes.length>MAX_PHOTO_BYTES||bytes[0]!==255||bytes[1]!==216||bytes[bytes.length-2]!==255||bytes[bytes.length-1]!==217||bytes.toString('base64')!==value)throw new BadRequestException('Expected a JPEG up to 512 KiB');
    const permitted=await this.db.query<OrderState>('SELECT customer_id,provider_id,status FROM orders WHERE id=$1',[id]);
    const candidate=permitted.rows[0];if(!candidate||candidate.provider_id!==u.id)throw new NotFoundException();
    if(!canUploadPhoto(candidate,u))throw new ConflictException('Photos can be uploaded only during service');
    let cleaned:Buffer;try{cleaned=await normalizeJpeg(bytes);}catch{throw new BadRequestException('Invalid or unsupported JPEG');}
    const customer=await this.db.tx(async c=>{
      const {rows}=await c.query<OrderState&{work_started_at:Date|null;work_finished_at:Date|null}>('SELECT customer_id,provider_id,status,work_started_at,work_finished_at FROM orders WHERE id=$1 FOR UPDATE',[id]);const o=rows[0];
      if(!o||o.provider_id!==u.id)throw new NotFoundException();
      if(!canUploadPhoto(o,u))throw new ConflictException('Photos can be uploaded only during service');
      const photos=await c.query<{kind:string}>('SELECT kind FROM service_photos WHERE order_id=$1',[id]);
      if(workDecision({...o,has_before:photos.rows.some(p=>p.kind==='before'),has_after:photos.rows.some(p=>p.kind==='after')},kind)!=='ok')throw new ConflictException(kind==='before'?'Before photo is locked once work starts':'Finish work before taking the after photo');
      await c.query('INSERT INTO service_photos(order_id,kind,content) VALUES($1,$2,$3) ON CONFLICT(order_id,kind) DO UPDATE SET content=EXCLUDED.content,uploaded_at=now()',[id,kind,cleaned]);return o.customer_id;
    });this.live.invalidate({ids:[customer,u.id]});return {ok:true};
  }
  async photo(u:User,id:string,kind:string){
    if(!photoKind(kind))throw new NotFoundException();
    const {rows}=await this.db.query<OrderState&{content:Buffer}>('SELECT o.customer_id,o.provider_id,o.status,p.content FROM service_photos p JOIN orders o ON o.id=p.order_id WHERE p.order_id=$1 AND p.kind=$2',[id,kind]);
    const row=rows[0];if(!row||!canReadPhoto(row,u))throw new NotFoundException();return row.content;
  }
  async receipt(u:User,id:string){
    const {rows}=await this.db.query(`SELECT o.customer_id,o.service_id,COALESCE((SELECT string_agg(i.name, ' + ' ORDER BY i.service_id) FROM order_items i WHERE i.order_id=o.id),s.name) AS service_name,COALESCE(o.subtotal_cents,o.price_cents) AS subtotal_cents,COALESCE(o.discount_cents,0) AS discount_cents,o.coupon_code,p.reference,p.amount_cents,p.currency,p.status,p.settled_at FROM payments p JOIN orders o ON o.id=p.order_id JOIN services s ON s.id=o.service_id WHERE p.order_id=$1`,[id]);const p=rows[0];
    if(!p||!(u.role==='admin'||(u.role==='customer'&&p.customer_id===u.id)))throw new NotFoundException();
    if(p.status!=='captured')throw new ConflictException('No captured test payment');
    return {order_id:id,reference:p.reference,service_name:p.service_name,subtotal_cents:p.subtotal_cents,discount_cents:p.discount_cents,coupon_code:p.coupon_code,amount_cents:p.amount_cents,currency:p.currency,settled_at:p.settled_at,mode:'simulation',document_type:'test_receipt'};
  }
}
@Controller('orders')
export class CommerceController {
  constructor(private readonly auth:Auth,private readonly commerce:Commerce){}
  @Post(':id/photos/:kind') async upload(@Req() r:Request,@Param('id') id:string,@Param('kind') kind:string,@Body() data:unknown){return this.commerce.upload(await this.auth.user(r,['provider']),uuid(id),kind,data);}
  @Get(':id/photos/:kind') async photo(@Req() r:Request,@Param('id') id:string,@Param('kind') kind:string,@Res() res:Response){const data=await this.commerce.photo(await this.auth.user(r),uuid(id),kind);res.type('image/jpeg');res.setHeader('Content-Disposition','inline; filename="service-photo.jpg"');res.send(data);}
  @Get(':id/receipt') async receipt(@Req() r:Request,@Param('id') id:string){return this.commerce.receipt(await this.auth.user(r),uuid(id));}
}
