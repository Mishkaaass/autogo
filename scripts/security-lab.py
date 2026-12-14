#!/usr/bin/env python3
"""Local defensive engineering lab. No arbitrary URL, real data, or real credentials."""
import argparse, hashlib, importlib.util, json, os, re, secrets, shutil, subprocess, sys, tempfile
from pathlib import Path
sys.dont_write_bytecode=True
ROOT=Path(__file__).resolve().parent.parent
spec=importlib.util.spec_from_file_location('security_scan',ROOT/'scripts/security-scan.py')
scan=importlib.util.module_from_spec(spec);spec.loader.exec_module(scan)
SEMGREP='docker.io/semgrep/semgrep:1.188.0'
GITLEAKS='ghcr.io/gitleaks/gitleaks:v8.30.1@sha256:c00b6bd0aeb3071cbcb79009cb16a60dd9e0a7c60e2be9ab65d25e6bc8abbb7f'
ZAP='docker.io/zaproxy/zap-stable@sha256:d0fa70b1d435b883ed66ab97f8b50a5406dc75e9fbaeef80a8884293c8f9437c'
SOURCE_DIRS={'api','web','db','events','scripts','security','monitoring','infra','docs','.github'}
SKIP={'node_modules','dist','coverage','__pycache__','.git','.venv','.terraform','target','backups'}
SUFFIXES={'.ts','.tsx','.js','.mjs','.cjs','.py','.sh','.sql','.json','.yaml','.yml','.toml','.tf','.md','.txt','.html','.css','.conf','.webmanifest','.example'}

def call(cmd,timeout=900,**kw):
    return subprocess.run(cmd,cwd=ROOT,check=True,timeout=timeout,stdin=subprocess.DEVNULL,**kw)

def refresh(d):
    if d[0]=='sudo':subprocess.run(['sudo','-v'],check=True)

def pull(d,ref,prefer_local=False):
    refresh(d)
    if prefer_local:
        try:
            image=scan.image_id(d,ref)
        except (RuntimeError,subprocess.SubprocessError):pass
        else:
            print('Using cached image: '+ref+' -> '+image,flush=True);return image
    print('Pulling '+ref+' (large images may take time)',flush=True)
    try:call(d+['pull',ref],timeout=3600)
    except subprocess.CalledProcessError:
        if not ref.startswith('ghcr.io/'):raise
        # Retry anonymous only on the same verified local daemon, preserving all logins.
        daemon=scan.check.run(d+['info','--format','{{.ID}}'])
        with tempfile.TemporaryDirectory(prefix='anonymous-',dir=scan.state_dir()) as cfg:
            anonymous=d+['--config',cfg,'--host','unix:///var/run/docker.sock']
            if not daemon or scan.check.run(anonymous+['info','--format','{{.ID}}'])!=daemon:raise RuntimeError('Anonymous retry would use a different Docker daemon')
            call(anonymous+['pull',ref],timeout=3600)
    refresh(d)
    image=scan.image_id(d,ref)
    print('Scanner/base identity: '+ref+' -> '+image,flush=True);return image

def snapshot(dst):
    # Never mount the actual working tree, private .env, Docker socket, or backups.
    count=0
    if (ROOT/'.git').exists():
        tracked=subprocess.check_output(['git','ls-files','-z'],cwd=ROOT).split(b'\0')
        for raw in filter(None,tracked):
            rel=Path(os.fsdecode(raw));src=ROOT/rel
            if rel.is_absolute() or '..' in rel.parts or not src.is_file() or src.is_symlink() or src.resolve()!=src.absolute():raise RuntimeError('Unsafe tracked file')
            if src.stat().st_size>5*1024*1024:raise RuntimeError('Oversized tracked file; review locally')
            out=dst/rel;out.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(src,out);count+=1
        if count<20:raise RuntimeError('Incomplete tracked source snapshot')
        print(f'Exact tracked source snapshot: {count} files',flush=True);return
    for directory,dirs,files in os.walk(ROOT,followlinks=False):
        p=Path(directory);rel=p.relative_to(ROOT)
        dirs[:]=[x for x in dirs if x not in SKIP and not (p/x).is_symlink() and (rel.parts or x in SOURCE_DIRS)]
        for name in files:
            src=p/name;r=src.relative_to(ROOT)
            if src.is_symlink() or not src.is_file() or (name.startswith('.env') and name!='.env.example') or name.endswith(('.dump','.pem','.key','.p12','.pfx','.log')):continue
            if src.suffix not in SUFFIXES and not name.startswith('Dockerfile') and name not in {'.dockerignore','.gitignore','LICENSE'}:continue
            if src.stat().st_size>5*1024*1024:raise RuntimeError('Source file exceeds scan bound; review locally: '+str(r))
            out=dst/r;out.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(src,out);count+=1
    if count<20:raise RuntimeError('Incomplete source snapshot')
    print(f'Isolated source snapshot: {count} files',flush=True)

