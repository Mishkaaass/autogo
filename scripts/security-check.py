#!/usr/bin/env python3
"""Bounded, local-only defensive verification. No business writes or secret output."""
import argparse
import base64
import http.client
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys

ROOT = Path(__file__).resolve().parent.parent
LOOPBACK = {'127.0.0.1', '::1'}
PUBLIC = {'web': '8080/tcp', 'grafana': '3000/tcp', 'prometheus': '9090/tcp'}
HARDENED = {'api', 'web', 'prometheus', 'loki', 'tempo', 'osrm', 'event-relay', 'event-audit', 'event-analytics'}
EXPECTED_NETWORKS = {
    'db': {'database'}, 'api': {'application', 'database', 'monitoring'},
    'web': {'application', 'edge'}, 'kafka': {'events'},
    'osrm': {'application'}, 'loki': {'monitoring'}, 'tempo': {'monitoring'},
    'event-relay': {'events', 'database'}, 'event-audit': {'events', 'database'},
    'event-analytics': {'events', 'database'},
}
OPTIONAL = {'kafka','event-relay','event-audit','event-analytics','osrm','prometheus','grafana','loki','tempo'}


def run(args, timeout=20):
    p = subprocess.run(args, cwd=ROOT, capture_output=True, text=True, timeout=timeout, stdin=subprocess.DEVNULL)
    if p.returncode:
        raise RuntimeError(f'{Path(args[0]).name} command failed (exit {p.returncode}); inspect local service health')
    return p.stdout.strip()


def docker_prefix():
    if os.environ.get('DOCKER_SUDO') == '1':
        subprocess.run(['sudo', '-v'], check=True)
        return ['sudo', '-n', 'docker']
    return ['docker']


class Checks:
    def __init__(self): self.passed = 0; self.failed = 0
    def check(self, name, ok):
        if ok: self.passed += 1
        else: self.failed += 1
        print(('PASS: ' if ok else 'FAIL: ') + name, flush=True)
    def finish(self):
        print(f'\nSecurity verification: {self.passed} passed, {self.failed} failed.', flush=True)
        return 1 if self.failed else 0


def private_file(path):
    if path.is_symlink(): return False
    try:
        s = path.stat()
        return stat.S_ISREG(s.st_mode) and s.st_uid == os.getuid() and (s.st_mode & 0o077) == 0
    except OSError: return False


def demo_port():
    # Read only the port; never print environment or credentials.
    port = 8080
    p = ROOT / '.env'
    if p.exists():
        for line in p.read_text().splitlines():
            if line.startswith('AUTOGO_PORT='):
                raw = line.split('=',1)[1]
                if not raw.isdecimal() or not 1 <= int(raw) <= 65535: raise RuntimeError('Invalid local port')
                port = int(raw)
    return port


def project_name(docker):
    cid = run(docker + ['compose','ps','-q','api'])
    if not re.fullmatch(r'[0-9a-f]{12,64}',cid):raise RuntimeError('Running API container not found')
    name = config(docker,cid,'Config.Labels').get('com.docker.compose.project','')
    if not re.fullmatch(r'[a-z0-9][a-z0-9_-]*',name):raise RuntimeError('Unexpected Compose project')
    return name


def list_containers(docker,project):
    raw = run(docker + ['ps', '--filter', 'label=com.docker.compose.project='+project,
                       '--format', '{{.ID}}\t{{.Label "com.docker.compose.service"}}'])
    result = {}
    for line in raw.splitlines():
        cid, service = line.split('\t',1)
        if not re.fullmatch(r'[0-9a-f]{12,64}',cid) or not re.fullmatch(r'[a-zA-Z0-9_-]+',service):
            raise RuntimeError('Unexpected container metadata')
        if service in result: raise RuntimeError('Duplicate running service: '+service)
        result[service] = cid
    return result


def config(docker, cid, path):
    return json.loads(run(docker+['inspect','--format','{{json .'+path+'}}',cid]))


def exposed_ports_ok(service, ports):
    return all(container_port == PUBLIC.get(service) and all(b.get('HostIp') in LOOPBACK for b in bindings)
               for container_port, bindings in (ports or {}).items() if bindings)


def mounts_ok(mounts):
    for m in mounts or []:
        src, dest = m.get('Source',''), m.get('Destination','')
        if src in {'/', '/etc', '/proc', '/sys', '/dev', '/var/run', '/run', '/var/lib/docker'} or any(src.startswith(p+'/') for p in ('/proc','/sys','/dev','/etc','/run','/var/run')): return False
        if 'docker.sock' in src or 'docker.sock' in dest or dest in {'/proc','/sys','/dev','/run','/var/run'}: return False
    return True


