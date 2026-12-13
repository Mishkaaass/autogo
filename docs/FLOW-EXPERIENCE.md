# Flow Experience — guided mobile marketplace

This is a frontend-only upgrade of Guided Journey. No new dependencies, migrations, account changes or external services.

## Try it
1. Open the customer and partner accounts in separate browser profiles (sessions use same-origin cookies).
2. Create a fresh immediate demo booking; leave automatic matching unchecked if you want to see the new-job offer instead of an automatic assignment.
3. On the partner Home/Find jobs/My jobs screen, accept the new-job dialog by swiping or tapping the accessible alternative. A partial swipe does nothing. Dismissed offers remain in Find jobs. Popups can be turned off for the current session from Partner Home while idle.
4. The customer booking detail opens after booking or resumes on login. Browse Home without the large live map; the floating shortcut returns to the booking.
5. The existing Guided Journey server starts a 120-second simulated trip only for eligible seeded accounts and immediate bookings. It moves the simulated position independently of the browser. The route is illustrative, not a road or traffic ETA.
6. Arrival switches the map to a service status card with the existing 90-second server-enforced demo timer. Add a test before photo; after the timer ends, add a test after photo and confirm completion. Do not upload identifying details. Completion is never automatic.
7. Check completed jobs, earnings, and Operations using the existing role-specific screens.

## Real/manual orders
The client never shortens the real service or falsely reports arrival. Old/manual orders are not retroactively converted into demos. Estimated time uses hours/minutes instead of an unbounded minutes:seconds timer. An expired estimate means the work is still in progress. Device GPS remains opt-in; the map diagram works without third-party services. Street tiles are optional and explicitly consented. The pop-up is an in-app foreground alert, not native background push. The UI does not change server eligibility, pricing, authorization or evidence requirements.

## Engineering
- `flow-controls.tsx`: pointer capture, cancellation, keyboard/tap fallback, and a single pending mutation.
- `flow-policy.ts`: pure, deterministic time/offer/gesture rules.
- `storefront.tsx`: dedicated booking detail and compact active booking shortcut.
- `operations.tsx`: one current job, separate job lists, an offer dialog, and a session-only popup preference.
- `flow-up.sh`: verify prior API and web health; audit existing lockfile; unit tests; typecheck/production build; replace only web; roll back runtime image on failed health check.

Local browser tests use a mocked REST/WebSocket service, not an actual API or database. Full npm build, audit and container deployment must run on the target machine. App Store / Google Play publication and real payment/push/routing services remain out of scope.