def logged(cmd,log,timeout=900,*,input_data=None):
    with log.open('wb') as out:
        source={'stdin':subprocess.DEVNULL} if input_data is None else {'input':input_data}
        result=subprocess.run(cmd,cwd=ROOT,stdout=out,stderr=subprocess.STDOUT,timeout=timeout,**source)
    print(('PASS' if result.returncode==0 else 'FAIL')+f': {log.stem} (exit {result.returncode}; private log: {log})',flush=True)
    if result.returncode and log.name=='api-security.log':
        with log.open('rb') as f:
            f.seek(max(0,log.stat().st_size-65536))
            for line in f.read().decode('utf-8',errors='replace').splitlines():
                if re.fullmatch(r'AUTOGO_FIXTURE_FAILURE check=[0-9]{1,4} line=[0-9]{1,4} actual=[0-9]{1,3} expected=[0-9]{1,3} kind=(assertion|runtime)',line):print(line,flush=True)
    return result.returncode==0

def gitleaks_scan(common,gle,src,mode,state):
    name='gitleaks-'+('history' if mode=='git' else 'source')
    reportdir=state/name;reportdir.mkdir(mode=0o700)
    target='/history' if mode=='git' else '/src'
    cmd=common+['-v',f'{src}:{target}:ro','-v',f'{reportdir}:/report:rw','-w',target,gle,mode,target]
    if mode=='git':cmd+=['--log-opts=--all']
    cmd+=['--redact=100','--no-banner','--ignore-gitleaks-allow','--exit-code=23','--report-format=json','--report-path=/report/findings.json']
    with (state/(name+'.log')).open('wb') as out:
        r=subprocess.run(cmd,cwd=ROOT,stdin=subprocess.DEVNULL,stdout=out,stderr=subprocess.STDOUT,timeout=900)
    if r.returncode==0:
        print('PASS: '+name,flush=True);return True
    if r.returncode!=23:
        print(f'FAIL: {name} scanner error (exit {r.returncode}); see private log {state/(name+".log")}',flush=True);return False
    path=reportdir/'findings.json'
    if not path.is_file():print('FAIL: Gitleaks findings report missing.',flush=True);return False
    findings=json.loads(path.read_text())
    if not isinstance(findings,list) or not findings:print('FAIL: unexpected Gitleaks findings report.',flush=True);return False
    print(f'FAIL: {name}: {len(findings)} finding(s). Only file, line and rule below; do not share full report.',flush=True)
    for x in findings[:50]:
        print(json.dumps({'file':str(x.get('File','?'))[:300],'line':x.get('StartLine'),'rule':str(x.get('RuleID','?'))[:100]},ensure_ascii=True),flush=True)
    return False

def offline_scans(d,state,require_history):
    status=[]
    with tempfile.TemporaryDirectory(prefix='source-',dir=state) as work:
        src=Path(work)/'source';src.mkdir();snapshot(src)
        common=d+['run','--rm','--pull=never','--network','none','--cap-drop','ALL','--security-opt','no-new-privileges:true','--pids-limit','256','--memory','1536m','--user',f'{os.getuid()}:{os.getgid()}','-e','HOME=/tmp','--read-only','--tmpfs','/tmp:rw,nosuid,nodev,size=256m']
        sem=pull(d,SEMGREP)
        status.append(logged(common+['-v',f'{src}:/src:ro','-w','/src','--entrypoint','semgrep',sem,'scan','--config','/src/security/semgrep.yml','--metrics=off','--disable-version-check','--strict','--error','--jobs','1','/src/api/src','/src/web/src','/src/events'],state/'semgrep.log'))
        gle=pull(d,GITLEAKS)
        status.append(gitleaks_scan(common,gle,src,'dir',state))
        if (ROOT/'.git').exists():
            # Isolated clone includes reachable refs only, not working-tree secrets or credential files.
            history=Path(work)/'history';call(['git','clone','--mirror','--no-local',str(ROOT),str(history)],timeout=180)
            status.append(gitleaks_scan(common,gle,history,'git',state))
            if subprocess.check_output(['git','rev-parse','--is-shallow-repository'],cwd=ROOT,text=True).strip()!='false':
                print('INCOMPLETE: shallow Git history.',flush=True);status.append(False)
        else:
            print('INCOMPLETE: no Git checkout; source scan only, history cannot be certified.',flush=True)
            if require_history:status.append(False)
    return all(status)

def local_build(d,ref,context,fresh=False):
    refresh(d)
    call(d+['build']+(['--no-cache'] if fresh else [])+['-t',ref,str(context)],timeout=1800)
    refresh(d)
    return scan.image_id(d,ref)

def isolation_fixtures():
    """Create independent synthetic accounts. Call only in a fresh, isolated test DB."""
    rows=[]
    credentials={}
    for email,name,role,key in (
        ('second-customer@fixture.invalid','Second fixture customer','customer','AUTOGO_ISOLATION_PASSWORD'),
        ('unapproved-partner@fixture.invalid','Unapproved fixture partner','provider','AUTOGO_UNAPPROVED_PASSWORD'),
    ):
        credentials[key]=secrets.token_hex(24)
        salt=secrets.token_hex(16)
        digest=hashlib.scrypt(credentials[key].encode(),salt=salt.encode(),n=16384,r=8,p=1,dklen=64).hex()
        rows.append(f"('{email}','{name}','{role}','{salt}:{digest}',now())")
    sql="BEGIN; INSERT INTO users(email,name,role,password_hash,verified_at) VALUES "+','.join(rows)+"; INSERT INTO partner_profiles(user_id,approved) SELECT id,false FROM users WHERE email='unapproved-partner@fixture.invalid'; COMMIT;"
    # Transmit generated credentials through private stdin, not process arguments or Compose configuration.
    runner="Object.assign(process.env,"+json.dumps(credentials)+"); await import('./security-lab.mjs');\n"
    return sql.encode(),runner.encode()

