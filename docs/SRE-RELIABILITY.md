# SRE & Request Investigation

This local extension uses the operating principles and pinned Loki/Tempo image references from the portfolio's Observability Platform, not its synthetic workloads. No new npm dependencies, DB migrations or cloud resources.

## Run

After Product Reliability and the Kafka/OSRM hotfix, apply the source patch, then run `DOCKER_SUDO=1 bash scripts/sre.sh up` with the API and monitoring stack running. `DOCKER_SUDO=1 bash scripts/sre.sh verify` sends a read-only health request via Nginx, then checks its actual log, root trace and database child span. Open `http://localhost:13000/d/autogo-sre/` (Grafana admin, `bash scripts/monitoring.sh password`).

The launcher checks current monitoring image references, audits existing API dependencies, builds before replacing the API, preserves the existing routing overlay and checks health and anonymous access denial. It does not restart Kafka or the database, download the road graph again or change passwords. Loki/Tempo have no published ports. Grafana retains its loopback binding. Images are pinned to references reviewed in the prior portfolio project; current runtime CVE scanning is a separate release gate.

## Learn the workflow

1. Browse services or make a demo booking. Inspect the real metrics, API latency, failures and Kafka backlog. A local illustrative SLO of 99% over five minutes excludes health and unknown paths; 5xx and aborted requests count against it, expected 4xx do not. No activity means no availability ratio. A fast-burn alert requires at least 20 requests and sustained error fraction above 5%. This is not an SLA or independent availability test.
2. In Grafana Explore, query Loki: `{service="autogo-api"} |= "<trace-id>"`. Use the response's server-generated `X-Request-ID`, removing hyphens. Click TraceID to inspect Tempo.
3. Trace spans show the actual HTTP request, database query/transaction and OSRM HTTP client when used. Transactions are timed as a whole. Investigate safe fixed error categories, e.g. `database_timeout_or_lock` or `routing_unavailable`. This is explicit OTLP/HTTP instrumentation, not an SDK or end-to-end Kafka trace propagation.
4. Independently run `DOCKER_SUDO=1 bash scripts/kafka.sh verify`. The previous fault exercise proves catch-up after stopping Analytics, not all fault modes or exactly-once transport.

## Privacy and failure behavior

The new instrumentation exports no SQL, query values, raw URLs, passwords, email, address, GPS, IP, cookies, raw exception strings or bodies. Fixed route labels and error classes keep metrics bounded. `AsyncLocalStorage` isolates concurrent requests. Metrics count queue overflow and unconfirmed exports; the 256-trace queue and 31-child limit bound diagnostic storage. Asynchronous, best-effort telemetry must not block bookings and is not a durable financial/audit ledger. Existing framework/container logs are not ingested, and require their own privacy review. Retention is configured for 24h, with asynchronous deletion; this is not a hard disk quota. Private unauthenticated backend APIs are only for a local lab.

## Limits and next gates

The source installer verifies hashes and creates a private backup. The launcher restores the prior API image/overlay if application readiness or route validation fails. If the final telemetry verification fails, the application remains available for diagnosis; no telemetry success is claimed. Later base-Compose upgrades can disable the optional SRE flag: re-run `sre.sh up`. This stage still requires local Docker integration evidence, real Grafana checks, authenticated/encrypted telemetry and HA, a full SDK/collector and Kafka/OSRM server tracing, synthetic uptime checks, paging, security scans, native apps, payments and production deployment.
