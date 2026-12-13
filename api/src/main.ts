import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from "@nestjs/platform-express";
import { json } from 'express';
import type { Request, Response, NextFunction } from 'express';
import { Commerce, CommerceController } from './commerce';
import { Db } from './db';
import { Auth, AuthController } from './auth';
import { Orders, OrderController } from './orders';
import { Live } from './live';
import { DemoRunner } from './demo-runner';
import { PrivateRoute } from './private-route';
import { Platform, PlatformController } from './platform';
import { telemetry } from './telemetry';
import { SafeHttpExceptionFilter } from './safe-http-error';
import { requestRejection, parserRejection, validJsonTree } from './security-policy';
import { Metrics, startMetrics } from './metrics';
import { ServiceOps, ServiceOpsController } from './service-ops';
@Module({controllers:[AuthController,OrderController,CommerceController,PlatformController,ServiceOpsController],providers:[Db,Auth,Orders,Live,Commerce,Platform,PrivateRoute,DemoRunner,ServiceOps]})
class AppModule{}
async function main(){
  if(!process.env.DATABASE_URL)throw new Error('DATABASE_URL required');
  const app=await NestFactory.create<NestExpressApplication>(AppModule,{logger:false,abortOnError:false,bodyParser:false});
  app.getHttpAdapter().getInstance().disable('x-powered-by');
  app.useGlobalFilters(new SafeHttpExceptionFilter());
  const metrics=new Metrics(()=>app.get(Live).connectionCount());
  app.use((req:Request,res:Response,next:NextFunction)=>metrics.observe(req,res,next));
  // Enforce the browser write boundary, independently of session/ownership checks.
  app.use((req:Request,res:Response,next:NextFunction)=>{
    res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
    const denied=requestRejection(req.method,req.headers);
    if(denied)return res.status(denied.status).json({message:denied.message});
    next();
  });
  const small=json({limit:'32kb',inflate:false}),photo=json({limit:'720kb',inflate:false});
  app.use((req:Request,res:Response,next:NextFunction)=>{
    const parse=req.method==='POST'&&/^\/api\/orders\/[0-9a-f-]{36}\/photos\/(before|after)$/i.test(req.path)?photo:small;
    parse(req,res,(error?:unknown)=>{
      if(!error){if(!validJsonTree(req.body))return res.status(400).json({message:'Invalid request structure'});return next();}
      if(res.headersSent||res.destroyed)return;
      const denied=parserRejection(error);
      res.status(denied.status).json({message:denied.message});
    });
  });
  const http=app.getHttpServer() as import('node:http').Server;
  http.headersTimeout=15000;http.requestTimeout=30000;http.keepAliveTimeout=5000;http.maxHeadersCount=100;http.maxRequestsPerSocket=1000;
  app.setGlobalPrefix('api');app.enableShutdownHooks();app.get(Live).attach(app.getHttpServer());await app.listen(3000,'0.0.0.0');
  telemetry.start(); app.getHttpServer().once('close',()=>telemetry.stop());
  if(process.env.AUTOGO_METRICS==='true'){
    const server=await startMetrics(metrics,9464,'0.0.0.0',()=>app.get(ServiceOps).metrics());
    app.getHttpServer().once('close',()=>server.close());
    console.log('Private metrics listener ready on 9464');
  }
}
main().catch(()=>{console.error('AutoGo API failed to start; inspect configuration and database readiness.');process.exit(1);});
