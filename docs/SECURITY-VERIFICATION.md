# AutoGo — Cyber Security (local demonstration)

## What changed

The API rejects cross-origin browser writes, non-allowlisted HTTP methods, ambiguous intent headers and compressed mutation bodies. Browser requests must match the local origin; trusted CLI tests may omit browser-only headers, but still need the intent header and normal authorization. JSON parsing has a bounded size and safe error responses. These controls do not replace authentication, ownership checks or role checks. HTTP remains local-demo only.

## Verify the deployed boundary

```bash
DOCKER_SUDO=1 python3 scripts/security-check.py --full
```

On Docker without sudo omit the environment setting. The verifier only inspects the current Compose project and sends bounded requests to the local web port, including rejected requests to a nonexistent API path. It does not create test bookings, log in, change grants, stop containers, print secrets or write business data. `--full` requires Kafka, both consumers, relay, private routing, Prometheus, Grafana, Loki and Tempo. Without `--full` optional services that are running are still inspected.

It checks actual port bindings, Docker privilege flags, sensitive mounts, dedicated internal networks, local secret file permissions, HTTP security headers, anonymous access, the request boundary, WebSocket authorization and database role grants. It queries PostgreSQL catalog privileges, not private business rows. The filename check is **not** a content/history secret scan.

The separate existing demo integration tests exercise authenticated object access, concurrent order acceptance, pricing, photo and GPS privacy. Run them only on an appropriate demo dataset (they create records). A successful boundary test is not an independent penetration test.

## Supply-chain gate

```bash
DOCKER_SUDO=1 python3 scripts/security-scan.py --app-only
DOCKER_SUDO=1 python3 scripts/security-scan.py
```

Use `--app-only` first on a resource-constrained laptop; it scans the current API, web and database image IDs. The second command includes every running container in the AutoGo Compose project (deduplicated by image ID). Each image is temporarily exported to a private directory and scanned by the same digest-pinned Trivy release used in the Event-Driven Platform portfolio. The scanner receives only that archive (read-only) and its private writable cache, never the Docker socket, source checkout, `.env` or database volumes. Internet access is required to obtain the scanner and vulnerability database; free disk and memory are required for archive processing. Scan the unchanged runtime, or rescan if images change during the procedure.

The gate blocks all CRITICAL findings and HIGH findings with a fixed version. Unfixed HIGH findings are reported, not silently suppressed. A scanner error also fails the gate. JSON reports live under `~/.local/state/autogo-security/`; they are not added to Git. Do not interpret a pass as an absence of vulnerabilities or automatically upgrade dependencies without reviewing and retesting.

## What the new gate tests

| Term | Purpose |
| --- | --- |
| Origin & CSRF | Prevent a different web origin from initiating a browser mutation. |
| BOLA / ownership | Verify authorization for each order, not just for the endpoint. Existing integration tests exercise this. |
| Least privilege | Ensure event workers cannot read users, phone numbers, messages, payments or photos. |
| Container isolation | Reduce the impact of a compromised service and keep internal ports unpublished. |
| Vulnerability scan | Compare software in the exact deployed image to known vulnerability records. |
| Fail closed | An incomplete verification or blocking finding returns a nonzero exit status. |

## Remaining release blockers

- Demo login with a shared seeded password, HTTP cookies, no MFA, no public HTTPS or automatic email identity verification. The new local-origin policy intentionally does not enable a production hostname. Production auth/origin/cookie policy must be designed and verified before exposure.
- The application DB role is still shared across API modules; it can insert users and perform its permitted writes. The Kafka workers share a dedicated role. Further privilege separation and secret rotation remain.
- Kafka is a private single-node PLAINTEXT demo, not an authenticated multi-node cluster. Telemetry is local/private and not a production HA deployment. Logs, photos and personal-data retention policies need production review. Image scanner covers known vulnerabilities, not arbitrary malicious code or every supply-chain risk.
- Full source/history secret scanning, automated scanning of release candidates in CI, SBOM/provenance, independent application assessment, native device testing, real payments, cloud deployment and disaster recovery evidence remain separate work. Existing GitHub CI now runs the offline tool tests and the deployed boundary gate; the workflow has not yet run against this candidate.

Never expose the demo to a public network or enter actual customer data. Do not remove orphan containers or volumes as part of security verification.
