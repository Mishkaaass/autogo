# AutoGo | Local evaluation runbook

[Project README](../README.md) · [Engineering guide](ENGINEERING-GUIDE.md)

> [!IMPORTANT]
> Use a clean, isolated environment and fictional data. Never expose the demo publicly or share local credentials, logs or backups. Existing installations require a deliberate backup and upgrade plan.

**On this page:** [Install](#install-and-run) · [Accounts](#demo-accounts) · [Scenarios](#try-it-yourself) · [Extensions](#optional-platform-labs) · [Operations](#day-to-day-operation)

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

The OSM extract is cached locally. An existing extract can be supplied via `--osm-pbf /path/to/extract.osm.pbf`. The setup attempts to fetch the official [aggregate Israeli vehicle-model catalog](https://data.gov.il/he/datasets/ministry_of_transport/degem-rechev-wltp/5e87a7a1-2f6f-41c1-8aec-7216d52a6cf6), not individual registrations. If the download fails, common models and manual entry remain; retry or supply the official CSV: `python3 scripts/prepare-catalogs.py --only vehicles --vehicles-csv /path/to/models.csv`. For a fresh install, prepare the catalogs before starting the app. On an existing install, rebuild and recreate only the web service using the documented composition for that installation. Do not reset optional overlays blindly. External model import is optional and not guaranteed complete. These files are ignored by Git. On macOS install osmium-tool with Homebrew; on Windows use Ubuntu under WSL. Address source: [OpenStreetMap contributors (ODbL)](https://www.openstreetmap.org/copyright). New checkout bookings show only the street and approximate area before acceptance; the assigned partner receives the exact pin when needed. The earlier explicit-consent API contract is retained for compatibility with existing records. After a successful booking response, the customer sees a receipt acknowledgement while the order record loads, then a dedicated matching experience with a map-anchored radar, actual request age and a progress timeline. The assignment banner appears only when the server reports acceptance or travel. No fake partner locations or artificial acceptance delays. Customer messages and booking notifications are accessed on demand rather than through automatic pop-ups. The partner earnings screen separates captured net earnings by period, pending earnings and all-time fees. Waze and Google Maps are visible on the active job card.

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
4. For the current seeded demo, allow approximately 60 seconds for automatic arrival. The optional private router uses road geometry; without a valid road route, the current app continues the demo countdown without inventing movement. In manual visits, the partner uses **Start driving** and **I've arrived**.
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

This downloads public regional OpenStreetMap data, prepares an MLD graph and enables private road routing only after a successful probe. Preprocessing is CPU/disk intensive. New base-stack builds may reset the routing flag. `bash scripts/private-routing.sh down` disables routing while retaining prepared data. Read [visit experience](VISIT-EXPERIENCE.md) and [service operations](SERVICE-OPERATIONS.md) for details. No external routing API token is required; OSM attribution and tile policies still apply.

### 3 · Metrics, logs and traces — optional observability

> [!WARNING]
> The Prometheus recipe pins the reviewed 3.17.0 distroless AMD64 manifest. On ARM64, use AMD64 emulation or a Linux x86-64 environment for this extension. For an existing installation, do not downgrade or replace its TSDB blindly; back up and validate before a version change. Optional Grafana has unresolved fixable high findings. It is not cleared for production; only run it locally with synthetic data if you accept that documented lab risk. Review [release risks](RELEASE-CANDIDATE.md) first. The core CI is not a clearance certificate for this entire extension.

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

To investigate a request, open a browser network response, find its `X-Request-ID`, and remove the hyphens for the trace ID. Search Loki in Grafana Explore and inspect the matching trace in Tempo. The telemetry uses fixed route labels, safe error categories and bounded asynchronous export; it is not a durable financial ledger or full Kafka distributed tracing. See [SRE & request investigation](SRE-RELIABILITY.md).

### 4 · Infrastructure as code — AWS design lab

```bash
bash scripts/cloud-lab.sh static
# Optional: install Terraform CLI >= 1.7 first, then run provider schema/mock tests.
bash scripts/cloud-lab.sh verify
```

The lab clears inherited cloud credentials for its isolated verification and tests mock AWS resources. It does not apply infrastructure or require an AWS account. See [infra/aws](../infra/aws/).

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
| No road geometry | Check `bash scripts/private-routing.sh status`; enable the optional graph or use the stationary demo countdown. |
| Kafka verify reports no events | Create a synthetic booking, then rerun verification; inspect worker status. |
| Apple Silicon image/platform or GNU-tool error | Use the AMD64 compatibility path or a Linux x86-64 environment; do not replace pinned images blindly. |
| Security gate refuses active checkout | Clone a separate clean Git checkout without `.env`, backups or untracked data. |

</details>