def runtime(c, docker, full):
    project = project_name(docker)
    containers = list_containers(docker,project)
    required = {'api','web','db'} | (OPTIONAL if full else set())
    for name in sorted(required): c.check(name+' is running', name in containers)
    for name,cid in sorted(containers.items()):
        hc = config(docker,cid,'HostConfig')
        ports = config(docker,cid,'NetworkSettings.Ports')
        mounts = config(docker,cid,'Mounts')
        c.check(name+' has only permitted loopback port bindings', exposed_ports_ok(name,ports))
        c.check(name+' not privileged or host-isolated namespaces bypassed',
                not hc.get('Privileged') and hc.get('NetworkMode') != 'host' and hc.get('PidMode') != 'host' and hc.get('IpcMode') != 'host')
        c.check(name+' no Docker socket or broad sensitive host mounts', mounts_ok(mounts))
        if name in HARDENED:
            c.check(name+' read-only root, dropped capabilities, no-new-privileges',
                bool(hc.get('ReadonlyRootfs')) and 'ALL' in (hc.get('CapDrop') or []) and not hc.get('CapAdd') and
                any(s in {'no-new-privileges','no-new-privileges:true','no-new-privileges=true'} for s in (hc.get('SecurityOpt') or [])))
            user = config(docker,cid,'Config.User')
            c.check(name+' explicitly configured as non-root', bool(user and str(user).split(':')[0] not in {'0','root'}))
        if name in EXPECTED_NETWORKS:
            networks = set(config(docker,cid,'NetworkSettings.Networks') or {})
            c.check(name+' expected network isolation',networks=={project+'_'+n for n in EXPECTED_NETWORKS[name]})
    known_networks=set(run(docker+['network','ls','--format','{{.Name}}']).splitlines())
    for net in ('application','database','monitoring','events'):
        if project+'_'+net in known_networks:
            internal = run(docker+['network','inspect','--format','{{.Internal}}',project+'_'+net])
            c.check(net+' network is internal', internal=='true')
        elif net!='events' or full: c.check(net+' network exists',False)
    return containers


def db_checks(c,docker,cid,worker):
    # Query PostgreSQL catalog privileges, never user rows or password hashes.
    roles = ['autogo_app'] + (['autogo_event_worker'] if worker else [])
    expressions = []
    def add(name,expr): expressions.append("SELECT '"+name+"', ("+expr+")::text")
    for role in roles:
        add(role+' no elevated database privileges', f"EXISTS(SELECT 1 FROM pg_roles WHERE rolname='{role}' AND NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls))")
        add(role+' no role memberships', f"NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE member=(SELECT oid FROM pg_roles WHERE rolname='{role}'))")
        add(role+' no public schema creation', f"NOT has_schema_privilege('{role}','public','CREATE')")
    add('application cannot promote user role',"NOT has_column_privilege('autogo_app','users','role','UPDATE')")
    add('application cannot delete or truncate orders',"NOT has_table_privilege('autogo_app','orders','DELETE') AND NOT has_table_privilege('autogo_app','orders','TRUNCATE')")
    add('application cannot rewrite Kafka receipts',"NOT has_table_privilege('autogo_app','kafka_receipts','INSERT,UPDATE,DELETE,TRUNCATE')")
    add('application cannot rewrite business audit history',"NOT has_table_privilege('autogo_app','business_audit','UPDATE,DELETE,TRUNCATE')")
    if worker:
        for table in ('users','sessions','orders','order_messages','service_photos','payments','contact_preferences','support_cases','password_reset'):
            add('event worker cannot read '+table,f"NOT has_any_column_privilege('autogo_event_worker','{table}','SELECT')")
        add('event worker cannot write orders',"NOT has_table_privilege('autogo_event_worker','orders','INSERT,UPDATE,DELETE,TRUNCATE')")
        add('event worker can read sanitized outbox',"has_table_privilege('autogo_event_worker','service_outbox','SELECT')")
    result=run(docker+['exec',cid,'psql','-X','-w','-U','autogo_admin','-d','autogo','-v','ON_ERROR_STOP=1','-At','-F','|','-c',' UNION ALL '.join(expressions)],timeout=25)
    rows=result.splitlines()
    if len(rows)!=len(expressions): raise RuntimeError('Incomplete catalog results')
    for row in rows:
        name,ok=row.rsplit('|',1);c.check(name,ok in {'t','true'})


def http_probe(port,path,method='GET',headers=None,body=None):
    conn=http.client.HTTPConnection('127.0.0.1',port,timeout=10)
    try:
        conn.request(method,path,body=body,headers=headers or {})
        r=conn.getresponse()
        return r.status,{k.lower():v for k,v in r.getheaders()},r.read(256*1024)
    finally: conn.close()


