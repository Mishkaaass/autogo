#!/usr/bin/env python3
"""Scan exact running AutoGo image IDs; no Docker socket mounted into scanner."""
import argparse, datetime, importlib.util, json, os, re, shutil, subprocess, sys, tempfile, tarfile
from pathlib import Path

sys.dont_write_bytecode=True
ROOT=Path(__file__).resolve().parent.parent
spec=importlib.util.spec_from_file_location('security_check',ROOT/'scripts/security-check.py')
check=importlib.util.module_from_spec(spec);spec.loader.exec_module(check)
# Same reviewed release and blocking policy as the Event-Driven Platform repo.
SCANNER='docker.io/aquasec/trivy:0.76.2@sha256:8f6bb947dbc528902e11f2f5be52f7b519f6a39d5d148f41166f2040499768fb'

def classify(report):
    counts={'critical':0,'fixable_high':0,'unfixed_high':0}
    findings=[]
    results=report.get('Results')
    if not isinstance(results,list) or not results:raise ValueError('No image scan results')
    for result in results:
        for v in result.get('Vulnerabilities') or []:
            severity=v.get('Severity');fix=str(v.get('FixedVersion') or '').strip()
            if severity=='CRITICAL':key='critical'
            elif severity=='HIGH':key='fixable_high' if fix else 'unfixed_high'
            else:continue
            counts[key]+=1
            findings.append((key,str(v.get('VulnerabilityID') or '?'),str(v.get('PkgName') or '?'),fix or 'none'))
    return counts,findings

def state_dir():
    root=Path.home()/'.local/state/autogo-security'
    if root.is_symlink():raise RuntimeError('Refusing symlinked security state')
    root.mkdir(parents=True,mode=0o700,exist_ok=True);root.chmod(0o700)
    return root

def call(args,timeout=600,**kwargs):
    # Never pass application credentials or source files to the scanner.
    subprocess.run(args,cwd=ROOT,check=True,timeout=timeout,stdin=subprocess.DEVNULL,**kwargs)

def image_id(docker, ref):
    image=check.run(docker+['image','inspect','--format','{{.Id}}',ref])
    if not re.fullmatch(r'sha256:[a-f0-9]{64}',image):raise RuntimeError('Unexpected image ID')
    return image

def validate_archive(archive):
    with tarfile.open(archive,'r:*') as tar:
        member=tar.extractfile('manifest.json')
        if not member:raise ValueError('Docker manifest missing')
        manifest=json.load(member)
        if not isinstance(manifest,list) or len(manifest)!=1:raise ValueError('Expected exactly one platform manifest')
        names=set(tar.getnames())
        for entry in manifest:
            if not entry.get('Layers') or not all(name in names for name in [entry['Config'],*entry['Layers']]):raise ValueError('Incomplete Docker archive; no vulnerability result')

def export_image(docker,image,archive):
    platform=check.run(docker+['image','inspect','--format','{{.Os}}/{{.Architecture}}',image])
    if not re.fullmatch(r'linux/(amd64|arm64)',platform):raise RuntimeError('Unsupported image platform')
    try:
        with archive.open('wb') as out:call(docker+['image','save','--platform='+platform,image],timeout=600,stdout=out)
        validate_archive(archive)
    except (subprocess.CalledProcessError,ValueError,KeyError,tarfile.TarError):
        # Older daemons or incomplete native manifests: one retry on the SAME ID.
        # Validation still rejects multiple platforms or missing blobs.
        with archive.open('wb') as out:call(docker+['image','save',image],timeout=600,stdout=out)
        validate_archive(archive)

