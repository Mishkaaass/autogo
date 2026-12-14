// Presentation-only role selection. Server-side authorization is unchanged.
export type MobileRole='customer'|'provider';
export function mobileRole(search:string):MobileRole|null {
  const values=new URLSearchParams(search).getAll('mobile');
  return values.length===1&&(values[0]==='customer'||values[0]==='provider')?values[0]:null;
}
export function mobileAllows(expected:MobileRole|null,actual:string):boolean {
  return expected===null||expected===actual;
}
export function mobileName(role:MobileRole|null):string {
  return role==='provider'?'AutoGo Partner':role==='customer'?'AutoGo Customer':'AutoGo';
}
export function demoAccounts(role:MobileRole|null):string[][] {
  const accounts=[['Customer','customer'],['Partner 1','provider'],['Partner 2','provider2'],['Operations','admin']];
  return role==='customer'?accounts.slice(0,1):role==='provider'?accounts.slice(1,3):accounts;
}
