# AutoGo security engineering lab

## Read the evidence correctly

127 boundary checks passed on the operator's existing local stack; the image gate did not. Critical vulnerabilities (even if unfixed) and fixable HIGH findings block; unfixed HIGH findings remain visible and require risk review. Scanner errors also block. A passed scan is not a penetration test. Do not expose this local HTTP demo to the internet.

## Commands (Ubuntu, trusted local Docker)

1. `DOCKER_SUDO=1 python3 scripts/security-lab.py source` — local Semgrep rules + redacted Gitleaks source and, where present, Git history. No real .env or DB mounted. Git history is incomplete if no checkout/shallow. Use `--require-history` in CI. Semgrep rules cover selected dangerous sinks; they are not all OWASP rules.
2. `DOCKER_SUDO=1 python3 scripts/security-lab.py lab` — build separate candidates, create a unique synthetic Compose project, apply migrations, verify isolation, run negative API/business-logic tests and ZAP passive baseline, then Trivy scan candidate images. `--active` additionally runs a time-bounded anonymous ZAP full scan against ONLY the synthetic web container. ZAP may warn about intentional demo-only HTTP and missing Secure cookie attributes; warnings block, not silently ignored. No custom target accepted. Lab data volume is disposable; no regular AutoGo volumes are deleted. Images and private reports are retained.
3. `DOCKER_SUDO=1 bash scripts/sre.sh security-up` — rebuild API/web with OS patches, scan exact candidates before local rollout; refuse blocked candidates; preserve routing/SRE and existing data, verify health/security and roll back on verification failure. This is local maintenance, NOT a public release. Run in a maintenance window, not while doing a demo visit. Do not use concurrent Docker builds/upgrades.
4. `DOCKER_SUDO=1 python3 scripts/security-stage.py` — construct DB (same major 16, fresh upstream image), Grafana and OSRM OS-maintenance candidates without replacing running containers. Inspect scan results and remaining embedded Go/library findings. Actual database replacement requires backup/restore drill and compatibility test. Grafana and OSRM upgrades require their own health and data compatibility checks. `apk upgrade` cannot fix compiled Go dependencies in Grafana or PostgreSQL's helper binaries. No blanket ignore or fake clean report.
5. `DOCKER_SUDO=1 python3 scripts/security-scan.py` — repeat full running stack scan. Native-platform export (`docker image save --platform`, API >= 1.48), check archive contains every declared layer, disk-backed temporary files and serial scan. Keep several GB of disk available; Java DB may be large. Do not prune Docker volumes. Prometheus archive failure may need further Docker/registry diagnosis; no partial result counts as PASS.

Reports under `~/.local/state/autogo-security/` are private. Scanner downloads use official versioned/pinned images where available; Semgrep uses a verified publisher's version tag, ZAP stable is mutable but exact local image ID is recorded per run. Production release should lock reviewed digests, sign provenance, generate SBOMs, enforce repository rules and require independent review. CI now includes an isolated lab workflow and core/Kafka image gate; require them in protected branch settings once in Git. Optional full-stack infrastructure verification remains a separate release gate.

## Defense coverage and remaining evidence

| Threat | Existing/new protection | Verification and limits |
|---|---|---|
| SQL injection | PostgreSQL parameters and allowlisted identifiers; minimal DB grants | SQL-shaped login fixture, role and price tests, Semgrep concatenation rules; review all dynamic SQL (fixed fragments in orders/platform). Not a complete injection audit. |
| XSS | React escaping, CSP, no raw HTML, JSON/MIME | SAST sinks, HTML-shaped chat stays JSON; real browser stored/reflected/DOM XSS tests still needed. |
| CSRF | Same-origin intent, strict SameSite cookie | Existing HTTP policy + foreign-origin test. |
| Brute force / credential stuffing | Per-account/global attempt limit, scrypt concurrency and Nginx rate limit | Finite synthetic rate-limit test; distributed throttling, breached password checks, MFA needed before production. |
| Clickjacking | CSP frame-ancestors and X-Frame-Options | Check actual headers. |
| BOLA / IDOR / privilege escalation | Server ownership and role checks, column privileges, deny client role changes | Test three roles and unrelated partner; every endpoint still needs a full authorization matrix. |
| Session hijacking | Random tokens stored hashed, expiry, logout/recovery revocation, reject duplicate cookies | Test forged/duplicate token and logout; local HTTP is not secure transport, TLS/Secure cookies/MFA remain. |
| Race / price / coupon abuse | SQL transaction locks, unique constraints, server totals | Concurrent replay, price fixtures and prior marketplace/smoke tests. Real payment gateway not yet implemented. |
| SSRF | Fixed OSRM and telemetry URLs, no redirects, internal API/DB networks, removed unused external routing origin | Reject unexpected URL field, static review; no comprehensive egress/SSRF test yet. |
| Malicious files | JPEG only, pixel/byte cap, server re-encoding, at most two concurrent decodes | Invalid and valid image fixtures; library CVEs still need patching. |
| Path traversal | Deny hidden/development files in proxy, DB storage not filesystem path from user | Test known sensitive routes. Not a full traversal fuzz suite. |
| Prototype pollution | Reject nested prototype-related keys, nonfinite values, oversized tree | Unit and synthetic HTTP tests. |
| Request smuggling | Strict Node/Nginx parser, reject ambiguous framing, methods and content types | Unit tests for conflicting framing; real parser-pair regression and HTTP/2 testing still required. |
| DDoS | Local timeouts, connection and rate limits, bounded JSON/image/WS | No flood test. Cloud DDoS/WAF, capacity and distributed limits needed. |
| Supply chain | npm locks/audit, Trivy, secret scanning, CI gating | Current compiled-binary findings may remain; signed/pinned supply chain and full scans required. |
| Zero day | Layered isolation, least privilege, monitoring, patch discipline | Cannot guarantee prevention. Independent assessment and incident playbooks required. |

## SOC signals

`http://localhost:13000/d/autogo-security/` after successful local security-up. Prometheus counts API 400/401/403/405/413/415/429, with no IP/email/request-body labels. Grafana shows changes and two Prometheus alert rules signal bursts. These are HTTP outcomes, not verified attacks. Existing Loki logs/Tempo trace IDs help correlate a rejection; Nginx-level rejects are not represented in the API metric. No new Kafka security-event topic, external SOC/SIEM or notification channel yet.

## Learning: why each layer

SAST reads code before a service exists; DAST sees externally visible runtime behavior; API negative tests verify exact business invariants; SCA inspects OS packages and embedded libraries; secret scanning catches accidental credentials in source/history. A release gate combines evidence and blocks on a failed or incomplete scan. Avoid conflating a vulnerability count with successful exploitation. Update, rebuild, scan the exact candidate, test, then deploy only reviewed content; do not patch running containers by hand. Production hardening includes TLS, real authentication/account verification, MFA, payment and privacy controls, WAF/rate limits and third-party penetration testing.
