#!/usr/bin/env python3
"""Build local catalogs from public OSM addresses and public aggregate model data."""
import argparse,csv,json,math,os,re,shutil,subprocess,tempfile,unicodedata,urllib.request,urllib.parse
from collections import defaultdict
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'web/public/catalogs'
OSM='https://download.geofabrik.de/asia/israel-and-palestine-latest.osm.pbf'
VEHICLES='https://data.gov.il/datastore/dump/5e87a7a1-2f6f-41c1-8aec-7216d52a6cf6?format=csv'
# Conservative coverage rectangles, not municipal boundaries.
AREAS={
 'Tel Aviv demo':('tel-aviv',(34.745,32.030,34.835,32.126),('תל אביב','תל אביב יפו','תל אביב-יפו','tel aviv','tel aviv yafo','tel aviv-yafo','tel aviv jaffa')),
 'Herzliya demo':('herzliya',(34.780,32.141,34.855,32.186),('הרצליה','herzliya','herzliyya','herzlia')),
 'Raanana demo':('raanana',(34.856,32.165,34.911,32.208),('רעננה','raanana',"ra'anana",'ra anana')),
}
MAKES={
 'Alfa Romeo':['אלפא רומיאו','אלפא רומאו'],'Audi':['אאודי','אודי'],'BMW':['ב מ וו','ב.מ.וו','במו','בי אם וו','ב מ ו','ב.מ.ו'],
 'BYD':['בי ווי די','בי ויי די','ביד','בי.וואי.די','בי ואי די'],'Chevrolet':['שברולט'],'Citroen':['סיטרואן'],'Cupra':['קופרה'],
 'Dacia':["דאצ'יה",'דציה','דאציה'],'DS':['די אס'],'Fiat':['פיאט'],'Ford':['פורד'],'Geely':["ג'ילי",'גילי'],'Genesis':['גנסיס','ג׳נסיס',"ג'נסיס"],
 'Honda':['הונדה'],'Hyundai':['יונדאי'],'Isuzu':['איסוזו'],'Jaguar':['יגואר'],'Jeep':["ג'יפ",'גיפ'],'Kia':['קיה','קאיה'],
 'Land Rover':['לנד רובר','לנדרובר','לנד-רובר'],'Lexus':['לקסוס'],'Mazda':['מזדה','מאזדה'],'Mercedes-Benz':['מרצדס','מרצדס בנץ'],
 'MG':['אם גי','אמ גי',"אם ג'י",'מ.ג.'],'MINI':['מיני'],'Mitsubishi':['מיצובישי'],'Nissan':['ניסאן'],'Opel':['אופל'],
 'Peugeot':["פיג'ו",'פיגו',"פז'ו",'פיג׳ו'],'Polestar':['פולסטאר'],'Renault':['רנו'],'SEAT':['סיאט'],'Skoda':['סקודה'],
 'Smart':['סמארט'],'Subaru':['סובארו'],'Suzuki':['סוזוקי'],'Tesla':['טסלה'],'Toyota':['טויוטה'],'Volkswagen':['פולקסווגן','פולקסוגן','פולקסוואגן'],
 'Volvo':['וולוו','וולבו','ולבו'],'XPeng':['אקספנג','אקס פנג'],
}
def norm(s):
 s=''.join(c for c in unicodedata.normalize('NFKD',str(s or '')) if not unicodedata.category(c).startswith('M')).lower()
 s=re.sub(r"^(רחוב|רח['׳])\s+",'',s)
 s=re.sub(r'\b(street|st|road|rd|avenue|ave|boulevard|blvd)\.?$','',s)
 return ' '.join(''.join(c if c.isalnum() else ' ' for c in s).split())
def make_key(s):return norm(s).replace(' ','')
ALIASES={make_key(a):brand for brand,aliases in MAKES.items() for a in [brand,*aliases]}
def download(url,path,cap):
 if path.is_file() and path.stat().st_size>0:return
 print('Downloading public catalog from '+urllib.parse.urlparse(url).hostname,flush=True)
 req=urllib.request.Request(url,headers={'User-Agent':'AutoGo-local-public-catalog/1.1'})
 partial=path.with_suffix(path.suffix+'.part')
 try:
  with urllib.request.urlopen(req,timeout=120) as response,partial.open('wb') as stream:
   if not response.geturl().startswith('https://'):raise RuntimeError('Non-HTTPS dataset redirect')
   total=0
   while chunk:=response.read(1024*1024):
    total+=len(chunk)
    if total>cap:raise RuntimeError('Dataset exceeds bounded download size')
    stream.write(chunk)
  if total==0:raise RuntimeError('Empty public dataset')
  partial.replace(path)
 finally:partial.unlink(missing_ok=True)
def write_json(path,value):
 path.parent.mkdir(parents=True,exist_ok=True)
 with tempfile.NamedTemporaryFile(mode='w',encoding='utf-8',dir=path.parent,prefix='.catalog-',delete=False) as f:
  try:
   json.dump(value,f,ensure_ascii=False,separators=(',',':'));f.write('\n');f.flush();os.fsync(f.fileno())
   name=Path(f.name)
  except BaseException:
   Path(f.name).unlink(missing_ok=True);raise
 name.chmod(0o644);name.replace(path)
def vehicle_data(path):
 with path.open(encoding='utf-8-sig',newline='') as f:
  reader=csv.DictReader(f)
  fields=set(reader.fieldnames or ())
  make_col=next((k for k in ('tozar','tozeret_nm','manufacturer','make') if k in fields),None)
  model_col=next((k for k in ('kinuy_mishari','model','degem_nm') if k in fields),None)
  if not make_col or not model_col:raise RuntimeError('Expected aggregate CSV manufacturer/model columns')
  # Reject individual registration datasets; only public model-level rows belong here.
  if fields.intersection({'mispar_rechev','mispar_shilda','license_plate','vin','plate'}):raise RuntimeError('Individual registration datasets are not supported')
  models=defaultdict(set);count=0
  for row in reader:
   count+=1
   manufacturer=(row.get(make_col) or '').strip()
   model=(row.get(model_col) or row.get('degem_nm') or '').strip()
   if not manufacturer or not model or any(ord(c)<32 for c in model+manufacturer):continue
   make=ALIASES.get(make_key(manufacturer),'Other')
   value=model if make!='Other' else manufacturer+' '+model
   if 0<len(value)<=55:models[make].add(value)
  if not count or not models:raise RuntimeError('No usable vehicle models')
 return {k:sorted(v,key=str.casefold) for k,v in models.items()},count
def point(geom):
 typ=geom.get('type');co=geom.get('coordinates')
 if typ=='Point' and isinstance(co,list) and len(co)>=2:return co[:2]
 if typ=='MultiPolygon' and co:
  co=max((polygon for polygon in co if polygon and polygon[0]),key=lambda p:len(p[0]),default=None);typ='Polygon'
 if typ=='Polygon' and co and co[0]:
  ring=co[0][:-1] or co[0]
  return [sum(p[0] for p in ring)/len(ring),sum(p[1] for p in ring)/len(ring)]
 return None
def contains(ring,x,y):
 inside=False
 for a,b in zip(ring,ring[1:]+ring[:1]):
  if (a[1]>y)!=(b[1]>y) and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]:inside=not inside
 return inside
def polygons(geom):
 c=geom.get('coordinates') or []
 return [c] if geom.get('type')=='Polygon' else c if geom.get('type')=='MultiPolygon' else []
def city_boundaries(path):
 result=defaultdict(list)
 for f in records(path):
  p=f.get('properties') or {}
  if p.get('boundary')!='administrative':continue
  names={norm(p.get(k)) for k in ('name','name:he','name:en','name:ar')}-{''}
  for area,(_,_,aliases) in AREAS.items():
   if names.intersection({norm(a) for a in aliases}):
    for poly in polygons(f.get('geometry') or {}):
     if not poly or len(poly[0])<4:continue
     ring=poly[0];bounds=(min(q[0] for q in ring),min(q[1] for q in ring),max(q[0] for q in ring),max(q[1] for q in ring))
     result[area].append((bounds,poly))
 return result
def area_for(lng,lat,tag='',boundaries=None):
 candidates=[]
 for area,(_,box,aliases) in AREAS.items():
  w,s,e,n=box
  if not(w<=lng<=e and s<=lat<=n):continue
  if tag:
   if norm(tag) in {norm(a) for a in aliases}:candidates.append(area)
  else:
   for (w,s,e,n),poly in (boundaries or {}).get(area,[]):
    if w<=lng<=e and s<=lat<=n and contains(poly[0],lng,lat) and not any(contains(h,lng,lat) for h in poly[1:]):
     candidates.append(area);break
 return candidates[0] if len(candidates)==1 else None
def records(path):
 with path.open(encoding='utf-8') as f:
  for raw in f:
   raw=raw.lstrip('\x1e').strip()
   if raw:yield json.loads(raw)
def address_data(path):
 boundaries=city_boundaries(path)
 aliases=defaultdict(set)
 for feature in records(path):
  p=feature.get('properties') or {}
  if not p.get('highway'):continue
  names={norm(p.get(k)) for k in ('name','name:he','name:en','name:ar','alt_name')}-{''}
  for name in names:aliases[name].update(names)
 rows=defaultdict(set)
 for feature in records(path):
  p=feature.get('properties') or {};house=str(p.get('addr:housenumber') or '').strip().lower()
  if not re.fullmatch(r'[0-9]{1,4}[a-z\u05d0-\u05ea]?',house):continue
  coord=point(feature.get('geometry') or {})
  if not coord or not all(isinstance(x,(int,float)) and math.isfinite(x) for x in coord):continue
  lng,lat=coord;area=area_for(lng,lat,p.get('addr:city') or '',boundaries)
  if not area:continue
  names={norm(p.get(k)) for k in ('addr:street','addr:street:he','addr:street:en','addr:street:ar')}-{''}
  expanded=set(names)
  for name in names:expanded.update(aliases.get(name,()))
  for street in expanded:
   if 2<=len(street)<=100:rows[area].add((area,street,house,round(lng,6),round(lat,6)))
 return {area:sorted(values) for area,values in rows.items()}
