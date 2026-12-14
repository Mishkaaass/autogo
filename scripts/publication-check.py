#!/usr/bin/env python3
"""Check exact tracked paths, reachable history and source publication controls."""
import ast, os, re, subprocess, sys
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
ALLOWED=set([
  ".github/workflows/ci.yml",
  ".github/workflows/portable-release.yml",
  ".github/workflows/security-lab.yml",
  ".gitignore",
  "COPYRIGHT",
  "LICENSE",
  "README.md",
  "docs/media/ambient.gif",
  "docs/media/architecture.jpg",
  "docs/media/checkout.png",
  "docs/media/drive.gif",
  "docs/media/events.gif",
  "docs/media/finish.gif",
  "docs/media/hero.jpg",
  "docs/media/journey.gif",
  "docs/media/mobile.png",
  "docs/media/partner-offer.png",
  "docs/media/partner-visit.png",
  "docs/media/storefront.png",
  "docs/media/tracking.png",
  "docs/media/trust.gif",
  "SECURITY.md",
  "THIRD_PARTY_NOTICES.md",
  "api/.dockerignore",
  "api/Dockerfile",
  "api/package-lock.json",
  "api/package.json",
  "api/src/auth.ts",
  "api/src/commerce-policy.ts",
  "api/src/commerce.ts",
  "api/src/db.ts",
  "api/src/demo-journey.ts",
  "api/src/demo-runner.ts",
  "api/src/domain.ts",
  "api/src/input.ts",
  "api/src/live-policy.ts",
  "api/src/live.ts",
  "api/src/main.ts",
  "api/src/metrics.ts",
  "api/src/offer-policy.ts",
  "api/src/orders.ts",
  "api/src/photo-codec.ts",
  "api/src/platform-policy.ts",
  "api/src/platform.ts",
  "api/src/pricing.ts",
  "api/src/private-route.ts",
  "api/src/safe-http-error.ts",
  "api/src/schedule.ts",
  "api/src/security-policy.ts",
  "api/src/service-ops.ts",
  "api/src/service-policy.ts",
  "api/src/telemetry.ts",
  "api/src/visit-policy.ts",
  "api/src/work-policy.ts",
  "api/test/commerce.test.cjs",
  "api/test/demo-journey.test.cjs",
  "api/test/domain.test.cjs",
  "api/test/journey-smoke.mjs",
  "api/test/live-policy.test.cjs",
  "api/test/live-smoke.mjs",
  "api/test/marketplace-smoke.mjs",
  "api/test/metrics.test.cjs",
  "api/test/offer.test.cjs",
  "api/test/platform-smoke.mjs",
  "api/test/platform.test.cjs",
  "api/test/pricing.test.cjs",
  "api/test/safe-http-error.test.cjs",
  "api/test/schedule.test.cjs",
  "api/test/scheduling-smoke.mjs",
  "api/test/security-lab-policy.test.cjs",
  "api/test/security-lab.mjs",
  "api/test/security-policy.test.cjs",
  "api/test/service-ops-smoke.mjs",
  "api/test/smoke.mjs",
  "api/test/sql-boundary.test.cjs",
  "api/test/telemetry.test.cjs",
  "api/test/work-policy.test.cjs",
  "api/tsconfig.json",
  "compose.events.yaml",
  "compose.monitoring.yaml",
  "compose.private-routing.yaml",
  "compose.routing.yaml",
  "compose.sre.yaml",
  "compose.yaml",
  "db/001-init.sql",
  "db/002-app-role.sh",
  "db/003-commerce.sql",
  "db/004-marketplace.sql",
  "db/005-scheduling.sql",
  "db/006-platform.sql",
  "db/007-guided-journey.sql",
  "db/008-offer-details.sql",
  "db/009-service-operations.sql",
  "db/010-visit-experience.sql",
  "db/011-kafka-stream.sql",
  "db/012-visit-workflow.sql",
  "db/013-pin-sharing.sql",
  "docs/DISPATCH-OPERATIONS.md",
  "docs/EDGE-EXPERIENCE.md",
  "docs/FLOW-EXPERIENCE.md",
  "docs/GUIDED-JOURNEY.md",
  "docs/LEARNING.md",
  "docs/PHASE-02.md",
  "docs/PHASE-03.md",
  "docs/PHASE-04-MARKETPLACE.md",
  "docs/PHASE-04A-LEARNING.md",
  "docs/PHASE-04A.md",
  "docs/PHASE-04B.md",
  "docs/PLATFORM-EXPERIENCE.md",
  "docs/PRODUCT-EXPERIENCE.md",
  "docs/PUBLICATION-SECURITY.md",
  "docs/RELEASE-CANDIDATE.md",
  "docs/ROADMAP.md",
  "docs/RUNBOOK.md",
  "docs/ENGINEERING-GUIDE.md",
  "docs/SECURITY-ENGINEERING-LAB.md",
  "docs/SECURITY-RECOVERY.md",
  "docs/SECURITY-VERIFICATION.md",
  "docs/SECURITY.md",
  "docs/SERVICE-OPERATIONS.md",
  "docs/SRE-RELIABILITY.md",
  "docs/VISIT-EXPERIENCE.md",
  "docs/VISIT-RELIABILITY.md",
  "events/.dockerignore",
  "events/Dockerfile",
  "events/Dockerfile.kafka",
  "events/contract.py",
  "events/requirements.txt",
  "events/test_contract.py",
  "events/worker.py",
  "infra/aws/.gitignore",
  "infra/aws/database.tf.json",
  "infra/aws/network.tf.json",
  "infra/aws/outputs.tf.json",
  "infra/aws/runtime.tf.json",
  "infra/aws/tests/security.tftest.hcl",
  "infra/aws/versions.tf.json",
  "infra/images/db/Dockerfile",
  "infra/images/osrm/Dockerfile",
  "monitoring/alerts.yml",
  "monitoring/grafana/dashboards/autogo-security.json",
  "monitoring/grafana/dashboards/autogo-sre.json",
  "monitoring/grafana/dashboards/autogo.json",
  "monitoring/grafana/provisioning/dashboards/autogo.yml",
  "monitoring/grafana/provisioning/datasources/prometheus.yml",
  "monitoring/grafana/provisioning/datasources/sre.yml",
  "monitoring/prometheus.yml",
  "monitoring/sre/loki.yml",
  "monitoring/sre/tempo.yml",
  "scripts/activate-account.py",
  "scripts/backup-db.py",
  "scripts/prepare-catalogs.py",
  "scripts/ci-private-run.py",
  "scripts/cloud-lab.sh",
  "scripts/dispatch-up.sh",
  "scripts/docker-common.sh",
  "scripts/edge-up.sh",
  "scripts/flow-up.sh",
  "scripts/journey-up.sh",
  "scripts/kafka.sh",
  "scripts/load-check.mjs",
  "scripts/marketplace-up.sh",
  "scripts/monitoring.sh",
  "scripts/platform-test.sh",
  "scripts/platform-up.sh",
  "scripts/private-routing.sh",
  "scripts/product-up.sh",
  "scripts/publication-check.py",
  "scripts/release-check.py",
  "scripts/reset-account.py",
  "scripts/restore-drill.sh",
  "scripts/security-check.py",
  "scripts/security-evidence.py",
  "scripts/security-lab.py",
  "scripts/security-scan.py",
  "scripts/security-stage.py",
  "scripts/service-ops-check.sh",
  "scripts/service-ops-up.sh",
  "scripts/sre-verify.mjs",
  "scripts/sre.sh",
  "scripts/start.sh",
  "scripts/test-activation.py",
  "scripts/test-dispatch-logic.cjs",
  "scripts/test-edge-policy.mjs",
  "scripts/test-flow-policy.mjs",
  "scripts/test-reset.py",
  "scripts/test-security-lab.py",
  "scripts/test-security-tools.py",
  "scripts/test-service-ops.mjs",
  "scripts/test-visit-policy.mjs",
  "scripts/test.sh",
  "scripts/third-party-inventory.py",
  "scripts/verify-cloud.py",
  "scripts/verify-monitoring.py",
  "scripts/visit-up.sh",
  "security/compose.lab.yaml",
  "security/semgrep.yml",
  "security/zap-rules.conf",
  "web/.dockerignore",
  "web/Dockerfile",
  "web/index.html",
  "web/nginx.conf",
  "web/package-lock.json",
  "web/package.json",
  "web/public/icons/icon-192.png",
  "web/public/icons/icon-512.png",
  "web/public/manifest.webmanifest",
  "web/public/offline.css",
  "web/public/offline.html",
  "web/public/sw.js",
  "web/src/api.ts",
  "web/src/booking.ts",
  "web/src/checkout.tsx",
  "web/src/catalog-policy.ts",
  "web/src/commerce.tsx",
  "web/src/contact-policy.ts",
  "web/src/edge.css",
  "web/src/flow-controls.tsx",
  "web/src/flow-policy.ts",
  "web/src/flow.css",
  "web/src/gps.tsx",
  "web/src/journey-map.tsx",
  "web/src/journey.css",
  "web/src/live.ts",
  "web/src/main.tsx",
  "web/src/map-policy.ts",
  "web/src/map.tsx",
  "web/src/offer-summary.tsx",
  "web/src/operations.tsx",
  "web/src/order-card.tsx",
  "web/src/platform.css",
  "web/src/platform.tsx",
  "web/src/product.css",
  "web/src/route.ts",
  "web/src/receipt-pdf.ts",
  "web/src/service-tools.css",
  "web/src/service-tools.tsx",
  "web/src/storefront.tsx",
  "web/src/style.css",
  "web/src/ui.tsx",
  "web/src/visit-experience.css",
  "web/src/visit-experience.tsx",
  "web/src/visit-policy.ts",
  "web/src/vite-env.d.ts",
  "web/tsconfig.json",
  "web/vite.config.ts"
])

