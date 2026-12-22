<div align="center">

# AutoGo

### Car care, wherever you are.

**A real product idea. An end-to-end software platform.**

Whether it's a dead battery, a tire replacement or professional detailing, AutoGo connects customers with independent automotive professionals who bring on-demand services directly to their location. Customers can request a service when they need it and track their professional's arrival in real time, while professionals can accept jobs, manage bookings and grow their business.

Behind the marketplace is a local engineering lab built to explore reliable transactions, event delivery, observability, security and recovery.

[![AutoGo CI](https://github.com/Mishkaaass/autogo/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Mishkaaass/autogo/actions/workflows/ci.yml)
[![Security Lab](https://github.com/Mishkaaass/autogo/actions/workflows/security-lab.yml/badge.svg?branch=main)](https://github.com/Mishkaaass/autogo/actions/workflows/security-lab.yml)
[![Portable release](https://github.com/Mishkaaass/autogo/actions/workflows/portable-release.yml/badge.svg?branch=main)](https://github.com/Mishkaaass/autogo/actions/workflows/portable-release.yml)
[![Release](https://img.shields.io/github/v/release/Mishkaaass/autogo?style=flat-square&color=14775f)](https://github.com/Mishkaaass/autogo/releases/latest)

<!-- Technology stack badges: static technology labels, not security or deployment claims. -->
<sub><strong>Application & data</strong></sub>

[![React](https://img.shields.io/badge/React-61DAFB?style=flat&logo=react&logoColor=black)](web/)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat&logo=typescript&logoColor=white)](web/)
[![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat&logo=vite&logoColor=white)](web/)
[![PWA](https://img.shields.io/badge/PWA-5A0FC8?style=flat&logo=pwa&logoColor=white)](web/)
[![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat&logo=nodedotjs&logoColor=white)](api/)
[![NestJS](https://img.shields.io/badge/NestJS-E0234E?style=flat&logo=nestjs&logoColor=white)](api/)
[![Express](https://img.shields.io/badge/Express-414141?style=flat&logo=express&logoColor=white)](api/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat&logo=postgresql&logoColor=white)](db/)
[![Python](https://img.shields.io/badge/Python-3776AB?style=flat&logo=python&logoColor=white)](events/)
[![Apache Kafka](https://img.shields.io/badge/Apache%20Kafka-231F20?style=flat&logo=apachekafka&logoColor=white)](events/)
[![WebSockets](https://img.shields.io/badge/WebSockets-4054B2?style=flat&labelColor=4054B2)](api/src/live.ts)

<sub><strong>Mobile review apps</strong></sub>

[![Android](https://img.shields.io/badge/Android-3DDC84?style=flat&logo=android&logoColor=white)](mobile/android/)
[![Java](https://img.shields.io/badge/Java-E76F00?style=flat)](mobile/android/app/src/main/java/)
[![iOS](https://img.shields.io/badge/iOS-24292F?style=flat&logo=apple&logoColor=white)](mobile/ios/)
[![Swift](https://img.shields.io/badge/Swift-F05138?style=flat&logo=swift&logoColor=white)](mobile/ios/AutoGoApp.swift)

<sub><strong>Maps & observability</strong></sub>

[![MapLibre](https://img.shields.io/badge/MapLibre-396CB2?style=flat&logo=maplibre&logoColor=white)](web/src/map.tsx)
[![OpenStreetMap](https://img.shields.io/badge/OpenStreetMap-7EBC6F?style=flat&logo=openstreetmap&logoColor=black)](compose.routing.yaml)
[![OSRM](https://img.shields.io/badge/OSRM-2166AC?style=flat&labelColor=2166AC)](compose.private-routing.yaml)
[![Prometheus](https://img.shields.io/badge/Prometheus-E6522C?style=flat&logo=prometheus&logoColor=white)](monitoring/)
[![Grafana](https://img.shields.io/badge/Grafana-F46800?style=flat&logo=grafana&logoColor=white)](monitoring/grafana/)
[![Loki](https://img.shields.io/badge/Loki-F5A623?style=flat&labelColor=F5A623)](monitoring/sre/loki.yml)
[![Tempo](https://img.shields.io/badge/Tempo-6741A5?style=flat&labelColor=6741A5)](monitoring/sre/tempo.yml)

<sub><strong>Infrastructure & delivery</strong></sub>

[![Docker](https://img.shields.io/badge/Docker-2496ED?style=flat&logo=docker&logoColor=white)](compose.yaml)
[![Docker Compose](https://img.shields.io/badge/Docker%20Compose-0077C5?style=flat&logo=docker&logoColor=white)](compose.yaml)
[![Linux](https://img.shields.io/badge/Linux-FCC624?style=flat&logo=linux&logoColor=black)](#quick-start)
[![Bash](https://img.shields.io/badge/Bash-4EAA25?style=flat&logo=gnubash&logoColor=white)](scripts/)
[![Git](https://img.shields.io/badge/Git-F05032?style=flat&logo=git&logoColor=white)](.github/)
[![GitHub Actions](https://img.shields.io/badge/GitHub%20Actions-2088FF?style=flat&logo=githubactions&logoColor=white)](.github/workflows/)
[![Terraform](https://img.shields.io/badge/Terraform-844FBA?style=flat&logo=terraform&logoColor=white)](infra/aws/)
[![AWS IaC lab](https://img.shields.io/badge/AWS%20IaC%20lab-FF9900?style=flat&labelColor=FF9900)](infra/aws/)

<sub><strong>Security & verification</strong></sub>

[![Semgrep](https://img.shields.io/badge/Semgrep-009B86?style=flat&logo=semgrep&logoColor=white)](security/semgrep.yml)
[![Gitleaks](https://img.shields.io/badge/Gitleaks-D64B4B?style=flat&labelColor=D64B4B)](scripts/security-lab.py)
[![Trivy](https://img.shields.io/badge/Trivy-1904DA?style=flat&labelColor=1904DA)](scripts/security-scan.py)
[![OWASP ZAP](https://img.shields.io/badge/OWASP%20ZAP-00549E?style=flat&logo=owasp&logoColor=white)](security/zap-rules.conf)
[![npm audit](https://img.shields.io/badge/npm%20audit-CB3837?style=flat&logo=npm&logoColor=white)](.github/workflows/ci.yml)
[![Node.js Test](https://img.shields.io/badge/Node.js%20Test-3C873A?style=flat&logo=nodedotjs&logoColor=white)](api/test/)

<sub>Optional local extensions: Kafka, routing and observability · AWS infrastructure lab uses mock-provider tests; no cloud deployment.</sub>

<a href="docs/media/drive.gif"><img src="docs/media/drive.gif" width="660" alt="Animated AutoGo walkthrough: choose a service, book, match, track and complete" /></a>

*Illustrated product walkthrough · [Open animation](docs/media/drive.gif)*

[**Run the app**](#quick-start) · [**How it works**](#system-architecture) · [**Why this stack**](#why-each-technology-exists) · [**Operate & debug**](#operate-and-debug) · [**Engineering lab**](#engineering-lab)

</div>

---

## The problem AutoGo solves

Car care often means visiting workshops, coordinating appointments and losing hours. AutoGo brings several services to the customer's location in a single visit, with a server-verified price and a shared view of progress.

I built AutoGo to understand what happens **behind the booking button**: how to prevent duplicate orders, assign exactly one partner, deliver events reliably, investigate failures and recover without discarding business data.

| Customer | Service partner | Operations |
| :--- | :--- | :--- |
| Book, track, inspect photos, download a test receipt | Accept, navigate, document work, view earnings and download service reports | Manage approvals, support, bookings and operational health |

> [!IMPORTANT]
> **Local evaluation only.** Payments and seeded journeys are simulated. Use fictional data, keep the loopback binding and do not expose the demo publicly. Review [known risks](docs/RELEASE-CANDIDATE.md) and the [evaluation license](LICENSE).

## System architecture

<div align="center">
  <a href="docs/media/architecture.jpg"><img src="docs/media/architecture.jpg" width="100%" alt="AutoGo illustrated system architecture: clients, application, data and events, operations" /></a>
</div>

*Illustrative overview. See the [exact system diagram](docs/ENGINEERING-GUIDE.md#system-architecture). The core is a modular monolith with optional infrastructure, not a collection of business microservices.*

### Follow one booking

| Step | What actually happens |
| :--- | :--- |
| **1 · Request** | React sends the service selection and confirmed location through Nginx to NestJS. The API validates identity, price and booking rules. |
| **2 · Commit** | PostgreSQL saves the booking, items, test payment and status event in one transaction. A database trigger records the outbox event in that same transaction. |
| **3 · Match** | Approved partners see the request. Row locks serialize competing acceptances. Only the assigned partner receives the exact location when needed. |
| **4 · Track & complete** | WebSocket invalidations trigger authorized refreshes. OSRM can provide road geometry; required work steps and photos gate completion and simulated payment capture. |
| **5 · Observe** | With the event and monitoring extensions enabled, workers deliver the status events, dashboards expose backlog and errors, and operators can investigate requests. |

<details>
<summary><strong>See the transaction and booking lifecycle in code</strong></summary>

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

[Order transactions and assignment](api/src/orders.ts) · [Database transaction wrapper](api/src/db.ts) · [Outbox trigger](db/009-service-operations.sql) · [Live invalidation](api/src/live.ts)

</details>

### Why each technology exists

Each component has a specific job. The goal is not to collect technologies, but to choose a tool for each responsibility.

| Technology | Why I used it |
| :--- | :--- |
| **React · TypeScript · Vite · PWA** | One responsive interface system for three roles, typed contracts and a fast build. |
| **NestJS · TypeScript** | Centralize pricing, authorization, assignment and domain rules on the server, rather than trusting the browser. |
| **PostgreSQL / SQL** | Orders, payments and assignments are related data. Transactions, constraints and locks protect correctness even under concurrent requests. SQL also supports earnings summaries without making the browser calculate authoritative totals. |
| **Nginx · WebSockets** | Serve the app and proxy the API behind one local entry point. Notify authorized screens when server state changes; refresh after reconnect. |
| **Kafka · Python** | Separate event delivery from the booking transaction. Independent relay, audit and analytics workers can catch up without making the customer wait for consumers. |
| **MapLibre · OpenStreetMap · OSRM** | Render maps, use public road data and calculate road geometry locally. No paid routing API; no invented vehicle movement when a route is unavailable. |
| **Prometheus · Grafana · Loki · Tempo** | Detect problems, visualize operational health, find a specific failed request and inspect where its time was spent. |
| **Docker Compose · GitHub Actions** | Build isolated local services, keep networking explicit, and repeatedly test the same deployment recipes in CI. |
| **Terraform / AWS** | Explore network, runtime and database infrastructure design with mock-provider tests, without creating billable cloud resources. |

The core works without Kafka, OSRM or external telemetry. Those are explicit extensions. Start simple; add infrastructure where it solves a real problem.

### Why SQL and Kafka work together

<div align="center">
  <a href="docs/media/events.gif"><img src="docs/media/events.gif" width="100%" alt="Animated flow from transactional outbox through Kafka to independent consumers" /></a>
</div>

**PostgreSQL answers: what is true right now?**  
**Kafka answers: how can independent consumers receive what happened?**

Suppose the database commits a booking but the broker is temporarily unavailable. Publishing directly as a second, unrelated write risks losing the event. AutoGo instead records the business event and outbox together.

```mermaid
flowchart TB
    A["Booking transaction"] --> B[("PostgreSQL: order + event + outbox")]
    B --> C["Python relay: retry / broker ACK"]
    C --> D["Kafka (optional)"]
    D --> E["Audit worker"]
    D --> F["Analytics worker"]
    E --> G[("Durable consumer receipts")]
    F --> G
```

The relay retries unacknowledged events. Consumers validate messages, save unique receipts before committing offsets, and isolate invalid records through a dead-letter flow. This is **at-least-once delivery with idempotent durable effects**, not exactly-once transport or multi-broker high availability.

[Outbox SQL](db/009-service-operations.sql) · [Delivery and receipt schema](db/011-kafka-stream.sql) · [Python workers](events/worker.py) · [Event verification](scripts/kafka.sh)

## Operate and debug

Imagine a customer says: **"My booking is taking too long."** Looking at a container's logs alone may not explain the problem. The optional observability stack provides complementary views:

| Tool | Question it answers | AutoGo example |
| :--- | :--- | :--- |
| **Prometheus** | Is something wrong? | Scrape API metrics every 5 seconds; track errors, p95 latency and Kafka backlog. |
| **Grafana** | What is happening across the system? | View operations, security and SRE dashboards together. |
| **Loki** | What happened on this request? | Search safe structured logs by server-generated request/trace ID. |
| **Tempo** | Where was time spent? | Inspect HTTP, database transaction/query and OSRM client spans. |

**An example investigation:** open the Grafana dashboard when latency rises; take the response's `X-Request-ID`, remove its hyphens, find the related Loki log and inspect the Tempo trace. A database timeout or routing failure can then be investigated rather than guessed.

Prometheus includes rules for unavailable scrapes, sustained latency/error spikes, worker health, delayed events and telemetry loss. The local p95 alert is configured at 500 ms with traffic and duration guards. Diagnostic export is bounded, asynchronous and best effort; it is not the financial ledger or full Kafka distributed tracing.

[Live operations configuration](monitoring/) · [Alert rules](monitoring/alerts.yml) · [Request investigation guide](docs/SRE-RELIABILITY.md)

## Mobile app build candidates

Two independent installable local-demo shells: **AutoGo Customer** and **AutoGo Partner**, sharing the existing web UI and backend. Android debug APK builds support trusted USB-connected devices or emulators; iOS builds target the macOS Simulator. No store publication, public server, paid account or production claim. See [mobile setup and acceptance checklist](mobile/README.md). Native compilation and device acceptance are separate checks.

## Quick start

**Run locally. No cloud account, payment account or API key required.** Internet is needed for downloads. Linux x86-64 is the validated baseline; macOS and Windows are compatibility paths.

### 1. Choose your operating system

Click your operating system to expand the complete setup instructions. Choose only one path.

#### Linux

<details>
<summary><strong>🐧 Ubuntu / Debian — full local Docker experience (recommended)</strong></summary>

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

Otherwise leave `DOCKER_SUDO` unset. Do not run the entire project as root or weaken Docker socket permissions. Continue to **[Clone and start](#2-clone-and-start)** below.

</details>

#### macOS

<details>
<summary><strong>🍎 Intel / Apple Silicon — Docker Desktop or Linux VM</strong></summary>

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

4. Continue to **[Clone and start](#2-clone-and-start)**. Do not set `DOCKER_SUDO=1` for the normal Docker Desktop setup.

The native macOS and ARM64 paths are not release-tested. Image compatibility, GNU/Linux-only utilities and Unix socket paths can differ. Use a Linux x86-64 VM for the full routing/security lab or if the core build cannot resolve its pinned images (x86-64 emulation on Apple Silicon can be slower).

</details>

#### Windows

<details>
<summary><strong>🪟 Windows 10 / 11 — WSL 2 + Docker Desktop</strong></summary>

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

Continue to **[Clone and start](#2-clone-and-start)** in the Linux filesystem (for example `~/projects`, not `/mnt/c`). Open `http://localhost:8080` in the Windows browser after startup. Do not install a second Docker daemon in WSL if Desktop integration is working. The WSL path is a compatibility recipe, not an independently tested Windows release.

</details>

### 2. Clone and start

Once the prerequisites above are ready, run these commands in your terminal (Ubuntu terminal under WSL). Use a fresh, isolated environment:

```bash
git clone https://github.com/Mishkaaass/autogo.git
cd autogo
bash scripts/start.sh
curl --fail http://127.0.0.1:8080/api/health
```

On Linux only, use `export DOCKER_SUDO=1` if Docker requires sudo. The launcher generates private credentials, builds the images, applies migrations and checks readiness. Do not run it over an unrelated existing stack.

<div align="center">

### [Open AutoGo ↗](http://localhost:8080)

`http://localhost:8080`

</div>

### 3. Sign in

Read the generated local demo password privately:

```bash
sed -n 's/^DEMO_PASSWORD=//p' .env
```

| Role | Demo account |
| :--- | :--- |
| Customer | `customer@autogo.test` |
| Partner | `provider@autogo.test` |
| Second partner | `provider2@autogo.test` |
| Operations | `admin@autogo.test` |

Use separate browser profiles for the roles. Never share the password, `.env` or private data.

<details>
<summary><strong>Enable the optional platform labs</strong></summary>

From the isolated project root, with the core already running:

| Extension | Start | Verify |
| :--- | :--- | :--- |
| Kafka | `bash scripts/kafka.sh up` | `bash scripts/kafka.sh verify` |
| OSRM | `bash scripts/private-routing.sh up` | `bash scripts/private-routing.sh status` |
| Monitoring | `bash scripts/monitoring.sh up` | `bash scripts/monitoring.sh verify` |
| Logs & traces | `bash scripts/sre.sh up` | `bash scripts/sre.sh verify` |
| AWS mock lab | `bash scripts/cloud-lab.sh static` | `bash scripts/cloud-lab.sh verify` |

Kafka verification needs at least one booking event. Routing requires additional public map data. Local address/model catalogs have limited coverage; missing or ambiguous entries require manual input. Earlier Grafana scans found unresolved fixable HIGH findings. Monitoring is an optional isolated lab, not production-cleared.

Follow the [full extension prerequisites and order](docs/RUNBOOK.md#optional-platform-labs), [catalog preparation](docs/RUNBOOK.md#optional-offline-address-and-vehicle-model-catalogs) and [known risks](docs/RELEASE-CANDIDATE.md).

</details>

## Try a booking

<div align="center">
  <a href="docs/media/journey.gif"><img src="docs/media/journey.gif" width="620" alt="Illustrated booking and service journey" /></a>
</div>

1. **Customer:** select two services, try promo `AUTOGO10`, enter fictional details, confirm a map pin and submit a test booking.
2. **Partner:** accept the request in a separate browser profile. Watch the customer search state switch to assigned tracking.
3. **Visit:** follow the roughly one-minute seeded demo. With valid private OSRM geometry, the simulated car follows roads; otherwise there is a countdown without invented movement.
4. **Complete:** upload synthetic before/after photos around the explicit start and finish actions, then complete the job.
5. **Review:** inspect the receipt PDF, partner report and earnings, rate the visit and review the booking in Operations.

*Animation is illustrative, not a recording. No real charge or real GPS in the seeded journey.*

[Full evaluation scenarios →](docs/RUNBOOK.md#try-it-yourself)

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

<sub>Real browser captures use fictional data and show earlier development builds. The current runnable app has evolved. GIF playback follows GitHub's viewer/device motion preferences.</sub>

## Engineering lab

<div align="center">
  <a href="docs/media/trust.gif"><img src="docs/media/trust.gif" width="100%" alt="Animated security verification, testing and recovery" /></a>
</div>

A successful demo is only the beginning. The real engineering questions appear when something fails.

| Try this in an isolated demo | Design / expected result |
| :--- | :--- |
| Two partners accept one request | Row lock and guarded state transition; one assignment wins. |
| Retry after the booking response is lost | Stable request key + fingerprint; the same request returns the existing booking. |
| Stop an analytics consumer | Booking writes remain independent; pending delivery is visible and the consumer can catch up. |
| Replay a valid event | Unique durable receipt prevents duplicate effects. |
| Try another partner's order or skip work steps | Server-side authorization and business rules reject invalid operations. |
| Restore a private backup | Isolated restore drill verifies recovery without replacing the running database. |

### How the project is verified

- **Correctness:** automated unit/integration tests, concurrency checks, authorization, payment state, photo workflow, Kafka receipts and bounded load tests.
- **Security:** least-privilege database roles, private networks, loopback exposure, read-only app containers, CSP, image validation, dependency audits, Semgrep, Gitleaks, Trivy and isolated OWASP ZAP.
- **Delivery:** three GitHub Actions workflows exercise the core, a portable clean build and a security lab. Backup/restore verification is part of the engineering evidence.

The published v1.1.0 passed all three workflows; [current results](https://github.com/Mishkaaass/autogo/actions) are live. These tests are bounded, not a penetration-test certificate, production SLA or complete monitoring clearance. Upstream unfixed findings and optional monitoring risks remain documented.

[Reproduce verification →](docs/ENGINEERING-GUIDE.md#security-and-verification) · [Risk register →](docs/RELEASE-CANDIDATE.md) · [Security policy →](SECURITY.md)

## Documentation

| Guide | Use it to |
| :--- | :--- |
| [Local evaluation runbook](docs/RUNBOOK.md) | Install on Linux, macOS or Windows; run the full demo, extensions, troubleshooting and backups. |
| [Engineering guide](docs/ENGINEERING-GUIDE.md) | Read the precise system diagram, trade-offs, repository map and verification commands. |
| [Service operations](docs/SERVICE-OPERATIONS.md) | Explore partner workflows, support and navigation. |
| [SRE and reliability](docs/SRE-RELIABILITY.md) | Investigate requests through metrics, logs and traces. |
| [Security engineering lab](docs/SECURITY-ENGINEERING-LAB.md) | Review reproducible security checks and their scope. |
| [Latest source release](https://github.com/Mishkaaass/autogo/releases/latest) | Inspect the tagged, reviewed snapshot and its verification scope. |

## License

**Source-available for local learning, isolated security research and professional evaluation** under the [AutoGo Proprietary Evaluation License v1.0](LICENSE). Not MIT or OSI-approved open source. Commercial/production use requires prior written authorization. Third-party materials retain their licenses.

[License](LICENSE) · [Copyright](COPYRIGHT) · [Third-party notices](THIRD_PARTY_NOTICES.md)

---

<div align="center">

<a href="docs/media/finish.gif"><img src="docs/media/finish.gif" width="100%" alt="Run it, break it safely, and learn how it works" /></a>

**Designed and built by [Moshe Bogopolsky](https://github.com/Mishkaaass).**

*From a real product problem to the software, infrastructure and engineering controls that make it work.*

[Explore the source](https://github.com/Mishkaaass/autogo) · [Release](https://github.com/Mishkaaass/autogo/releases/latest) · [CI results](https://github.com/Mishkaaass/autogo/actions)

</div>
