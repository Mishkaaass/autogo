import type {Pin} from './route';
export type AddressRow=[string,string,string,number,number];
export type VehicleCatalog=Record<string,string[]>;
const FALLBACK:VehicleCatalog={
 'Alfa Romeo':['Giulia','Giulietta','Stelvio','Tonale','MiTo','159','Junior'],
 Audi:['A1','A3','A4','A5','A6','A7','A8','Q2','Q3','Q4 e-tron','Q5','Q7','Q8','e-tron','TT','RS3','RS6'],
 BMW:['1 Series','2 Series','3 Series','4 Series','5 Series','6 Series','7 Series','8 Series','X1','X2','X3','X4','X5','X6','X7','i3','i4','i5','i7','iX','iX1','iX2','M2','M3','M4','M5','Z4'],
 BYD:['Atto 3','Dolphin','Seal','Seal U','Sealion 7','Han','Tang','Seagull','Dolphin Surf'],
 Chevrolet:['Spark','Aveo','Cruze','Malibu','Impala','Trax','Trailblazer','Equinox','Traverse','Tahoe','Silverado','Camaro','Bolt EV','Orlando','Captiva'],
 Citroen:['C1','C2','C3','C3 Aircross','C4','C4 Cactus','C4 Picasso','C5','C5 Aircross','C5 X','Berlingo','Jumpy','Jumper','Ami','ë-C4'],
 Cupra:['Born','Formentor','Leon','Ateca','Tavascan','Terramar'],
 Dacia:['Sandero','Logan','Duster','Jogger','Spring','Dokker','Lodgy','Bigster'],DS:['DS 3','DS 4','DS 5','DS 7','DS 9'],
 Fiat:['500','500X','500L','Panda','Punto','Grande Punto','Tipo','Doblo','Fiorino','Ducato','600'],
 Ford:['Fiesta','Focus','Mondeo','Fusion','Puma','EcoSport','Kuga','Escape','Edge','Explorer','Mustang','Mustang Mach-E','Ranger','F-150','Transit','Tourneo'],
 Geely:['Geometry C','Coolray','Emgrand','EX5','Starray'],Genesis:['G70','G80','G90','GV60','GV70','GV80'],
 Honda:['Jazz','Fit','Civic','Accord','City','HR-V','CR-V','ZR-V','e:Ny1','Insight','Odyssey','Pilot','FR-V'],
 Hyundai:['i10','i20','i25','i30','i35','i40','Accent','Elantra','Sonata','Bayon','Venue','Kona','Tucson','Santa Fe','Palisade','Ioniq','Ioniq 5','Ioniq 6','Ioniq 9','Getz','Matrix','Staria','H-1'],
 Isuzu:['D-Max','MU-X','Trooper'],Jaguar:['XE','XF','XJ','F-Type','E-Pace','F-Pace','I-Pace','X-Type','S-Type'],
 Jeep:['Renegade','Compass','Cherokee','Grand Cherokee','Wrangler','Avenger','Gladiator'],
 Kia:['Picanto','Rio','Ceed','Cerato','Forte','Stonic','Soul','Niro','Sportage','Sorento','Carens','Carnival','Optima','K5','EV3','EV5','EV6','EV9','Stinger','XCeed','Seltos'],
 'Land Rover':['Defender','Discovery','Discovery Sport','Freelander','Range Rover','Range Rover Sport','Range Rover Evoque','Range Rover Velar'],
 Lexus:['CT','IS','ES','GS','LS','LBX','UX','NX','RX','RZ','GX','LX','RC','LC'],
 Mazda:['Mazda 2','Mazda 3','Mazda 5','Mazda 6','CX-3','CX-30','CX-5','CX-50','CX-60','CX-7','CX-9','CX-90','MX-5','MX-30','BT-50','Demio'],
 'Mercedes-Benz':['A-Class','B-Class','C-Class','E-Class','S-Class','CLA','CLS','CLE','GLA','GLB','GLC','GLE','GLS','G-Class','EQA','EQB','EQC','EQE','EQS','V-Class','Vito','Sprinter','SL','SLK'],
 MG:['MG3','MG4','MG5','ZS','ZS EV','HS','EHS','Marvel R','Cyberster','MG S5 EV'],
 MINI:['Cooper','One','Clubman','Countryman','Paceman','Aceman','Convertible'],
 Mitsubishi:['Space Star','Attrage','Lancer','Galant','ASX','Eclipse Cross','Outlander','Pajero','L200','Triton','Grandis','Colt'],
 Nissan:['Micra','Note','Almera','Tiida','Sentra','Juke','Qashqai','X-Trail','Ariya','Leaf','Navara','Patrol','Pathfinder','Maxima','Murano','NV200','Townstar'],
 Opel:['Adam','Karl','Corsa','Astra','Insignia','Mokka','Crossland','Grandland','Zafira','Meriva','Combo','Vivaro','Movano','Frontera'],
 Peugeot:['107','108','206','207','208','307','308','407','408','508','2008','3008','5008','Partner','Rifter','Expert','Boxer','RCZ'],
 Polestar:['1','2','3','4'],Renault:['Twingo','Clio','Megane','Fluence','Laguna','Captur','Kadjar','Austral','Arkana','Scenic','Grand Scenic','Espace','Koleos','Zoe','Megane E-Tech','Kangoo','Trafic','Master','5 E-Tech','Symbioz'],
 SEAT:['Mii','Ibiza','Leon','Toledo','Arona','Ateca','Tarraco','Altea','Alhambra'],Skoda:['Citigo','Fabia','Rapid','Scala','Octavia','Superb','Kamiq','Karoq','Kodiaq','Enyaq','Elroq','Roomster','Yeti'],
 Smart:['Fortwo','Forfour','#1','#3','#5'],Subaru:['Impreza','XV','Crosstrek','Forester','Outback','Legacy','Levorg','BRZ','WRX','Solterra','B9 Tribeca','Justy'],
 Suzuki:['Alto','Celerio','Splash','Swift','Baleno','Ignis','SX4','S-Cross','Vitara','Grand Vitara','Jimny','Across','Swace'],
 Tesla:['Model 3','Model Y','Model S','Model X','Cybertruck'],
 Toyota:['Aygo','Aygo X','Yaris','Yaris Cross','Corolla','Corolla Cross','Auris','C-HR','Camry','Prius','Prius Plus','RAV4','Highlander','Land Cruiser','Hilux','Proace','Verso','Avensis','bZ4X','GR86','Supra'],
 Volkswagen:['Up!','Polo','Golf','Jetta','Passat','Arteon','T-Cross','T-Roc','Taigo','Tiguan','Touareg','Touran','Sharan','Caddy','Transporter','Multivan','Crafter','ID.3','ID.4','ID.5','ID.7','ID. Buzz','Amarok','Beetle'],
 Volvo:['C30','C40','EC40','EX30','EX40','EX90','S40','S60','S80','S90','V40','V50','V60','V70','V90','XC40','XC60','XC70','XC90'],
 XPeng:['G6','G9','P5','P7','P7+','X9'],Other:[]
};
export function modelOptions(make:string,catalog:VehicleCatalog={}):string[]{
 const external=Object.hasOwn(catalog,make)&&Array.isArray(catalog[make])?catalog[make]:[];
 const fallback=Object.hasOwn(FALLBACK,make)?FALLBACK[make]:[];
 const unique=new Map<string,string>();
 for(const value of [...fallback,...external])if(typeof value==='string'&&value.trim().length>0&&value.trim().length<=55)unique.set(value.trim().toLocaleLowerCase(),value.trim());
 return [...unique.values()].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true,sensitivity:'base'}));
}
export function normalizeStreet(s:string){return s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/^(רחוב|רח['׳])\s+/u,'').replace(/\b(street|st|road|rd|avenue|ave|boulevard|blvd)\.?$/u,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();}
export function lookupAddress(rows:AddressRow[],area:string,street:string,house:string,center:Pin):Pin|null{
 const target=normalizeStreet(street),number=house.trim().normalize('NFC').toLowerCase();
 if(!target||!number||!center)return null;
 const matches:Pin[]=[];
 for(const row of rows){
  if(!Array.isArray(row)||row.length!==5)continue;
  const [city,name,n,lng,lat]=row;
  if(city!==area||name!==target||n!==number||!Number.isFinite(lng)||!Number.isFinite(lat)||Math.abs(lng-center[0])>.12||Math.abs(lat-center[1])>.12)continue;
  matches.push([lng,lat]);
 }
 if(!matches.length)return null;
 const first=matches[0];
 if(matches.some(p=>Math.hypot((p[0]-first[0])*.85,p[1]-first[1])>.00035))return null;
 return [Number(first[0].toFixed(6)),Number(first[1].toFixed(6))];
}
async function localJSON(path:string,signal:AbortSignal):Promise<unknown>{
 const r=await fetch(path,{signal,credentials:'same-origin'});
 if(!r.ok||!r.headers.get('content-type')?.includes('application/json'))throw Error('Local catalog unavailable');
 return r.json();
}
export async function loadAddresses(area:string,signal:AbortSignal):Promise<AddressRow[]>{
 const names:Record<string,string>={'Tel Aviv demo':'tel-aviv','Herzliya demo':'herzliya','Raanana demo':'raanana'};
 if(!Object.hasOwn(names,area))return [];
 const payload=await localJSON('/catalogs/'+names[area]+'.json',signal);
 if(!Array.isArray(payload)||payload.length>300000)throw Error('Invalid address catalog');
 return payload as AddressRow[];
}
export async function loadVehicleCatalog(signal:AbortSignal):Promise<VehicleCatalog>{
 const value=await localJSON('/catalogs/vehicles.json',signal);
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid vehicle catalog');
 return value as VehicleCatalog;
}

export function streetOptions(rows:AddressRow[],area:string,input:string):string[]{
 const q=normalizeStreet(input);if(q.length<2)return [];
 return [...new Set(rows.filter(row=>row[0]===area&&typeof row[1]==='string'&&row[1].includes(q)).map(row=>row[1]))].sort((a,b)=>Number(!a.startsWith(q))-Number(!b.startsWith(q))||a.localeCompare(b)).slice(0,35);
}
export function houseOptions(rows:AddressRow[],area:string,street:string):string[]{
 const q=normalizeStreet(street);if(!q)return [];
 return [...new Set(rows.filter(row=>row[0]===area&&row[1]===q).map(row=>row[2]))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})).slice(0,300);
}
