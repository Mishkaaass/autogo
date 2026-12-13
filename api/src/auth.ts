import { Injectable, OnModuleInit, UnauthorizedException, ForbiddenException, BadRequestException, HttpException, Controller, Post, Get, Body, Req, Res } from '@nestjs/common';
import { randomBytes, createHash, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { Request, Response } from 'express';
import { Db } from './db';
import { Role } from './domain';
import { body, text } from './input';
import { uniqueSessionCookie } from './security-policy';
import { AttemptGuard, normalizeEmail, strongPassword } from './platform-policy';
const derive=promisify(scrypt);
const COOKIE='autogo_session';
const TTL=8*60*60;
export type User={id:string;email:string;name:string;role:Role};
const hashToken=(s:string)=>createHash('sha256').update(s).digest('hex');
async function passwordHash(password:string,salt=randomBytes(16).toString('hex')) {
  return salt+':'+(await derive(password,salt,64) as Buffer).toString('hex');
}
function token(req:Pick<Request,'headers'>): string | undefined {
  return uniqueSessionCookie(req.headers.cookie,COOKIE);
}
@Injectable()
export class Auth implements OnModuleInit {
  private readonly globalAttempts=new AttemptGuard(60,60000,1);
  private readonly accountAttempts=new AttemptGuard(8,60000,4096);
  private hashing=0;
  constructor(private readonly db:Db){}
  private guard(email:string){if(!this.globalAttempts.allow('auth')||!this.accountAttempts.allow(email))throw new HttpException('Too many attempts. Try again in one minute.',429);}
  private async derive(password:string,salt?:string){if(this.hashing>=4)throw new HttpException('Authentication busy; retry shortly.',429);this.hashing++;try{return await passwordHash(password,salt);}finally{this.hashing--;}}
  async register(raw:unknown){
    const b=body(raw,['name','email','password','role']);let email:string,password:string;
    try{email=normalizeEmail(b.email);password=strongPassword(b.password);}catch(e){throw new BadRequestException((e as Error).message);}
    if(email.endsWith('@autogo.test')||(b.role!=='customer'&&b.role!=='provider'))throw new BadRequestException('Choose a non-demo email and customer or partner role');
    const name=text(b.name,2,80);this.guard(email);const hash=await this.derive(password);
    await this.db.tx(async c=>{const r=await c.query<{id:string}>('INSERT INTO users(email,name,role,password_hash) VALUES($1,$2,$3,$4) ON CONFLICT(email) DO NOTHING RETURNING id',[email,name,b.role,hash]);if(r.rows[0]&&b.role==='provider')await c.query('INSERT INTO partner_profiles(user_id) VALUES($1)',[r.rows[0].id]);});
    return {ok:true,message:'If registration is new, ask the local operator for an activation code.'};
  }
  async activate(raw:unknown){
    const b=body(raw,['email','code']);let email:string;try{email=normalizeEmail(b.email);}catch{throw new BadRequestException('Invalid activation');}
    if(typeof b.code!=='string'||! /^[a-f0-9]{64}$/.test(b.code))throw new BadRequestException('Invalid activation code');this.guard(email);
    await this.db.tx(async c=>{const r=await c.query<{user_id:string}>(`DELETE FROM account_activation a USING users u WHERE a.user_id=u.id AND u.email=$1 AND u.verified_at IS NULL AND a.token_hash=$2 AND a.expires_at>now() RETURNING a.user_id`,[email,hashToken(b.code as string)]);if(!r.rows[0])throw new BadRequestException('Invalid or expired activation');await c.query('UPDATE users SET verified_at=now() WHERE id=$1',[r.rows[0].user_id]);});return {ok:true};
  }
  async reset(raw:unknown){
    const b=body(raw,['email','code','password']);let email:string,password:string;
    try{email=normalizeEmail(b.email);password=strongPassword(b.password);}catch(e){throw new BadRequestException((e as Error).message);}
    if(email.endsWith('@autogo.test')||typeof b.code!=='string'||! /^[a-f0-9]{64}$/.test(b.code))throw new BadRequestException('Invalid or expired reset');
    this.guard(email);const digest=hashToken(b.code),hash=await this.derive(password);
    await this.db.tx(async c=>{
      const user=(await c.query<{id:string}>("SELECT id FROM users WHERE email=$1 AND role IN ('customer','provider') AND verified_at IS NOT NULL FOR UPDATE",[email])).rows[0];
      if(!user)throw new BadRequestException('Invalid or expired reset');
      const reset=await c.query('DELETE FROM password_reset WHERE user_id=$1 AND token_hash=$2 AND expires_at>now() RETURNING user_id',[user.id,digest]);
      if(!reset.rowCount)throw new BadRequestException('Invalid or expired reset');
      await c.query('UPDATE users SET password_hash=$2 WHERE id=$1',[user.id,hash]);
      await c.query('DELETE FROM sessions WHERE user_id=$1',[user.id]);
    });return {ok:true};
  }
  async onModuleInit(){
    // This phase is intentionally demo-only, with explicit startup opt-in.
    const password=process.env.DEMO_PASSWORD;
    if(process.env.DEMO_MODE!=='true'||!password||password.length<16) throw new Error('Local demo requires DEMO_MODE=true and a strong generated DEMO_PASSWORD');
    for(const [email,name,role] of [['customer@autogo.test','Alex Morgan','customer'],['provider@autogo.test','Jordan Lee','provider'],['provider2@autogo.test','Taylor Kim','provider'],['admin@autogo.test','Operations Admin','admin']]) {
      const hash=await passwordHash(password);
      await this.db.query('INSERT INTO users(email,name,role,password_hash,verified_at) VALUES($1,$2,$3,$4,now()) ON CONFLICT(email) DO NOTHING',[email,name,role,hash]);
    }
    await this.db.query("INSERT INTO partner_profiles(user_id,approved) SELECT id,true FROM users WHERE role='provider' AND email IN ('provider@autogo.test','provider2@autogo.test') ON CONFLICT DO NOTHING");
    await this.db.query('DELETE FROM sessions WHERE expires_at <= now()');
  }
  async user(req:Pick<Request,'headers'>,roles?:Role[]):Promise<User>{
    const t=token(req); if(!t) throw new UnauthorizedException('Sign in required');
    const {rows}=await this.db.query<User>('SELECT u.id,u.email,u.name,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now() AND u.verified_at IS NOT NULL',[hashToken(t)]);
    const u=rows[0]; if(!u) throw new UnauthorizedException('Session expired');
    if(roles&&!roles.includes(u.role)) throw new ForbiddenException('Role not permitted');
    return u;
  }
  async login(req:Request,res:Response,raw:unknown){
    const b=body(raw,['email','password']); const email=text(b.email,3,200).toLowerCase();
    if(typeof b.password!=='string'||b.password.length<1||b.password.length>200) throw new BadRequestException('Invalid credentials');
    this.guard(email);
    const {rows}=await this.db.query<User & {password_hash:string;verified_at:Date|null}>('SELECT id,email,name,role,password_hash,verified_at FROM users WHERE email=$1',[email]);
    const row=rows[0]; const stored=row?.password_hash ?? '00000000000000000000000000000000:'+ '0'.repeat(128);
    const computed=await this.derive(b.password,stored.split(':')[0]);
    if(computed.length!==stored.length||!timingSafeEqual(Buffer.from(computed),Buffer.from(stored))||!row||!row.verified_at) throw new UnauthorizedException('Invalid credentials');
    const fresh=randomBytes(32).toString('hex'); const old=token(req);
    await this.db.tx(async c=>{ const locked=(await c.query<{password_hash:string}>('SELECT password_hash FROM users WHERE id=$1 FOR UPDATE',[row.id])).rows[0];if(locked?.password_hash!==stored)throw new UnauthorizedException('Invalid credentials'); if(old) await c.query('DELETE FROM sessions WHERE token_hash=$1',[hashToken(old)]); await c.query('DELETE FROM sessions WHERE expires_at<=now()'); await c.query('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+$3*interval \'1 second\')',[hashToken(fresh),row.id,TTL]); });
    res.cookie(COOKIE,fresh,{httpOnly:true,sameSite:'strict',secure:false,path:'/api',maxAge:TTL*1000});
    return {id:row.id,email:row.email,name:row.name,role:row.role};
  }
  async logout(req:Request,res:Response){const t=token(req);if(t) await this.db.query('DELETE FROM sessions WHERE token_hash=$1',[hashToken(t)]);res.clearCookie(COOKIE,{httpOnly:true,sameSite:'strict',path:'/api'});return {ok:true};}
}
@Controller('auth')
export class AuthController {
  constructor(private readonly auth:Auth){}
  @Post('reset') reset(@Body() data:unknown){return this.auth.reset(data);}
  @Post('register') register(@Body() data:unknown){return this.auth.register(data);}
  @Post('activate') activate(@Body() data:unknown){return this.auth.activate(data);}
  @Post('login') login(@Req() req:Request,@Res({passthrough:true}) res:Response,@Body() data:unknown){return this.auth.login(req,res,data);}
  @Get('me') me(@Req() req:Request){return this.auth.user(req);}
  @Post('logout') logout(@Req() req:Request,@Res({passthrough:true}) res:Response){return this.auth.logout(req,res);}
}
