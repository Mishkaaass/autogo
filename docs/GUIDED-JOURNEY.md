# Guided Journey — frictionless local demo

## Try it
1. Open `http://localhost:8080`. Sign in as `customer@autogo.test`. Create an immediate booking using a fictional address. Do not enter actual personal details.
2. In a private browser window sign in as `provider@autogo.test` (or provider2). Available jobs → **Accept & start demo drive**. This explicit action both accepts and starts a simulated visit. No second GPS button is needed.
3. The customer sees the route on the booking detail and Explore screens automatically. The server updates the position every two seconds. The diagram is local and illustrative, not a real street or routing map.
4. After 120 seconds (up to one worker tick), the order enters `in_service`. This is a simulated arrival, with a persisted system notification. The demo work timer lasts 90 seconds. The partner must add the required before and after test photos and explicitly complete the booking. No automatic payment or fake evidence.
5. Use **Message** for private chat and suggested messages. Suggested text is not sent until the user presses Send. Use the timeline under service details to see which events were generated automatically.

## Safety and limits
- Only explicitly started immediate bookings between the exact seeded demo customer and seeded provider accounts can be simulated, and only with `DEMO_MODE=true`. Future bookings, registered accounts, automatic matching and manual acceptance use the normal workflow. A seeded partner can explicitly start the demo after an immediate booking is assigned.
- Demo state is persisted in PostgreSQL. Restarting the browser does not stop travel; after an API restart the worker resumes from the saved start time. Database outages may delay arrival. No new position updates are accepted during an automated demo.
- The visual route is a synthetic path, never presented as a real road or traffic-based ETA. For real device updates an automatic local coordinate diagram is available; private OSRM road routing is attempted if configured. Public street tiles remain optional and require consent. No simulated or exact personal locations are automatically sent externally by the new tracking screen.
- The local demo still uses simulated payments. This is a browser/PWA experience, not a published native app. No real phone calling, background GPS, background push, or external payment processing was added.

## Engineering
- The acceptance transaction checks authorization, approval, schedule conflict and the existing unique active-job index before recording the simulation start. The server never accepts a client-supplied simulation start time.
- `DemoRunner` reads active demo orders with `FOR UPDATE SKIP LOCKED`, computes progress from elapsed server time, updates the position, and writes one tagged arrival event in the same transaction. The database trigger persists inbox notices; WebSocket sends only invalidation signals. Existing authorized REST APIs return positions.
- `007-guided-journey.sql` is an additive migration. The updater audits existing lockfiles, builds first, stops application writes, verifies a private database backup, applies the transaction, and restarts API/web only. No database or monitoring volume is deleted. The new source remains after installation failure. Inspect logs, do not blindly downgrade a migrated database.
- Unit tests include eligibility, exact arrival, path consistency and clock boundaries. `journey-smoke.mjs` requires an isolated disposable stack; it takes about two minutes and leaves a fictional in-progress order intentionally. The regular local upgrade does not create test orders.
