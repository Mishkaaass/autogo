#!/usr/bin/env python3
"""Read private Trivy reports; display only image target and package/CVE metadata."""
import argparse,json,re,sys
from pathlib import Path

def report_file(root,service):
    for d in sorted(root.glob('scan-*'),reverse=True):
        if d.is_symlink():continue
        for f in d.glob('*.json'):
            if f.is_symlink() or service not in f.stem.split('+'):continue
            try:r=json.loads(f.read_text())
            except (OSError,ValueError):continue
            if isinstance(r,dict) and isinstance(r.get('Results'),list) and r['Results']:
                return f,r
    return None,None

def blockers(report):
    for result in report['Results']:
        for v in result.get('Vulnerabilities') or []:
            if v.get('Severity')=='CRITICAL' or (v.get('Severity')=='HIGH' and v.get('FixedVersion')):
                yield {"target":str(result.get('Target','?'))[:200],"type":str(result.get('Type','?'))[:50],"severity":str(v.get('Severity','?')),"cve":str(v.get('VulnerabilityID','?'))[:100],"package":str(v.get('PkgName','?'))[:100],"installed":str(v.get('InstalledVersion','?'))[:100],"fixed":str(v.get('FixedVersion') or 'none')[:100]}

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('services',nargs='*',default=['web','api','db','grafana','osrm','kafka','prometheus']);a=p.parse_args()
    root=Path.home()/'.local/state/autogo-security'
    for svc in a.services:
        if not re.fullmatch('[a-z][a-z0-9-]{0,50}',svc):p.error('Invalid service')
        f,r=report_file(root,svc)
        if not f:print(svc+': no complete historical report');continue
        rows=list(blockers(r));print(f'{svc}: {len(rows)} blocking findings from {f.parent.name} (historical, not runtime certification)')
        for row in rows[:30]:print(json.dumps(row,ensure_ascii=True))
        if len(rows)>30:print('  More findings in private report.')
if __name__=='__main__':main()
