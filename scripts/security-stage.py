#!/usr/bin/env python3
"""Build and scan isolated OS maintenance candidates; never replace live infrastructure."""
import argparse, importlib.util, json, os, re, subprocess, sys, tempfile
from pathlib import Path
sys.dont_write_bytecode=True
ROOT=Path(__file__).resolve().parent.parent
spec=importlib.util.spec_from_file_location('security_scan',ROOT/'scripts/security-scan.py')
scan=importlib.util.module_from_spec(spec);spec.loader.exec_module(scan)

UPGRADE={'db':'apk upgrade --no-cache','grafana':'apk upgrade --no-cache','osrm':'apt-get update && apt-get upgrade -y && rm -rf /var/lib/apt/lists/*'}

DB_BASE='docker.io/library/postgres:16-alpine3.24@sha256:f2f98726820d0342055351c6e9d36e705f5bfffb3dd53ff556325114b08afb6d'
DB_HELPER=r'''RUN set -eux; \
    test -x /usr/local/bin/gosu; \
    test -L /usr/local/bin/su-exec; \
    test "$(readlink /usr/local/bin/su-exec)" = gosu; \
    apk add --no-cache su-exec; \
    for f in /usr/local/bin/docker-entrypoint.sh /usr/local/bin/docker-ensure-initdb.sh; do \
        test -f "$f"; grep -F 'exec gosu postgres' "$f"; \
        sed -i 's/exec gosu postgres/exec su-exec postgres/' "$f"; \
        if grep -E '(^|[[:space:]])gosu[[:space:]]' "$f"; then exit 1; fi; \
    done; \
    rm /usr/local/bin/su-exec /usr/local/bin/gosu; \
    test "$(su-exec postgres id -u)" = "$(id -u postgres)"; \
    test "$(su-exec postgres id -g)" = "$(id -g postgres)"; \
    postgres --version
'''

def dockerfile(base,service,user,db_helper=False):
    if not re.fullmatch(r'autogo-sec-[a-f0-9]{10}-[a-z]+:base',base) or service not in UPGRADE:raise ValueError('Unexpected candidate base')
    if user and not re.fullmatch(r'[a-zA-Z0-9_.-]+(?::[a-zA-Z0-9_.-]+)?',user):raise ValueError('Unexpected image user')
    if db_helper and service!='db':raise ValueError('DB helper replacement requires db')
    return f'FROM {base}\nUSER root\nRUN {UPGRADE[service]}\n'+(DB_HELPER if db_helper else '')+(f'USER {user}\n' if user else '')

def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--service',choices=list(UPGRADE),action='append');parser.add_argument('--db-helper',action='store_true',help='Build isolated PostgreSQL 16 candidate with Alpine su-exec instead of bundled gosu');a=parser.parse_args()
    if a.db_helper and a.service!=['db']:parser.error('--db-helper requires --service db')
    if os.geteuid()==0:raise RuntimeError('Run as normal user with DOCKER_SUDO=1 if necessary')
    os.umask(0o077);d=scan.check.docker_prefix();project=scan.check.project_name(d);running=scan.check.list_containers(d,project)
    state=Path(tempfile.mkdtemp(prefix='candidates-',dir=scan.state_dir()));print('Private candidate evidence: '+str(state),flush=True)
    # Generate a strict unique tag independent of temp-directory spelling.
    import secrets
    tagprefix='autogo-sec-'+secrets.token_hex(5)
    results={};images={};failed=0
    for svc in (a.service or list(UPGRADE)):
        if svc not in running:print('FAIL: missing running '+svc,flush=True);failed+=1;continue
        try:
            if d[0]=='sudo':subprocess.run(['sudo','-v'],check=True)
            current=scan.check.config(d,running[svc],'Image')
            if not re.fullmatch(r'sha256:[a-f0-9]{64}',current):raise RuntimeError('Unexpected image')
            base=current
            if svc=='db':
                # Same PostgreSQL major and Alpine family; upstream rebuild may fix embedded helper binaries.
                ref=DB_BASE if a.db_helper else 'docker.io/library/postgres:16-alpine'
                scan.call(d+['pull',ref],timeout=1800)
                if d[0]=='sudo':subprocess.run(['sudo','-v'],check=True)
                base=scan.image_id(d,ref)
            user=scan.check.run(d+['image','inspect','--format','{{.Config.User}}',base])
            base_tag=tagprefix+'-'+svc+':base';candidate=tagprefix+'-'+svc+':candidate'
            scan.call(d+['image','tag',base,base_tag]);context=state/svc;context.mkdir();(context/'Dockerfile').write_text(dockerfile(base_tag,svc,user,a.db_helper))
            print('Building maintenance candidate for '+svc+' (no service restart)',flush=True)
            scan.call(d+['build','--no-cache','-t',candidate,str(context)],timeout=1200)
            if d[0]=='sudo':subprocess.run(['sudo','-v'],check=True)
            image=scan.image_id(d,candidate);results[svc]={'running':current,'base':base,'candidate':image,'tag':candidate};images.setdefault(image,[]).append(svc)
        except (OSError,ValueError,RuntimeError,subprocess.SubprocessError) as e:
            print('FAIL: '+svc+' candidate build: '+type(e).__name__,flush=True);failed+=1
    (state/'candidates.json').write_text(json.dumps(results,indent=2)+'\n')
    if images:failed+=scan.scan_images(d,images,scan.state_dir())
    else:failed+=1
    if a.db_helper and not failed and 'db' in results:
        if d[0]=='sudo':subprocess.run(['sudo','-v'],check=True)
        scan.call(d+['image','tag',results['db']['candidate'],'autogo-security-candidate-db:local'])
        print('PASS: scanned DB candidate saved; verify with security-lab.py lab --api-only --db-candidate',flush=True)
    print('Candidates only. Database, routing graph, Grafana data and running containers were not replaced.',flush=True)
    print('Remaining compiled-binary findings require an upstream fixed image/rebuild and compatibility verification, not an OS-only package update.',flush=True)
    return int(failed!=0)
if __name__=='__main__':
    try:sys.exit(main())
    except (OSError,ValueError,RuntimeError,subprocess.SubprocessError) as e:print('Stage stopped: '+type(e).__name__,file=sys.stderr);sys.exit(1)
