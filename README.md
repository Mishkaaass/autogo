# AutoGo — Mobile car services marketplace

AutoGo is a runnable engineering portfolio product for booking on-site car services. Customers order a service at a confirmed map pin; partners receive an offer, travel to the customer, capture before/after evidence and complete the job. Administrators manage orders and support. It demonstrates the complete application and its operational lifecycle, rather than an isolated infrastructure exercise.

## Quick start (Linux x86-64, Docker Engine + Compose)

On a clean computer, clone the repository into a directory named `autogo`. Requirements: Python 3, Docker Compose v2, Bash, OpenSSL and network access for pinned image/dependency downloads. Use `DOCKER_SUDO=1` only when your local Docker daemon requires sudo. Do not run these instructions against a separate existing AutoGo installation on the same host without changing the project and ports.

```bash
bash scripts/start.sh
```

Open http://localhost:8080. The generated demo credentials are stored only in the private `.env` file; read them locally with `sed -n 's/^DEMO_PASSWORD=//p' .env`. Never share this file or its values.

Demo accounts: `customer@autogo.test`, `provider@autogo.test`, `provider2@autogo.test`, `admin@autogo.test`.

For the full road-routing experience, use `bash scripts/private-routing.sh up` (downloads and prepares an OpenStreetMap graph; disk/CPU/network required). The demo journey lasts about one minute, and payments are simulated, not charged. Booking and manual workflows work without optional routing; a fallback is explicitly marked illustrative.

Kafka: after creating a demo booking, `bash scripts/kafka.sh up` and `bash scripts/kafka.sh verify`. The workers persist audit and analytics receipts with idempotent event processing.

For a disposable clean build and synthetic regression test, without using the existing application database or ports:

```bash
python3 scripts/release-check.py
```

This tests the core and Kafka. If a compatible local OSRM graph exists, it also tests the rebuilt router against that graph read-only. No existing booking data is used. The tool removes its own synthetic containers and volumes only.

## Architecture

```mermaid
flowchart LR
  C[Customer PWA] --> W[Nginx]
  P[Partner PWA] --> W
  A[Admin PWA] --> W
  W --> API[NestJS API / WebSocket]
  API --> DB[(PostgreSQL)]
  API --> R[Private OSRM]
  DB --> O[Transactional outbox]
  O --> K[Kafka broker]
  K --> AU[Audit worker]
  K --> AN[Analytics worker]
  AU --> DB
  AN --> DB
  API --> M[Prometheus / Loki / Tempo]
  M --> G[Grafana]
```

React/TypeScript PWA, NestJS, PostgreSQL, Kafka, OSRM, Prometheus, Grafana, Loki and Tempo. Terraform mock-only AWS infrastructure examples are in `infra/aws`.

## Engineering and security

- Server-side role and object authorization, strict input validation and CSP.
- Private internal Compose networks, loopback-only published application port, least-privilege database roles.
- Docker build recipes and committed npm dependency locks; database and router maintenance recipes use reviewed pinned base images. OS package repositories and dependency audits are time-dependent, not bit-for-bit reproducible.
- Synthetic integration, security regression, SAST, secret scans, image scans and backup/restore checks in CI.
- The local demo is not a certified production service. Demo accounts, local HTTP, single broker, simulated payments and unresolved upstream findings limit this release. Do not expose it to the Internet.

See [release scope and remaining risks](docs/RELEASE-CANDIDATE.md), [Visit Experience](docs/VISIT-EXPERIENCE.md), [security lab](docs/SECURITY-ENGINEERING-LAB.md) and [SRE](docs/SRE-RELIABILITY.md). Older phase documents are historical engineering notes, not installation instructions for this release.

## License and security scope

AutoGo is source-available for local non-production evaluation under the [AutoGo Proprietary Evaluation License](LICENSE). Commercial use requires a separate written agreement; third-party rights remain unchanged. See [copyright](COPYRIGHT), [third-party inventory](THIRD_PARTY_NOTICES.md), [security reporting](SECURITY.md) and [publication verification](docs/PUBLICATION-SECURITY.md). Public source availability is not production deployment approval.
