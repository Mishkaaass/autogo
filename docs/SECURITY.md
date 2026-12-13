# Security boundary — local demo only

## Threats and mitigations through Phase 03

| Threat | Current design | Remaining work |
|---|---|---|
| Cross-account access | Server role and ownership checks; masked available orders | More multi-account adversarial tests and permission reviews |
| Double booking | Transactional row locking; unique index | Load/concurrency testing against real workloads |
| Duplicate requests | Unique idempotency key and fingerprint | Expiration policy and payment idempotency |
| SQL injection | Parameterized values; fixed role-derived query fragments | Automated security tests and review |
| Session theft / CSRF | Hashed sessions, HttpOnly SameSite cookies, same-origin mutation header | HTTPS Secure cookies, production session lifecycle, centralized rate limits |
| Brute force | Basic Nginx per-IP login rate limit | Account-aware controls, MFA, lockout policy |
| Location exposure | Coarse preview; address limited to customer and active assigned provider; GPS opt-in, clear and expiry | Consent, real location access policies, data retention/deletion, privacy review |
| Secrets in Git | Generated local .env, ignored; no cloud credentials | Secret scanning, AWS Secrets Manager, rotation |
| Dependency supply chain | First-run lock generation, npm ci, CI npm audit | Verified locks, image digests, SBOM, vulnerability and license review |

## Explicit limitations

The demo shares a generated password across seeded accounts and uses HTTP on loopback, without self-service registration, MFA, password reset, production session rotation, TLS or real identity verification. It intentionally refuses startup without demo mode. Anyone who knows the local demo password can access the seeded roles. Do not put it on a public network. Audit events are status history, not a tamper-evident security ledger. The app role can update order records and can read stored password hashes because the auth module uses the same database role; further privilege separation is possible. Only the customer and assigned active provider can see illustrative street addresses. Admin sees approximate areas. Use fictional data only. Postgres init scripts run only for a new volume; Phase 03 adds a transactional migration and upgrade-time dump. No external payment processing, real routing, background/native GPS, push notifications or AWS deployment exist yet. No security audit or penetration test has been completed.

## Phase 02 additions

- WebSocket upgrades require a valid local origin matching the Host header and a valid session. The channel is read-only, payload-limited and capped (64 total connections, 8 per user). Session validity is checked on the heartbeat. No private data is sent over the socket; authorized REST requests retrieve the actual data.
- Explicit map opt-in is required before third-party tile requests. The origin is sent to OSM for attribution/policy compliance; the visible tile area and browser IP are disclosed. CSP allows the OSM tile host, blob workers for MapLibre and inline styles needed for map markers, but not inline scripts. No tile caching in the service worker.
- Browser GPS sharing is optional, foreground only, and rate-limited by the UI (not yet server-enforced). An assigned provider can share their location with the customer (not admin). Stop sharing to stop new reports; last position remains until completion. Location reports can be spoofed; do not rely on this for payment or identity verification.
- The PWA caches only the public offline page and icons; never sessions, API data, private HTML or third-party map tiles.
- Local single-process WebSocket state is ephemeral. Horizontal scaling and durable outbox events are future work.

## Phase 03 additions

- Location is minimized by role in server SQL; marketplace coordinates are snapped to a 0.02-degree grid. This is approximate, not anonymous. Missing pins are labeled unconfirmed. Admin views do not expose raw addresses or provider GPS. Stale provider locations are hidden after two minutes, not automatically deleted at that time.
- JPEG upload is authorized before decoding and rechecked under the order lock. The server bounds the payload and pixel count and re-encodes without metadata. Image reads are owner/assigned-provider only, with no-store and nosniff. Nginx has a basic per-IP rate limit. Photos remain sensitive even after metadata stripping.
- All payment data is synthetic. Commission and payment amounts are server-calculated integers. Terminal status and simulated settlement are committed atomically. Legacy records are never marked paid by migration.
- This is still a local demo with shared seeded credentials, no production TLS, retention system, object storage, malware scanning, independent audit or actual payment processor.
