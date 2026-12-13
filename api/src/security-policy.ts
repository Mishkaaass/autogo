// Local-demo HTTP boundary. Authentication and object ownership remain separate.
// No secret, payload, Origin value or raw parser error is ever logged here.
type HeaderMap = Record<string, string | string[] | undefined>;
type Rejection = {status: number; message: string};
const safe = new Set(['GET', 'HEAD', 'OPTIONS']);
const writes = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const forbidden = {status:403,message:'Request origin not permitted'};
export function localOrigin(origin: unknown, host: unknown): boolean {
  if(typeof origin!=='string'||typeof host!=='string') return false;
  try {
    const u=new URL(origin);
    return u.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(u.hostname)&&origin===u.origin&&u.host===host;
  }catch{return false;}
}
export function requestRejection(method: string, h: HeaderMap): Rejection | undefined {
  // Reject ambiguous framing even if a proxy forwards an unexpected combination.
  const length=h['content-length'],transfer=h['transfer-encoding'];
  if((length!==undefined&&(typeof length!=='string'||!/^\d{1,9}$/.test(length)))||(transfer!==undefined&&(transfer!=='chunked'||length!==undefined)))return {status:400,message:'Invalid request framing'};
  const hasBody=transfer!==undefined||(typeof length==='string'&&Number(length)>0);
  if(safe.has(method))return hasBody?{status:400,message:'Unexpected request body'}:undefined;
  if(!writes.has(method))return {status:405,message:'Method not allowed'};
  if(h['x-autogo-request']!=='1')return {status:403,message:'Request header required'};
  // Native CLI tests omit browser headers. If present, they must agree with the local origin.
  if(h.origin!==undefined&&!localOrigin(h.origin,h.host))return forbidden;
  if(h['sec-fetch-site']!==undefined&&h['sec-fetch-site']!=='same-origin'&&h['sec-fetch-site']!=='none')return forbidden;
  // No compressed request bodies: prevent decompression abuse and unexpected parser behavior.
  if(h['content-encoding']!==undefined&&h['content-encoding']!=='identity')return {status:415,message:'Unsupported content encoding'};
  if(hasBody&&(typeof h['content-type']!=='string'||!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(h['content-type'])))return {status:415,message:'Expected JSON request'};
}
export function parserRejection(error: unknown): Rejection {
  // Never echo body-parser's message/body/stack, which can contain request input.
  const kind=error&&typeof error==='object'&&'type' in error?error.type:undefined;
  if(kind==='entity.too.large')return {status:413,message:'Request body too large'};
  if(kind==='encoding.unsupported'||kind==='charset.unsupported')return {status:415,message:'Unsupported request encoding'};
  if(kind==='entity.parse.failed'||kind==='request.aborted'||kind==='request.size.invalid'||kind==='entity.verify.failed')return {status:400,message:'Invalid request body'};
  return {status:500,message:'Request processing failed'};
}

// Defense at the JSON boundary, not a substitute for per-endpoint field validation.
export function validJsonTree(value:unknown):boolean {
  if(value===undefined)return true;
  const stack:[unknown,number][]=[[value,0]];
  let nodes=0;
  while(stack.length){
    const [v,depth]=stack.pop()!;
    if(++nodes>2048||depth>12)return false;
    if(v===null||typeof v==='string'||typeof v==='boolean')continue;
    if(typeof v==='number'){if(!Number.isFinite(v))return false;continue;}
    if(typeof v!=='object')return false;
    if(Array.isArray(v)){if(v.length>256)return false;for(const x of v)stack.push([x,depth+1]);continue;}
    if(Object.getPrototypeOf(v)!==Object.prototype&&Object.getPrototypeOf(v)!==null)return false;
    const entries=Object.entries(v);if(entries.length>128)return false;
    for(const [k,x] of entries){if(['__proto__','prototype','constructor'].includes(k)||k.length>128)return false;stack.push([x,depth+1]);}
  }
  return true;
}
export function uniqueSessionCookie(raw:unknown,name:string):string|undefined {
  if(typeof raw!=='string'||raw.length>8192)return undefined;
  const matches=raw.split(';').map(s=>s.trim()).filter(s=>s.startsWith(name+'='));
  if(matches.length!==1)return undefined;
  const value=matches[0].slice(name.length+1);return /^[a-f0-9]{64}$/.test(value)?value:undefined;
}
