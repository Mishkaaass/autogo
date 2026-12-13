#!/usr/bin/env python3
"""Local operator-only activation. Deliver the one-time code privately to the intended user."""
import hashlib, os, re, secrets, subprocess, sys
from pathlib import Path
if len(sys.argv)!=2 or not re.fullmatch(r'[A-Za-z0-9._+%-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,63}',sys.argv[1]) or len(sys.argv[1])>200:
    sys.exit('Usage: python3 scripts/activate-account.py user@example.com')
email=sys.argv[1].lower()
if email.endswith('@autogo.test'):sys.exit('Demo accounts are already activated.')
root=Path(__file__).resolve().parent.parent
docker=['docker']
if os.environ.get('DOCKER_SUDO')=='1':
    subprocess.run(['sudo','-v'],check=True);docker=['sudo','-n','docker']
code=secrets.token_hex(32);digest=hashlib.sha256(code.encode()).hexdigest()
sql=f"""INSERT INTO account_activation(user_id,token_hash,expires_at)
SELECT id,'{digest}',now()+interval '30 minutes' FROM users WHERE email='{email}' AND verified_at IS NULL
ON CONFLICT(user_id) DO UPDATE SET token_hash=excluded.token_hash,expires_at=excluded.expires_at RETURNING 'issued';"""
# Email is restricted to safe ASCII above; only a hash is sent to the database.
p=subprocess.run(docker+['compose','exec','-T','db','psql','-w','-U','autogo_admin','-d','autogo','-Atq','-v','ON_ERROR_STOP=1'],cwd=root,input=sql,text=True,capture_output=True,timeout=20,check=True)
if p.stdout.strip()!='issued':sys.exit('No pending account found.')
print('One-time activation code (30 minutes). Deliver privately; do not paste into chat or logs:')
print(code)
