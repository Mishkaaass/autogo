# AutoGo delivery plan

Each milestone requires working demos, tests, and a short architecture explanation. Avoid building infrastructure only for portfolio buzzwords.

| Phase | Scope | Exit criteria |
|---|---|---|
| 01 Foundation | Customer/provider/admin web, catalog, demo accounts, transactional bookings, simulated tracking, ratings | Local build, domain and real integration tests pass, lockfiles reviewed, CI green |
| 02 Mobile service workflow | MapLibre with properly licensed map data, geolocation consent, WebSockets with scoped subscriptions, provider availability, dispatch rules, installable PWA | Reconnect/resume, access control and browser/mobile tests |
| 03 Commerce | Before/after photos in private object storage, verified payment sandbox webhooks, refunds, receipts, provider settlement model | Validated upload types/sizes, signed URLs, idempotent webhooks, no real card handling |
| 04 Production engineering | OIDC or hardened identity, migrations, PostgreSQL backups, secrets, AWS Terraform, staging deployment, telemetry, tracing and CI/CD | Threat model reviewed, staging smoke, restore drill, dependency/image security gates, rollback |
| 05 Release | Product polish, E2E tests, load testing, mobile accessibility, demo data and video, release docs | Repeatable public portfolio demo; live commercial rollout requires additional legal, insurance and operational review |

Do not launch a real marketplace without payment/provider onboarding, service eligibility and liability review, data protection, operational support, and appropriate insurance. The product name is a working name, not a trademark clearance.

Phase 03 implementation covers a local payment simulator, test receipts, bounded image uploads, earnings and privacy improvements. Actual processor sandbox, verified webhooks, refunds, payout and object storage remain future work. Full integration verification is pending.
