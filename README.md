# Applicant Accelerator

A local-first, open-source assistant for repetitive job application forms. Maintain a verified JSON profile, choose a résumé preset, and assist one visible browser application at a time. **The processor stops at final review. You submit manually.**

Milestone 1 implements a working, fictional mock workflow and an **experimental** UKG Pro Recruiting adapter. It is independent and is not affiliated with UKG or any recruiting platform. Live UKG application compatibility has **not** been verified. Employer layouts and authentication flows vary and can change without notice.

## Install

Use **Node.js 24 LTS** and npm. The desktop CLI targets Windows, macOS and Linux where Playwright Chromium is supported; automated tests currently run on Linux. A graphical desktop is needed for normal `inspect` and `apply` commands. No backend, database, Docker, paid APIs, or AI service is required.

```bash
git clone https://github.com/QuantumPickleJar/applicant-accelerator.git
cd applicant-accelerator
npm ci
npx playwright install chromium
# Linux machines may also need: npx playwright install --with-deps chromium
npm run dev -- profile create
```

## Profiles and presets

The wizard asks for contact details, preferences, skills, employment and education. Enter keeps the current value or explicit `null`; `-` clears a text field. Dates in employment/education use `YYYY-MM`; availability uses `YYYY-MM-DD`. Optional sections may be skipped. Certifications, references, recurring approved answers and employer overrides are supported in JSON and can be edited in a local text editor.

```bash
npm run dev -- profile create
npm run dev -- profile import ./resumes/resume.pdf
npm run dev -- profile edit
npm run dev -- profile validate
npm run dev -- preset create software
npm run dev -- preset list
# Optional on all profile/preset/apply commands:
npm run dev -- profile validate --profile profiles/another.json
```

`profile import` starts a new profile if the selected file is absent. PDF, DOCX and TXT are parsed locally using pdf-parse and Mammoth. Scanned PDFs need external local OCR first. Every extracted value is an unverified candidate: type `y` to accept or overwrite, or leave it unchanged. Name/email/phone/URLs and a simple skills line have deterministic heuristics. Employment and education text is shown as section notes, then entered into structured records by the applicant; layout-dependent job titles, dates and degrees are not guessed. Later imports preserve existing values unless an overwrite is explicitly approved. The wizard displays private candidate values locally but does not log or transmit them.

See [the fictional profile](examples/profile.example.json) and [profile details](docs/profiles.md). Schema version 1 uses strict nested objects and rejects unknown keys, invalid types and credential-like answer keys. Null means unknown; false means an explicit negative answer. JSON is validated before opening an application browser.

A preset replaces summary, skills, document paths and selected preferences while inheriting contact information and histories. Answers and preferences merge; employer overrides apply last. A null document path explicitly disables an inherited document. Document paths in JSON resolve relative to the profile file; the wizard stores absolute document paths. Employer override keys use `https://recruiting.ultipro.com/TENANT`, matching the selected host and first path segment exactly. Never put passwords or other secrets in any profile field.

## Inspect and apply

```bash
npm run dev -- inspect "https://recruiting.ultipro.com/TENANT/JobBoard/BOARD/OpportunityDetail?opportunityId=ID"
npm run dev -- apply "<job-url>" --preset software --dry-run
npm run dev -- apply "<job-url>" --preset software
npm run dev -- apply "<job-url>" --preset software --persist-session
npm run dev -- sessions clear
```

`inspect` reports page kind and visible control count; it never populates forms. Dry-run observes **only the current page**, without clicks, uploads, account creation, field writes or application advancement. It does not simulate later pages. Both commands still load the destination page, whose own JavaScript may make ordinary requests.

Normal application processing is visible. Exact semantic matches with verified values may be filled; ambiguous, unknown, protected and legal fields remain yours to complete directly in the browser. Current values are preserved. The CLI reports categories and state codes without personal values or webpage labels. When prompted, finish the step **and advance the page manually**, then press Enter to re-detect the page. Staying on the same page repeatedly stops the run after three visits. Ctrl+C interrupts processing. `--timeout <milliseconds>` bounds the browser run (default 300000, maximum 3600000); `--max-steps <count>` bounds page observations (default 30, maximum 100). Timeouts close the browser without replaying clicks. At review the browser remains available until you press Enter to close it.

The adapter detects login, registration, verification, MFA, CAPTCHA, reset, candidate/application, review and unsupported pages. It fills public identity fields on login/registration, but never enters passwords, clicks account creation, agrees to terms, solves challenges, or submits applications. Email verification and MFA must be completed manually. Existing sessions are recognized through the observable destination page; expired sessions lead back to manual login. Browser automation does not bypass access restrictions, CAPTCHA or anti-bot controls.

**Current authentication limitation:** external identity hosts, including UKG's observed `signin-us.ultipro.com` redirect, are blocked. Do not disable the guard to work around it. Such flows require a separately validated authentication-origin policy in a later release. The prototype supports same-employer authentication in the mock and experimental same-origin pages only.

## Run the fictional demo

No real credentials or job applications are used by tests. In terminal 1:

```bash
npm run mock
```

In terminal 2, copy fictional example data into the ignored runtime directory, then run:

