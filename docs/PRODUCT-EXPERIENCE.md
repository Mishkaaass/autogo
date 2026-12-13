# AutoGo - Product Experience

## Scope

This release replaces the customer dashboard with a consumer marketplace: searchable service catalog, category filters, multi-service basket, three-step checkout, promo validation, booking detail/history and account navigation. The customer, partner and operations screens have distinct purposes. Desktop and mobile use the same React component system. Partner jobs, photo evidence, and admin operations use the existing real API. Live location updates now allow the user to pan the map without the camera jumping back automatically; the follow button restores camera tracking.

The server remains the authority for service prices, coupon validation, idempotency and authorization. Checkout submits a server quote and reuses the same request key when the same request is retried in the current session. The browser does not persist addresses or private order data to local storage. No database migration, new dependencies or change to environment settings is included.

## Local rollout

Run `DOCKER_SUDO=1 bash scripts/product-up.sh` from the project. The script audits the existing frontend lockfile, builds and type-checks the new frontend before replacing the running web container, and verifies the frontend and API. If startup health checks fail it attempts to restore the prior running web image. API, database, monitoring, credentials and volumes are not rebuilt or removed. The installer separately creates a private source backup and refuses to overwrite unexpected local edits.

## Acceptance checklist

1. Customer: add two services; view the basket; verify `AUTOGO10` and reject a made-up code. Use a fictional vehicle and address. Verify the final review before booking.
2. In a separate private browser profile, log in as a partner. Accept the request, start the journey and start the demo location share.
3. Back in the customer profile, open the active booking. Check the status, timestamp and partner position. Enable the street map explicitly; pan it and resume following. A stale location must not appear live.
4. Complete the service using test evidence photos. Check payment/receipt and rating flow.
5. View Operations. Verify the booking, payment and audit details. Test a mobile viewport without horizontal scrolling.

## Verification scope

TypeScript source transpilation and isolated Chromium interaction checks using the local React 18.2 runtime with a mocked API were performed during development. Covered service filtering, multi-service selection, valid/invalid coupons, address validation, three-step checkout, same-key retry, active/past booking navigation, mobile layout, sign-out, login help and role navigation. They are not a full production build or backend integration test. The actual installed React 19, Vite, MapLibre, API and database need the rollout/acceptance checks above. No real GPS data, tile network or payment gateway was used in those browser checks.

## Production boundary

The application is still a loopback-only local demo. Shared test credentials, simulated payments, foreground-only device location and externally sourced map tiles are not a production-ready commercial deployment. No card data is collected. Do not expose this installation publicly. Production requires individual identity and recovery flows, provider onboarding and verification, an approved payment integration, privacy controls, a compliant routing/map provider, background mobile location with consent, security review, deployment automation and verified restore/load tests.
