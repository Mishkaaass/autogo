# Public-source security review

Scope: local demonstration, not a formal penetration test, OWASP ASVS certification, or approval for Internet deployment. References: OWASP ASVS 5.0 (https://asvs.owasp.org/), GitHub secure use reference (https://docs.github.com/en/actions/reference/security/secure-use).

## Controls and evidence

| Area | Control / test | Scope limit |
|---|---|---|
| SQL injection | Parameter binding; fixed table selection; AST tripwire for application query construction; synthetic SQL-shaped input regression | No proof of absence of all SQL injection; new query shapes require review |
| Authentication/session | Scrypt, hashed sessions, bounded login attempts, role and ownership checks, session reset/revocation | Local demo uses shared generated demo password and HTTP; no MFA, TLS, distributed rate limit |
| XSS/CSRF | React text rendering, CSP without unsafe-inline, JSON boundary, origin and write-header checks, synthetic ZAP scan | Bounded anonymous DAST and specific browser flows only |
| SSRF/path traversal | Fixed OSRM internal host, no arbitrary target URL; strict input and upload validation | Third-party services and future endpoints require separate review |
| Upload | JPEG re-encoding, byte and pixel limits, authorization, work-state validation | Not antivirus or proof against codec zero-days |
| Business logic | Server-side quote, payment simulation, idempotency, transactional state transitions, BOLA/RBAC regression | No real payment processing, PCI or production certification |
| Network | Loopback browser edge, internal DB/app networks, reject unexpected Host, no forwarded trust | Host administrator / Docker access is trusted; not a multi-tenant boundary |
| Logging | Bounded telemetry; generic unexpected HTTP errors; CI raw step output never published | Runtime proxy/DB errors and third-party logs can still contain data; no real data in demo |
| Supply chain | Reviewed dependency locks, source/history scanning, npm audit, pinned core base images, image gate | Upstream OS patch feeds mutable, scanner DB point-in-time, optional Grafana unresolved |
| Publication | Explicit file inventory, tracked/history checks, no private environment, no raw CI logs or artifacts | Manual ownership, dependency-license and GitHub settings review still required |

## Reproduce

Run `python3 scripts/publication-check.py` on the committed source, then `python3 scripts/security-lab.py source --require-history` and `python3 scripts/security-lab.py lab --active` on a local Docker daemon. `DOCKER_SUDO=1` can be used if needed. The lab has a unique project and synthetic volume. `python3 scripts/release-check.py` validates portable core and Kafka. Do not run active scanning against a live service. Browser acceptance was previously performed on the local demo; repeat when UI or security behavior changes.

CI runs the existing private synthetic tests with a wrapper that emits only a safe step result, not raw application/test/scanner output. Reproduce failed steps locally instead of publishing raw logs. GitHub-hosted runners only, read-only checkout permissions, no deployment secrets, no pull_request_target. Configure private vulnerability reporting and repository security settings before making the source public. Review previous workflow logs, releases, artifacts, wiki, and issues in the private repository for secrets before changing visibility. Do not publish container images until their distribution and licensing obligations have been reviewed.

## Explicit remaining risks

The prior Grafana scan identified fixable high findings in the optional monitoring image, including the bundled Tempo datasource. Prior API/event-worker/OSRM scans reported unfixed high findings. See RELEASE-CANDIDATE.md. Public source publication does not imply those images are cleared. Production requires separate TLS/MFA/secret management, data retention/privacy, real payment integration, abuse and availability controls, upstream patching, and independent testing. The public source must not include any workplace or third-party confidential material. Verify ownership and license terms before publication. Public GitHub repositories can be viewed and forked; licensing is not copy protection.
