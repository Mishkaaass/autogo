# Phase 04A — Local production engineering

This is a local demo, not a production deployment. It assumes Phase 3 is already installed, including the fixed sharp dependency. It changes no database schema, does not touch .env, does not create cloud resources and never removes volumes.

## What and why

- Instrumentation: the NestJS middleware records request count, duration, active requests and response classes. Route labels are bounded. No user, order, address, query or GPS values are exported. A dedicated private port is scraped by Prometheus; Nginx has no route to it.
- Prometheus: collects actual numeric measurements every five seconds and evaluates alert rules. `up` tests the metrics listener, not every business transaction. The original application health endpoint also checks the database.
- Grafana: a dashboard and data source provisioned from files in Git, rather than manually configured. Both monitoring UIs are bound to loopback. Prometheus has no authentication; do not expose it. Grafana uses a generated local password stored outside the repo. Docker administrators can access container secrets.
- Request rate, errors and duration (RED) explain how much traffic is served, how much fails, and how long requests take. p95 is an estimate from histogram buckets. The dashboard also shows process memory and live WebSockets. Missing error series do not prove that error rate is zero.
- Alert rules: API scrape unavailable for 20s, 5xx error rate above 5% or p95 latency above 500ms (with at least 20 requests over the preceding 2 minutes). Alerts are evaluated locally; no alert delivery is configured.
- Backups: `DOCKER_SUDO=1 python3 scripts/backup-db.py` uses direct Docker exec, no interactive prompt, bounded time and archive catalog validation. It does NOT prove the archive can restore every record. Keep the private dump outside Git; do a full restore drill before a real deployment.

## Run

`DOCKER_SUDO=1 bash scripts/monitoring.sh up` builds the API, starts the app and monitoring and verifies live measurements. `bash scripts/monitoring.sh password` prints the Grafana admin password locally. `DOCKER_SUDO=1 bash scripts/monitoring.sh verify` is read-only. `DOCKER_SUDO=1 bash scripts/monitoring.sh stop` stops only monitoring. If the app is started using its old start script, run monitoring.sh up again to reconcile the overlay.

Open http://localhost:13000/d/autogo-operations/autogo-live-operations and http://localhost:19090/alerts.

## Optional incident exercise (local demo only)

This interrupts AutoGo. Do not do it while someone is using the application. Run `sudo docker compose stop api`, wait until the scrape alert fires in Prometheus (typically 20-35 seconds), then `sudo docker compose up -d --wait api` and `sudo docker compose restart web`. Confirm that `up` returns to 1 and the alert clears. No data volumes are removed. Use the non-sudo variants if Docker does not require sudo.

## Scope boundaries

The image versions are pinned by tag, not digest; container image scanning and immutable image promotion are pending. The existing application uses demo-only shared-password identities, local payment simulation and single-instance WebSockets. Do not make it publicly reachable. Cloud Terraform, managed identity, TLS, secrets rotation, payment-processor sandbox, object storage, alert delivery, image scanning and full restore tests remain separate milestones. The monitoring middleware is intentionally dependency-free to preserve the existing reviewed npm lockfiles. Prometheus LTS 3.13.6 and Grafana OSS 13.3.1 are selected released versions; review advisories before real deployment.
