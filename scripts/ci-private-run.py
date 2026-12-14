#!/usr/bin/env python3
"""Suppress raw command output on hosted CI; never upload private logs."""
import os,re,subprocess,sys,tempfile

def safe_diagnostics(log):
    # Only fixed phase names and bounded numeric fixture failure metadata. No raw output.
    patterns=(r'AUTOGO_TEST_PHASE (?:portable-build|portable-db|portable-fixture|portable-api|portable-kafka|lab-fixture|lab-api)',r'AUTOGO_FIXTURE_FAILURE check=[0-9]{1,4} line=[0-9]{1,4} actual=[0-9]{1,3} expected=[0-9]{1,3} kind=(?:assertion|runtime)')
    with open(log,'rb') as f:
        f.seek(max(0,os.fstat(f.fileno()).st_size-65536))
        rows=f.read().decode('utf-8',errors='replace').splitlines()
    return [line for line in rows if any(re.fullmatch(p,line) for p in patterns)][-8:]

def main():
    if os.getenv('GITHUB_ACTIONS')!='true':raise SystemExit('CI wrapper only; run the underlying command locally for private diagnostics')
    os.umask(0o077)
    payload=sys.stdin.buffer.read(1024*1024+1)
    if not payload or len(payload)>1024*1024:raise SystemExit('Invalid CI command')
    with tempfile.TemporaryDirectory(prefix='autogo-ci-',dir=os.getenv('RUNNER_TEMP') or None) as d:
        with open(os.path.join(d,'step.log'),'wb') as log:
            result=subprocess.run(['bash','-e','-o','pipefail','-s'],input=payload,stdout=log,stderr=subprocess.STDOUT)
        if result.returncode:
            for line in safe_diagnostics(os.path.join(d,'step.log')):print(line,flush=True)
        print('PASS: CI step completed' if result.returncode==0 else 'FAIL: CI step failed; reproduce the named step locally for private diagnostics',flush=True)
        return 0 if result.returncode==0 else 1
if __name__=='__main__':sys.exit(main())
