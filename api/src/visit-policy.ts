// Public offer preview has its own validated data, never arbitrary address or access notes.
export const VEHICLE_MAKES=["Alfa Romeo", "Audi", "BMW", "BYD", "Chevrolet", "Citroen", "Cupra", "Dacia", "DS", "Fiat", "Ford", "Geely", "Genesis", "Honda", "Hyundai", "Isuzu", "Jaguar", "Jeep", "Kia", "Land Rover", "Lexus", "Mazda", "Mercedes-Benz", "MG", "MINI", "Mitsubishi", "Nissan", "Opel", "Peugeot", "Polestar", "Renault", "SEAT", "Skoda", "Smart", "Subaru", "Suzuki", "Tesla", "Toyota", "Volkswagen", "Volvo", "XPeng", "Other"] as const;
export function offerPreview(street:string|null,house:unknown,share:unknown,make:unknown){
 if(share!==undefined&&typeof share!=='boolean')throw Error('Choose address sharing');
 if(house!==undefined&&house!==null&&house!==''&&(typeof house!=='string'||!/^\d{1,4}[A-Za-z\u05d0-\u05ea]?$/.test(house.trim())))throw Error('Enter a building number only');
 if(share===true&&(!street||typeof house!=='string'||!house.trim()))throw Error('Street and building number are required to share an address');
 if(make!==undefined&&make!==null&&make!==''&&(typeof make!=='string'||!VEHICLE_MAKES.includes(make as typeof VEHICLE_MAKES[number])))throw Error('Choose a listed vehicle make');
 return {offerAddress:share===true?`${street} ${(house as string).trim()}`:null,vehicleMake:typeof make==='string'&&make?make:null};
}