def run_lab(d,state,*,image_scan=True,active=False,api_only=False,db_candidate=False):
    # Unique scope prevents accidental use of normal AutoGo data or names.
    project='autogo-security-lab-'+secrets.token_hex(5)
    tag={svc:project+'-'+svc+':candidate' for svc in ('api','web')}
    for path in ('api/package-lock.json','web/package-lock.json'):
        if not (ROOT/path).is_file():raise RuntimeError('Reviewed dependency locks required')
    # Get large DAST dependency first; API-only regression never needs ZAP.
    zap=None if api_only else pull(d,ZAP,prefer_local=True)
    ids={svc:local_build(d,tag[svc],ROOT/svc) for svc in ('api','web')}
    db=scan.image_id(d,'autogo-security-candidate-db:local') if db_candidate else local_build(d,project+'-db:portable',ROOT/'infra/images/db')
    dbtag=project+'-db:candidate';call(d+['image','tag',db,dbtag]);tag['db']=dbtag;ids['db']=db
    # No secrets from AutoGo .env are read or copied; only newly generated test values.
    envfile=state/'lab.env';envfile.write_text(''.join(f'LAB_{svc.upper()}_IMAGE={ref}\n' for svc,ref in tag.items())+''.join(f'{name}={secrets.token_hex(24)}\n' for name in ('LAB_DB_ADMIN','LAB_DB_APP','LAB_DEMO_PASSWORD')))
    compose=d+['compose','--project-name',project,'--project-directory',str(ROOT),'--env-file',str(envfile),'-f',str(ROOT/'security/compose.lab.yaml')]
    (state/'lab-images.json').write_text(json.dumps(ids,indent=2)+'\n')
    status=[]
    try:
        refresh(d);call(compose+['config','--quiet']);call(compose+['up','-d','--no-build','--pull','never','--wait','--wait-timeout','180','db'])
        for migration in sorted((ROOT/'db').glob('0[0-9][0-9]-*.sql')):
            if migration.name.startswith(('001-','002-')):continue
            print('Synthetic DB migration: '+migration.name,flush=True)
            with migration.open('rb') as f:subprocess.run(compose+['exec','-T','db','psql','-w','-U','autogo_admin','-d','autogo','-v','ON_ERROR_STOP=1'],cwd=ROOT,stdin=f,check=True,timeout=90)
        refresh(d);call(compose+['up','-d','--no-build','--pull','never','--wait','--wait-timeout','180','api','web'])
        for svc,expected in ids.items():
            cid=scan.check.run(compose+['ps','-q',svc]);actual=scan.check.config(d,cid,'Image')
            if actual!=expected:raise RuntimeError('Lab image identity changed: '+svc)
            if any(v for v in (scan.check.config(d,cid,'NetworkSettings.Ports') or {}).values()):raise RuntimeError('Lab port unexpectedly published')
        for net in ('storage','application'):
            if scan.check.run(d+['network','inspect','--format','{{.Internal}}',project+'_'+net])!='true':raise RuntimeError('Lab network not internal')
        print('PASS: isolated synthetic stack; no published port or production volume',flush=True)
        print('AUTOGO_TEST_PHASE lab-fixture',flush=True)
        fixture_sql,fixture_runner=isolation_fixtures()
        with (state/'fixture-provision.log').open('wb') as out:
            subprocess.run(compose+['exec','-T','db','psql','-X','-q','-w','-U','autogo_admin','-d','autogo','-v','ON_ERROR_STOP=1'],cwd=ROOT,input=fixture_sql,stdout=out,stderr=subprocess.STDOUT,check=True,timeout=30)
        print('AUTOGO_TEST_PHASE lab-api',flush=True)
        status.append(logged(compose+['exec','-T','api','node','--input-type=module','-'],state/'api-security.log',timeout=240,input_data=fixture_runner))
        if status[-1]:print((state/'api-security.log').read_text(),flush=True)
        if api_only:
            print('PARTIAL: API regression only; ZAP and image gate not run.',flush=True)
            return all(status)
        # Passive, bounded DAST. It cannot reach the real stack or the internet.
        refresh(d)
        zap_name=project+'-zap'
        zap_cmd=d+['run','--rm','--name',zap_name,'--pull=never','--network',project+'_application','--cap-drop','ALL','--security-opt','no-new-privileges:true','--pids-limit','256','--memory','1536m','-v',f'{ROOT}/security/zap-rules.conf:/zap/wrk/autogo-rules.conf:ro',zap]
        try:
            status.append(logged(zap_cmd+['zap-baseline.py','-c','autogo-rules.conf','-t','http://web:8080','-m','1','-T','5','-s'],state/'zap-baseline.log',timeout=480))
            if active:
                status.append(logged(zap_cmd+['zap-full-scan.py','-c','autogo-rules.conf','-t','http://web:8080','-m','1','-T','5','-s','-z','-config scanner.maxScanDurationInMins=5 -config scanner.maxRuleDurationInMins=1'],state/'zap-active.log',timeout=720))
        finally:
            # Remove only our uniquely named temporary scanner if it survived a timeout.
            refresh(d)
            subprocess.run(d+['rm','-f',zap_name],cwd=ROOT,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=20)

        if image_scan:
            status.append(scan.scan_images(d,{image:[svc] for svc,image in ids.items()},scan.state_dir())==0)
    finally:
        # Delete only this newly generated lab project and its synthetic volume.
        # No general prune, no production project down, no image removal.
        if re.fullmatch(r'autogo-security-lab-[a-f0-9]{10}',project):
            try:refresh(d);call(compose+['down','-v','--timeout','10'],timeout=120)
            finally:envfile.unlink(missing_ok=True)
    return all(status)

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('mode',choices=['source','lab','all','candidates']);p.add_argument('--require-history',action='store_true');p.add_argument('--active',action='store_true',help='Optional bounded anonymous active ZAP scan, synthetic lab only');p.add_argument('--api-only',action='store_true',help='Synthetic API regression only; no DAST/image clearance');p.add_argument('--db-candidate',action='store_true',help='Use the separately scanned local DB candidate in the disposable lab');p.add_argument('--fresh',action='store_true',help='Refresh build layers for candidates only');a=p.parse_args()
    if a.fresh and a.mode!='candidates':p.error('--fresh requires candidates')
    if a.db_candidate and a.mode!='lab':p.error('--db-candidate requires lab')
    if a.api_only and (a.mode!='lab' or a.active):p.error('--api-only requires lab without --active')
    if os.geteuid()==0:raise RuntimeError('Use normal user, DOCKER_SUDO=1 if needed')
    os.umask(0o077);d=scan.check.docker_prefix();state=Path(tempfile.mkdtemp(prefix='lab-',dir=scan.state_dir()))
    print('Private security evidence: '+str(state),flush=True);results=[]
    if a.mode in ('source','all'):results.append(offline_scans(d,state,a.require_history))
    if a.mode=='candidates':
        images={}
        for svc in ('api','web'):
            if not (ROOT/svc/'package-lock.json').is_file():raise RuntimeError('Reviewed dependency locks required')
            ref='autogo-security-candidate-'+svc+':local'
            image=local_build(d,ref,ROOT/svc,fresh=a.fresh);images.setdefault(image,[]).append(svc)
        (state/'candidate-images.json').write_text(json.dumps(images,indent=2)+'\n')
        results.append(scan.scan_images(d,images,scan.state_dir())==0)
        print('Candidates only; active services were not replaced.',flush=True)
    if a.mode in ('lab','all'):results.append(run_lab(d,state,active=a.active,api_only=a.api_only,db_candidate=a.db_candidate))
    print(('PASS' if all(results) else 'BLOCKED')+': selected lab gates; not production certification.',flush=True)
    return int(not all(results))
if __name__=='__main__':
    try:sys.exit(main())
    except (OSError,ValueError,RuntimeError,subprocess.SubprocessError) as e:
        print('Security lab stopped: '+type(e).__name__+'; review private reports.',file=sys.stderr);sys.exit(1)
