# Verification boundaries and limitations

The fictional portal covers all 14 requested fixture categories, with extra MFA, CAPTCHA, password reset, access-denied, hostile form-action and cross-employer pages. Unit tests exercise real local PDF/DOCX/TXT libraries as well as deterministic heuristics. E2E tests drive Chromium and explicitly act as the applicant for manual steps. Those actions are test code, not verification bypass logic in the processor.

Verified against mocks:

- Profile validation, presets/overrides, wizard review and private atomic JSON storage.
- Exact semantic matching, unknown/ambiguous handling, missing-value preservation, protected/manual fields.
- Job → login → verification → contact → upload → multiple employment/education rows → screening → final review.
- Password/consent/account creation left manual; challenges resume only after observable page changes.
- Preservation of filled controls, upload verification, native selects, dates, text areas and checkboxes.
- Three-visit repeated-state bound; thirty-observation overall default; unsupported and access-denied stops.
- Dry-run and inspect use no mutating adapter actions; review does not click final submission.
- Cross-tenant navigation/form actions are rejected; browser state is separate by exact host and tenant.

Limitations:

- No live application compatibility claim. External identity providers, UKG `AuthCode` callback paths, cross-origin services and unrecognized pages are blocked. Initial hosts are `recruiting[2-5].ultipro.com` and `recruiting.ultipro.com`, not arbitrary UKG subdomains.
- Browser guards are conservative and may break legitimate portal assets/services. They do not make an untrusted website safe or prevent the employer's own scripts from processing values typed into its forms.
- Native semantic fields are supported. Custom widgets, shadow DOM, embedded application frames, split dates and localized labels require manual entry/additional sanitized fixtures.
- Repeating history automation requires native fieldsets with Employment/Education legends and exact Add buttons. Unknown rows, missing identities and conflicting/out-of-order existing rows require intervention. It is not a general record reconciliation engine.
- Only known mapped fields are auto-populated. References, certifications, complex scheduling, skill pickers and many screening fields are available in JSON but entered manually. Recurring answers are suggestions requiring confirmation, not blanket authorization.
- History/education import surfaces raw section candidates; applicants structure records manually. Name and skills heuristics are intentionally limited. No OCR, machine learning or third-party résumé parser.
- Validation detection covers native/ARIA errors and common validation classes; custom server-side validators can be missed. Every write is checked, but an upload receipt is not a guarantee of employer-side résumé acceptance.
- Dry-run inspects one page, not the whole future workflow. Requesting a page can itself cause portal-side activity.
- Interactive waits resume after terminal confirmation and re-detection, not mailbox polling. Timeout and step limits stop rather than replaying mutating clicks. No persistent workflow checkpoint; resume using the browser/session and re-inspection.
- Sessions contain unencrypted credentials; file permissions depend on the OS. JSON validation cannot detect secrets hidden in free text.
- No mobile UI and no packaged executable. Windows and macOS installation is documented but not tested in this cloud environment.

Live validation needed: employer-specific account registration and privacy prompts, external identity-provider authorization boundaries, actual session expiry, custom fields/repeating records, document upload acceptance, error messages and final review detection across several UKG configurations. Screenshots/traces must remain opt-in and sanitized if future contributors add them.

## Development run — 2026-11-29

- ESLint: passed.
- Strict TypeScript: passed.
- Vitest: 26 tests passed, including PDF/DOCX/TXT extraction.
- Playwright: 12 integration/E2E tests passed against the fictional local server.
- Production TypeScript build, example-profile CLI validation and compiled CLI help: passed.
- Git ignore checks: private runtime paths excluded; source and fictional fixtures included.
- Production dependency audit: no reported vulnerabilities at the time of the run.

This environment could not download Playwright's bundled Chromium (HTTP 403), and its system launcher had no binary. E2E tests therefore used a temporary, separately obtained Chromium 158.0.8127.0 executable via `CHROMIUM_EXECUTABLE_PATH`. That temporary browser package is not a project dependency. CI is configured to install Playwright's matching Chromium using the standard installer. These local results do not establish live UKG compatibility or Windows/macOS coverage.
