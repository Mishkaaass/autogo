#!/usr/bin/env python3
"""Suppress raw command output on hosted CI; never upload private logs."""
import os,subprocess,sys,tempfile

def main():
    if os.getenv('GITHUB_ACTIONS')!='true':raise SystemExit('CI wrapper only; run the underlying command locally for private diagnostics')
    os.umask(0o077)
    payload=sys.stdin.buffer.read(1024*1024+1)
    if not payload or len(payload)>1024*1024:raise SystemExit('Invalid CI command')
    with tempfile.TemporaryDirectory(prefix='autogo-ci-',dir=os.getenv('RUNNER_TEMP') or None) as d:
        with open(os.path.join(d,'step.log'),'wb') as log:
            result=subprocess.run(['bash','-e','-o','pipefail','-s'],input=payload,stdout=log,stderr=subprocess.STDOUT)
        print('PASS: CI step completed' if result.returncode==0 else 'FAIL: CI step failed; reproduce the named step locally for private diagnostics',flush=True)
        return 0 if result.returncode==0 else 1
if __name__=='__main__':sys.exit(main())
