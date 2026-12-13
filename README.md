<div align="center">

# AutoGo
### Car care, wherever you are.

**A complete, runnable mobile automotive service marketplace — from the first booking to the final service receipt.**

<a href="https://raw.githubusercontent.com/Mishkaaass/autogo/a266968d0e9c6ee55b417b4a91dd1111d0902043/docs/media/drive.gif"><img src="docs/media/drive.gif" width="553" alt="Animated AutoGo walkthrough: choose services, book, accept the job, track the partner, complete the visit" /></a>

**[▶ Open the original animated walkthrough](https://raw.githubusercontent.com/Mishkaaass/autogo/a266968d0e9c6ee55b417b4a91dd1111d0902043/docs/media/drive.gif)**

*Six-frame looping product illustration · not a screen recording.*

[![Release](https://img.shields.io/badge/release-v1.0.0-0e7490?style=flat-square)](https://github.com/Mishkaaass/autogo/releases/tag/v1.0.0)
[![AutoGo CI](https://github.com/Mishkaaass/autogo/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Mishkaaass/autogo/actions/workflows/ci.yml)
[![Security Lab](https://github.com/Mishkaaass/autogo/actions/workflows/security-lab.yml/badge.svg?branch=main)](https://github.com/Mishkaaass/autogo/actions/workflows/security-lab.yml)
[![Portable release](https://github.com/Mishkaaass/autogo/actions/workflows/portable-release.yml/badge.svg?branch=main)](https://github.com/Mishkaaass/autogo/actions/workflows/portable-release.yml)
[![License](https://img.shields.io/badge/license-proprietary%20evaluation-0e7490?style=flat-square)](LICENSE)

[![React](https://img.shields.io/badge/React-PWA-149eca?style=flat-square&logo=react&logoColor=white)](web/)
[![TypeScript](https://img.shields.io/badge/TypeScript-full%20stack-3178c6?style=flat-square&logo=typescript&logoColor=white)](api/)
[![NestJS](https://img.shields.io/badge/NestJS-API-e0234e?style=flat-square&logo=nestjs&logoColor=white)](api/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-data-4169e1?style=flat-square&logo=postgresql&logoColor=white)](db/)
[![Kafka](https://img.shields.io/badge/Kafka-events-231f20?style=flat-square&logo=apachekafka&logoColor=white)](events/)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ed?style=flat-square&logo=docker&logoColor=white)](compose.yaml)

[**Explore the product**](#the-product) · [**Install & run**](#install-and-run) · [**Try the full journey**](#try-it-yourself) · [**How it works**](#how-autogo-works) · [**Architecture**](#system-architecture) · [**Security**](#security-and-verification) · [**License**](#license-and-commercial-use)

</div>

> [!IMPORTANT]
> AutoGo is a **source-available, local evaluation product**, not a public production service. All payments and seeded journeys are simulated. Use fictional data only; do not expose the application through a public tunnel or change its loopback bind. Commercial use requires a separate written agreement. See [LICENSE](LICENSE) and [the remaining risks](docs/RELEASE-CANDIDATE.md).

## The product

Car owners should not need to coordinate several workshops, travel across town or lose hours just to maintain a vehicle. AutoGo explores a different approach: bring the service provider to the customer, combine several services in one visit, provide a server-verified price, and make the entire visit visible to both sides.

I built AutoGo to explore what it takes to connect a real product experience to a dependable software platform. The challenge is not just displaying a booking form: it is making pricing, assignment, location privacy, payment state, concurrent updates, event delivery, recovery and operational visibility work together without losing the integrity of the booking.

### How AutoGo works

<div align="center">
  <a href="docs/media/architecture.jpg"><img src="docs/media/architecture.jpg" width="100%" alt="AutoGo architecture: customer experience, application core, data and events, platform and operations" /></a>
  <p><em>Illustrative platform overview. The relay publishes transactional outbox events to Kafka; audit and analytics consume them. See the <a href="#system-architecture">exact system architecture</a> below. AutoGo is a local evaluation product, not a production service.</em></p>
</div>

<div align="center">
  <img src="docs/media/hero.jpg" alt="AutoGo product concept: a desktop marketplace, mobile partner tracking and connected services" width="100%" />
</div>

<div align="center">
  <img src="docs/media/journey.gif" width="54%" alt="Animated illustrative walkthrough of the customer and provider journey" />
  <img src="docs/media/ambient.gif" width="40%" alt="Animated AutoGo product illustration with glowing route and event flow" />
  <p><em>Illustrative product animations, not screen recordings. Visual details, times and prices in the artwork are illustrative; the runnable app is the source of truth.</em></p>
</div>

### Three experiences. One booking lifecycle.

| Customer | Service partner | Operations administrator |
| :--- | :--- | :--- |
| Search and filter services, select a multi-service package | Review job offers and estimated earnings | Monitor bookings, partners and business activity |
| Confirm a location, schedule or request an immediate visit | Accept a job, navigate and share permitted location updates | Manage the partner directory and approvals |
| Apply a demo promotion and review a server-calculated quote | Capture before/after photos and explicitly start/finish work | Resolve support cases and inspect persisted service events |
| Track an assigned provider, review the receipt and rate the service | View assigned, upcoming and completed jobs | Inspect operational and security metrics through optional telemetry |

### Inside the application

These are actual synthetic browser QA captures from earlier development builds. The v1.0.0 checkout and visit workflow have since evolved; use the running demo to inspect the latest screens.

<div align="center">
  <a href="docs/media/storefront.png"><img src="docs/media/storefront.png" alt="Actual AutoGo storefront showing four car service categories" width="100%" /></a>
  <p><strong>Customer storefront</strong> — responsive service catalog, filters, basket and server-side pricing.</p>
  <a href="docs/media/checkout.png"><img src="docs/media/checkout.png" alt="Actual AutoGo checkout with fictional vehicle, service package, promo code and simulated payment" width="100%" /></a>
  <p><strong>Checkout</strong> — a single visit for multiple services, promotion validation and final review.</p>
</div>

<table>
  <tr>
    <th width="25%">Mobile storefront</th><th width="25%">Partner offer</th><th width="25%">Customer journey</th><th width="25%">Partner workspace</th>
  </tr>
  <tr>
    <td align="center"><a href="docs/media/mobile.png"><img src="docs/media/mobile.png" alt="Mobile customer catalog" width="175" /></a></td>
    <td align="center"><a href="docs/media/partner-offer.png"><img src="docs/media/partner-offer.png" alt="Partner job offer" width="175" /></a></td>
    <td align="center"><a href="docs/media/tracking.png"><img src="docs/media/tracking.png" alt="Customer simulated tracking screen" width="175" /></a></td>
    <td align="center"><a href="docs/media/partner-visit.png"><img src="docs/media/partner-visit.png" alt="Partner job and simulated journey" width="175" /></a></td>
  </tr>
</table>

## Install and run

The default stack is intentionally local. No paid account, AWS credentials, API key, payment processor or public server is required. Internet access is needed for dependency and container downloads; optional maps need additional data and resources.

| Requirement | Recommended setup |
| :--- | :--- |
| OS | Linux x86-64 (validated baseline); macOS and Windows via the compatibility paths below |
| Container runtime | Docker Engine or Docker Desktop with Compose v2 |
| Local tooling | Git, Bash, Python 3, OpenSSL, GNU `timeout`; `curl` and `flock` for optional routing |
| Resources | Suggested starting point: 4 CPU cores, 8 GB RAM, 20 GB free disk for the core; more for routing and telemetry. These are estimates, not benchmarked minima. |
| Network | Application uses `127.0.0.1:8080`; optional Grafana and Prometheus use loopback ports 13000 and 19090. |

Choose **one** operating system path. Run on a clean host or dedicated VM if another AutoGo stack already exists: optional scripts share the Compose project name `autogo` and some local state paths. Do not point them at an unrelated or existing deployment.

<details open>
<summary><strong>Linux — Ubuntu / Debian (recommended)</strong></summary>

Install Docker Engine and the Compose plugin using the [official Docker Engine instructions](https://docs.docker.com/engine/install/). Start the daemon if needed and install the host tools:

```bash
sudo systemctl start docker
sudo apt update
sudo apt install -y git python3 openssl curl coreutils util-linux ca-certificates

docker --version
docker compose version
```

If `docker info` reports a permission error but `sudo docker info` works, set the project helper's explicit sudo mode:

```bash
export DOCKER_SUDO=1
```

Otherwise leave `DOCKER_SUDO` unset. Do not run the entire project as root or weaken Docker socket permissions. Continue to **[Clone and start](#clone-and-start)** below.

</details>

<details>
<summary><strong>macOS — Intel / Apple Silicon</strong></summary>

1. Install [Docker Desktop for Mac](https://docs.docker.com/desktop/setup/install/mac-install/) and open it until the engine is running. Install [Homebrew](https://brew.sh/) if you do not already have it.
2. In Terminal, install the GNU compatibility tools (the launch scripts use GNU `timeout`):

```bash
brew install git python coreutils openssl@3
export PATH="$(brew --prefix coreutils)/libexec/gnubin:$PATH"
docker info
docker compose version
```

3. On Intel, try the core stack directly. On Apple Silicon, pinned Linux images may require AMD64 emulation. If needed, enable the Docker Desktop emulation option and try:

```bash
export DOCKER_DEFAULT_PLATFORM=linux/amd64
```

4. Continue to **[Clone and start](#clone-and-start)**. Do not set `DOCKER_SUDO=1` for the normal Docker Desktop setup.

The native macOS and ARM64 paths are not release-tested. Image compatibility, GNU/Linux-only utilities and Unix socket paths can differ. Use a Linux x86-64 VM for the full routing/security lab or if the core build cannot resolve its pinned images (x86-64 emulation on Apple Silicon can be slower).

</details>

<details>
<summary><strong>Windows 10 / 11 — WSL 2 + Docker Desktop</strong></summary>

Open PowerShell as administrator and install Ubuntu for WSL 2 if it is not already installed:

```powershell
wsl --install -d Ubuntu
wsl --list --verbose
```

Restart if Windows requests it. Install [Docker Desktop for Windows](https://docs.docker.com/desktop/setup/install/windows-install/), select the WSL 2 engine, and enable WSL integration for Ubuntu in Docker Desktop settings. Open the **Ubuntu terminal**, not PowerShell, for the remaining commands:

```bash
sudo apt update
sudo apt install -y git python3 openssl curl coreutils util-linux ca-certificates
cd ~
docker info
docker compose version
```

Continue to **[Clone and start](#clone-and-start)** in the Linux filesystem (for example `~/projects`, not `/mnt/c`). Open `http://localhost:8080` in the Windows browser after startup. Do not install a second Docker daemon in WSL if Desktop integration is working. The WSL path is a compatibility recipe, not an independently tested Windows release.

</details>

### Clone and start

Run the following in the selected Bash environment. The release tag identifies the published application snapshot; `main` contains the newest documentation and future fixes.

```bash
mkdir -p ~/projects
cd ~/projects
git clone https://github.com/Mishkaaass/autogo.git
cd autogo
# Optional: use the published application snapshot instead of main
# git checkout v1.0.0

bash scripts/start.sh
```

The launcher creates private random database and demo credentials, builds the database/API/web images, applies schema migrations, starts the Compose services and checks readiness. You do not need Node.js or PostgreSQL installed directly on the host.

```bash
curl --fail http://localhost:8080/api/health
```

<div align="center">

### [Open AutoGo → http://localhost:8080](http://localhost:8080)

</div>

### Optional offline address and vehicle-model catalogs

The checkout can locate a uniquely mapped building using locally prepared public data, then lets the customer adjust the parking pin. Typed addresses never go to a third-party geocoder. Coverage is limited to mapped addresses with an explicit city or verified OSM municipal boundary within the three existing demo areas; missing or ambiguous matches require manual pin placement. The checkout offers street/building suggestions, a model dropdown, and an explicit exact-pin selection mode. Street tiles remain subject to the existing consent preference.

```bash
sudo apt install -y osmium-tool
python3 scripts/prepare-catalogs.py --only both
```

The OSM extract is cached locally. An existing extract can be supplied via `--osm-pbf /path/to/extract.osm.pbf`. The setup attempts to fetch the official [aggregate Israeli vehicle-model catalog](https://data.gov.il/he/datasets/ministry_of_transport/degem-rechev-wltp/5e87a7a1-2f6f-41c1-8aec-7216d52a6cf6), not individual registrations. If the download fails, common models and manual entry remain; retry or supply the official CSV: `python3 scripts/prepare-catalogs.py --only vehicles --vehicles-csv /path/to/models.csv`. Rebuild the web image after generating catalogs. These files are ignored by Git. On macOS install osmium-tool with Homebrew; on Windows use Ubuntu under WSL. Address source: [OpenStreetMap contributors (ODbL)](https://www.openstreetmap.org/copyright). New checkout bookings show only the street and approximate area before acceptance; the assigned partner receives the exact pin when needed. The earlier explicit-consent API contract is retained for compatibility with existing records. After a successful booking response, the customer sees a receipt acknowledgement while the order record loads, then a dedicated matching experience with a map-anchored radar, actual request age and a progress timeline. The assignment banner appears only when the server reports acceptance or travel. No fake partner locations or artificial acceptance delays. Customer messages and booking notifications are accessed on demand rather than through automatic pop-ups. The partner earnings screen separates captured net earnings by period, pending earnings and all-time fees. Waze and Google Maps are visible on the active job card.

### Demo accounts

Every clean installation generates its own password. Read it privately in the project directory:

```bash
sed -n 's/^DEMO_PASSWORD=//p' .env
```

| Role | Email | Experience |
| :--- | :--- | :--- |
| Customer | `customer@autogo.test` | Catalog, checkout, tracking, receipt |
| Partner 1 | `provider@autogo.test` | Accept and complete visits |
| Partner 2 | `provider2@autogo.test` | Competing partner / authorization checks |
| Admin | `admin@autogo.test` | Operations, support and system monitoring |

All four seeded accounts use the generated local demo password. It is not published in the repo. Never share `.env`, the password or real photos/locations. Existing database accounts are not automatically reset just by editing the environment file.

## Try it yourself

For the complete experience, keep two independent browser profiles open — not two tabs in the same session. Use a third separate profile for the admin view.

### Scenario 1 — A complete booking in minutes

1. **Customer:** sign in, select Exterior wash and Interior detailing, open the basket and try the demo promo `AUTOGO10`. The server calculates the total; try an invalid promo as well.
2. Choose **As soon as possible**, enter fictional visit details and confirm an inland map pin in a supported demo area. Review the simulated payment and place the test booking. Watch the searching state.
3. **Partner:** sign in as `provider@autogo.test`, review the incoming job offer and accept it. In the seeded immediate demo, an automatic journey begins; the customer sees the assigned partner and status updates.
4. For the current seeded demo, allow approximately 60 seconds for automatic arrival. The optional private router uses road geometry; without it the app may display an explicitly illustrative path or no route rather than inventing live GPS. In manual visits, the partner uses **Start driving** and **I've arrived**.
5. **At the car:** upload a synthetic JPEG for the before photo, explicitly start the work, finish it, upload the after photo and complete the visit. Refresh between steps to confirm that state persists. Use test images without people, plates or personal data.
6. **Customer:** inspect the before/after photos, download the test receipt PDF and leave a service rating. **Partner:** open the completed job, download the service report PDF and saved photos. **Admin:** inspect the order and operational event history. Open a test support case and resolve it through the admin support view.

Expected result: one assigned partner, consistent status across the views, persisted photo/work evidence, a downloadable PDF based on server-calculated amounts, and no real charge. PDFs are locally rendered one-page test documents, not tax invoices. The simulated vehicle follows the private OSRM road geometry only when the router is enabled and returns a valid path; otherwise the UI shows a stationary countdown instead of an invented drive. The road endpoint and the exact customer pin may differ.

### Scenario 2 — Explore correctness, not just the happy path

| Experiment | What you should observe |
| :--- | :--- |
| Select multiple distinct services | One visit, server-verified quote and duration |
| Enter an invalid promo | The server rejects the invalid offer; client prices do not become authoritative |
| Open the same incoming offer as both partners | One assignment wins; conflicting acceptance is rejected |
| Reload or retry a step | Persisted server state and guarded transitions; supported retries are idempotent |
| Attempt to finish before the required photos or work steps | The server refuses invalid transitions |
| Try the same job from an unassigned partner | Role/object authorization prevents unauthorized access |
| Create and resolve a support case | The outcome appears in the service history; no automatic real refund |

Use your isolated synthetic demo only. The automated tests below exercise the security and business invariants independently.

<img src="docs/media/events.gif" width="100%" alt="Animated event flow from API to outbox, Kafka and consumers" />

## System architecture

See the [visual platform overview](#how-autogo-works) above and the precise system diagram below.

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

## Optional platform labs

The core product works without the optional infrastructure. For the complete Linux x86-64 experience, start modules in the order below. Optional services may need substantial additional RAM/disk or network access; their images remain subject to independent current security scans. Do not deploy the demo publicly.

### 1 · Events — Kafka

```bash
bash scripts/kafka.sh up
# Create a synthetic booking in the application.
bash scripts/kafka.sh verify
bash scripts/kafka.sh status
```

The verifier compares source events, published events, audit receipts, analytics receipts, worker health and dead-letter counts. It requires at least one booking event. Try observing a consumer catch-up in an isolated lab; do not alter a real system. `bash scripts/kafka.sh down` disables the optional transport and stops its services while retaining its data.

### 2 · Private road routing — OSRM

```bash
bash scripts/private-routing.sh up
bash scripts/private-routing.sh status
```

This downloads public regional OpenStreetMap data, prepares an MLD graph and enables private road routing only after a successful probe. Preprocessing is CPU/disk intensive. New base-stack builds may reset the routing flag. `bash scripts/private-routing.sh down` disables routing while retaining prepared data. Read [visit experience](docs/VISIT-EXPERIENCE.md) and [service operations](docs/SERVICE-OPERATIONS.md) for details. No external routing API token is required; OSM attribution and tile policies still apply.

### 3 · Metrics, logs and traces — optional observability

> [!WARNING]
> Optional Grafana had unresolved fixable high findings in earlier scans. It is not cleared for production; only run it locally with synthetic data if you accept that documented lab risk. Review [release risks](docs/RELEASE-CANDIDATE.md) first. The core CI is not a clearance certificate for this entire extension.

```bash
bash scripts/monitoring.sh up
bash scripts/monitoring.sh verify
# Optional private log/trace extension
bash scripts/sre.sh up
bash scripts/sre.sh verify
```

| Local endpoint | Purpose |
| :--- | :--- |
| [Grafana operations](http://localhost:13000/d/autogo-operations/autogo-live-operations) | Booking activity, API latency, errors and worker metrics |
| [Grafana SRE](http://localhost:13000/d/autogo-sre/) | Request investigation across metrics, logs and traces (after SRE extension) |
| [Prometheus alerts](http://localhost:19090/alerts) | Alert rules and metric exploration |

Grafana user: `admin`. Read its generated password **locally** using `bash scripts/monitoring.sh password`.

To investigate a request, open a browser network response, find its `X-Request-ID`, and remove the hyphens for the trace ID. Search Loki in Grafana Explore and inspect the matching trace in Tempo. The telemetry uses fixed route labels, safe error categories and bounded asynchronous export; it is not a durable financial ledger or full Kafka distributed tracing. See [SRE & request investigation](docs/SRE-RELIABILITY.md).

### 4 · Infrastructure as code — AWS design lab

```bash
bash scripts/cloud-lab.sh static
# Optional: install Terraform CLI >= 1.7 first, then run provider schema/mock tests.
bash scripts/cloud-lab.sh verify
```

The lab clears inherited cloud credentials for its isolated verification and tests mock AWS resources. It does not apply infrastructure or require an AWS account. See [infra/aws](infra/aws/).

<img src="docs/media/trust.gif" width="100%" alt="Animated security verification, testing and recovery strip" />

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

The local product uses HTTP, shared seeded demo credentials and a single broker. Upstream unfixed high findings and the optional Grafana findings remain documented. No independent penetration-test certificate, production payment integration, SLA or regulatory compliance is claimed. Read the [public-source security review](docs/PUBLICATION-SECURITY.md), [security lab](docs/SECURITY-ENGINEERING-LAB.md) and [security reporting policy](SECURITY.md).

## Day-to-day operation

From the `autogo` directory (prefix Docker commands with `sudo` only if required by your Linux setup):

```bash
docker compose ps
# Health without exposing credentials
curl --fail http://localhost:8080/api/health
# Inspect logs locally; do not publish them
docker compose logs --tail 100 api web
```

Create a private database backup:

```bash
python3 scripts/backup-db.py
# Use the absolute backup path printed by the preceding command.
bash scripts/restore-drill.sh /absolute/private/backup.dump
```

The restore drill uses an isolated target. Never add the dump to Git. To pause the running application while retaining its volumes, stop optional Kafka/routing through their documented commands if enabled; stop the optional monitoring/SRE containers in your dedicated environment as needed, then run `docker compose stop`. Resume the core with `docker compose up -d --wait`. Re-enable optional overlays using their own launchers if needed. Do not run `docker compose down -v` on a database you want to keep.

<details>
<summary><strong>Troubleshooting</strong></summary>

| Symptom | First check |
| :--- | :--- |
| Cannot connect to Docker | Start Docker Desktop or Docker Engine; run `docker info`; use the explicit Linux sudo mode only if needed. |
| Port 8080 already used | Stop the conflicting service in your dedicated environment or set an unused `AUTOGO_PORT` in the private `.env` before launching. Use that port for browser/health checks. |
| Invalid demo password | Read the current project's `.env` privately; existing DB accounts can retain earlier passwords. Do not delete volumes to fix authentication. |
| Provider receives no offer | Use separate browser sessions, create a new immediate booking, check provider availability and refresh. |
| No road geometry | Check `bash scripts/private-routing.sh status`; enable the optional graph or use the documented illustrative fallback. |
| Kafka verify reports no events | Create a synthetic booking, then rerun verification; inspect worker status. |
| Apple Silicon image/platform or GNU-tool error | Use the AMD64 compatibility path or a Linux x86-64 environment; do not replace pinned images blindly. |
| Security gate refuses active checkout | Clone a separate clean Git checkout without `.env`, backups or untracked data. |

</details>

## License and commercial use

**AutoGo Proprietary Evaluation License v1.0 — not MIT, not an OSI-approved open-source license.**

The complete original AutoGo source is available for non-production learning, isolated security research and professional evaluation, including by prospective employers. Local modifications are permitted for those purposes under the license. Commercial or production operation, resale, sublicensing or independent redistribution beyond the granted rights requires prior written authorization. Separate commercial agreements may include fees or royalties; viewing or evaluating the repository does not automatically create a royalty obligation.

Third-party materials remain under their own licenses. Public GitHub viewing/forking rights and applicable legal rights are not restricted by the original AutoGo license. No binary/container distribution is authorized by the portfolio release beyond the applicable licenses; review obligations separately before distributing images.

- [Full evaluation license](LICENSE)
- [Copyright notice](COPYRIGHT)
- [Third-party notices and license inventory](THIRD_PARTY_NOTICES.md)
- [Security policy](SECURITY.md)

For commercial licensing or engineering questions, contact the repository owner through the [GitHub profile](https://github.com/Mishkaaass). No production readiness or warranty is implied.

## Engineering notes

The following documents go deeper into the decisions, failure modes and limitations. Earlier phase documents record development history, rather than serving as fresh-install instructions.

| Topic | Read more |
| :--- | :--- |
| Customer and partner experience | [Visit experience](docs/VISIT-EXPERIENCE.md) · [Product experience](docs/PRODUCT-EXPERIENCE.md) |
| Service and operational workflow | [Service operations](docs/SERVICE-OPERATIONS.md) · [Dispatch operations](docs/DISPATCH-OPERATIONS.md) |
| Security engineering | [Security lab](docs/SECURITY-ENGINEERING-LAB.md) · [Public-source review](docs/PUBLICATION-SECURITY.md) |
| Reliability and telemetry | [SRE](docs/SRE-RELIABILITY.md) · [Security recovery](docs/SECURITY-RECOVERY.md) |
| Release evidence and limits | [Release notes](https://github.com/Mishkaaass/autogo/releases/tag/v1.0.0) · [Release scope](docs/RELEASE-CANDIDATE.md) |

<img src="docs/media/finish.gif" width="100%" alt="Animated AutoGo route: run it, break it safely and learn how it works" />

<div align="center">

**Designed and built by [Moshe Bogopolsky](https://github.com/Mishkaaass).**

From a real product idea to the software, infrastructure and engineering controls required to make it work.

[Explore the source](https://github.com/Mishkaaass/autogo) · [Release v1.0.0](https://github.com/Mishkaaass/autogo/releases/tag/v1.0.0) · [View CI results](https://github.com/Mishkaaass/autogo/actions)

</div>
