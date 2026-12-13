#!/usr/bin/env python3
"""Inventory dependency license metadata; not a legal compatibility opinion."""
import concurrent.futures,json,re,urllib.parse,urllib.request,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
PERMISSIVE={'MIT','Apache-2.0','ISC','BSD-2-Clause','BSD-3-Clause','0BSD','Unlicense','CC0-1.0','Python-2.0','PSF-2.0','BlueOak-1.0.0','Zlib','BSL-1.0'}

def metadata(url):
    req=urllib.request.Request(url,headers={'Accept':'application/json','User-Agent':'AutoGo-license-inventory/1.0'})
    with urllib.request.urlopen(req,timeout=12) as res:
        if urllib.parse.urlsplit(res.geturl()).hostname not in {'registry.npmjs.org','pypi.org'}:raise ValueError('Unexpected metadata host')
        raw=res.read(4*1024*1024+1)
        if len(raw)>4*1024*1024:raise ValueError('Metadata exceeds bound')
        return json.loads(raw)

def clean(v):
    if isinstance(v,dict):v=v.get('type')
    return v if isinstance(v,str) and re.fullmatch(r'[A-Za-z0-9 .()+:/_-]{1,150}',v) else 'REVIEW: missing or nonstandard metadata'

def inventory(root=ROOT,fetch=True):
    rows={}
    for part in ('api','web'):
        package=json.loads((root/part/'package.json').read_text());lock=json.loads((root/part/'package-lock.json').read_text());pkgs=lock.get('packages',{});top=pkgs.get('',{})
        if lock.get('lockfileVersion',0)<2 or top.get('name')!=package['name']:raise ValueError('Invalid npm lock')
        for field in ('dependencies','devDependencies','optionalDependencies'):
            if top.get(field,{})!=package.get(field,{}):raise ValueError('Manifest and lock mismatch')
        for path,item in pkgs.items():
            if not path:continue
            name=item.get('name') or path.rsplit('node_modules/',1)[-1];version=item.get('version','');resolved=item.get('resolved','')
            if not re.fullmatch(r'(?:@[A-Za-z0-9_.-]+/)?[A-Za-z0-9_.-]+',name) or not re.fullmatch(r'[A-Za-z0-9.+_-]{1,100}',version):raise ValueError('Unexpected npm package metadata')
            if item.get('link') or not resolved.startswith('https://registry.npmjs.org/') or not item.get('integrity'):raise ValueError('Review dependency without public registry and integrity: '+name)
            k=('npm',name,version);license=clean(item.get('license'));row=rows.setdefault(k,{'areas':set(),'license':license})
            row['areas'].add(part+(' dev' if item.get('dev') else ' runtime/optional'))
            if row['license'].startswith('REVIEW:') and not license.startswith('REVIEW:'):row['license']=license
    for line in (root/'events/requirements.txt').read_text().splitlines():
        line=line.split('#',1)[0].strip()
        if not line:continue
        m=re.fullmatch(r'([A-Za-z0-9_.-]+)==([A-Za-z0-9.+_-]+)',line)
        if not m:raise ValueError('Review unpinned Python dependency')
        rows[('PyPI',*m.groups())]={'areas':{'events direct'},'license':'REVIEW: missing or nonstandard metadata'}
    def lookup(key):
        kind,name,version=key
        try:
            if kind=='npm':
                v=metadata('https://registry.npmjs.org/'+urllib.parse.quote(name,safe='')+'/'+urllib.parse.quote(version,safe='')).get('license')
            else:
                info=metadata('https://pypi.org/pypi/'+urllib.parse.quote(name,safe='')+'/'+urllib.parse.quote(version,safe='')+'/json')['info'];v=info.get('license_expression') or info.get('license')
            return clean(v)
        except (OSError,ValueError,KeyError):return 'REVIEW: registry metadata unavailable'
    missing=[k for k,v in rows.items() if v['license'].startswith('REVIEW:')]
    if fetch and missing:
        with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
            for k,v in zip(missing,ex.map(lookup,missing)):rows[k]['license']=v
    return rows

def render(rows):
    out=['# Third-party inventory and license boundaries','', 'The original AutoGo evaluation license does not relicense any third-party material. This is a source-only repository: npm packages, Python packages, OS packages, container images and OpenStreetMap data are acquired separately from upstream; do not redistribute them or built containers without reviewing their applicable licenses, notices, source obligations and data terms. Metadata below is an inventory for review, not legal clearance or a complete binary SBOM. Python transitive and OS-level packages require a separate inventory before binary distribution.','', '| Ecosystem | Package | Version | Scope | Reported license | Review |','|---|---|---|---|---|---|']
    review=[]
    for (kind,name,version),v in sorted(rows.items()):
        license=v['license'];ok=license in PERMISSIVE
        if not ok:review.append((kind,name,version,license))
        out.append(f'| {kind} | {name} | {version} | {", ".join(sorted(v["areas"]))} | {license} | {"Metadata present" if ok else "Manual review"} |')
    out+=['','## External components and data','', '- Node.js, Python, Debian, Alpine, Nginx, PostgreSQL, Apache Kafka, OSRM, Grafana, Prometheus, Loki and Tempo: retain their upstream licenses and notices. The exact source and license obligations of the built images must be reviewed separately before distributing images.','- OpenStreetMap: ODbL data and tile usage policy apply; attribution and relevant database obligations remain in force. See https://www.openstreetmap.org/copyright and https://operations.osmfoundation.org/policies/tiles/. No routing graph or tile cache is included in this repository.','- MapLibre GL JS and other npm packages: use the applicable upstream license files for the exact package versions.','- License expressions, copyleft/reciprocal terms and unknown metadata are not automatically accepted or rejected. Review actual upstream license text and source/distribution obligations.','- No ownership claim is made to third-party names, trademarks or software.','',f'Inventory: {len(rows)} npm version/Python direct entries; {len(review)} require manual license review.']
    return '\n'.join(out)+'\n',review

def main():
    rows=inventory();text,review=render(rows);p=ROOT/'THIRD_PARTY_NOTICES.md'
    if p.is_symlink():raise ValueError('Unsafe notices path')
    p.write_text(text)
    print(f'License inventory: {len(rows)} entries, {len(review)} manual reviews. See THIRD_PARTY_NOTICES.md; not legal clearance.')
    for kind,name,version,license in review[:20]:print(f'  REVIEW {kind} {name} {version}: {license}')
    if len(review)>20:print('  Additional entries in inventory.')
if __name__=='__main__':
    try:main()
    except (OSError,ValueError,KeyError) as e:print('BLOCKED: license inventory could not be completed ('+type(e).__name__+')',file=sys.stderr);sys.exit(1)
