#!/usr/bin/env python3
"""Build from this checkout and test a new, isolated Compose project; never touch live data."""
import argparse, base64, importlib.util, json, os, re, secrets, socket, subprocess, sys, tempfile, time, uuid
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
ORIGIN='ghcr.io/project-osrm/osrm-backend@sha256:e1929ae2818226284d7ef007329098a30851c11528ab3712bc9c8d68da78278b'
PROJECT=r'autogo-release-check-[a-f0-9]{12}'

def need(ok,msg):
    if not ok: raise RuntimeError(msg)

def free_port():
    with socket.socket() as s:
        s.bind(('127.0.0.1',0));return s.getsockname()[1]

def graph_path():
    base=Path(os.getenv('XDG_DATA_HOME',str(Path.home()/'.local/share')))/'autogo-routing'
    try:
        pointer=(base/'current').read_text().strip()
        need(re.fullmatch(r'data-[A-Za-z0-9]+',pointer),'Invalid route graph pointer')
        path=base/pointer
        need(path.resolve().parent==base.resolve(),'Graph path outside expected directory')
        need((path/'image.digest').read_text().strip()==ORIGIN,'Different graph origin')
        need((path/'region.osrm.partition').is_file(),'Incomplete graph')
        need(not any(c in str(path) for c in '\r\n"$\\'),'Invalid graph path')
        return path
    except (OSError,RuntimeError): return None

class Check:
    def __init__(self,state):
        self.state=state; self.project='autogo-release-check-'+secrets.token_hex(6)
        self.docker=(['sudo','-n'] if os.environ.get('DOCKER_SUDO')=='1' else [])+['docker','--host','unix:///var/run/docker.sock']
        self.env={k:v for k,v in os.environ.items() if not k.startswith(('COMPOSE_','AUTOGO_','DB_','DEMO_','POSTGRES_','DOCKER_'))}
        self.graph=graph_path();self.activated=False
        secret=state/'event-password';self.password=secrets.token_hex(32);secret.write_text(self.password+'\n');secret.chmod(0o600)
        self.envfile=state/'check.env'; self.envfile.write_text('\n'.join([
            'DB_ADMIN_PASSWORD='+secrets.token_hex(24),'DB_APP_PASSWORD='+secrets.token_hex(24),'DEMO_PASSWORD='+secrets.token_hex(24),'AUTOGO_PORT='+str(free_port()),
            'AUTOGO_EVENT_UID='+str(os.getuid()),'AUTOGO_EVENT_GID='+str(os.getgid()),'AUTOGO_EVENT_PASSWORD_FILE="'+str(secret)+'"',
            'AUTOGO_KAFKA_CLUSTER='+base64.urlsafe_b64encode(uuid.uuid4().bytes).decode().rstrip('='),
            *(['AUTOGO_OSRM_DATA="'+str(self.graph)+'"'] if self.graph else [])])+'\n');self.envfile.chmod(0o600)
        self.compose=['compose','--project-name',self.project,'--project-directory',str(ROOT),'--env-file',str(self.envfile),'-f','compose.yaml','-f','compose.events.yaml']
        if self.graph:self.compose+=['-f','compose.private-routing.yaml']
    def auth(self):
        if self.docker[0]=='sudo':subprocess.run(['sudo','-v'],check=True)
    def run(self,args,*,capture=False,timeout=240,stdin=None):
        self.auth();return subprocess.run(self.docker+args,cwd=ROOT,env=self.env,stdin=stdin if stdin is not None else subprocess.DEVNULL,stdout=subprocess.PIPE if capture else None,stderr=subprocess.PIPE if capture else None,check=True,timeout=timeout)
    def c(self,args,**kw):return self.run(self.compose+args,**kw)
    def out(self,args):return self.c(args,capture=True).stdout.decode().strip()
    def sql(self,text):
        return self.out(['exec','-T','db','psql','-w','-U','autogo_admin','-d','autogo','-v','ON_ERROR_STOP=1','-Atqc',text])
    def roles(self):
        # Secret is sent only through stdin; no process argument or console output.
        statements=("CREATE ROLE autogo_event_worker LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS PASSWORD '"+self.password+"';\n"
            "GRANT CONNECT ON DATABASE autogo TO autogo_event_worker;\nGRANT USAGE ON SCHEMA public TO autogo_event_worker;\nGRANT SELECT ON service_outbox TO autogo_event_worker;\n"
            "GRANT SELECT,INSERT,UPDATE ON kafka_delivery,kafka_worker_status TO autogo_event_worker;\nGRANT SELECT,INSERT ON kafka_receipts,kafka_dead_letters TO autogo_event_worker;\n")
        with tempfile.TemporaryFile() as f:
            f.write(statements.encode());f.seek(0)
            self.c(['exec','-T','db','psql','-w','-U','autogo_admin','-d','autogo','-v','ON_ERROR_STOP=1','-q'],stdin=f,capture=True)
    def validate(self):
        cfg=json.loads(self.out(['config','--format','json']));need(cfg.get('name')==self.project,'Wrong project')
        expected={'db','api','web','kafka','event-relay','event-audit','event-analytics'}|({'osrm'} if self.graph else set())
        need(set(cfg['services'])==expected,'Unexpected services in clean project')
        for s,v in cfg['services'].items():
            need('container_name' not in v and not v.get('privileged') and v.get('network_mode')!='host','Unsafe service configuration')
            need('build' in v,'Missing portable build: '+s)
            img=v.get('image','');need(not img or img.startswith(self.project+'-'),'Unscoped image: '+s)
            for p in v.get('ports',[]):need(s=='web' and p.get('host_ip')=='127.0.0.1','Unexpected published port')
            for m in v.get('volumes',[]):
                if m.get('type')=='bind':
                    path=Path(m['source']).resolve();need(m.get('read_only') and (path.is_relative_to(ROOT) or path==self.state/'event-password' or (self.graph and path==self.graph.resolve())),'Unexpected bind mount')
        for name,v in cfg['volumes'].items():need(not v.get('external') and v['name']==self.project+'_'+name,'Non-isolated volume')
        for name,v in cfg['networks'].items():need(not v.get('external') and v['name']==self.project+'_'+name,'Non-isolated network')
        need(not self.run(['ps','-aq','--filter','label=com.docker.compose.project='+self.project],capture=True).stdout.strip(),'Project already exists')
        print('PASS: new project, portable build contexts, isolated volumes and loopback-only browser port',flush=True)
    def verify(self):
        self.validate()
        print('AUTOGO_TEST_PHASE portable-build',flush=True)
        build=['db','api','web','kafka','event-relay'];
        if self.graph:build.append('osrm')
        self.c(['build',*build],timeout=2400)
        self.activated=True
        print('AUTOGO_TEST_PHASE portable-db',flush=True)
        self.c(['up','-d','--no-build','--pull','never','--wait','--wait-timeout','180','db'])
        for migration in sorted((ROOT/'db').glob('0[0-9][0-9]-*.sql')):
            if migration.name.startswith(('001-','002-')):continue
            with migration.open('rb') as f:self.c(['exec','-T','db','psql','-w','-U','autogo_admin','-d','autogo','-v','ON_ERROR_STOP=1'],stdin=f,capture=True)
        print('PASS: clean PostgreSQL 16 initialization and migrations 003-013',flush=True)
        if self.graph:self.c(['up','-d','--no-build','--pull','never','--no-deps','osrm'])
        self.c(['up','-d','--no-build','--pull','never','--wait','--wait-timeout','180','api','web'])
        # Reuse exactly the same synthetic account setup as the isolated security gate.
        sys.dont_write_bytecode=True
        spec=importlib.util.spec_from_file_location('security_lab_fixture',ROOT/'scripts/security-lab.py')
        lab=importlib.util.module_from_spec(spec);spec.loader.exec_module(lab)
        print('AUTOGO_TEST_PHASE portable-fixture',flush=True)
        fixture_sql,fixture_runner=lab.isolation_fixtures()
        with tempfile.TemporaryFile() as f:
            f.write(fixture_sql);f.seek(0)
            self.c(['exec','-T','db','psql','-X','-q','-w','-U','autogo_admin','-d','autogo','-v','ON_ERROR_STOP=1'],stdin=f,capture=True,timeout=30)
        print('AUTOGO_TEST_PHASE portable-api',flush=True)
        with tempfile.TemporaryFile() as f:
            f.write(fixture_runner);f.seek(0)
            self.c(['exec','-T','-e','AUTOGO_TEST_FIXTURES=1','api','node','--input-type=module','-'],stdin=f,timeout=240)
        print('PASS: synthetic order, permissions, work steps and security regression on clean build',flush=True)
        if self.graph:
            js="fetch('http://osrm:5000/route/v1/driving/34.7818,32.0853;34.7900,32.0900?overview=false',{signal:AbortSignal.timeout(5000)}).then(async r=>{const j=await r.json();if(!r.ok||j.code!=='Ok'||!Number.isFinite(j.routes?.[0]?.duration))process.exit(1)}).catch(()=>process.exit(1))"
            for _ in range(20):
                try:self.c(['exec','-T','api','node','-e',js],capture=True);break
                except subprocess.CalledProcessError:time.sleep(2)
            else:raise RuntimeError('Portable OSRM route probe failed')
            print('PASS: rebuilt OSRM serves existing read-only compatible graph',flush=True)
        else:print('NOT TESTED: OSRM graph absent; optional routing setup required',flush=True)
        print('AUTOGO_TEST_PHASE portable-kafka',flush=True)
        self.roles();self.c(['up','-d','--no-build','--pull','never','--no-deps','--wait','--wait-timeout','240','kafka'],timeout=300)
        self.c(['run','--rm','--no-deps','--pull','never','event-relay','topics'],timeout=120)
        self.sql('UPDATE kafka_config SET enabled=true')
        self.c(['up','-d','--no-build','--pull','never','--no-deps','event-relay','event-audit','event-analytics'])
        query="SELECT (SELECT count(*) FROM service_outbox),(SELECT count(*) FROM kafka_delivery WHERE published_at IS NOT NULL),(SELECT count(*) FROM kafka_receipts WHERE consumer='audit'),(SELECT count(*) FROM kafka_receipts WHERE consumer='analytics'),(SELECT count(*) FROM kafka_dead_letters),(SELECT count(*) FROM kafka_worker_status WHERE last_seen>now()-interval '30 seconds')"
        for _ in range(60):
            counts=list(map(int,self.sql(query).split('|')))
            if counts[0]>0 and counts[:4]==[counts[0]]*4 and counts[4:]==[0,3]:break
            time.sleep(2)
        else:raise RuntimeError('Kafka did not converge on synthetic events')
        print(f'PASS: portable Kafka and workers: {counts[0]}/{counts[0]} events in both consumers; DLQ=0',flush=True)
        (self.state/'result.json').write_text(json.dumps({'project':self.project,'core':'pass','kafka':'pass','routing':'existing-graph-pass' if self.graph else 'not-tested','monitoring':'not-tested','image_scan':'not-run'},indent=2)+'\n')
    def cleanup(self):
        if self.activated and re.fullmatch(PROJECT,self.project):self.c(['down','-v','--timeout','10'],timeout=180)
        self.envfile.unlink(missing_ok=True);(self.state/'event-password').unlink(missing_ok=True)

def main():
    need(os.geteuid()!=0,'Run as normal user, DOCKER_SUDO=1 if required')
    os.umask(0o077);base=Path.home()/'.local/state/autogo-release-checks';base.mkdir(parents=True,exist_ok=True);need(not base.is_symlink(),'Unsafe evidence path')
    state=Path(tempfile.mkdtemp(prefix='check-',dir=base));print('Private clean-build evidence: '+str(state),flush=True);c=Check(state)
    try:c.verify()
    finally:c.cleanup()
    print('PASS: portable release core + Kafka. No existing stack or production data changed.',flush=True)
if __name__=='__main__':
    try:main()
    except (OSError,RuntimeError,ValueError,KeyError,subprocess.SubprocessError) as e:print('BLOCKED: '+(str(e) if isinstance(e,RuntimeError) else type(e).__name__)+'; private evidence retained.',file=sys.stderr);sys.exit(1)