```bash
# Bash/macOS/Linux; use equivalent copy commands on Windows
mkdir -p profiles
cp examples/profile.example.json profiles/default.json
npm run dev -- inspect "http://127.0.0.1:4173/ACME/job" --mock
npm run dev -- apply "http://127.0.0.1:4173/ACME/job" --mock --preset software
```

Use a fictional password in the demo; click Sign in and the verification link yourself. The demo has job/login/registration/verification/contact/upload/repeating history/education/screening/review pages plus negative fixtures. Unknown screening fields and legal questionnaires pause for manual work. `--mock` permits only HTTP on `127.0.0.1`; production requires recognized HTTPS recruiting hosts. The mock server is a development fixture, not a runtime backend requirement.

## Privacy and security

Profiles are **unencrypted JSON containing personal information**. Store them on a trusted computer. No telemetry or external profile synchronization is implemented; résumé contents are not sent to a parsing service. Uploading an attached résumé to your chosen recruiting portal naturally sends it to that employer. Runtime directories are ignored at the repository root without excluding `src/profiles` or fictional fixtures.

Browser sessions are ephemeral by default. `--persist-session` explicitly saves authentication state in a separate file for each origin and employer tenant. Treat these files as credentials: anyone who reads them may be able to access your account. Session state may contain cookies/local storage and is unencrypted. Session files use restrictive local permissions where supported; Windows users must manage access using filesystem ACLs. Clear sessions on shared machines; closing a browser or deleting local state does not revoke server-side sessions. Screenshots, traces and video are disabled by default. Do not attach real profiles, console exports or browser storage to issues.

Navigation, form actions, popups, network boundaries and employer isolation are checked conservatively. External services and identity providers are blocked; same-origin static asset paths are narrowly allowed. Page text is data: only fixed DOM metadata inspection is executed, never instructions or scripts supplied by a page. Browser rendering necessarily executes the portal's normal scripts; this is not a sandbox for malicious websites. Use only trusted recruiting portals and respect their terms and access restrictions. See [SECURITY.md](SECURITY.md).

## Development and validation

```bash
npm ci
npx playwright install --with-deps chromium
npm run check  # ESLint, strict TypeScript, Vitest, Playwright E2E
npm run build
node dist/index.js --help
```

GitHub Actions runs the same checks and build on Node 24 / Ubuntu. Tests contain only fictional data. E2E coverage includes successful review, challenges and resumption, unknown fields, validation errors, repeating records, non-submission, dry-run immutability, hostile navigation and session isolation. PDF/DOCX/TXT fixtures verify actual local text extraction. See [validation and limitations](docs/validation.md).

If a Chromium download is unavailable in your environment, you can explicitly point `CHROMIUM_EXECUTABLE_PATH` at a trusted installed Chromium binary. Normal installs and CI use Playwright's downloaded browser. The override does not install or validate that binary.

### Troubleshooting

- **Browser executable missing:** run `npx playwright install chromium`; install Linux OS dependencies as above.
- **Profile invalid:** run `profile validate`, compare against the fictional example, and check date/email types locally. Raw validation dumps are suppressed to protect personal information.
- **Wizard cannot open:** use an interactive terminal. Résumé PDFs without a text layer require local OCR; multi-column layouts may extract poorly.
- **Unsupported page / blocked destination:** keep the guard enabled, complete the application outside the assistant, and contribute a sanitized fixture. UKG identity redirects currently require more validation.
- **Repeated state / step limit:** finish and advance the step in the browser before resuming; restart after reviewing the profile. The default bound is 30 page observations and three visits to an unchanged fingerprint.
- **Custom dropdown, repeat form, split date, file validator:** handle it manually. The prototype supports native controls and a narrow fieldset layout.

## Architecture and contributions

```text
src/core/          Adapter contract, matching, workflow, processor
src/adapters/ukg/  Page detection, semantic locators and browser writes
src/profiles/      Strict schema, JSON store, presets and interactive wizard
src/resume/        Local PDF/DOCX/TXT extraction and candidate heuristics
src/browser/       Browser lifecycle, network guards and sessions
src/security/      URL policy, private storage and diagnostic redaction
src/index.ts       CLI composition and applicant handoff
examples/          Fictional JSON profile
tests/fixtures/    Local fictional portal and document fixtures
tests/unit/        Schema, matching, imports, security and workflow tests
tests/integration/ Playwright workflows and browser security tests
docs/              Profiles, research, validation and roadmap
```

To add an adapter, implement `RecruitingAdapter` from `src/core/adapter.ts`, provide independent observable page detection, safe writes and non-final navigation, and inject it into `ApplicationProcessor`. The core imports no UKG code or Playwright selectors. Add a separate strict domain policy before enabling a new platform. See [CONTRIBUTING.md](CONTRIBUTING.md).

Next milestone: validate the UKG adapter with opt-in desktop users on several employer configurations, add sanitized semantic fixtures, and implement a narrowly scoped identity-provider handoff. After that, expand conservative structured résumé import and native/custom control coverage, then develop a mobile-friendly UI without changing the core processor. Bulk applications, final submission, browser extensions, cover letter generation and cloud profiles are out of scope.
