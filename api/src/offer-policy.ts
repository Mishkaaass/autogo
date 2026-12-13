export const VEHICLE_TYPES=['compact','sedan','suv','van','pickup','other'] as const;
export type VehicleType=typeof VEHICLE_TYPES[number];
export function offerDetails(street:unknown,vehicle:unknown):{publicStreet:string|null;vehicleType:VehicleType|null}{
 let publicStreet:string|null=null,vehicleType:VehicleType|null=null;
 if(street!==undefined&&street!==null&&street!==''){
  if(typeof street!=='string')throw Error('Enter a public street or landmark name only');
  const s=street.trim().normalize('NFC');
  if(s.length<2||s.length>80||!/^\p{L}[\p{L}\p{M} .\-'’]*$/u.test(s))throw Error('Public street: use letters only, no house numbers, phone numbers or access codes');
  publicStreet=s;
 }
 if(vehicle!==undefined&&vehicle!==null&&vehicle!==''){
  if(typeof vehicle!=='string'||!VEHICLE_TYPES.includes(vehicle as VehicleType))throw Error('Choose a valid vehicle type');
  vehicleType=vehicle as VehicleType;
 }
 return {publicStreet,vehicleType};
}