def scan_images(docker,images,state):
    cache=state/'trivy-cache'
    if cache.is_symlink():raise RuntimeError('Refusing symlinked scanner cache')
    cache.mkdir(mode=0o700,exist_ok=True);cache.chmod(0o700)
    report_dir=Path(tempfile.mkdtemp(prefix=datetime.datetime.now(datetime.timezone.utc).strftime('scan-%Y%m%dT%H%M%S-'),dir=state))
    (report_dir/'inventory.json').write_text(json.dumps(images,indent=2)+'\n')
    print(f'Scanning {len(images)} unique image IDs. Private reports: {report_dir}',flush=True)
    print('Downloading pinned scanner and current vulnerability database; Internet and disk space required.',flush=True)
    call(docker+['pull',SCANNER],timeout=600)
    failed=0
    for i,(image,services) in enumerate(sorted(images.items()),1):
        name='+'.join(sorted(services));print(f'[{i}/{len(images)}] {name} — {image[:19]}',flush=True)
        # Refresh sudo before long operations; never run this Python script as root.
        if docker[0]=='sudo':subprocess.run(['sudo','-v'],check=True)
        with tempfile.TemporaryDirectory(prefix='image-',dir=state) as work:
            work=Path(work);archive=work/'image.tar'
            # Check space before exporting; delete only our temporary archive on exit.
            try:
                # A missing old image is an incomplete scan, not a clean result.
                error_file=report_dir/(name+'.error.txt')
                with error_file.open('wb') as err:
                    meta=subprocess.run(docker+['image','inspect','--format','{{.Size}}',image],cwd=ROOT,stdout=subprocess.PIPE,stderr=err,timeout=30,check=True)
                    size=int(meta.stdout.strip())
                    if shutil.disk_usage(work).free < size*2 + 4*1024**3:
                        raise RuntimeError('Insufficient free disk for safe temporary export')
                    export_image(docker,image,archive)
                error_file.unlink(missing_ok=True)
                scratch=work/'scratch';scratch.mkdir(mode=0o700)
                report=report_dir/(name+'.json')
                cmd=docker+['run','--rm','--pull=never','--user',f'{os.getuid()}:{os.getgid()}',
                     '--read-only','--cap-drop','ALL','--security-opt','no-new-privileges:true','--pids-limit','128','--memory','1536m',
                     '--tmpfs','/tmp:rw,nosuid,nodev,size=64m','-e','HOME=/tmp','-e','TMPDIR=/scratch',
                     '-v',f'{scratch}:/scratch:rw',
                     '-v',f'{archive}:/input/image.tar:ro','-v',f'{cache}:/cache:rw',
                     '--entrypoint','/usr/local/bin/trivy',SCANNER,'image','--cache-dir','/cache','--scanners','vuln','--pkg-types','os,library',
                     '--parallel','1','--input','/input/image.tar','--severity','HIGH,CRITICAL','--ignore-unfixed=false','--format','json','--no-progress','--exit-code','0','--timeout','20m']
                with report.open('wb') as out:call(cmd,timeout=1260,stdout=out)
                counts,findings=classify(json.loads(report.read_text()))
                blocked=counts['critical']+counts['fixable_high']>0
                print(('FAIL' if blocked else 'PASS')+f": critical={counts['critical']} fixable_high={counts['fixable_high']} unfixed_high={counts['unfixed_high']}",flush=True)
                for kind,cve,pkg,fix in findings[:20]:
                    # Only CVE/package metadata from the scanner; never print package secrets.
                    print(f'  {kind} {cve[:100]} {pkg[:100]} fixed={fix[:100]}',flush=True)
                if len(findings)>20:print('  Additional findings in private report.',flush=True)
                failed+=int(blocked)
            except (OSError,ValueError,RuntimeError,tarfile.TarError,KeyError,subprocess.SubprocessError) as e:
                print('FAIL: scan did not complete ('+type(e).__name__+')',flush=True);failed+=1
                if isinstance(e,(ValueError,RuntimeError)):print('  '+str(e),flush=True)
                if isinstance(e,subprocess.CalledProcessError):print('  Exact image unavailable or Docker/scanner command failed; no substitute image accepted.',flush=True)
                with (report_dir/(name+'.error.txt')).open('a') as out:out.write(type(e).__name__+'\n')
    print(f'Image scan gate: {failed} failed image(s) of {len(images)}. Unfixed HIGH findings remain visible; all CRITICAL and fixable HIGH block.',flush=True)
    return int(failed!=0)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    group=parser.add_mutually_exclusive_group()
    group.add_argument('--app-only',action='store_true')
    group.add_argument('--ci-core',action='store_true',help='Require app and Kafka, not full monitoring and routing')
    group.add_argument('--candidate',action='append',metavar='SERVICE=IMAGE_ID',help='Scan only specified candidate IDs; not runtime certification')
    args=parser.parse_args();os.umask(0o077)
    docker=check.docker_prefix();state=state_dir();images={}
    if args.candidate:
        for pair in args.candidate:
            name,sep,image=pair.partition('=')
            if not sep or not re.fullmatch(r'[a-z][a-z0-9-]{0,50}',name) or not re.fullmatch(r'sha256:[a-f0-9]{64}',image):raise RuntimeError('Invalid candidate')
            if image_id(docker,image)!=image:raise RuntimeError('Candidate changed')
            images.setdefault(image,[]).append(name)
        print('Candidate scan; running containers are not changed.',flush=True)
    else:
        project=check.project_name(docker);containers=check.list_containers(docker,project)
        required={'api','web','db'}
        if args.ci_core:required|={'kafka','event-relay','event-audit','event-analytics'}
        elif not args.app_only:required|=check.OPTIONAL
        missing=required-set(containers)
        if missing and not args.app_only:print('INCOMPLETE full inventory: '+', '.join(sorted(missing)),flush=True)
        if not {'api','web','db'}<=set(containers):raise RuntimeError('Start application first')
        selected={k:v for k,v in containers.items() if not args.app_only or k in required}
        for name,cid in selected.items():
            image=check.config(docker,cid,'Image')
            if not re.fullmatch(r'sha256:[a-f0-9]{64}',image):raise RuntimeError('Unexpected image ID')
            images.setdefault(image,[]).append(name)
    result=scan_images(docker,images,state)
    if not args.candidate:
        current=check.list_containers(docker,project)
        if any(current.get(name)!=cid or check.config(docker,cid,'Image')!=image for image,names in images.items() for name in names for cid in [selected[name]]):
            print('FAIL: runtime inventory changed during scan. Re-run.',flush=True);result=1
        if missing:result=1
    if args.candidate or args.app_only or args.ci_core:print('Partial evidence only, not a full-stack release gate.',flush=True)
    return result

if __name__=='__main__':
    try:
        if os.geteuid()==0:raise RuntimeError('Run as normal user with DOCKER_SUDO=1 if needed')
        sys.exit(main())
    except (OSError,ValueError,RuntimeError,subprocess.SubprocessError) as e:
        print('Scan stopped: '+str(e) if isinstance(e,RuntimeError) else 'Scan stopped: '+type(e).__name__,file=sys.stderr);sys.exit(1)
