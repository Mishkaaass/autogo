#!/usr/bin/env python3
"""Local/CI integration: isolated fixture account; never prints secrets."""
import json, os, secrets, subprocess, time, urllib.request, urllib.error
from pathlib import Path
if os.environ.get('AUTOGO_TEST_FIXTURES')!='1':raise SystemExit('Run on isolated demo stack with AUTOGO_TEST_FIXTURES=1')
root=Path(__file__).resolve().parent.parent
port=next((l.split('=',1)[1] for l in (root/'.env').read_text().splitlines() if l.startswith('AUTOGO_PORT=')), '8080')
if not port.isdecimal() or not 1<=int(port)<=65535:raise SystemExit('Invalid port')
base=f'http://127.0.0.1:{port}/api'
email=f'activation-{secrets.token_hex(8)}@example.invalid';password=secrets.token_hex(20)
# This scenario intentionally exercises more auth operations than the per-account
# limit permits in one minute. Other integration tests also share the edge limiter.
# Retry only a rejected auth request (429, before mutation), within a bounded budget.
# The dedicated security lab still asserts that rate limiting actually occurs.
auth_paths={'/auth/register','/auth/login','/auth/activate','/auth/reset'}
rate_waits_remaining=2
def request(path,payload=None,cookie=None,expected=201):
    global rate_waits_remaining
    headers={'Content-Type':'application/json','X-AutoGo-Request':'1'}
    if cookie:headers['Cookie']=cookie
    while True:
        req=urllib.request.Request(base+path, data=None if payload is None else json.dumps(payload).encode(),headers=headers,method='GET' if payload is None else 'POST')
        try:r=urllib.request.urlopen(req,timeout=20)
        except urllib.error.HTTPError as e:r=e
        with r:
            if r.status==expected:
                return json.loads(r.read()),r.headers.get('Set-Cookie','').split(';')[0]
            if r.status!=429 or path not in auth_paths or rate_waits_remaining<=0:
                raise RuntimeError(f'{path}: status {r.status} expected {expected}')
        rate_waits_remaining-=1
        print('Auth rate limit reached; waiting for configured limiter to recover.',flush=True)
        time.sleep(80)
request('/auth/register',{'email':email,'name':'Activation fixture','password':password,'role':'customer'})
request('/auth/login',{'email':email,'password':password},expected=401)
p=subprocess.run(['python3','scripts/activate-account.py',email],cwd=root,check=True,text=True,capture_output=True,timeout=45)
code=p.stdout.strip().splitlines()[-1]
request('/auth/activate',{'email':email,'code':code})
request('/auth/activate',{'email':email,'code':code},expected=400)
_,cookie=request('/auth/login',{'email':email,'password':password});assert cookie
u,_=request('/auth/me',cookie=cookie,expected=200);assert u['email']==email and u['role']=='customer'
request('/admin/business',cookie=cookie,expected=403);request('/auth/logout',{},cookie)
_,cookie=request('/auth/login',{'email':email,'password':password});assert cookie
p=subprocess.run(['python3','scripts/reset-account.py',email],cwd=root,check=True,text=True,capture_output=True,timeout=45)
code=p.stdout.strip().splitlines()[-1];new=secrets.token_hex(20)
request('/auth/reset',{'email':email,'code':code,'password':new})
request('/auth/me',cookie=cookie,expected=401)
request('/auth/reset',{'email':email,'code':code,'password':new},expected=400)
request('/auth/login',{'email':email,'password':password},expected=401)
_,fresh=request('/auth/login',{'email':email,'password':new});assert fresh
request('/auth/logout',{},fresh)
print('PASS: one-time password reset, old credential rejection and revoked sessions')
