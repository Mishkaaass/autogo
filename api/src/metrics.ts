import { telemetry } from './telemetry';
import { randomUUID } from 'node:crypto';
import { createServer, type Server, type IncomingMessage, type ServerResponse } from 'node:http';

// Fixed buckets and bounded labels. Never use IDs, URLs, query strings or user data as labels.
const bounds = [0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5];
const routes: [RegExp, string][] = [
  [/^\/api\/health\/?$/, 'health'],
  [/^\/api\/auth\/(login|logout|me|register|activate|reset)\/?$/, 'auth'],
  [/^\/api\/services\/?$/, 'catalog'],
  [/^\/api\/orders\/quote\/?$/, 'quote'],
  [/^\/api\/orders\/available\/?$/, 'available'],
  [/^\/api\/orders\/?$/, 'orders'],
  [/^\/api\/orders\/[0-9a-f-]{36}\/status\/?$/i, 'status'],
  [/^\/api\/orders\/[0-9a-f-]{36}\/location\/?$/i, 'location'],
  [/^\/api\/orders\/[0-9a-f-]{36}\/photos(?:\/(?:before|after))?\/?$/i, 'photos'],
  [/^\/api\/orders\/[0-9a-f-]{36}\/receipt\/?$/i, 'receipt'],
  [/^\/api\/orders\/[0-9a-f-]{36}\/(?:events|review|payment)\/?$/i, 'order_detail'],
  [/^\/api\/orders\/[0-9a-f-]{36}\/(messages|route|match)\/?$/i, 'booking_tools'],
  [/^\/api\/(garage|inbox)(?:\/[a-z0-9_/-]+)?$/i, 'account_tools'],
  [/^\/api\/orders\/[0-9a-f-]{36}\/(contact|support)\/?$/i, 'service_tools'],
  [/^\/api\/contact\/preferences\/?$/, 'contact_preferences'],
  [/^\/api\/admin\/[a-z_/-]{1,60}$/i, 'admin'],
  [/^\/api\/provider\/[a-z_/-]{1,60}$/i, 'provider'],
];
export function routeLabel(url: string): string {
  const path = url.split('?', 1)[0];
  return routes.find(([pattern]) => pattern.test(path))?.[1] ?? 'other';
}
export function methodLabel(method: string): string {
  return ['GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS'].includes(method) ? method : 'OTHER';
}
export function statusLabel(status: number, aborted = false): string {
  return aborted ? 'aborted' : status >= 100 && status < 600 ? `${Math.floor(status / 100)}xx` : 'other';
}
type Counter = {method:string; route:string; status:string; count:number};
type Histogram = {route:string; count:number; sum:number; buckets:number[]};
export class Metrics {
  private counters = new Map<string, Counter>();
  private histograms = new Map<string, Histogram>();
  private active = 0;
  // These are security-relevant HTTP outcomes, not proof of attacks.
  private security = new Map<string,number>();
  private readonly started = process.uptime();
  constructor(private readonly socketCount: () => number = () => 0) {}
  observe(req: IncomingMessage, res: ServerResponse, next: () => void) {
    const route = routeLabel(req.url ?? '');
    const method = methodLabel(req.method ?? '');
    const start = process.hrtime.bigint();
    const requestId = randomUUID();
    res.setHeader('X-Request-ID',requestId);
    this.active++;
    let done = false;
    const record = (aborted: boolean) => {
      if(done) return;
      done = true; this.active--;
      const duration = Number(process.hrtime.bigint() - start) / 1e9;
      const status = statusLabel(res.statusCode, aborted);
      const key = `${method}/${route}/${status}`;
      let counter = this.counters.get(key);
      if(!counter) { counter = {method,route,status,count:0}; this.counters.set(key,counter); }
      counter.count++;
      if(!aborted&&[400,401,403,405,413,415,429].includes(res.statusCode)){const label=String(res.statusCode);this.security.set(label,(this.security.get(label)??0)+1);}
      let hist = this.histograms.get(route);
      if(!hist) { hist = {route,count:0,sum:0,buckets:bounds.map(() => 0)}; this.histograms.set(route,hist); }
      hist.count++; hist.sum += duration;
      bounds.forEach((bound,i) => { if(duration <= bound) hist!.buckets[i]++; });
      if(status === '5xx') console.warn(JSON.stringify({event:'http_server_error',request_id:requestId,route,method,status,http_status:res.statusCode, duration_ms:Math.round(duration*1000)}));
    };
    res.once('finish', () => record(false));
    res.once('close', () => record(!res.writableFinished));
    telemetry.request(requestId,route,method,res,next);
  }
  render(): string {
    const lines = [
      '# HELP autogo_http_requests_total Completed or aborted HTTP requests.',
      '# TYPE autogo_http_requests_total counter',
    ];
    for(const c of this.counters.values()) lines.push(`autogo_http_requests_total{method="${c.method}",route="${c.route}",status="${c.status}"} ${c.count}`);
    lines.push('# HELP autogo_http_request_duration_seconds HTTP request duration in seconds.', '# TYPE autogo_http_request_duration_seconds histogram');
    for(const h of this.histograms.values()) {
      bounds.forEach((bound,i) => lines.push(`autogo_http_request_duration_seconds_bucket{route="${h.route}",le="${bound}"} ${h.buckets[i]}`));
      lines.push(`autogo_http_request_duration_seconds_bucket{route="${h.route}",le="+Inf"} ${h.count}`, `autogo_http_request_duration_seconds_sum{route="${h.route}"} ${h.sum}`, `autogo_http_request_duration_seconds_count{route="${h.route}"} ${h.count}`);
    }
    lines.push('# TYPE autogo_http_in_flight gauge', `autogo_http_in_flight ${this.active}`,
      '# TYPE autogo_websocket_connections gauge', `autogo_websocket_connections ${this.socketCount()}`,
      '# TYPE autogo_process_resident_memory_bytes gauge', `autogo_process_resident_memory_bytes ${process.memoryUsage().rss}`,
      '# TYPE autogo_process_uptime_seconds gauge', `autogo_process_uptime_seconds ${process.uptime()-this.started}`);
    lines.push('# HELP autogo_security_http_outcomes_total Security-relevant HTTP responses observed by API. Not confirmed attacks.', '# TYPE autogo_security_http_outcomes_total counter');
    for(const code of [400,401,403,405,413,415,429])lines.push(`autogo_security_http_outcomes_total{code="${code}"} ${this.security.get(String(code))??0}`);
    return lines.join('\n')+'\n'+telemetry.metrics();
  }
}
// Separate private listener. The public Nginx reverse proxy never forwards to this port.
export function startMetrics(metrics: Metrics, port = 9464, host = '0.0.0.0', additional:()=>Promise<string> = async()=> ''): Promise<Server> {
  const server = createServer({requestTimeout:5000,headersTimeout:5000}, async (req,res) => {
    res.setHeader('Cache-Control','no-store');
    if(req.method !== 'GET' || req.url !== '/metrics') { res.writeHead(404); res.end(); return; }
    res.writeHead(200, {'Content-Type':'text/plain; version=0.0.4; charset=utf-8'});
    try { res.end(metrics.render()+await additional()); } catch { res.end(metrics.render()); }
  });
  server.keepAliveTimeout=1000;
  server.maxConnections=16;
  return new Promise((resolve,reject) => { server.once('error',reject); server.listen(port,host,() => {server.removeListener('error',reject);resolve(server);}); });
}
