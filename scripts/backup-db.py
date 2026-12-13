#!/usr/bin/env python3
"""Local database backup without a tty. Validates archive catalog, not a full restore."""
import os, subprocess, tempfile, sys
from datetime import datetime, timezone
from pathlib import Path
root=Path(__file__).resolve().parent.parent
os.umask(0o077)
if os.environ.get('DOCKER_SUDO')=='1':
    subprocess.run(['sudo','-v'],check=True)
    docker=['sudo','-n','docker']
else:docker=['docker']
state=Path.home()/'.local/state/autogo-db-backups'
state.mkdir(parents=True,mode=0o700,exist_ok=True);state.chmod(0o700)
fd,part=tempfile.mkstemp(prefix='.partial-',suffix='.dump',dir=state);os.close(fd)
partial=Path(part)
try:
    cid=subprocess.check_output(docker+['compose','ps','-q','db'],cwd=root,text=True,timeout=15).strip()
    if not cid:raise RuntimeError('Running AutoGo database container not found')
    with partial.open('wb') as out:
        subprocess.run(docker+['exec',cid,'pg_dump','-w','-U','autogo_admin','-d','autogo','--format=custom','--verbose','--lock-wait-timeout=10s'],stdin=subprocess.DEVNULL,stdout=out,check=True,timeout=120)
    with partial.open('rb') as data:
        if data.read(5)!=b'PGDMP':raise RuntimeError('Invalid database archive')
    with partial.open('rb') as data:
        subprocess.run(docker+['exec','-i',cid,'pg_restore','--list'],stdin=data,stdout=subprocess.DEVNULL,check=True,timeout=60)
    stamp=datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S.%fZ')
    final=state/f'autogo-{stamp}.dump';partial.replace(final)
    print(f'PASS: archive and catalog verified: {final} ({final.stat().st_size} bytes)')
    print('A full restore drill is still required. Backup contains private data; keep it out of Git.')
except (OSError,RuntimeError,subprocess.SubprocessError) as e:
    print(f'Backup failed: {e}',file=sys.stderr);sys.exit(1)
finally:partial.unlink(missing_ok=True)