def http_checks(c,port):
    status,h,_=http_probe(port,'/')
    c.check('web root served with clickjacking and MIME protections',status==200 and h.get('x-frame-options','').upper()=='DENY' and h.get('x-content-type-options')=='nosniff')
    policy=h.get('content-security-policy','')
    c.check('CSP blocks framed pages and untrusted scripts',"frame-ancestors 'none'" in policy and "script-src 'self';" in policy and "object-src 'none'" in policy)
    status,h,_=http_probe(port,'/api/health')
    c.check('API healthy and no-store',status==200 and h.get('cache-control')=='no-store' and 'x-powered-by' not in h)
    for path in ('auth/me','orders','orders/available','garage','admin/stats','admin/business','admin/support','admin/service-events','provider/summary','contact/preferences'):
        status,h,_=http_probe(port,'/api/'+path)
        c.check('anonymous denied: '+path,status==401)
    c.check('private metrics not proxied',http_probe(port,'/api/metrics')[0]==404)
    path='/api/security-probe-not-a-route'; local=f'http://127.0.0.1:{port}'
    base={'Content-Type':'application/json','X-AutoGo-Request':'1','Origin':local,'Sec-Fetch-Site':'same-origin'}
    c.check('missing write header rejected',http_probe(port,path,'POST',{'Content-Type':'application/json'},b'{}')[0]==403)
    status,h,_=http_probe(port,path,'POST',{**base,'Origin':'https://example.invalid'},b'{}')
    c.check('foreign Origin rejected without CORS permission',status==403 and 'access-control-allow-origin' not in h)
    c.check('cross-site metadata rejected',http_probe(port,path,'POST',{**base,'Sec-Fetch-Site':'cross-site'},b'{}')[0]==403)
    c.check('same-origin request passes boundary',http_probe(port,path,'POST',base,b'{}')[0]==404)
    status,h,raw=http_probe(port,path,'POST',base,b'{"SYNTHETIC_PRIVATE_MARKER":')
    c.check('malformed JSON sanitized',status==400 and json.loads(raw).get('message')=='Invalid request body' and b'SYNTHETIC_PRIVATE_MARKER' not in raw and b'stack' not in raw.lower())
    c.check('compressed mutation rejected',http_probe(port,path,'POST',{**base,'Content-Encoding':'gzip'},b'not-compressed')[0]==415)
    c.check('oversize JSON rejected',http_probe(port,path,'POST',base,b'{"data":"'+b'a'*34000+b'"}')[0]==413)
    ws={'Connection':'Upgrade','Upgrade':'websocket','Sec-WebSocket-Version':'13','Sec-WebSocket-Key':base64.b64encode(os.urandom(16)).decode('ascii'),'Origin':local}
    c.check('WebSocket requires authentication',http_probe(port,'/api/live',headers=ws)[0]==401)
    c.check('WebSocket foreign origin rejected',http_probe(port,'/api/live',headers={**ws,'Origin':'https://example.invalid'})[0]==403)


def git_check(c):
    if not (ROOT/'.git').exists():
        print('SKIP: tracked-file gate (no Git checkout).');return
    tracked=run(['git','ls-files','-z']).split('\0')
    suspicious=[]
    for name in tracked:
        if not name:continue
        p=Path(name);base=p.name.lower()
        if (base=='.env' or (base.startswith('.env.') and base!='.env.example') or base.endswith(('.dump','.dump.gz','.sql.gz','.pem','.key','.pfx','.p12'))):suspicious.append(name)
    c.check('no tracked local secret/backup filename patterns',not suspicious)
    if suspicious: print('Review tracked filenames locally; no file contents printed.')


def main():
    a=argparse.ArgumentParser(description=__doc__);a.add_argument('--full',action='store_true',help='Require all AutoGo optional services');a.add_argument('--http-only',action='store_true',help='Only verify HTTP boundary');args=a.parse_args()
    c=Checks()
    try:
        port=demo_port()
        if not args.http_only:
            c.check('.env private regular file',private_file(ROOT/'.env'))
            git_check(c)
            docker=docker_prefix();containers=runtime(c,docker,args.full)
            if 'db' in containers:db_checks(c,docker,containers['db'],'event-relay' in containers)
            if 'event-relay' in containers:c.check('Kafka credential file is private',private_file(Path.home()/'.local/state/autogo-kafka/password'))
            if 'grafana' in containers:c.check('Grafana credential file is private',private_file(Path.home()/'.local/state/autogo-monitoring/grafana.env'))
        http_checks(c,port)
    except (OSError,ValueError,RuntimeError,subprocess.SubprocessError,KeyError,http.client.HTTPException) as e:
        c.check('verification completed without tool or connection error',False)
        print('Stopped: '+type(e).__name__+'. Check local Docker/API readiness. No raw response or secret printed.',file=sys.stderr)
    return c.finish()

if __name__=='__main__':sys.exit(main())
