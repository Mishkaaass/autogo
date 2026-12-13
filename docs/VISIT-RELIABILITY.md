# Product reliability upgrade

## Run in the existing local AutoGo project

1. `DOCKER_SUDO=1 python3 upgrade.py --apply` from the upgrade package.
2. `DOCKER_SUDO=1 bash scripts/visit-up.sh` from AutoGo. The script builds before stopping the app, audits reviewed locks, backs up PostgreSQL and applies additive migrations. The optional broker is not required by order writes.
3. Open localhost:8080, hard refresh, and create a NEW seeded customer booking. Select a vehicle make, enter the street/building, enable address preview and choose a pin. Verify the provider popup, accept, and inspect the map. Only the seeded local accounts default to detailed external tiles; real accounts explicitly opt in. OSM tiles receive the viewport and IP. The exact pin and access instructions remain assignment-scoped at the API.
4. Wait for automatic demo arrival (120 seconds). Upload a before photo, wait 45 seconds, add an after photo and complete. The actual catalog estimate is independent of this compressed timeline. Real visits do not simulate completion or fabricate time. Older offers do not gain consent retroactively. Avoid using real personal locations or photos in the demo.
5. `DOCKER_SUDO=1 bash scripts/private-routing.sh up` is optional. It uses a digest-pinned official OSRM image and local OSM road data; no live traffic. Public map tile services are not a commercial production map SLA. If registry access fails, leave the app running and diagnose registry/network access. The demo route is still illustrative.

## Engineering lab: actual booking events

The existing TypeScript API inserts an order event in its transaction. The database trigger inserts a PII-free event into `service_outbox`. The independently running relay sends the event to Kafka; it writes its delivery ledger only after an acknowledgment. A crash after send and before the database update can result in redelivery. Each of the independent `audit` and `analytics` groups records a durable receipt keyed by consumer and event ID before committing an offset. They consume the same events independently. A malformed event or a source mismatch is quarantined in the DLQ; raw payloads are not persisted in the DLQ. Retrying infrastructure errors does not acknowledge the failed message. This is at-least-once, not global exactly-once or a full accounting ledger. The event key is event ID, not order ID; no per-order ordering guarantee. The broker stores records for seven days; delivery receipts are not proof of retention forever.

Start only if sufficient CPU/RAM/disk and Internet: `DOCKER_SUDO=1 bash scripts/kafka.sh up`. The optional Python worker intentionally reuses the broker and PostgreSQL client approach from the earlier Event-Driven Platform; the business API and UI remain TypeScript. The broker is single-node, plaintext on an isolated Docker network only, not a production security/HA setup. No paid cloud or host port. The separate DB role has no access to user, address, payment or photo tables. The existing local consumer stays enabled. No changes are made to the earlier GitHub repos.

Inspect: `DOCKER_SUDO=1 bash scripts/kafka.sh status` and `DOCKER_SUDO=1 bash scripts/kafka.sh verify`. Create and complete a demo booking, then compare published and both receipt counts. `verify` waits for convergence across persisted records (not a throughput benchmark). In a disposable test stack, pause `event-analytics` using Compose with the optional overlay, create a new demo booking, observe the independent audit receipt and backlog, resume, and verify catch-up. Use `kafka.sh down` to stop all optional services without removing their volumes; while off, new events continue accumulating in the outbox. Worker logs identify failure classes without private payloads. The publisher backs off on delivery failure; consumers exit on infrastructure errors for bounded Docker restart/redelivery.

Admin > Monitoring > Reliability & event explorer shows actual DB evidence. Prometheus receives new aggregate `autogo_kafka_*` gauges; Grafana displays them. Restart the existing monitoring containers to reload alert rules and provisioned dashboards. These are delivery/backlog metrics, not native Kafka offset lag, distributed tracing or a production incident/SLO certification.

## Release gates still open

- Full image builds, real SQL migration, browser/device acceptance, and Kafka runtime/integration must pass on the user's host or in CI. Local policy tests cannot certify these.
- Complete map production service and address geocoding; authorized external maps, privacy and retention controls; real devices and background GPS.
- Native Expo/React Native apps, background-task permissions, APNs/FCM or Expo push credentials and device testing. Web notifications are not equivalent.
- Payment provider sandbox/live integration, verified signed webhooks, idempotent refunds/payouts, accounting reconciliation and invoice compliance. Current captures are simulation only.
- Real email verification/recovery, hardened production authentication, remove demo credentials and demo routes from production; privacy and provider verification.
- Loki, Tempo and OpenTelemetry cross-service traces; SLOs, alert delivery, incident drills; native Kafka consumer offsets and replay/retention strategy.
- Container/CVE scans, secrets scanning, SBOM/provenance, negative authorization tests, rate/abuse tests and dependency review; no certification asserted.
- AWS IaC deployment, real TLS/domain, secrets, backups and restore exercise, managed broker/DB, budget/region review, CI/CD rollback, store signing and review. No external deployment or paid services invoked by this upgrade.
