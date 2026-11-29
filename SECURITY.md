# Security policy

This prototype handles personal information and potentially reusable authentication state. No security audit or live-platform certification has been performed.

Report vulnerabilities privately using GitHub's private vulnerability reporting if enabled for this repository. If unavailable, open a minimal issue requesting a private reporting channel without exploit details, secrets or personal data. Do not publish account information or authentication state. Maintainers will assess reports as capacity permits; no response SLA is promised.

The supported release line is the current repository version. Use a maintained Node 24 patch and current lockfile dependencies. Never use the tool on a shared/public computer without understanding local storage risks.

## Threat boundaries

- Trusted: local CLI, applicant-reviewed JSON, installed dependencies, local runtime and selected recruiting portal.
- Untrusted input: résumé documents, URL arguments, form labels, page text, links and redirects. Page instructions never become executable commands or code.
- Profiles are strict, validated and unencrypted. Do not store passwords, cookies, tokens, recovery codes or MFA codes in any field. Free text cannot be perfectly screened for secrets.
- Session persistence is opt-in and scoped to a hash of exact origin plus tenant; storage is unencrypted. Restrictive POSIX permissions are attempted. Windows requires appropriate ACLs. Local state deletion does not revoke server sessions.
- Page and form destinations must remain in the initial exact employer scope. Cross-origin network requests, unexpected popups and third-party identity redirects are blocked; same-origin static asset paths are narrowly allowed. The adapter rechecks before writes and navigation. These rules may render live flows unsupported.
- Passwords and challenge codes are entered only by the applicant in the browser. Account creation, privacy/legal consent, demographic/criminal/disability/veteran fields and final submission remain manual.
- CLI diagnostics use constant messages/state codes; browser exceptions, page text, labels, full URLs and JSON errors are not printed. Import review intentionally displays extracted data on the applicant's local terminal. Do not record/share that terminal.
- Screenshots/traces/video are disabled. The mock test runner can create failure metadata with fictional data only; never run it against live accounts.

Browser automation is fragile. A malicious or compromised employer page can process values entered on that employer's page. The application cannot verify every portal script's intent; use only trusted destinations and respect terms, rate limits and access controls. No anti-bot evasion, CAPTCHA bypass, undocumented authentication APIs, bulk applications or automated final submissions are supported.
