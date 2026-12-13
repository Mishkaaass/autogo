# Learning notes

- Metrics: numerical time-series measurements, not application data.
- Counter: monotonically increases until process restart.
- Gauge: current value, can increase or decrease.
- Histogram: counts observations in buckets so latency percentiles can be estimated.
- Scrape: monitoring service pulls metrics from application on a schedule.
- Alert: a condition is evaluated repeatedly; it must persist for the configured duration.
- Provisioning: dashboard config lives in source control and is applied at startup.
- Recovery: a backup is only useful once a restore has been tested.

Exercise: open the customer and provider pages, create a demo booking if desired and watch request rate and WebSocket connection count. Run the read-only monitoring verification to generate safe HTTP traffic. Explain which panel would help distinguish a slow database from an unreachable API. The metrics show symptoms, not a complete root cause; use logs and database diagnostics to investigate.