def need(ok,msg):
    if not ok:raise RuntimeError(msg)

def git(*args):return subprocess.check_output(['git',*args],cwd=ROOT,stderr=subprocess.DEVNULL)

def paths(raw):return [os.fsdecode(p) for p in raw.split(b'\0') if p]

def validate_index(require_all=True):
    found=set()
    for rec in paths(git('ls-files','--stage','-z')):
        meta,name=rec.split('\t',1);mode,_,stage=meta.split()
        need(mode in ('100644','100755') and stage=='0','Nonregular or conflicted index entry')
        need(name in ALLOWED,'Unreviewed tracked path: '+name)
        p=ROOT/name;need(p.is_file() and not p.is_symlink() and p.resolve()==p.absolute(),'Unsafe tracked file: '+name)
        need(p.stat().st_size<=5*1024*1024,'Oversized tracked file: '+name);found.add(name)
    if require_all:need(found==ALLOWED,'Missing required tracked files: '+', '.join(sorted(ALLOWED-found)))
    return found

def validate_history():
    need(git('rev-parse','--is-shallow-repository').strip()==b'false','Shallow history')
    commits=git('rev-list','--all').splitlines();need(0<len(commits)<=2000,'Empty or oversized history; review separately')
    for commit in commits:
        for rec in paths(git('ls-tree','-r','-z',commit.decode('ascii'))):
            meta,name=rec.split('\t',1);mode,kind,_=meta.split()
            need(mode in ('100644','100755') and kind=='blob' and name in ALLOWED,'Unexpected historical path: '+name)
    print(f'PASS: {len(commits)} reachable commit(s), allowlisted regular files only')