def prepare_addresses(pbf,cache):
 if not shutil.which('osmium'):raise RuntimeError('Install osmium-tool first (Ubuntu: sudo apt install osmium-tool)')
 with tempfile.TemporaryDirectory(prefix='autogo-address-',dir=cache) as tmp:
  tmp=Path(tmp);region=tmp/'region.osm.pbf';selected=tmp/'selected.osm.pbf';export=tmp/'addresses.geojsonseq'
  subprocess.run(['osmium','extract','-b','34.72,32.00,34.94,32.23','-s','smart','-S','types=multipolygon,boundary','-o',str(region),str(pbf)],check=True)
  subprocess.run(['osmium','tags-filter',str(region),'nwr/addr:housenumber','w/highway','wr/boundary=administrative','-o',str(selected)],check=True)
  subprocess.run(['osmium','export',str(selected),'-f','geojsonseq','-o',str(export)],check=True)
  rows=address_data(export)
  if not rows:raise RuntimeError('No matching public OSM addresses; check extract and coverage')
  for area,(slug,_,_) in AREAS.items():
   values=rows.get(area,[])
   write_json(OUT/(slug+'.json'),values)
   print(f'{area}: {len(values):,} address/alias rows',flush=True)
def selftest():
 assert norm('Dizengoff Street')=='dizengoff'
 assert norm('רחוב דיזנגוף')=='דיזנגוף'
 assert ALIASES[make_key('טויוטה')]=='Toyota'
 poly=[[[34.77,32.07],[34.79,32.07],[34.79,32.09],[34.77,32.09],[34.77,32.07]]]
 assert area_for(34.78,32.08,'',{'Tel Aviv demo':[((34.77,32.07,34.79,32.09),poly)]})=='Tel Aviv demo'
 assert area_for(34.78,32.08,'') is None
 with tempfile.TemporaryDirectory() as d:
  d=Path(d);f=d/'models.csv';f.write_text('tozar,kinuy_mishari,degem_nm\nטויוטה,Corolla,X\nהונדה,Civic,Y\n',encoding='utf-8')
  data,count=vehicle_data(f);assert count==2 and data['Toyota']==['Corolla'] and data['Honda']==['Civic']
  f=d/'addresses.jsonseq'
  f.write_text('\x1e'+json.dumps({'properties':{'addr:street':'Dizengoff','addr:housenumber':'12','addr:city':'Tel Aviv'},'geometry':{'type':'Point','coordinates':[34.782,32.08]}})+'\n',encoding='utf-8')
  assert address_data(f)['Tel Aviv demo'][0]==('Tel Aviv demo','dizengoff','12',34.782,32.08)
 print('PASS: public-catalog normalization, city bounds and model fixture')
def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--self-test',action='store_true');p.add_argument('--osm-pbf',type=Path);p.add_argument('--vehicles-csv',type=Path,help='Public aggregate make/model CSV only');p.add_argument('--only',choices=['addresses','vehicles','both'],default='both');p.add_argument('--refresh',action='store_true');args=p.parse_args()
 if args.self_test:selftest();return
 
 cache=Path.home()/'.cache/autogo-public-catalog';cache.mkdir(parents=True,exist_ok=True)
 if args.only in ('addresses','both'):
  if not shutil.which('osmium'):raise RuntimeError('Install osmium-tool first (Ubuntu: sudo apt install osmium-tool)')
  source=args.osm_pbf or cache/'israel-and-palestine-latest.osm.pbf'
  if not args.osm_pbf:
   if args.refresh:source.unlink(missing_ok=True)
   download(OSM,source,1024**3)
  prepare_addresses(source,cache)
 if args.only in ('vehicles','both'):
  source=args.vehicles_csv or cache/'vehicle-model-counts.csv'
  try:
   if not args.vehicles_csv:
    if args.refresh:source.unlink(missing_ok=True)
    download(VEHICLES,source,100*1024**2)
   models,count=vehicle_data(source);write_json(OUT/'vehicles.json',models)
   print(f'Public model rows: {count:,}; distinct suggestions: {sum(map(len,models.values())):,}',flush=True)
  except (OSError,ValueError,RuntimeError) as e:
   if args.only=='vehicles' or args.vehicles_csv:raise
   print('WARNING: aggregate model catalog unavailable; built-in model suggestions remain. Retry --only vehicles or supply the official CSV.',flush=True)
 print('Catalog ready. Address source: OpenStreetMap contributors (ODbL). Rebuild the web image to serve local catalogs.')
if __name__=='__main__':
 try:main()
 except (OSError,ValueError,RuntimeError,subprocess.CalledProcessError) as e:raise SystemExit('Catalog preparation blocked: '+str(e))
