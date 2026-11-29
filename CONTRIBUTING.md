# Contributing

Use Node 24 and npm. Run `npm ci`, `npx playwright install --with-deps chromium`, `npm run check` and `npm run build`. The mock uses fictional records only; do not use real credentials or submit real applications in tests.

Open a focused issue or pull request describing the observable problem, proposed behavior and validation. For a portal layout bug, contribute a minimal **sanitized** fixture, with all names, contact data, employer-sensitive details, URL queries and authentication state removed. Do not attach profiles, résumés, session files, network dumps, screenshots or traces containing private information.

Keep core processing independent of platform selectors. Adapters implement `RecruitingAdapter`; the engine receives one by injection. Prefer accessible semantics and centralize fallback selectors. Add a positive fixture and a meaningful negative safety test when changing matching, navigation or authentication behavior. Preserve nonempty values and explicit unknowns. Never add final-submit automation, credential capture, stealth modifications, challenge bypass, mailbox access or unbounded retries.

No new dependencies without a clear need. Local parsing only; no telemetry or external profile synchronization. Extension to other platforms requires its own reviewed strict URL policy and representative fixtures. Changes to session storage must preserve opt-in behavior and per-employer isolation. Follow the MIT license; use fictional data you have permission to redistribute.
