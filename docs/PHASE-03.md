# Phase 03 — Commerce & privacy

## Local demo workflow

1. Customer: book a service using a fictional address. Select a pin if desired; a missing pin is **not** an exact destination. Test payment is authorized automatically. No card details are requested.
2. Provider: preview a roughly 2 km coordinate grid and estimated net earnings before acceptance. Only the assigned provider of an active job can read the street address; completed jobs no longer expose it to that provider. Admin sees approximate area only. Customers see their own address.
3. Provider: start journey, optionally simulate movement, then start service. Real GPS is opt-in, shared with the booking customer, and only foreground. Explicit stop clears the stored position; position older than two minutes is hidden. Completion clears the stored provider location. Customer destination and photos remain in the database for the local demo.
4. Upload a fictional before image, then an after image (JPEG, PNG or WebP, converted in the browser to JPEG). The server authorizes the user, decodes, bounds dimensions, and re-encodes JPEG without metadata. New bookings require both photos to complete. Existing bookings remain legacy records and are not retroactively charged.
5. Complete: order status, payment capture and status event commit in one transaction. Customer can download a **test receipt**, not a fiscal invoice, and leave a review. Admin sees captured test amounts and platform fees; provider sees earnings on the order. None are real financial transactions or payouts.

## What to learn

| Concept | Implementation | Why |
|---|---|---|
| Integer money | payments.amount_cents, fee_cents | Avoid floating-point currency errors. |
| Atomic transition | Orders.transition, row locks | No completed order with an unsettled new test payment. |
| Server-side access control | SQL role projection, photo ownership check | Browser hiding is not authorization. |
| Migration | db/003-commerce.sql, transaction | Add fields/tables without destroying existing bookings. |
| Image pipeline | browser Canvas + server Sharp | Bound payloads, validate content, remove image metadata. |
| Simulation boundary | No external processor, card forms or payout | Safe zero-cost portfolio development. |

The 15% commission is an illustrative fixed business rule. Receipt amounts use the order's price snapshot. Legacy orders are identified separately rather than presented as collected revenue. The temporary photo store is PostgreSQL bytea, up to two 512 KiB JPEGs per order; move to private object storage in the production phase. Actual processor sandbox integration, webhook signature verification, refunds, payouts, taxes and invoices are deferred. No image malware scanner, retention/deletion workflow or verified physical service evidence exists; photos can be staged. Use only synthetic images.

## Upgrade and recovery

From an initialized Phase 02 project, use the supplied Phase 03 upgrade kit. The upgrader verifies source hashes, prepares new lockfiles, runs dependency audit, and exports a PostgreSQL custom-format backup to a private directory outside the repository. It does not overwrite `.env`. The start script builds first, stops web/API briefly, applies the additive SQL migration as database owner, then starts the stack. A failed migration rolls back its SQL transaction. Source backup and DB dump paths are printed. The source restore option does not roll back SQL; the migration is additive and old code can read the original tables. Never restore a database dump over active data without a separate reviewed recovery procedure.

Run `DOCKER_SUDO=1 bash scripts/test.sh` if using sudo Docker. Test creates and retains fictional orders. Both providers must be idle. The authoring environment ran 14 unit tests and syntax checks but lacks Docker/PostgreSQL and installed app dependencies, so full builds, browser UX, actual database migration, HTTP/WebSocket integration and dependency audit still need local verification.
