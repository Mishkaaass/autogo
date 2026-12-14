<div align="center">

# AutoGo

### Car care, wherever you are.

**One booking. One visit. Three connected experiences.**

A runnable automotive service marketplace connecting customers, service partners and operations — from choosing a service to completing the visit and downloading a receipt.

[![AutoGo CI](https://github.com/Mishkaaass/autogo/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Mishkaaass/autogo/actions/workflows/ci.yml)
[![Security Lab](https://github.com/Mishkaaass/autogo/actions/workflows/security-lab.yml/badge.svg?branch=main)](https://github.com/Mishkaaass/autogo/actions/workflows/security-lab.yml)
[![Portable release](https://github.com/Mishkaaass/autogo/actions/workflows/portable-release.yml/badge.svg?branch=main)](https://github.com/Mishkaaass/autogo/actions/workflows/portable-release.yml)

[![Release](https://img.shields.io/badge/release-v1.0.0-14775f?style=flat-square)](https://github.com/Mishkaaass/autogo/releases/tag/v1.0.0)
[![License](https://img.shields.io/badge/license-source--available%20evaluation-334155?style=flat-square)](LICENSE)

<a href="docs/media/drive.gif"><img src="docs/media/drive.gif" width="660" alt="Animated AutoGo product concept: select services, book, accept, track and complete a visit" /></a>

*Product illustration · [Open the original animation](docs/media/drive.gif)*

[**Quick start**](#quick-start) · [**Try a booking**](#try-a-booking) · [**Architecture**](#system-architecture) · [**Gallery**](#product-gallery) · [**Engineering lab**](#engineering-lab)

</div>

---

## The problem AutoGo solves

Car maintenance shouldn't require visiting several workshops, coordinating appointments and losing hours of the day. AutoGo brings automotive services to the customer's location: combine services, confirm a price, request a visit, follow the assigned partner and receive proof of completion.

I built AutoGo to explore the engineering behind a complete marketplace, not just its interface. The challenge is keeping bookings, assignments, payments, location privacy and asynchronous events consistent when requests are retried, partners compete for a job or a service fails.

| Customer | Service partner | Operations |
| :--- | :--- | :--- |
| Choose services, confirm a pin and book | Review offers, accept a job and navigate | Monitor bookings and partner activity |
| Follow matching, arrival and service progress | Capture before/after photos and complete work | Manage approvals, support and operational health |
| Inspect photos, download receipt and rate | View earnings, fees and service reports | Investigate events, metrics and failures |

> [!IMPORTANT]
> **Local evaluation only.** Payments and seeded journeys are simulated. Use fictional addresses and test photos. The service binds to loopback; do not publish it through a tunnel. Commercial use requires a separate agreement. See [license](LICENSE) and [known limitations](docs/RELEASE-CANDIDATE.md).

## System architecture

<div align="center">
  <a href="docs/media/architecture.jpg"><img src="docs/media/architecture.jpg" width="100%" alt="AutoGo architecture: customer experience, application core, data, events and operations" /></a>
  <p><em>Illustrated platform overview · <a href="docs/ENGINEERING-GUIDE.md#system-architecture">precise system diagram</a></em></p>
</div>

<div align="center">

[![React](https://img.shields.io/badge/React-PWA-149eca?style=flat-square&logo=react&logoColor=white)](web/)
[![TypeScript](https://img.shields.io/badge/TypeScript-full%20stack-3178c6?style=flat-square&logo=typescript&logoColor=white)](api/)
[![NestJS](https://img.shields.io/badge/NestJS-API-e0234e?style=flat-square&logo=nestjs&logoColor=white)](api/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-data-4169e1?style=flat-square&logo=postgresql&logoColor=white)](db/)
[![Kafka](https://img.shields.io/badge/Kafka-events-231f20?style=flat-square&logo=apachekafka&logoColor=white)](events/)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ed?style=flat-square&logo=docker&logoColor=white)](compose.yaml)

</div>

| Core component | Why it exists |
| :--- | :--- |
| React PWA + Nginx | Responsive interfaces, static assets, HTTP/WebSocket proxy and local-only entry point. |
| NestJS | Server-owned pricing, authentication, assignment, scheduling and booking transitions. |
| PostgreSQL | Transactional source of truth for orders, payments, evidence and persisted events. |
| WebSockets + refresh | Authorized live state updates and reconnection recovery. |

**Optional:** Kafka/Python for event processing; MapLibre, OpenStreetMap and OSRM for maps and road routing; Prometheus, Grafana, Loki and Tempo for observability; Terraform/AWS mock lab.

The backend is a modular monolith with optional workers, not independently deployed business microservices. Kafka does not own booking or payment state.

[Detailed architecture, component rationale and repository map →](docs/ENGINEERING-GUIDE.md#system-architecture)

## Quick start

No paid account, cloud credentials, payment processor or API key required. Internet access is needed for builds and downloads. Linux x86-64 is the validated baseline; macOS and Windows are compatibility paths, not independently tested releases.

### 1. Prepare your operating system

<details>
<summary><strong>Linux · Ubuntu / Debian (recommended)</strong></summary>

Install [Docker Engine with Compose](https://docs.docker.com/engine/install/), then:

```bash
sudo systemctl start docker
sudo apt update
sudo apt install -y git python3 openssl curl coreutils util-linux ca-certificates
docker compose version
docker info
```

If Docker works only with sudo, set `export DOCKER_SUDO=1` before running the project scripts. Do not weaken Docker socket permissions.

</details>

<details>
<summary><strong>macOS · Intel / Apple Silicon</strong></summary>

Start [Docker Desktop](https://docs.docker.com/desktop/setup/install/mac-install/) and use [Homebrew](https://brew.sh/):

```bash
brew install git python coreutils openssl@3
export PATH="$(brew --prefix coreutils)/libexec/gnubin:$PATH"
docker compose version
docker info
```

Apple Silicon may require AMD64 emulation. See the [full compatibility recipe](docs/RUNBOOK.md#install-and-run). Leave sudo mode unset with Docker Desktop.

</details>

<details>
<summary><strong>Windows 10 / 11 · WSL 2</strong></summary>

Install Ubuntu under WSL 2 from administrator PowerShell if needed:

```powershell
wsl --install -d Ubuntu
wsl --list --verbose
```

Enable Ubuntu integration in [Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/). Then, in the **Ubuntu terminal**:

```bash
sudo apt update
sudo apt install -y git python3 openssl curl coreutils util-linux ca-certificates
cd ~
docker compose version
docker info
```

Clone inside the Linux filesystem, not under `/mnt/c`. See [full Windows instructions](docs/RUNBOOK.md#install-and-run).

</details>

### 2. Clone and start

Use a fresh, dedicated local environment. Optional modules share the Compose project name and local state; do not run against an unrelated existing deployment.

```bash
git clone https://github.com/Mishkaaass/autogo.git
cd autogo
bash scripts/start.sh
```

The launcher generates private credentials, builds images, applies migrations and waits for health checks. No host Node.js or PostgreSQL install is required.

```bash
curl --fail http://127.0.0.1:8080/api/health
```

<div align="center">

### [Open AutoGo ↗](http://localhost:8080)

`http://localhost:8080`

</div>

### 3. Sign in

The four seeded accounts share a randomly generated **local demo password**. Read it privately in the project directory:

```bash
sed -n 's/^DEMO_PASSWORD=//p' .env
```

| Role | Demo account |
| :--- | :--- |
| Customer | `customer@autogo.test` |
| Partner | `provider@autogo.test` |
| Second partner | `provider2@autogo.test` |
| Operations admin | `admin@autogo.test` |

Never share the password or `.env`. Use separate browser profiles for each role.

[Full installation, prerequisites and troubleshooting →](docs/RUNBOOK.md)

## Try a booking

<div align="center">
  <a href="docs/media/journey.gif"><img src="docs/media/journey.gif" width="620" alt="Illustrated customer-to-partner booking journey" /></a>
</div>

| Step | What to do |
| :--- | :--- |
| **01 · Book** | As the customer, select Exterior wash and Interior detailing. Try `AUTOGO10`, confirm fictional vehicle/location details and place a test booking. |
| **02 · Match** | Watch the acknowledgement and search radar. In a separate partner profile, accept the job. Assignment comes from the server. |
| **03 · Track** | Follow the seeded journey (about one minute). Enable private OSRM for road-following simulation. Without a valid route, the countdown continues without invented movement. |
| **04 · Complete** | Upload a synthetic before photo, start work, finish work, upload an after photo and complete the job. |
| **05 · Review** | Inspect both photos, download the test receipt or partner PDF report, leave a rating and inspect the booking in Operations. |

**Expected result:** one assigned partner, consistent state across interfaces, persisted service evidence, server-calculated amounts and no real charge.

```mermaid
stateDiagram-v2
    [*] --> requested
    requested --> accepted
    requested --> cancelled
    accepted --> en_route
    en_route --> in_service
    in_service --> completed
    completed --> [*]
    cancelled --> [*]
```

*The animation is illustrative, not a screen recording.*

[Complete hands-on scenarios and alternative flows →](docs/RUNBOOK.md#try-it-yourself)

## Product gallery

<div align="center">
  <a href="docs/media/storefront.png"><img src="docs/media/storefront.png" width="100%" alt="AutoGo storefront from an actual synthetic browser QA run" /></a>
  <p><strong>Customer storefront</strong> · service catalog, basket and pricing.</p>
</div>

<details>
<summary><strong>Explore checkout and mobile experiences</strong></summary>

<div align="center">
  <a href="docs/media/checkout.png"><img src="docs/media/checkout.png" width="100%" alt="Synthetic browser capture of checkout" /></a>
  <p><strong>Checkout</strong> · service package, vehicle, location and test payment.</p>
  <a href="docs/media/mobile.png"><img src="docs/media/mobile.png" width="205" alt="Mobile customer storefront" /></a>
  <a href="docs/media/partner-offer.png"><img src="docs/media/partner-offer.png" width="205" alt="Partner job offer" /></a>
  <p><strong>Mobile storefront · Partner offer</strong></p>
  <a href="docs/media/tracking.png"><img src="docs/media/tracking.png" width="205" alt="Customer simulated tracking" /></a>
  <a href="docs/media/partner-visit.png"><img src="docs/media/partner-visit.png" width="205" alt="Partner workspace and simulated journey" /></a>
  <p><strong>Customer journey · Partner workspace</strong></p>
</div>

</details>

<details>
<summary><strong>Explore original product artwork and motion design</strong></summary>

<div align="center">
  <a href="docs/media/hero.jpg"><img src="docs/media/hero.jpg" width="100%" alt="Illustrative AutoGo desktop and mobile product concept" /></a>
  <a href="docs/media/ambient.gif"><img src="docs/media/ambient.gif" width="460" alt="Animated product route and event-flow concept" /></a>
  <p><em>Original product artwork, not application screenshots.</em></p>
</div>

</details>

<sub>Actual browser captures use synthetic data and show earlier builds; the current UI has evolved. GitHub controls GIF autoplay according to viewer and device preferences.</sub>

## Engineering lab

Explore how the application behaves when something goes wrong, not only when the happy path works.

| Experiment | Engineering concept |
| :--- | :--- |
| Two partners accept one job | Transactional assignment and concurrency control |
| Retry after a lost response | Idempotency and request fingerprints |
| Change a price or skip service steps | Authoritative validation and guarded transitions |
| Access from an unassigned partner | Role and object-level authorization |
| Observe event retries and worker recovery | At-least-once delivery, durable receipts and idempotent consumers |

### Optional platform extensions

<div align="center">
  <a href="docs/media/events.gif"><img src="docs/media/events.gif" width="100%" alt="Animated transactional outbox, Kafka relay and consumers" /></a>
</div>

| Extension | Capability |
| :--- | :--- |
| Kafka | Transactional outbox relay, audit/analytics consumers and delivery verification. |
| OSRM | Private road geometry from public regional OSM data; no live traffic. |
| Local catalogs | Building matching, street suggestions and brand-specific vehicle models; optional aggregate import, manual fallback. |
| Observability | Prometheus metrics, Grafana dashboards, Loki logs and Tempo traces. |
| Terraform / AWS | Mock-provider tests; no actual cloud resources or charges. |

The core runs without these extensions. Optional services require additional resources. Earlier Grafana scans reported unresolved fixable high findings; monitoring remains an isolated evaluation lab.

[Enable and verify the extensions →](docs/RUNBOOK.md#optional-platform-labs) · [Prepare catalogs →](docs/RUNBOOK.md#optional-offline-address-and-vehicle-model-catalogs)

### Security, testing and recovery

<div align="center">
  <a href="docs/media/trust.gif"><img src="docs/media/trust.gif" width="100%" alt="Animated security verification and recovery workflow" /></a>
</div>

| Control | Implementation |
| :--- | :--- |
| Authentication and access | Scrypt, hashed session/reset tokens, role/object authorization and bounded attempts. |
| Data integrity | Parameterized SQL, database grants, transactions, idempotency and guarded transitions. |
| Edge and uploads | Private networks, loopback entry, read-only app containers, CSP and validated/re-encoded images. |
| Delivery and recovery | GitHub Actions, dependency audits, Semgrep, Gitleaks, Trivy, isolated OWASP ZAP, integration tests and restore drill. |

The published v1.0.0 passed all three hosted workflows. Inspect [current Actions results](https://github.com/Mishkaaass/autogo/actions). Bounded tests are not a penetration-test certificate or production clearance. Unfixed upstream findings and optional monitoring risks remain documented.

[Reproduce the tests and review controls →](docs/ENGINEERING-GUIDE.md#security-and-verification) · [Known risks →](docs/RELEASE-CANDIDATE.md) · [Report a vulnerability →](SECURITY.md)

## Documentation

| Guide | Contents |
| :--- | :--- |
| [Local evaluation runbook](docs/RUNBOOK.md) | Linux, macOS, Windows, demo accounts, hands-on scenarios, optional services, backups and troubleshooting. |
| [Engineering guide](docs/ENGINEERING-GUIDE.md) | System diagram, stack rationale, booking lifecycle, repository map, test evidence and license details. |
| [Service operations](docs/SERVICE-OPERATIONS.md) | Partner workflow, support and navigation. |
| [SRE and reliability](docs/SRE-RELIABILITY.md) | Metrics, logs, traces and request investigation. |
| [Security engineering lab](docs/SECURITY-ENGINEERING-LAB.md) | Isolated tests and reproducible verification. |
| [Release notes](https://github.com/Mishkaaass/autogo/releases/tag/v1.0.0) | Published snapshot and scope. |

## License

**Source-available for local learning, isolated security research and professional evaluation** under the [AutoGo Proprietary Evaluation License v1.0](LICENSE). Not MIT or an OSI-approved open-source license. Commercial or production use requires prior written authorization. Third-party materials retain their licenses.

[Full license](LICENSE) · [Copyright](COPYRIGHT) · [Third-party notices](THIRD_PARTY_NOTICES.md)

---

<div align="center">

<a href="docs/media/finish.gif"><img src="docs/media/finish.gif" width="100%" alt="Run it, break it safely, and learn how it works" /></a>

**Designed and built by [Moshe Bogopolsky](https://github.com/Mishkaaass).**

*From a real product problem to the software, infrastructure and engineering controls that make it work.*

[Explore the source](https://github.com/Mishkaaass/autogo) · [Release](https://github.com/Mishkaaass/autogo/releases/tag/v1.0.0) · [CI results](https://github.com/Mishkaaass/autogo/actions)

</div>
