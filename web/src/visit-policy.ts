export const VEHICLE_MAKES=["Alfa Romeo", "Audi", "BMW", "BYD", "Chevrolet", "Citroen", "Cupra", "Dacia", "DS", "Fiat", "Ford", "Geely", "Genesis", "Honda", "Hyundai", "Isuzu", "Jaguar", "Jeep", "Kia", "Land Rover", "Lexus", "Mazda", "Mercedes-Benz", "MG", "MINI", "Mitsubishi", "Nissan", "Opel", "Peugeot", "Polestar", "Renault", "SEAT", "Skoda", "Smart", "Subaru", "Suzuki", "Tesla", "Toyota", "Volkswagen", "Volvo", "XPeng", "Other"] as const;
export const buildingValid=(value:string)=>/^\d{1,4}[A-Za-z\u05d0-\u05ea]?$/.test(value.trim());
export const streetValid=(value:string)=>value.trim().length>=2&&value.trim().length<=80&&/^\p{L}[\p{L}\p{M} .\-'’]*$/u.test(value.trim());
export function splitAddress(value:string){
 const text=value.trim();const m=text.match(/^(.*?)\s+(\d{1,4}[A-Za-z\u05d0-\u05ea]?)$/u)??text.match(/^(\d{1,4}[A-Za-z\u05d0-\u05ea]?)\s+(.+)$/u);
 if(!m)return {publicStreet:streetValid(text)?text:'',houseNumber:''};
 const street=buildingValid(m[1])?m[2]:m[1],house=buildingValid(m[1])?m[1]:m[2];
 return streetValid(street)&&buildingValid(house)?{publicStreet:street,houseNumber:house}:{publicStreet:'',houseNumber:''};
}
export function splitVehicle(value:string){const make=[...VEHICLE_MAKES].sort((a,b)=>b.length-a.length).find(m=>value.toLowerCase()===m.toLowerCase()||value.toLowerCase().startsWith(m.toLowerCase()+' '));return make?{vehicleMake:make,vehicle:value.slice(make.length).trim()}:{vehicleMake:'Other',vehicle:value};}
// One stable record per booking even if a response or UI feed repeats an ID.
export function uniqueBookings<T extends {id:string}>(rows:T[]){return [...new Map(rows.map(o=>[o.id,o])).values()];}
export function durationLabel(minutes:number|null|undefined){if(!minutes||minutes<1)return 'Not estimated';const m=Math.round(minutes);return m>=60?`${Math.floor(m/60)}h${m%60?' '+m%60+'m':''}`:`${m} min`;}
