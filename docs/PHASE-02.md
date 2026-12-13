# Phase 02 — Live experience

## Learn the system in 5 minutes

1. **React + TypeScript:** the browser displays the workspace appropriate for the authenticated role. TypeScript catches mismatched data shapes; CSS defines desktop/mobile layouts.
2. **NestJS REST:** request validation, session/role and ownership checks, and allowed order transitions stay on the server. The frontend cannot grant itself authority.
3. **PostgreSQL:** locks serialize competing accept operations; the unique active-job index prevents a provider from taking two jobs. Idempotency keys prevent accidental duplicate bookings. A successful transaction commits before the event is sent.
4. **WebSocket:** a read-only persistent connection delivers `ready` and `invalidate`. An invalidation is only a hint; the browser reloads authorized REST resources. On disconnect the browser backs off, reconnects and falls back to polling. It also periodically refreshes to recover missed invalidations. `Live` is intentionally a single-process event bus; durable multi-instance events come later.
5. **MapLibre + browser Geolocation:** render a real street map and display the last provider-reported position. OSM tiles load only after consent. Pin selection is optional; the selected demo area's center is otherwise used. Distance is straight-line, not a route or ETA. Device GPS is optional and foreground-only; it can be simulated for demos. Browser geolocation requires a secure context and consent. Do not use real personal addresses in this demo.
6. **PWA:** the manifest provides app name/icons/standalone display. The service worker offers an offline notice only; authenticated data is not cached.
7. **Nginx:** serves the web assets and proxies `/api` and `/api/live`. Only loopback is published; database remains private.

## Architecture

```mermaid
sequenceDiagram
  participant C as Customer browser
  participant P as Provider browser
  participant A as NestJS
  participant D as PostgreSQL
  C->>A: POST /api/orders + idempotency key
  A->>D: INSERT + COMMIT
  A-->>P: WebSocket invalidate
  P->>A: GET /api/orders/available
  P->>A: POST /api/orders/:id/status
  A->>D: SELECT FOR UPDATE + UPDATE + COMMIT
  A-->>C: WebSocket invalidate
  C->>A: GET /api/orders (authorized)
```

## Verification / demo

- Start `bash scripts/start.sh` (prefix `DOCKER_SUDO=1` if required).
- Open customer and provider in different browser profiles or regular plus private window. Use the existing demo password. Create a fictional booking; optionally choose a map pin. Provider accepts and starts the journey. Both tabs should display **Live updates**. Enable the street map and click **Simulate movement**. The customer should see the new reported position without manually refreshing. Start and complete service; coordinates are cleared. Inspect the admin role in a separate profile.
- Install from a supported browser's menu on localhost (Chrome/Edge: install app when eligible). No native application, push notification, background GPS or real payment is implemented. Do not expose the local stack on a LAN; use HTTPS and real identity management before deployment.
- `bash scripts/test.sh` runs unit tests during build and HTTP + WebSocket integration smoke tests after startup. Existing active provider jobs must be finished first. Smoke tests intentionally leave fictional completed/cancelled records. If interrupted, finish only the test jobs manually before retrying.
- In browser developer tools, Network > WS should show `/api/live` with a successful 101 response. The messages contain only `type`. Stop and restart the API to observe fallback/reconnect. Network > Application > Service Workers/Manifest verifies PWA registration. Cache storage should contain only the public offline assets.

## External references

- https://maplibre.org/maplibre-gl-js/docs/
- https://operations.osmfoundation.org/policies/tiles/ (best-effort public tiles, attribution, no bulk download, browser caching; choose an appropriate provider before public release)
- https://github.com/websockets/ws
- https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable
