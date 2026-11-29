# Public UKG research — 2026-11-29

Read-only investigation; no registration, credentials, personal information or application mutations were used.

Public sources inspected:

- [Grocery Outlet UKG board](https://recruiting.ultipro.com/GRO1006/JobBoard/4c6ab91f-73c0-bb4f-ad81-094171fac4c7/): served an unsupported-browser shell to the retrieval client, so this is not proof of rendered form selectors.
- [Register route](https://recruiting.ultipro.com/GRO1006/JobBoard/4c6ab91f-73c0-bb4f-ad81-094171fac4c7/Account/Register): same unsupported-browser result.
- [Login route](https://recruiting.ultipro.com/GRO1006/JobBoard/4c6ab91f-73c0-bb4f-ad81-094171fac4c7/Account/Login): redirected to `signin-us.ultipro.com/authorize`, with a separate identity origin. This redirect is deliberately blocked by this release. No tokens/query strings are retained here.
- [UKG Pro Recruiting product profile](https://www.ukg.co.uk/sites/default/files/legacy/kronos/resources/pdf/en/UKG-Pro-Recruiting-Product-Profile.pdf): official product context; not evidence of a stable automation DOM.
- [UKG hiring process](https://www.ukg.com/company/careers/hiring-process): applicant-facing hiring context; not a selector contract.

An apparent candidate user guide discovered in search actually concerned employee scheduling/mobile setup and was excluded as recruiting workflow evidence. Administrative guides were also not treated as candidate DOM evidence.

The observations support exact employer URL isolation, separate authentication handling and an expectation of employer differences. They do **not** establish that every company shares one form or login flow. Semantic field names and mock layouts are provisional adapter hypotheses. Page states are inferred from visible headings, controls and challenge markers; routes alone are not proof of authentication. No real rendered application form or live authenticated flow has been verified.

Before claiming live support, obtain permission to inspect representative desktop portals, verify identity-provider redirect ownership/return targets and tenant scope, collect only sanitized DOM fixtures, test native/custom controls and split dates, and validate final review detection. Respect access restrictions; never test by submitting a real application automatically.
