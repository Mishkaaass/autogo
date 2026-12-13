# AutoGo Service Operations

This cumulative upgrade requires Edge Experience (008 migration). It remains a local demo, not a public production deployment. It uses the existing dependency lockfiles; no new npm dependencies or cloud resources are introduced.

## Try it

1. Sign in as the customer, open Account, then Phone & privacy. For local testing use a reserved fictional number such as +12025550101. Save with consent enabled. Never call fixture numbers.
2. Sign in as the partner, open Dispatch settings and set an optional phone. Accept a booking. The current-job card now has Navigate and Call customer. Navigation is offered only if a confirmed pin or actual entered address was released to the assigned partner. External navigation requires a deliberate click; it sends the destination to that provider. An approximate city center is never used as an exact destination.
3. Customer can call the assigned partner, or use the existing chat if no phone was shared. Direct calls expose the shared number; they are not masked or verified. Previously seen numbers cannot be revoked from a recipient's memory/device. Phone sharing is off by default.
4. Open Need help with this booking? Submit a test case. Operations > Support can resolve a case, recording the action in the business audit. The requester can refresh and see the resolution. Support does not automatically refund money.
5. Operations > System monitoring shows persisted booking events and consumer health. The worker projects events transactionally, in batches of 100, using row locks and a unique event ID. Restarts and failed transactions do not create duplicate projections. The database is the queue; there is no Kafka broker in this upgrade. Historical events are backfilled once, idempotently. No contact data, addresses or location coordinates enter the event projection. Event timestamps and IDs still need retention governance before production.

## Password recovery

Operator-only, after independent identity verification:

```bash
DOCKER_SUDO=1 python3 scripts/reset-account.py user@example.com
```

Deliver the single-use code privately. It expires in 15 minutes, and is stored only as a hash. User chooses Forgot password? on sign-in and enters email, code and a new password. Successful reset revokes all prior sessions. Demo/admin passwords cannot be changed with this path. Automated email, phone ownership verification and MFA still require implementation. Existing local credentials remain unchanged.

## Verify / diagnose

```bash
DOCKER_SUDO=1 bash scripts/service-ops-check.sh
node scripts/load-check.mjs
```

Run from the project. The first checks real API readiness, anonymous access denied and event worker metrics. Allow a few seconds for the first sample. The second is read-only and bounded (160 requests). It is not a production capacity test.

Grafana: http://localhost:13000/d/autogo-operations/autogo-live-operations. New panels: worker state, pending/processed events, oldest pending age, open cases and worker failure counter. Prometheus: http://localhost:19090/alerts. Existing Prometheus must reload updated rules; use the project's existing monitoring configuration, retaining any locally corrected image tags. On the default local stack, `sudo docker restart autogo-prometheus-1` remounts/reloads configuration. Verify alerts are listed. The upgrade itself does not stop monitoring.

For failures, correlate the API's X-Request-ID with safe structured server-error and access-log entries (`docker compose logs --tail=100 api web`). Request IDs are not metric labels. Never paste logs containing personal data or credentials. This is request correlation, not distributed tracing; the Nest framework and upstream dependency errors still need a full log-redaction review before public use.

Integration tests create fictional records and change fixture contact preferences: **isolated demo or CI stack only**. The CI workflow runs `docker compose exec -T -e AUTOGO_TEST_FIXTURES=1 api node service-ops-smoke.mjs` and `AUTOGO_TEST_FIXTURES=1 python3 scripts/test-reset.py`; it also runs the existing restore drill. Do not run fixture tests against real customers. No real numbers are dialed in tests.

## Optional private routing (Linux local)

The normal upgrade does not download road data. To opt in, with adequate disk and RAM:

```bash
DOCKER_SUDO=1 bash scripts/private-routing.sh up
DOCKER_SUDO=1 bash scripts/private-routing.sh status
```

The script first pulls the official OSRM release image, records its digest, downloads public OpenStreetMap data from Geofabrik, verifies the published MD5 for transfer integrity, records SHA-256 locally, and prepares the MLD road graph. It caps preprocessing threads to 2 and runs with no network inside the preprocessing container. Data is stored outside Git, in the user's local data directory. It probes a real route using synthetic public coordinates before enabling the private internal routing service. There are no host ports. Use `down` to disable while preserving the prepared dataset. The published image release was documented but actual Docker pull/preprocessing must be verified on the target machine. The dataset has no live traffic. Real road calculations use actual foreground GPS and a confirmed destination. Demo journeys still use the simulated path and timers. Public street tiles remain separate from routing. A public production tile provider or self-hosted tiles, geocoding/address autocomplete, map licenses and data refresh policy are still needed. The routing flag can be reset by subsequent base Compose upgrades; rerun `up` to reuse the prepared graph.

## Release blockers

- Real native React Native clients: OS permissions, background tracking and signed device builds; no native binaries in this release.
- Push: APNs/FCM, device token registration, consent, retries and logout revocation; current live notifications are in-app only.
- Billing: actual payment provider sandbox/webhooks, idempotent financial ledger, refunds, invoices and partner payout reconciliation; current charges are simulated.
- Identity: production identity verification, reset delivery via verified address, masked calls, admin MFA, separate support/operations/SRE roles, production secure cookies and secrets.
- Mapping: private OSRM setup above is optional and untested here, no traffic or address search yet.
- Event-driven: independent Kafka publisher/consumers, schema contracts, consumer lag, replay, DLQ and chaos testing. The previous Event-Driven Platform handles deployment events; use a distinct AutoGo topic/schema rather than sending orders to its deployment topic. This release adds the durable outbox foundation, not a completed Kafka integration.
- Observability: request/queue metrics and correlation here; bring OpenTelemetry, Tempo, Loki, Alertmanager and SLO/incident experiments from the previous Observability Platform with an isolated network and no PII. No complete integration or production SLO certification yet.
- Cloud: the existing Terraform is a private infrastructure lab, not public ECS deployment. Need non-demo authentication, HTTPS, DNS, real secrets, real storage, scaling and a tested rollback/recovery strategy.
- Release: all CI gates, dependency/image scans, real DB and browser end-to-end tests, real iOS/Android devices, accessibility and security review, capacity testing and a restore drill. Do not publicly expose the current demo.

References: https://developers.google.com/maps/documentation/urls/get-started ; https://developers.google.com/waze/deeplinks ; https://github.com/Project-OSRM/osrm-backend ; https://download.geofabrik.de/asia/israel-and-palestine/index.html
