# AutoGo | Platform Experience

A TypeScript extension of Dispatch & Operations. This is a **local commercial-product demo**, not a live payment or public production release. The patch deliberately does not modify dependency manifests, lockfiles, environment secrets, monitoring configuration, or existing orders.

## Install

Install the previous Dispatch & Operations package first and complete its migration. Then `python3 upgrade.py --apply` from this package, followed by `DOCKER_SUDO=1 bash scripts/platform-up.sh` from `~/projects/autogo` on Linux hosts requiring sudo. The second script audits existing locked dependencies, builds both images, pauses writes, verifies a private PostgreSQL archive, applies `006-platform.sql` transactionally, and starts only the API/web containers. It performs a read-only readiness check. Never remove monitoring or database volumes to resolve orphan warnings.

## Demo workflow

1. Partner: open **Dispatch settings**, choose an area and services, enable availability and optionally automatic acceptance. Save. Availability for automatic matching expires after 15 minutes; renew manually. An approved partner can still accept work manually when automatic matching is disabled.
2. Customer: under **Account**, save a fictional vehicle and location. Select them in checkout. Select future time or immediate service, and enable automatic assignment in Review if desired. Confirm a test booking. Ranking uses eligible area, complete cart service coverage, workload, rating and completed-job count; scheduling conflicts are rechecked inside the existing serialized transaction. There is no exact-distance ranking or traffic prediction. If nobody qualifies, the order remains requested, with a manual acceptance / Find partner retry path. The algorithm runs at creation or explicit retry, not on a background schedule.
3. Customer or assigned partner: open the booking's chat. Text is persisted in PostgreSQL, only participants may read it, and only active assigned bookings accept new messages. Completed and cancelled assignments preserve read-only history. Notifications are persisted with order events or messages; the UI gets invalidations via WebSockets and falls back to polling. Admin cannot read conversations by default.
4. Customer or partner: **Notifications** has unread records and a mark-all-read button. Optional browser alerts show generic text while the application remains open. This is not background Web Push; no VAPID service, device token registration, APNs or FCM is configured. Push requires further infrastructure and consent handling.
5. Admin: **Business management** includes editing existing catalog services/prices/duration, coupon creation/editing/disable/expiry, approved/paused partners, and audit history. Historical prices are snapshots. Paused providers cannot accept new work; existing assigned work can continue.
6. Login: choose **Create account** and a new email address (use a fictional example address). An operator generates a one-time code with `DOCKER_SUDO=1 python3 scripts/activate-account.py user@example.com`. Deliver privately to the intended user, enter code in **Activate account**, then sign in. This is manual local activation, not automated proof of email ownership. Only customers and providers may self-register; admin is not a public registration option. Provider approval is separate from activation. Passwords are scrypt-hashed and sessions use HttpOnly cookies. The original generated shared demo password remains usable for the four local demo accounts. No email sender, password reset, MFA, public admin setup or production account recovery yet.

## Routing and location

Demo-only external OSRM routing remains available for simulated points after explicit consent. Real device coordinates are never sent to that public routing endpoint by the app. The private route endpoint is restricted to a booking's participants, fresh location and a confirmed pin while en route. It fails closed unless `AUTOGO_PRIVATE_ROUTING=true` and an operator-supplied, self-hosted OSRM instance is reachable at `http://osrm:5000` on the private application network. Prepare appropriate road data and configure the engine separately; the patch intentionally downloads no road data or image. To enable after provisioning that service, use `docker compose -f compose.yaml -f compose.routing.yaml up -d --no-deps api` (add sudo if necessary). The overlay enables private routing only and does not provision OSRM. No live traffic ETA, geocoding or background GPS is included. External map tiles still require consent and share the visible area with the tile provider; use an approved tile provider before a public deployment.

## Verify

- `DOCKER_SUDO=1 bash scripts/platform-up.sh`: audit, build/typecheck, private backup, migration, readiness.
- `node scripts/load-check.mjs`: 160 read-only requests, 8 concurrent workers, local port (default 8080). A small smoke workload, not a capacity claim. Override `AUTOGO_PORT` for a custom port.
- `AUTOGO_TEST_FIXTURES=1 DOCKER_SUDO=1 bash scripts/platform-test.sh`: integration using demo accounts, creates test records; use an isolated stack. Requires approved and unoccupied partner 1 and partner 2 auto-accept off.
- `AUTOGO_TEST_FIXTURES=1 DOCKER_SUDO=1 python3 scripts/test-activation.py`: creates a test account on an isolated stack; checks one-time activation and authorization.
- `DOCKER_SUDO=1 python3 scripts/backup-db.py`: private catalog-verified archive under `$HOME/.local/state/autogo-db-backups`.
- `DOCKER_SUDO=1 bash scripts/restore-drill.sh /absolute/private/backup.dump`: restore into a new network-isolated disposable PostgreSQL container, never into the live DB. It checks successful schema/data restore, not application-level disaster-recovery RTO or production recovery. Only the disposable container/its anonymous volume are removed afterward.
- CI configuration runs dependency audit, build, old and new integration scenarios, bounded load and restore. Actual run requires GitHub and checked-in dependency lockfiles; no images or repo are published by this patch.

## Public release gates (not yet passed)

- Replace demo-only accounts/configuration and loopback origin rules; establish separate dev/staging/prod secrets and strict HTTPS/Secure cookies, robust per-account and per-IP/distributed rate limits, secure password reset and verified email/phone delivery, MFA for staff.
- Integrate payment provider sandbox/production credentials, signed webhooks and reconciliation; no real funds currently.
- Implement background Web Push / mobile notifications and consent/revocation; production-grade geocoder/tiles/routing, privacy and retention policies.
- Use reviewed infrastructure plans, secret rotation and network policies, staged rollout and tested rollback. Current AWS scaffold is private only, not a deployment.
- Run full CI including real TypeScript builds, SQL migrations, browser end-to-end with real server, authenticated load, container/image and IaC scans, independent threat model, backup restoration and recovery targets. Review regulatory, accessibility, support and incident workflows before launch.
