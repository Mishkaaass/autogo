# Security policy

## Scope and safe use

AutoGo is a source-available, local engineering demonstration. Use only synthetic accounts, locations, photos and payment data. The application binds to loopback and uses local HTTP; demo credentials, operator-managed activation/reset, single-process limits and simulated payments are not Internet-production controls. Do not expose it through a public tunnel or change the bind address to a public interface.

## Reporting a vulnerability

Please use GitHub private vulnerability reporting (the Security tab, if enabled), or contact the repository owner privately through their GitHub profile if it is unavailable. Report the affected version, impact, minimal reproduction on your own isolated demo, and proposed fix if available. Do not include passwords, personal data, real customer coordinates, database dumps, or full logs. Do not test third-party installations or disrupt any service. Do not create a public issue containing an unpatched vulnerability.

## Supported version

Only the current release candidate / latest published demo version receives best-effort security updates. No SLA or production certification is promised. See the release risk notes for upstream and deployment limitations. Keep dependencies current and use synthetic data only.

## Verification

See `docs/PUBLICATION-SECURITY.md` for the verification scope and reproducible local commands. All critical and fixable high image findings are blocking under the existing core image policy; unfixed high findings remain visible. Findings in optional infrastructure are not hidden by this policy.
