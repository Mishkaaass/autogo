# Release candidate — scope and remaining gates

This checkout is an export of the local application source, not a copy of the running database, private credentials, routing dataset or local Docker images. It is intentionally not published automatically. Dependency locks are copied unchanged. The portable PostgreSQL and OSRM Dockerfiles reproduce the maintenance recipes tested locally; rebuilding may pick up later OS patches. Fresh builds require verification, not merely trust in previous image scans.

The local browser acceptance on 2026-12-12 passed the end-to-end mobile order, confirmed map pin, radar, partner offer, route, arrival in 62.2 seconds, explicit work transitions, before/after photos, reload, receipt and admin flow. It observed no JS exceptions, API 5xx, or script/style CSP violations in that tested flow. This was a bounded synthetic test, not proof of every UI path.

Prior database upgrade retained the volume and verified a fresh restore with ownership and ACLs. Prior app and infrastructure scans are historical evidence only, not a release certificate. The policy blocks critical and fixable high vulnerabilities. Unfixed high findings remain visible; the last local API image had 46 such findings and the event-worker image had 47. The policy does not claim these risks are eliminated.

Grafana 13.4.0 is not cleared for production: the earlier local scan reported nine fixable high findings, including CVE-2026-21728 and CVE-2026-28377 in the bundled Tempo datasource. Monitoring is an optional local-only demonstration; the core clean-release test does not start Grafana. Do not publish a production image or claim full-stack clearance until these findings are remediated and scanned. The precise current Grafana release and CVEs must be checked at release time.

ZAP alert 10109 is explicitly classified as INFO, as documented by ZAP (https://www.zaproxy.org/docs/alerts/10109/). No blanket warning suppression is applied. Every other warning or failure remains blocking. The pinned ZAP image is the one used in the successful local lab.

Remaining: verify the clean export, run source/history secret scans before any push, review Git staging and all workflow results, add release metadata and license, verify optional monitoring and freshly downloaded routing graph on a new host, and retain a clear record of unresolved risks. No cloud resource creation or external exposure is authorized by this project.
