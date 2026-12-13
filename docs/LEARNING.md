# Engineering lab — Phase 01

## Learn the system by following one order

- `web/src/main.tsx`: a user requests a service. The client sends a stable UUID for a retry; it never submits a price.
- `api/src/auth.ts`: authentication is a database-backed session, not a role selected by the client. Session tokens are stored hashed. The role picker only fills an email.
- `api/src/orders.ts`: the API checks the user's role and validates fields, reads the catalog price, inserts the booking and event inside a transaction.
- `db/001-init.sql`: database constraints enforce rules even if two requests arrive together.
- `api/src/domain.ts`: pure state transition and ownership decisions, testable without a running database.
- `web/src/api.ts`: same-origin HTTP client, structured errors, no token saved in browser local storage.
- `api/test/smoke.mjs`: integration contract, including concurrent acceptance.

## Order lifecycle

```mermaid
stateDiagram-v2
  [*] --> requested
  requested --> accepted: provider accepts
  requested --> cancelled: owner cancels
  accepted --> en_route: assigned provider
  en_route --> in_service: assigned provider
  in_service --> completed: assigned provider
  completed --> [*]
  cancelled --> [*]
```

Why use row locks? If two providers read a pending request at the same time, both could think it is available. `SELECT ... FOR UPDATE` serializes decisions for the same order. The second transaction reads the committed status and fails with HTTP 409. A separate partial unique index prevents a single provider from accepting two active jobs in different transactions. These are distinct concurrency problems.

Why use idempotency? A browser may lose a response after the server commits the booking. Retrying with the same key returns the existing order instead of charging or booking twice. The request fingerprint detects reuse of a key for different inputs.

## Hands-on challenges

1. Run two providers side by side; race to accept the same job. Inspect the HTTP 409 in browser Network tools.
2. Attempt a status skip using an authenticated request. Read the domain test to explain why it fails.
3. Compare a provider's available-job response with their assigned-job response. Locate the separate SQL projection that protects the address.
4. Inspect the order timeline and confirm the status and event were committed together.
5. Follow the review endpoint from browser to database and explain why two reviews cannot be created for one order.

## Interview talking points

Explain a modular monolith, database-backed sessions, IDOR prevention, transactions, optimistic UI vs server authority, idempotency, audit event retention, network isolation and why polling was chosen before WebSockets. These are implemented design decisions; real production readiness is a separate milestone.

## Phase 03

Read [Commerce & privacy](PHASE-03.md) for the money model, transaction boundaries, location projection, image validation and migration. Follow the workflow before reading the corresponding TypeScript and SQL.
