import type { Role } from './domain';
export type Audience = { ids: string[]; available?: boolean };
export function receives(user:{id:string;role:Role}, audience:Audience):boolean {
  return user.role==='admin' || audience.ids.includes(user.id) || (user.role==='provider' && audience.available===true);
}
// The application is deliberately bound to loopback for this phase.
export function validOrigin(origin:string|undefined, host:string|undefined):boolean {
  if (!origin || !host) return false;
  try {
    const url=new URL(origin);
    return url.protocol==='http:' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname) && url.host===host && origin===url.origin;
  } catch {return false;}
}