def check_workflows():
    for p in sorted((ROOT/'.github/workflows').glob('*.yml')):
        s=p.read_text();need('pull_request_target:' not in s and 'self-hosted' not in s and 'secrets.' not in s,'Review unsafe workflow trigger, runner or secret use: '+p.name)
        need(re.search(r'^permissions:\n  contents: read\s*$',s,re.M),'Expected least privilege: '+p.name)
        for line in s.splitlines():
            if re.match(r'\s*-?\s*uses:',line):need(re.search(r'@[a-f0-9]{40}(?:\s|$)',line),'Unpinned action: '+p.name)
        need('persist-credentials: false' in s and 'scripts/ci-private-run.py' in s,'Missing checkout or logging control: '+p.name)
        need('upload-artifact' not in s and 'pull_request_target' not in s,'Unexpected public log artifact or trigger')
    print('PASS: read-only hosted CI, pinned actions, no workflow secrets/raw artifacts')

def python_sql():
    count=0
    for p in (ROOT/'events').glob('*.py'):
        if p.name.startswith('test_'):continue
        for n in ast.walk(ast.parse(p.read_text())):
            if isinstance(n,ast.Call) and isinstance(n.func,ast.Attribute) and n.func.attr=='execute':
                count+=1;need(n.args and isinstance(n.args[0],ast.Constant) and isinstance(n.args[0].value,str),'Review dynamic worker SQL: '+p.name)
    need(count>=9,'Worker SQL coverage missing');print(f'PASS: {count} worker SQL call sites use literal query text')

def main():
    validate_index();validate_history();check_workflows();python_sql()
    need(not git('status','--porcelain','--untracked-files=normal').strip(),'Working tree not clean')
    need(not (ROOT/'.env').exists(),'Private .env present; use the release checkout, not the running stack')
    print('PASS: tracked-source boundary (not a secret scan or production certificate)')
if __name__=='__main__':
    try:main()
    except (OSError,ValueError,RuntimeError,subprocess.SubprocessError) as e:print('BLOCKED: '+(str(e) if isinstance(e,RuntimeError) else type(e).__name__),file=sys.stderr);sys.exit(1)
