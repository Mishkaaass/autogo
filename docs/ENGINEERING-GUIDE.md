# AutoGo | Engineering guide

[Project README](../README.md) · [Local evaluation runbook](RUNBOOK.md)

The detailed architecture, design rationale, security verification and evidence boundaries. Earlier phase documents record development history; prefer the current source and runbook for fresh evaluations.

**On this page:** [Architecture](#system-architecture) · [Lifecycle](#booking-lifecycle-and-consistency) · [Security](#security-and-verification) · [License](#license-and-commercial-use) · [Engineering notes](#engineering-notes)

## System architecture

See the [visual platform overview](../README.md#system-architecture) in the README and the precise system diagram below.

The application is a modular NestJS backend with a React PWA and an optional event-processing and operations platform — not a collection of independently deployed business microservices. PostgreSQL is the transactional source of truth. Kafka is an asynchronous transport for persisted booking events, not the authority for pricing or order state.

```mermaid
flowchart TB
    subgraph Clients[Browser clients]
        C[Customer PWA]
        P[Partner PWA]
        A[Admin PWA]
    end
    C --> W
    P --> W
    A --> W
    W["Nginx · 127.0.0.1:8080"] <-->|HTTP / WebSocket| API["NestJS · Auth, orders, pricing, service operations"]
    API <-->|Transactions| DB[(PostgreSQL)]
    API -->|Optional internal routing| R[OSRM]
    DB --> O[(Transactional service outbox)]
    O --> RELAY[Python relay worker]
    RELAY -->|Broker ACK| K[Kafka]
    K --> AU[Audit consumer]
    K --> AN[Analytics consumer]
    AU -->|Durable receipts| DB
    AN -->|Durable receipts| DB
    API -->|Metrics| PR[Prometheus]
    API -->|Sanitized logs| L[Loki]
    API -->|OTLP traces| T[Tempo]
    PR --> G[Grafana]
    L --> G
    T --> G
```

### Why these components exist

| Layer | Technology | Responsibility / design rationale |
| :--- | :--- | :--- |
| Experience | React, TypeScript, Vite, PWA | One responsive client for three roles, checkout and live order views; offline shell, no offline order creation claim. |
| Edge | Nginx | Static app, API/WebSocket proxy, CSP and request limits, local-only published port. |
| Business logic | NestJS, TypeScript | Server-owned pricing and policies, authentication, booking state machine, scheduling, support and authorization. |
| Persistence | PostgreSQL | Atomic writes, constraints, role grants, schema migrations, source of truth for order and payment state. |
| Real-time UX | WebSockets + refresh | Invalidate and refresh authorized state as bookings change; no client-side source of truth. |
| Event delivery | Python, Kafka | Transactional outbox relay, broker acknowledgements, idempotent audit/analytics consumers, durable receipts and dead-letter records. |
| Maps | OSRM, OpenStreetMap, MapLibre | Optional locally hosted road geometry and travel estimates. No live traffic; external map tiles are opt-in/controlled. |
| Reliability | Prometheus, Grafana, Loki, Tempo | Metrics, logs, traces, bounded telemetry, alert rules and request investigation. |
| Delivery | Docker Compose, GitHub Actions | Reproducible source recipes, health checks, synthetic tests and gated security verification. |
| Cloud design | Terraform / AWS mock lab | Review network, runtime and database design with mocked provider tests — no live cloud deployment or charges. |

### Booking lifecycle and consistency

```mermaid
stateDiagram-v2
    [*] --> requested: Customer confirms server quote
    requested --> accepted: Assigned partner accepts
    requested --> cancelled: Customer cancels
    accepted --> en_route: Start journey
    en_route --> in_service: Arrival
    in_service --> completed: Required photos and work timestamps
    completed --> [*]
    cancelled --> [*]
```

The database stores the order, the status history and the outbox event within the relevant transaction. The relay publishes sanitized events; downstream consumers use unique receipt keys to avoid duplicate durable processing when deliveries repeat. The architecture is designed around **at-least-once delivery and idempotent effects**, not a blanket exactly-once guarantee. Live location visibility depends on the assigned role, explicit sharing and freshness. The synthetic demo uses deliberately fictional location data.

### Repository map

```text
api/                    NestJS API, domain policies and integration tests
web/                    React PWA, checkout, tracking and operator UI
db/                    PostgreSQL schema and migrations 001–013
events/                Kafka contract, relay, audit and analytics workers
infra/images/          Database and routing image recipes
infra/aws/             Mock-only Terraform AWS examples
monitoring/            Dashboards, alert rules and telemetry configuration
security/              Isolated lab, Semgrep and ZAP configuration
scripts/               Launchers, backup, restore, verification and scanners
docs/                  Design notes, risks and reproducible experiments
.github/workflows/     Integration CI, portable build and security lab
```

## Security and verification

Security is part of the product design rather than an afterthought. The published source includes explicit authorization policies, strict parsing, regression tests, source/history checks and an isolated dynamic analysis lab. The security workflows are visible in [GitHub Actions](https://github.com/Mishkaaass/autogo/actions).

| Risk | Implemented controls and test scope |
| :--- | :--- |
| SQL injection | Bound query values, fixed/validated query shapes, SQL boundary regression and least-privilege DB roles. |
| Broken access control / BOLA | Server-side role and order ownership checks, assigned-only actions and rejected privilege escalation. |
| Authentication and sessions | Scrypt password derivation, hashed session/reset tokens, bounded attempts, one-time activation/reset and session revocation. |
| XSS / CSRF | React text rendering, restrictive CSP, JSON/request-header and origin checks; bounded browser and ZAP coverage. |
| Malicious uploads / SSRF | Image type, size and pixel validation plus JPEG re-encoding; fixed internal routing target and strict URL input boundaries. |
| Business logic / concurrency | Server-side price calculations, idempotency, row locks and guarded photo/work transitions. |
| Exposure / supply chain | Loopback-only edge, private networks, read-only app containers, dependency locks, source/history and image scans. |
| Operational recovery | Health checks, database backup/restore drill, event receipts and documented remaining risks. |

### Reproduce the engineering evidence

Run the following on a **clean Git checkout** on the validated Linux environment (not the active demo directory; the publication gate intentionally rejects a local `.env`). Use `DOCKER_SUDO=1` when required by that host. All lab services are disposable and use synthetic data.

```bash
python3 scripts/publication-check.py
python3 scripts/security-lab.py source --require-history
python3 scripts/security-lab.py lab --active
python3 scripts/release-check.py
```

| Check | Evidence |
| :--- | :--- |
| GitHub CI | Build, unit/integration tests, account lifecycle, bounded load, Kafka transport, database grants and recovery drill. |
| Portable release | Fresh isolated core + Kafka deployment; optional router validation with compatible existing graph. |
| Semgrep / Gitleaks | Static analysis and tracked-source/history secret scans. |
| OWASP ZAP | Baseline and active scanning against an isolated synthetic target. |
| Trivy | Core and Kafka image vulnerability gate: CRITICAL and fixable HIGH block; unfixed HIGH remains visible. |
| Publication review | Explicit path inventory, all prior workflow attempt logs scanned before initial publication, no published raw diagnostic artifacts. |

The original v1.0.0 release passed all three hosted workflows. The browser acceptance run exercised a multi-service booking, mobile UI, confirmed pin, provider offer, approximately one-minute journey, before/after photos, reload, receipt and admin flow. This is bounded evidence — not proof that all attacks or all browser paths are covered.

The local product uses HTTP, shared seeded demo credentials and a single broker. Upstream unfixed high findings and the optional Grafana findings remain documented. No independent penetration-test certificate, production payment integration, SLA or regulatory compliance is claimed. Read the [public-source security review](PUBLICATION-SECURITY.md), [security lab](SECURITY-ENGINEERING-LAB.md) and [security reporting policy](../SECURITY.md).

## License and commercial use

**AutoGo Proprietary Evaluation License v1.0 — not MIT, not an OSI-approved open-source license.**

The complete original AutoGo source is available for non-production learning, isolated security research and professional evaluation, including by prospective employers. Local modifications are permitted for those purposes under the license. Commercial or production operation, resale, sublicensing or independent redistribution beyond the granted rights requires prior written authorization. Separate commercial agreements may include fees or royalties; viewing or evaluating the repository does not automatically create a royalty obligation.

Third-party materials remain under their own licenses. Public GitHub viewing/forking rights and applicable legal rights are not restricted by the original AutoGo license. No binary/container distribution is authorized by the portfolio release beyond the applicable licenses; review obligations separately before distributing images.

- [Full evaluation license](../LICENSE)
- [Copyright notice](../COPYRIGHT)
- [Third-party notices and license inventory](../THIRD_PARTY_NOTICES.md)
- [Security policy](../SECURITY.md)

For commercial licensing or engineering questions, contact the repository owner through the [GitHub profile](https://github.com/Mishkaaass). No production readiness or warranty is implied.

## Engineering notes

The following documents go deeper into the decisions, failure modes and limitations. Earlier phase documents record development history, rather than serving as fresh-install instructions.

| Topic | Read more |
| :--- | :--- |
| Customer and partner experience | [Visit experience](VISIT-EXPERIENCE.md) · [Product experience](PRODUCT-EXPERIENCE.md) |
| Service and operational workflow | [Service operations](SERVICE-OPERATIONS.md) · [Dispatch operations](DISPATCH-OPERATIONS.md) |
| Security engineering | [Security lab](SECURITY-ENGINEERING-LAB.md) · [Public-source review](PUBLICATION-SECURITY.md) |
| Reliability and telemetry | [SRE](SRE-RELIABILITY.md) · [Security recovery](SECURITY-RECOVERY.md) |
| Release evidence and limits | [Release notes](https://github.com/Mishkaaass/autogo/releases/tag/v1.0.0) · [Release scope](RELEASE-CANDIDATE.md) |
