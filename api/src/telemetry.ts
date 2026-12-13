import { AsyncLocalStorage } from 'node:async_hooks';
import { randomBytes } from 'node:crypto';
import type { ServerResponse } from 'node:http';

// Explicit, bounded instrumentation. Do not attach SQL, parameters, URLs, cookies,
// names, coordinates, exceptions or request bodies. Trace IDs are generated here.
type Attribute = {key:string;value:{stringValue:string}|{intValue:string}|{boolValue:boolean}};
type Span = {traceId:string;spanId:string;parentSpanId?:string;name:string;kind:number;startTimeUnixNano:string;endTimeUnixNano:string;attributes:Attribute[];status:{code:number}};
type RecordBatch = {spans:Span[];log:string;time:string};
type Context = {traceId:string;spanId:string;root:Root};
type Root = {requestId:string;spans:Span[];closed:boolean;overflow:boolean;allocated:number;errors:Set<string>};
type Transport = (url:string,body:unknown)=>Promise<void>;
const routes = new Set(['health','auth','catalog','quote','available','orders','status','location','photos','receipt','order_detail','booking_tools','account_tools','service_tools','contact_preferences','admin','provider','other']);
const methods = new Set(['GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS','OTHER']);
const childNames = new Set(['db.query','db.transaction','routing.request']);
const MAX_CHILDREN=31, MAX_QUEUE=256, MAX_BATCH=16;
const attr=(key:string,value:string|number|boolean):Attribute=>({key,value:typeof value==='number'?{intValue:String(value)}:typeof value==='boolean'?{boolValue:value}:{stringValue:value}});
const id=()=>randomBytes(8).toString('hex');
const clock=()=>({wall:BigInt(Date.now())*1000000n,mono:process.hrtime.bigint()});
const elapsed=(start:ReturnType<typeof clock>)=>process.hrtime.bigint()-start.mono;
function classify(name:string,error:unknown):string {
 const code=error && typeof error==='object' && 'code' in error ? error.code : undefined;
 if(name==='routing.request')return 'routing_unavailable';
 if(code==='57014'||code==='55P03')return 'database_timeout_or_lock';
 if(code==='23505'||code==='23503'||code==='23514')return 'database_constraint';
 if(code==='40001'||code==='40P01')return 'database_concurrency';
 if(typeof code==='string'&&(/^08[0-9A-Z]{3}$/.test(code)||['ECONNREFUSED','ECONNRESET','ETIMEDOUT','57P01'].includes(code)))return 'database_connection';
 if(error && typeof error==='object' && 'getStatus' in error && typeof error.getStatus==='function')return 'business_rollback';
 return 'database_operation_failed';
}
async function post(url:string,body:unknown){
 const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(2500),redirect:'error'});
 if(!response.ok){await response.body?.cancel();throw Error('telemetry_rejected');}
 // OTLP HTTP may return success with partial rejection. Reject the batch as unconfirmed.
 if(url.endsWith('/v1/traces')){const text=await response.text();const result=(text?JSON.parse(text):{}) as {partialSuccess?:{rejectedSpans?:string|number;errorMessage?:string}};if(Number(result.partialSuccess?.rejectedSpans||0)>0||result.partialSuccess?.errorMessage)throw Error('telemetry_partial');}
 else await response.body?.cancel();
}
export class Telemetry {
 private context=new AsyncLocalStorage<Context>();
 private queue:RecordBatch[]=[];
 private timer?:ReturnType<typeof setInterval>;
 private flushing=false;
 private lost=0;private truncated=0;private traceFailures=0;private logFailures=0;private sent=0;
 constructor(private enabled=false,private send:Transport=post,private write:(line:string)=>void=line=>console.log(line)){}
 start(){if(this.enabled&&!this.timer){this.timer=setInterval(()=>void this.flush(),1000);this.timer.unref();}}
 stop(){if(this.timer)clearInterval(this.timer);this.timer=undefined;}
 request<T>(requestId:string,route:string,method:string,res:ServerResponse,next:()=>T):T{
  if(!this.enabled)return next();
  if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(requestId))throw Error('server-generated UUID required');
  route=routes.has(route)?route:'other';method=methods.has(method)?method:'OTHER';
  const root:Root={requestId,spans:[],closed:false,overflow:false,allocated:0,errors:new Set()};
  const traceId=requestId.replace(/-/g,''),spanId=id(),start=clock();
  const finish=(aborted:boolean)=>{
   if(root.closed)return;root.closed=true;
   const duration=elapsed(start),status=aborted?0:res.statusCode,error=aborted||status>=500;
   const tags=[attr('http.route',route),attr('http.request.method',method),attr('http.response.status_code',status),attr('request.aborted',aborted)];
   const spans=[...root.spans,{traceId,spanId,name:`HTTP ${method} ${route}`,kind:2,startTimeUnixNano:String(start.wall),endTimeUnixNano:String(start.wall+duration),attributes:tags,status:{code:error?2:0}}];
   if(root.overflow)this.truncated++;
   const log=JSON.stringify({timestamp:new Date().toISOString(),level:error?'error':status>=400?'warn':'info',event:'http_request',service:'autogo-api',trace_id:traceId,request_id:requestId,route,method,status,duration_ms:Math.round(Number(duration)/1e6),reason:[...root.errors].join(',')||(aborted?'client_aborted':error?'http_server_error':'none'),spans_truncated:root.overflow});
   // Do not duplicate normal health traffic into Docker logs. All completed requests go to Loki.
   if(error||route!=='health'){try{this.write(log);}catch{/* diagnostics never fail the request */}};
   if(this.queue.length>=MAX_QUEUE){this.lost++;return;}
   this.queue.push({spans,log,time:String(start.wall+duration)});
  };
  res.once('finish',()=>finish(false));res.once('close',()=>finish(!res.writableFinished));
  return this.context.run({traceId,spanId,root},next);
 }
 async span<T>(name:string,fn:()=>Promise<T>):Promise<T>{
  const ctx=this.context.getStore();if(!this.enabled||!ctx||ctx.root.closed||!childNames.has(name))return fn();
  if(ctx.root.allocated>=MAX_CHILDREN){ctx.root.overflow=true;return fn();}
  ctx.root.allocated++;
  const spanId=id(),start=clock();let failure:string|undefined;
  try{return await this.context.run({...ctx,spanId},fn);}
  catch(error){failure=classify(name,error);if(!ctx.root.closed)ctx.root.errors.add(failure);throw error;}
  finally{
   if(!ctx.root.closed){
    ctx.root.spans.push({traceId:ctx.traceId,spanId,parentSpanId:ctx.spanId,name,kind:name==='db.transaction'?1:3,startTimeUnixNano:String(start.wall),endTimeUnixNano:String(start.wall+elapsed(start)),attributes:failure?[attr('error.type',failure)]:[],status:{code:failure?2:0}});
   }
  }
 }
 async flush(){
  if(this.flushing||!this.queue.length)return;
  this.flushing=true;const batch=this.queue.splice(0,MAX_BATCH);
  try{
   const spans=batch.flatMap(b=>b.spans);
   const traces={resourceSpans:[{resource:{attributes:[attr('service.name','autogo-api'),attr('deployment.environment.name','local-demo')]},scopeSpans:[{scope:{name:'autogo-explicit-telemetry',version:'1.0.0'},spans}]}]};
   const logs={streams:[{stream:{service:'autogo-api',environment:'local-demo'},values:batch.sort((a,b)=>BigInt(a.time)<BigInt(b.time)?-1:BigInt(a.time)>BigInt(b.time)?1:0).map(b=>[b.time,b.log])}]};
   const [trace,log]=await Promise.allSettled([Promise.resolve().then(()=>this.send('http://tempo:4318/v1/traces',traces)),Promise.resolve().then(()=>this.send('http://loki:3100/loki/api/v1/push',logs))]);
   if(trace.status==='rejected')this.traceFailures+=batch.length;
   if(log.status==='rejected')this.logFailures+=batch.length;
   if(trace.status==='fulfilled'&&log.status==='fulfilled')this.sent+=batch.length;
  }finally{this.flushing=false;}
 }
 metrics(){return `# TYPE autogo_telemetry_enabled gauge\nautogo_telemetry_enabled ${Number(this.enabled)}\n# TYPE autogo_telemetry_queued gauge\nautogo_telemetry_queued ${this.queue.length}\n# TYPE autogo_telemetry_dropped_total counter\nautogo_telemetry_dropped_total ${this.lost}\n# TYPE autogo_telemetry_truncated_total counter\nautogo_telemetry_truncated_total ${this.truncated}\n# TYPE autogo_telemetry_export_failures_total counter\nautogo_telemetry_export_failures_total{signal="traces"} ${this.traceFailures}\nautogo_telemetry_export_failures_total{signal="logs"} ${this.logFailures}\n# TYPE autogo_telemetry_confirmed_total counter\nautogo_telemetry_confirmed_total ${this.sent}\n`;}
}
export const telemetry=new Telemetry(process.env.AUTOGO_SRE==='true');
