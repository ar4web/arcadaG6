# Work log

Chronological record of changes to this repository. Each entry: date (UTC), what was done, the commit, and how it was verified.

## 2026-12-25 — Full audit and fix pass

**Baseline before this pass** — commit `6d3a46f`, branch `arena/3f5a772e-arcadag6`.
- `npm run build`: passes.
- `npm run lint`: passes.
- `scripts/smoke.mjs`: 50/50 checks pass.
- `scripts/risks.mjs`: 27/27 checks pass.
- No unit-test runner exists; calculation logic is covered only through the browser checks.
- Findings are recorded in `docs/AUDIT.md`.

**Changes, in order**
1. Dependencies: `npm audit fix` (0 vulnerabilities); removed unused `framer-motion` and `react-router-dom` (S-01, S-02).
2. Removed unused Vite template assets (S-04).
3. Calculation engine (`src/lib/ksa.ts`) corrected to published rules: overtime under Article 107, GOSI tracks and SAR 45,000 cap, EOSB Article 85 bands, Base64 TLV (C-01 to C-05).
4. Compliance UI, Reports GOSI, and smoke expectations updated to the corrected engine (C-06, C-07). Smoke: rest-day overtime SAR 450 (was 600); Ramadan SAR 600 (was 800); Saudi GOSI SAR 2,580 (was 2,400); expat SAR 240 and EOSB SAR 42,000 unchanged.
5. Storage: `recordMigration()` for leave, candidates, documents, transfers and audit (S-03).
6. Dashboard periods and footer date now follow today; Charts caps the current month at today (D-04).
7. Record IDs via `newId()` (D-03).
8. Unit checks added: `scripts/unit.mjs`, `npm run test:unit` (T-01).
9. DEPLOYMENT_NOTES.md updated to the corrected rules and the new check commands.

**Verification (final)**
- `npm run build`: passes (includes `tsc -b`).
- `npm run lint`: passes.
- `npm run test:unit`: 26 of 26.
- `node scripts/smoke.mjs`: 50 of 50.
- `node scripts/risks.mjs`: 27 of 27.
- Browser suites needed `LD_LIBRARY_PATH` pointing at Chromium's system libraries in this sandbox (T-02). The smoke run regenerated the screenshots in `artifacts/`.

**Still open:** D-01 (allowances on the employee record), D-02 (sample-year leave calendar and chart), C-08 (overtime and EOSB base, follows D-01), L-01 (legal review of templates).

## Follow-up pass — remaining bugs fixed and build verified

**Changes, in order**
1. Allowances (D-01, C-08): `allowances` on `Employee`, default 0 for older rows; employee form input; `totalWage()` in `src/lib/data.ts`. Reports payroll, GOSI, leave liability, Nitaqat, WPS and Lifecycle EOSB now use basic plus allowances. The exit CSV keeps the basic-salary column.
2. Calendar (D-02): the team calendar is built from today's month (first weekday, length, today marker, title).
3. Headcount chart (D-02): 12 months; year-to-date, current quarter to date, or current month; future months not plotted. Labels use the current year.
4. Unit runner (T-03): `data.ts` now imports `./ksa.ts`, so `scripts/unit.mjs` can load the employee migration.
5. Unit checks (T-01): three new checks (totalWage, employee migration of allowances, record migration). 29 of 29.
6. Docs: `docs/AUDIT.md` statuses and `DEPLOYMENT_NOTES.md` updated to match.

**Verification**
- `npm run build`: passes.
- `npm run lint`: passes.
- `npm run test:unit`: 29 of 29.
- `node scripts/smoke.mjs`: 50 of 50 (needs `LD_LIBRARY_PATH=/tmp/al2023/lib` in this sandbox; see T-02).
- `node scripts/risks.mjs`: 27 of 27.

**Still open:** L-01 (legal review of the templates and statute figures; a product and legal decision, not a code defect). Sample seed data stays dated 2026 by design.

## Visual, colour and theme audit

**Method:** production build served locally; 15 pages captured at 1440 px and 390 px (`artifacts/visual-audit/`); browser measurements of font size, text contrast, and horizontal overflow on every visible text node. Findings V-01 to V-07 in `docs/AUDIT.md`.

**Changes, in order**
1. Font sizes: every `font-size` below 11px raised to 11px in `src/index.css` (338 declarations); `small` set to 11px (V-01).
2. Text colours: each `color:#hex` declaration darkened to at least 4.6:1 on white and the page background, then to 5.0:1 (222 declarations); `--muted` token darkened; primary button fill darkened to `#a7633a`; avatar text fitted per fill (V-02, V-06).
3. Sidebar promo illustration reduced and moved; title reserves space (V-03).
4. Analytics section-icon selector limited to `:first-child`, so the badge is no longer squeezed; header wraps safely (V-04).
5. Range inputs use the brand accent (V-05).
6. Temporary audit scripts removed after use; the method is recorded above.

**Verification**
- Contrast pass: 0 text nodes below 4.5:1 on all 15 pages (was 113).
- Horizontal overflow: 0 on all pages at 1440 px and 390 px (was 21–40 px on Analytics).
- `npm run build`, `npm run lint`: pass.
- `npm run test:unit`: 29 of 29.
- `node scripts/smoke.mjs`: 50 of 50. `node scripts/risks.mjs`: 27 of 27.

**Known, accepted:** console errors from blocked external requests (V-07).

## Theme, Saudi rules, landing page (this pass)

**Research (sources in `docs/SAUDI_RULES.md`):** probation (Art. 53–54, 180-day cap), annual leave (Art. 109–111), sick leave (Art. 117), working hours (Art. 98–104), overtime (Art. 107), WPS and Mudad, IBAN format. Conflicts recorded.

**Changes, in order**
1. Theme: hue remap of all colours (CSS, TSX, TS). First attempt made reds green; rebuilt from the pre-theme snapshot with reds kept red.
2. Contrast pass re-run (5.0:1 target for text). Primary button and accent set to `#1d7a56`. Status badges: amber `orange`, red `red` for expired.
3. `src/lib/labour.ts`: annual leave, unused-leave payout, sick leave, probation, working hours, IBAN.
4. `src/pages/LabourRules.tsx` and a new Compliance tab "Leave & hours".
5. Landing page `src/pages/Landing.tsx` at `#home`, routed by `src/Root.tsx`. Product screenshot in `public/product-dashboard.png`.
6. Lint fix: `Root.tsx` split from `main.tsx`.
7. `docs/SAUDI_RULES.md`, `docs/AUDIT.md` and this log updated.

**Verification**
- `npm run build`: passes. `npm run lint`: passes.
- `npm run test:unit`: 36 of 36 (was 29; seven new labour-rule checks).
- `node scripts/smoke.mjs`: 50 of 50. `node scripts/risks.mjs`: 27 of 27.
- Contrast and overflow pass on 16 views (15 pages + landing) at 1440 px and 390 px: 0 text issues, no horizontal overflow.
- Visual checks: dashboard and Lifecycle reviewed after the theme change; landing page reviewed (logo and button fixes applied afterwards and re-checked by the automated pass).

## Document templates: field format and direct fill

1. Placeholders now read `Label [ Label ]` in both languages (31 field definitions), for example `Date [ Date ]` and `Company Name [ Company Name ]`.
2. Removed the "English / العربية" header row from the table and from the HTML export; removed the matching search hint wording.
3. Replaced the separate "Fill in the fields" form with inline inputs inside the document. `buildSegmentRows()` and `toSegments()` in `src/lib/templates.ts` keep field keys so the table can render inputs. Shared values: one entry updates every place the field appears.
4. Unit expectations updated for the new placeholder text (36 of 36).

**Verification**
- Build and lint pass. Unit 36/36. Smoke 50/50. Risks 27/27.
- Browser check: 20 inline fields rendered; placeholders show when empty; typing in one "Date" updates the other "Date" in the same document; no form section; no table header row.
- The only page error during the check was the platform telemetry beacon ("Failed to fetch"), which the smoke suite already ignores.


## Templates layout: fill card removed

- Removed the "Fill in the document" card. Its Clear fields and Download HTML buttons, and the "N of M filled" count, now sit in the document card header.
- Removed the unused `.tpl-fields` CSS and the stray indentation in the table markup.
- Checked at 1440, 1024 and 390 px: no horizontal overflow, the header sits on one row, and the action buttons stay inside the card.
- Build OK, lint OK.

## Templates: heading alignment (proper fix)

- Cause: `.card-heading` adds 21px side padding inside `.compliance-card`, which already pads 20px. Card titles sat about 21px in from the table and the search box.
- Fix: `.compliance-card .card-heading{padding:0;margin-bottom:0}` in `src/index.css`. Titles, search, and table now share one left edge.
- Measured at 1440, 1024 and 390 px: headings and table start at the same offset, no horizontal overflow, action buttons inside the card.
- Build OK, unit 36/36.

## Visual audit: dashboard, Analytics, contrast, smoke

- Promo: body text in the sidebar promo now clears the leaf art (`.sidebar-promo p{padding-right:64px}`).
- Analytics: no horizontal overflow at any width; the earlier 21px overflow no longer reproduces.
- Contrast and font sizes: re-checked 16 pages at 1440 and 390 px (5,180 text elements). 0 below the required ratio; minimum font 11px.
- Overflow: 16 pages at 1440, 1024 and 390 px. None.
- `--muted`: one declaration (`#61656c`); the value in use is unchanged.
- Temporary check scripts removed from the repo; the check was written in /tmp and not committed.
- Verified: build OK, lint OK, unit 36/36, smoke 50/50, risks 27/27.
- Open: console errors (V-07) need a decision on the `index.html` recording and telemetry scripts.


## Labour rules tab (Compliance > Leave & hours)

- `src/pages/LabourRules.tsx` is wired into Compliance as the "Leave & hours" tab (already in `src/pages/Compliance.tsx`).
- Covers annual leave and unused-leave payout (Arts. 109, 111), sick leave (Art. 117), probation with the 180-day cap (Art. 53), working hours (Arts. 98, 101, 104, 107, including Ramadan), and the Saudi IBAN check for WPS.
- Browser check at 1440 and 390 px: tab selects, all sections render, no horizontal overflow. The only page error is the telemetry "Failed to fetch".
- Unit tests for the module: 7 checks within the 36/36 suite.

## Saudi SaaS: first build (landing page and report)

- Added `landing.html` and `src/landing/` (Landing.tsx, landing.css, main.tsx) as a second Vite entry, configured in `vite.config.ts`. The app entry is unchanged.
- Added `docs/SAUDI_SAAS_REPORT.md`: compliance coverage table, research notes with sources, known gaps and next steps.
- Checks: build OK (two entries), lint OK, unit 36/36. Landing page at 1440 and 390 px: no overflow, no text below 11px, no contrast issues, no page errors. App still loads with 16 nav links.
- Not done yet: pricing and sign-up, real contact address, the Saudi feature build beyond the existing modules, and an end-to-end report export.

## Landing page: no pricing, no contact

- Owner instruction: no pricing and no contact number.
- `src/pages/Landing.tsx` (`#home`, the SaaS landing page): removed the Pricing section, its nav link and the plans data. No demo request or contact details.
- Removed the duplicate standalone `landing.html` and `src/landing/`, and restored `vite.config.ts` to a single entry, so there is one landing page.
- `docs/SAUDI_SAAS_REPORT.md` updated to match.
- Checks: `#home` at 1440 and 390 px has no overflow, no pricing or contact text, and no errors other than the telemetry fetch. Lint OK, unit 36/36, smoke 50/50, risks 27/27.

## Phase 1: storage migration (M-01)

- Added `src/lib/migrations.ts` with `financeMigration`, `usersMigration` and the users seed. Finance and Settings now pass them to `useStoredState`.
- Finance: a section that is present keeps its rows; a section that is missing falls back to the seed rows; a non-object value is not repaired.
- Unit checks 36 to 38 (two new migration checks). Build OK, lint OK, smoke 50/50.
- Phase 1 remaining (phases 2 and later): integrations (need credentials), report exports beyond the CSV downloads, counsel review, and the owner decisions on colour and the telemetry scripts.

## Phase 2: reports, bank data, integration layer (P2-01 to P2-04)

- Compliance pack: `src/lib/compliancePack.ts` (pure builder and printable HTML). Reports button downloads it. Browser check: 8 sections, no NaN or undefined.
- Employee IBAN: optional `bankIban` on the record, validated on save. Reports WPS readiness now uses it.
- Integration layer: `src/lib/integrations.ts` (five connectors, dry-run GOSI and WPS previews, `submitted: false`). Guide in `docs/INTEGRATIONS.md`.
- Layout regression fixed: Reports header wraps on narrow screens (smoke caught it).
- Verified: lint OK, unit 41/41, smoke 50/50, risks 27/27.
- Not browser-tested: the IBAN field in the employee form (validation covered by unit checks on the same validator). Check it once in the browser.
- Not built: the server proxy and live connector calls (need your credentials and API specs).

## Phase 3a: backend and sign-in (B-01 to B-06)

- `server/index.mjs` (HTTP server, API, static files) and `server/auth.mjs` (scrypt passwords, sessions, user store, rate limit). Node built-ins only.
- Client: `src/lib/session.ts` (session check, sign-in, workspace load, queued saves), `src/pages/SignIn.tsx`, `src/Root.tsx` (sign-in gate; landing stays public). `store.ts` sends each save to the server when signed in.
- curl checks: sign-in ok and wrong password refused; form posts refused (415); state needs sign-in (401); Viewer write refused (403); non-Admin user list refused (403); duplicate user (409); rate limit after 10 attempts (429); path traversal serves the app shell, not files; no plain-text passwords in users.json.
- Browser end-to-end on the server: sign-in, wrong-password message, a Settings change saved to the server, survived reload, sign-out cleared the browser copy, landing public at #home. No page errors except the telemetry fetch.
- Regression: lint OK, build OK, unit 42/42, smoke 50/50 (static, local mode), risks 27/27.
- Added `data/` to `.gitignore`. Added `npm start`.
- Next phases (not started): payroll run with payslips and bank file (phase 3b), Arabic interface with right-to-left layout (phase 3c).

## Phase 3c: Arabic interface, first slice (A-01 to A-03)

- `src/lib/i18n.ts`: `t()` returns the Arabic entry for an English source string, or English when none exists. `applyDocumentLanguage()` sets `lang` and `dir` on the page.
- Language stored as `arcada-language-v1` through the normal store (superseded: now per user, see the latest round in AUDIT.md).
- `src/App.tsx`: navigation labels, group labels, page titles, top bar, search, drawer and help labels go through `t()`. Language switch added to the top bar.
- `src/index.css`: right-to-left rules (sidebar, page margin, promo art, sign-out button, drawer on phones, LTR inputs for email, password, IBAN and numbers).
- Checks: lint OK, unit 42/42, smoke 50/50 (English), risks 27/27. Arabic checked in the browser at 390, 767, 1024 and 1440 px: direction, navigation labels, no overflow.
- Not done: page bodies, forms, sign-in, and landing (about 800 strings). Continue page by page; each page's strings go into the dictionary.

## Phase 3c: Dashboard translation (A-02, in progress)

- Added about 80 Dashboard strings to `src/lib/i18n.ts`: titles, tab labels, card titles, department names, filter and aria labels, and the period and insight descriptions.
- `src/pages/Dashboard.tsx`: visible strings go through `tr()` (aliased, because the page already uses `t` as a loop variable). Tab names are compared in code, so they are translated only at display.
- Dashboard in Arabic: heading, tabs, card titles and department names are Arabic. 74 English text runs remain: longer descriptions, tooltip text, and sample names and dates (sample data is left as is).
- Checks: build OK, lint OK, unit 42/42, smoke 50/50 (English).
- Not started: Employees, Leave, and the remaining 12 pages, sign-in, and the landing page.

## Phase 3c: Employees, Leave, Recruitment, Performance; all-page check

- `src/pages/People.tsx`: about 80 new dictionary entries; 90 visible strings wrapped with `tr()` (labels, descriptions, tooltips, search and filter labels, buttons).
- Settings and Help in the bottom sidebar are now translated.
- Checks: build OK, lint OK, smoke 50/50, unit 42/42 (English).
- All-page check in Arabic (1440 px, latin text runs left, horizontal overflow, page errors):

| Page | Latin runs left | Overflow | Notes |
|---|---|---|---|
| Dashboard | 74 | 0 | descriptions, tooltips, sample data |
| Employees | 69 | 0 | some buttons and descriptions in App.tsx and People.tsx |
| Leave & attendance | 51 | 0 | page title and some text still English |
| Recruitment | 66 | 0 | sample data and descriptions |
| Analytics | 108 | 0 | long descriptions and chart labels |
| Performance | 15 | 0 | nearly complete |
| Lifecycle | 333 | 0 | largest page: onboarding, transfers, offboarding |
| Reports & insights | 172 | 0 | |
| Document templates | 62 | 0 | template content stays English by design (bilingual documents) |
| AI connections | 94 | 0 | |
| Compliance | 45 | 0 | calculator labels and statute text |
| Payroll | 24 | 0 | |
| Expenses | 27 | 0 | |
| Invoicing | 27 | 0 | |
| Settings | 27 | 0 | |
| Help & resources | 14 | 0 | |

- No page overflows in Arabic. No new page errors.
- Not started: sign-in and the landing page. Remaining work is the long tail on the pages above.


## Phase 3c — Arabic long tail: Lifecycle, Reports, Analytics, AI connections

- **Lifecycle** (`src/pages/Lifecycle.tsx`): tabs, document register, onboarding and offboarding checklists, transfers, EOSB card, add-document and transfer dialogs, status and toast messages translated. About 110 dictionary entries added.
- **Reports** (`src/pages/Reports.tsx`): headings, mini-stats, Nitaqat panel, document control, payroll and WPS readiness, leave liability, exits, and the two long methodology and note paragraphs. CSV headers stay English (data). About 45 entries added.
- **Analytics** (`src/components/AdvancedAnalytics.tsx`): funnel, cohort retention, and scenario planner translated; `tr` import added.
- **AI connections** (`src/pages/AI.tsx`): setup dialog, provider table, capability list, data-sharing controls, status labels and notices translated. Provider and model names stay English (identifiers). `tr` import added.
- **Phone top bar** (`src/index.css`): on widths up to 560 px the page title truncates with an ellipsis. The AI page title in Arabic had pushed the search and profile controls off screen (overflow 411 px at 390 px).
- Checks: `tsc -b` OK, `eslint src` OK, build OK, unit 42/42, smoke 50/50, risks 27/27 (run with `LD_LIBRARY_PATH=/tmp/al2023/lib`).
- Browser check (Arabic, then English) on Dashboard, Lifecycle, Reports and AI at 390, 1024 and 1440 px: no horizontal overflow, no page errors, direction correct (`rtl` / `ltr`).
- Latin text runs left after this round (mostly sample data: names, dates, department and document names, Qiwa/GOSI product names): Lifecycle 180, Reports 81, AI connections 29, Dashboard 97 (not in this round).
- Known visual issue, open: the sidebar promo card ("Good people. Great possibilities.") shows its English punctuation on the wrong side in Arabic. Fix in the next round by isolating the English promo text with `dir="ltr"` or a translated copy.
- Screenshots: `artifacts/visual-audit/arabic-lifecycle-desktop.png`, `arabic-reports-desktop.png`, `arabic-ai-desktop.png` (1440 px).

## Sidebar promo card removed

- Removed the "Good people. Great possibilities." promo card and its "Explore your workspace" button from the sidebar (`src/App.tsx`). The Arabic punctuation issue (A-07) no longer applies.
- Checks: type check, lint, build, smoke 50/50, risks 27/27, unit 42/42.

## Audit and fixes (sync, sign-in, dead CSS)

Scope: repository audit. Checks run: lint (whole repo), type check, dependency audit (0 vulnerabilities, production), unit 42/42, smoke 50/50, risks 27/27, browser test of save recovery and session expiry.

Findings and fixes:
- **B-07 Saves lost silently.** A failed save (network error, or the 8-hour session ended) was only logged to the console, so changes could disappear without warning. Fixed in `src/lib/session.ts`: failed saves stay queued and retry every 3 s; on an expired session the app returns to sign-in, and changes still queued are sent after the next sign-in, before the server copy is reloaded. Sign-out discards the queue. Verified in a browser: a blocked save reached the server once the block lifted; an expired session showed the sign-in screen.
- **B-08 Account probing by timing.** Sign-in for an unknown email skipped the password hash, so it returned faster than for a real account. Fixed in `server/index.mjs`: an unknown email is checked against a placeholder hash, so both paths do the same work (about 45–60 ms each on the test server).
- **P-01 Dead CSS.** Styles for the removed sidebar promo card were removed from `src/index.css`; only comments changed otherwise.

Still open (unchanged): B-06 (no password reset or two-factor; one workspace per server; last write wins), A-03 (server error messages are English), V-07 (console errors from blocked external requests).

## Open items closed: 2-step sign-in, password management, save conflicts, Arabic server messages, privacy cleanup

Scope: the three items left open in the register (B-06, A-03, V-07), plus the findings from reviewing them.

**Server (`server/auth.mjs`, `server/index.mjs`)**
- Two-step sign-in with an authenticator app (RFC 6238, 6 digits, 30 s). Verified against the RFC test vectors (287082 and 081804). A code is accepted once, with one step of clock drift either side.
- Users change their own password (all their sessions end). Admins set a new password for an account (no email is available, so there is no emailed reset link) and can turn off two-step sign-in for an account.
- Save conflicts: each key has a revision. A save based on an older revision returns 409 with the latest value. Forced saves are allowed after the user chooses.
- The unknown-email path now runs the same hash check as the known one (B-08 follow-up).

**Browser (`src/lib/session.ts`, `src/Root.tsx`, `src/pages/SignIn.tsx`, `src/components/AccountSecurity.tsx`, `src/pages/Settings.tsx`)**
- Sign-in asks for the code when the server requires it.
- A conflict shows a banner: "Keep my changes" overwrites the server copy; "Use the latest version" reloads the server copy. Nothing is overwritten until the user chooses.
- Settings "Accounts" tab (server mode): own password, two-step set-up and turn-off, and for admins the account list with reset and add.
- The sign-in screen follows the saved language. Server messages are translated (about 76 new Arabic entries).

**Privacy and performance (`index.html`, `src/index.css`, `server/index.mjs`)**
- Removed the session recorder (rrweb from a CDN, recording everything on screen) and the page-view tracker (sending to an outside service). Both came with the original upload. The element picker is kept: it is the preview's editing tool and makes no network calls.
- Fonts are self-hosted (`@fontsource-variable/inter`, `manrope`, `noto-sans-arabic`). The content security policy no longer lists Google.

**Tests**
- New `scripts/api.mjs` (`npm run test:api`): starts the real server on a temporary folder and runs 30 checks (sign-in, codes, replay refusal, password change and reset, session end, conflicts, admin actions).
- Browser check (temporary script, removed): code step on sign-in, conflict banner and "Keep my changes", Accounts tab. All passed; no page errors.
- Full set: type check, lint, build, unit 42/42, API 30/30, smoke 50/50, risks 27/27.

**Still open:** one workspace per server (B-06, architecture). Script-level inline code remains for the element picker (see BACKEND.md).

## Payroll run, Arabic pass 3b–3c, deployment notes

**Payroll (`src/lib/payroll.ts`, `src/pages/Payroll.tsx`)**
- Monthly run per pay month. Inputs per employee: weekday and rest-day overtime hours, unpaid days, bonus, loan repayment, other deductions. Ramadan mode is per run.
- Overtime uses Article 107 (`overtimePay`): rest-day 6 h at SAR 12,000 = SAR 450; Ramadan 6 h = SAR 600.
- GOSI employee share by start-date track; expat 0% employee, 2% employer.
- Unpaid days deduct one thirtieth of (basic + allowances) per day.
- Approval refuses while any line is blocking (missing IBAN, invalid Saudi IBAN, negative net). Approval freezes a snapshot; Mark as paid after the bank upload.
- Bank file: CSV, file name ends `-DRAFT.csv`. Column layout is an internal draft pending the bank's and Mudad's WPS specification.
- Payslips: one HTML page per employee, English labels with Arabic column.
- Checks: 9 new unit checks (51/51 total). Browser run (temporary script, removed): blocked before IBANs, approval refused, approved run locked, bank file and payslips download, marked paid, no page errors.
- Expenses and Invoicing moved to SAR; the old payroll rows in the finance store are no longer used.

**Arabic (A-02)**: wrapped and translated Finance (Expenses, Invoicing), Settings (including Help FAQs, which were rewritten to match the current server), Compliance, Labour rules, Landing and Templates text. Settings timezone and retention options keep their English values for storage. Arabic layout checked at 390, 1024 and 1440 px: `dir=rtl` and no horizontal overflow on all ten pages. Payroll stat values were kept on one line.

**Deployment notes**: placeholder format corrected to `Label [ Label ]` (`ID/Iqama [ ID/Iqama ]`, `Amount [ Amount ]`), pricing wording removed, backend boundary updated.

**Tests run**: tsc, eslint, build, unit 51/51, API 30/30, smoke 50/50, risks 27/27, payroll browser flow (temporary).

**Open**: bank file format (not confirmed with bank/Mudad). GOSI contributory wage is basic + allowances in this build; confirm against the contract definition. Sidebar workspace labels still English.


## Self-service and payroll access (priority 4)

**Employee self-service**: new `Employee` role tied to one people record (`employeeId` on the account). Employees sign in to *My space* (`src/pages/MySpace.tsx`) and see only their own profile (bank account masked to the last 4 digits, no salary fields), leave balance, leave requests, and payslips from approved or paid runs (HTML download). They cannot read or write the shared workspace (`GET /api/state` returns 403). Rules are in `server/access.mjs`: Friday and Saturday are the weekend; overlapping non-declined leave is refused; annual leave is capped at balance minus pending annual requests.

**Server access fixes found during testing**: payroll keys can now only be written by Admin and Finance (a Manager could previously overwrite them). `GET /api/state` redacts per role.

**UI fixes**: the role preview picker is hidden in server mode and the profile shows the signed-in name. The leave form no longer loses its success message (the form was read after `await`). The employee language switch now re-renders the screen. The leave form stacks on phones and the fixed Sign out button no longer covers the last rows.

**Visual check (390 and 1440 px, EN and AR)**: Payroll (EN 1440, AR 1440, AR 390) and My space (EN and AR 390) captured in `artifacts/visual-audit/`. Payroll and My space AR pages are right-to-left with no page errors.

**Tests run**: tsc, eslint, build, unit 51/51, API 58/58 (self-service and payroll write checks included), smoke 50/50, risks 27/27, employee browser flow 14/14 (new, `scripts/employee.mjs`). The payroll browser run from the earlier session was not re-run; its script had been removed and was not rebuilt.

**Open**: the GOSI contributory wage still excludes overtime; this is a pre-go-live decision. Bank file layout is still a draft pending the user's WPS specification. Sign-in and Help copy are not yet translated to Arabic. Lint and tests were re-run after the final edits.

## Reports polish and theme layer

**Reports & insights**: removed the SAR code from on-screen figures (plain amounts), tiles lay out three per row on desktop, no clipped values at 1440 or 390 px. Document control now spans the full width, so status badges are no longer cut off. Exit reasons are translated to Arabic. Arabic and English pages checked for overflow and clipping.

**Theme (`src/theme.css`, loaded after `index.css`, scoped to `.workspace-main`)**: one set of tokens; layered shadows and borders on cards, stat tiles and KPIs; divider under each card heading; tinted table headers, row rhythm and hover; pill badges with amber for pending; lit primary button and raised secondary; focus rings; deeper shadows on modals and popovers.

**Audit**: 15 pages at 1440 and 390 px, in English and Arabic (temporary script, removed). No page-level overflow and no clipped text. Remaining horizontal scrolling is on wide tables on phones, by design.

**Tests**: lint, typecheck, build, unit 51/51, smoke 50/50, risks 27/27, API 58/58, employee flow 14/14.

**Open**: seed data (names, reasons, document types) is still English in Arabic mode. Visual review was done on Dashboard, Reports (both languages) and Employees; other pages were checked by the automated overflow and clipping audit only.


## Audit and verification pass (2026-12-24)

Full report: `docs/AUDIT_REPORT.md`.

- Ran every suite on the current tree: lint 0 warnings, tsc, build, npm audit 0 (prod and dev), unit 51/51, API 59/59 (one new check), smoke 50/50, risks 27/27, employee browser 14/14, payroll browser 8/8 (rebuilt as `scripts/payroll.mjs`).
- Visual audit of 16 pages at 1440 and 390 px in English and Arabic (`scripts/visual-audit.mjs`): no page overflow, no clipped text, no page errors.
- Security probes against a live server: traversal is safe; unauthenticated requests get 401; malformed path now returns 400 instead of 500 (fixed); oversized and invalid bodies refused.
- Open findings are listed in `docs/AUDIT_REPORT.md` section 3 (SAR on four pages, CSP `unsafe-inline`, Secure cookie default, proxy-aware rate limiting, GOSI overtime, WPS draft, legal review, Arabic copy).


## SAR removal, element picker, CSP, GOSI overtime setting (2026-12-24)

**Currency code removed everywhere**: money is shown as plain amounts (`sar()` in `src/lib/ksa.ts`), unit labels say "riyals", and Arabic keys and values follow. CSV export headers keep "(SAR)" by design. Only `BANK_FILE_HEADER` in `src/lib/payroll.ts` still says SAR, pending the WPS layout.

**Element picker removed**: the inline `data-element-picker` script was deleted from `index.html`. The built page has one module script.

**CSP tightened** (`server/index.mjs`): `script-src 'self'`; `font-src 'self' data:` added so the embedded fonts still load. `style-src` keeps `'unsafe-inline'` (still open). Checked on the live server: 0 CSP violations and 0 page errors on dashboard, compliance, payroll and reports.

**GOSI overtime setting**: `computePayslip` and `buildRun` take `PayrollOptions { gosiIncludesOvertime }`, default false (unchanged until chosen). Stored in `arcada-payroll-settings-v1`, shown as a toggle on Payroll. Only Admin and Finance can change it (`PAYROLL_KEYS` in `server/access.mjs`). Two Arabic keys added. The user decides the value.

**Tests added**: three GOSI-wage checks in `scripts/unit.mjs` (54 total); manager-denied PUT check in `scripts/api.mjs` (60 total).

**Smoke fix**: browser expectations were `'SAR 50.00'` style; now they match the bare amount exactly (6 checks in `scripts/smoke.mjs`).

**Tests run**: lint 0; tsc OK; build OK; unit 54/54; API 60/60; smoke 50/50; risks 27/27; employee 14/14; payroll 16/16; visual audit 32 page-viewport checks in both directions with no overflow, clipping, SAR text or page errors.

**Open**: CSP `'unsafe-inline'` for styles; AI page desktop table scroller; sign-out button covering rows on phones; bank file (WPS) layout awaiting the user's letter; GOSI overtime value awaiting the user's choice; the user has not yet confirmed the colour theme.


## One brand, open items closed (2026-12-24)

**Brand**: one source for colour in `src/brand.css`. The favicon, `theme-color`, sidebar mark, landing mark and sign-in mark now share one logo and one green. The workspace tile shows the workspace's initial instead of a hard-coded "Q". Integration tiles use one brand colour with no vendor colours. Rules and sources in `docs/BRAND.md`.

**CSP**: `style-src 'self'` (the `'unsafe-inline'` for styles is removed). Checked on the live server: no violations on eight pages. React applies inline styles through the CSSOM, which the policy does not block.

**AI page**: the provider table wraps its descriptions. At 1440 px it fits in both directions (it scrolled sideways before). At 1024 px it still scrolls by about 70 px inside its card.

**Phone sign-out**: the floating Sign out button no longer covers the last table rows. On phones the page has bottom padding while the button is present. Reports (49 rows) now covers 0 elements at the end of the scroll, down from 1.

**Help and sign-in copy**: already in the Arabic dictionary; the earlier note saying they were untranslated was stale.

**Tests**: lint 0; tsc OK; build OK; unit 54/54; API 60/60; smoke 50/50; risks 27/27; employee 14/14; payroll 16/16; visual audit 32/32 with no overflow, clipping or page errors (only phone tables scroll sideways, by design).

**Environment**: the sandbox was re-provisioned. Local HEAD was reset to origin (`f7f939b`), and the browser was rebuilt under `/tmp` (not part of the repository).

**Open**: sample seed data (names, reasons) is still English in Arabic mode; this is a product decision about sample data. The 1024 px AI table scroll. Bank file (WPS) layout awaits the user's letter. GOSI overtime value awaits the user's choice. The colour theme awaits the user's confirmation.


## Open items built (2026-12-24)

**AI page**: the provider table fits at 1024 and 1440 px in both directions (scroll width equals client width). At 1024 px the transport detail moves under the model name and its own column is hidden. The 1024 px scroll left from the previous round is closed.

**Sample labels in Arabic**: 55 labels added (job titles, departments, locations, statuses, transfer reasons, onboarding and offboarding task names). Directory rows, the profile dialog and transfer rows now pass these labels through `tr()`. Verified in Arabic: department, title, location and status show in Arabic; Lifecycle shows no leftover English from the list.

**Left as data**: person names in the sample directory stay English. They are sample records, not interface text.

**Not built, waiting on the user**: the bank file (WPS) layout (needs the letter); the GOSI overtime value (needs the user's choice); colour theme confirmation.

**Tests**: lint 0; tsc OK; build OK; unit 54/54; API 60/60; smoke 50/50; risks 27/27; employee 14/14; payroll 16/16; visual audit 32/32 (no overflow, clipping, SAR text or page errors; only phone tables scroll sideways).

## Round: WPS bank file, GOSI default, brand colours

- Bank file: `src/lib/wpsFile.ts` builds a `.sif` (EDR per payable employee, SCR last, CRLF, two-decimal amounts). Name `<establishmentId><YYMMDDHHMMSS>.sif`. Not yet validated against Mudad or bank specifications.
- GOSI: overtime excluded from the contributory wage by default (no toggle). Payslips carry personal ID, fixed and variable pay. Blocking line added for a missing or invalid Iqama or national ID.
- Brand: blue primary and orange accent (`src/brand.css`). Teal-grey neutrals remapped to slate blue (244 replacements, 126 colours). No green-dominant colours remain in `src/`, `public/` or `index.html`. Theme colour `#1f5fa8`.
- Gates: eslint 0; tsc OK; build OK; unit 56/56; API 60/60; smoke 50/50; risks 27/27; employee 14/14; payroll 16/16 (after clearing a stale server on port 3361); visual audit exit 0, zero overflow, clipping, SAR text or page errors.
- Open: seed-data `tr()` wrapping, sign-in keys `code`, `email`, `password`, AI table 1024 px overflow (about 70 px), `docs/BRAND.md`, Help translations. Authenticated dashboard colours not yet confirmed visually.

## Round: demo data on the server

- `scripts/build-demo-data.mjs` writes `server/demo-data.json` from the client seed data (261 employees, 9 leave requests, 12 candidates, 496 documents, 3 transfers).
- `server/index.mjs` loads that demo workspace once, on the first start with no saved state. It never overwrites saved data. `ARCADA_DEMO_DATA=0` starts empty.
- Checks: `scripts/api.mjs` 61/61 (new check: a fresh workspace loads the demo employees). Smoke 50/50, payroll 16/16, employee 14/14, risks 27/27. Browser check: dashboard shows 248 active people.

## Round: audit and fixes before PR

- Fixed BUG-01: batch approval of annual leave now checks the total per employee.
- Fixed BUG-02 by ordering: leave POST reads state after the body. Added a parallel-request test in `scripts/api.mjs` (guards against lost updates; it does not reproduce the race on the old code).
- Updated `docs/AUDIT.md`: G-01 fixed per instruction, W-01 built but not validated, T-01 applied.
- Gates: eslint 0; tsc OK; build OK; unit 56/56; API 62/62; smoke 50/50; risks 27/27; employee 14/14; payroll 16/16.

## Round: WPS bank file on the Saudi (HRSD) layout

- Research: the earlier WPS build used the UAE SIF layout. The HRSD *WPS Wages File Technical Specification* describes a tab-separated text file with a header and one row per employee. Rebuilt `src/lib/wpsFile.ts` to that layout. Notes in `docs/WPS.md`.
- Settings: replaced the 2-digit bank code with SARIE ID (4 letters), establishment ID at the bank (10 digits) and company IBAN (24). Arabic labels added.
- Audit message no longer shows the SAR currency code.
- Gates: eslint 0; tsc OK; build OK; unit 57/57; API 62/62; payroll 16/16; smoke 50/50; employee 14/14; risks 27/27.
- Open: decimal mark, value-date format, 57-BANK code and file name need bank or Mudad confirmation.

## Round: company address Riyadh, Saudi Arabia

- New saved setting `arcada-company-address-v1` (default "Riyadh, Saudi Arabia"), editable in Settings > General under "Company address" (`src/lib/company.ts`).
- Used in: template address field (starts with the company address), payslip header (Payroll and My space), compliance pack header (Reports).
- Not changed: employee work locations (seed records keep their city values), and the ZATCA seller name on Compliance (a legal field; its QR code carries no address).
- Gates: eslint 0; tsc OK; build OK; unit 57/57; API 62/62; smoke 50/50; payroll 16/16; employee 14/14; risks 27/27. Browser check: Settings shows "Riyadh, Saudi Arabia".

## Round: attendance with geofence and settings

- Server (`server/attendance.mjs`): haversine distance; nearest site decides "inside"; device accuracy limit (default 50 m); one open session per employee per Riyadh day; outside the radius needs a reason of 5+ characters, saved and flagged; Late after work start + grace (default 08:00, 10 min); Riyadh clock (UTC+3).
- Routes: `POST` and `GET /api/me/attendance` (Employee role only; body read before state).
- Write rules: nobody can PUT `arcada-attendance-v1` directly (records are server-only); only Admin can PUT `arcada-attendance-settings-v1` (sites and rules).
- Employee UI: "Check in and out" card in My space (`src/components/CheckInCard.tsx`); reads device position with high accuracy and shows the server's decision; asks for a reason when needed.
- Admin UI: Attendance page (`src/pages/Attendance.tsx`) with sites, radius, rules and today's log. Managers and others see it read-only. Stored under `arcada-attendance-settings-v1`.
- Also: `scripts/payroll.mjs` WPS filename regex had doubled backslashes and never matched; fixed, so the payroll bank-file check now runs for real (16/16).
- Visual: checkbox row aligned; buttons spaced from card edge; floating Sign out button now reserves bottom space on desktop, not only phones.
- Arabic strings for all new attendance text added to `src/lib/i18n.ts`.
- Gates: eslint 0; tsc OK; build OK; unit 73/73; API 75/75; smoke 50/50; risks 27/27; employee 14/14; payroll 16/16; visual audit (EN and AR, 1440 and 390 px) no overflow, clipping or console errors.
- Open: attendance uses device-reported location (a control, not proof); not tested on real phones or GPS; site coordinates and work hours need the user's values.

## Round: check-in sites anywhere in Saudi Arabia

- Each check-in site now needs a name, an address and a city. Coordinates must be inside Saudi Arabia (`server/attendance.mjs` `cleanSites` and `inSaudiArabia`; the client copy is `src/lib/saudiPlaces.ts`). Sites outside are dropped when used.
- Boundary: a rough national box plus an approximate eastern limit (blocks the UAE, Qatar and Bahrain coasts and most of Kuwait). Not a legal border check; a unit test compares client and server on a grid.
- Admin form: City picker (20 cities with approximate centres, editable), address field, coordinates, radius. Table shows address and city.
- Address search is not connected: it needs a mapping or National Address (SPL) key, which the user has not supplied. Until then, the admin picks a city, adjusts coordinates, or uses this device's location on site.
- Fixed: attendance checkbox row alignment.
- Gates: eslint 0; tsc OK; build OK; unit 78/78; API 78/78; smoke 50/50; risks 27/27; employee 14/14; payroll 16/16; visual audit EN and AR (1440 and 390 px) no overflow, clipping or errors.

## Round: set check-in sites on a map

- New map of Saudi Arabia drawn in the page (`src/components/SaudiMap.tsx`, projection and outline in `src/lib/saudiMap.ts`). No tiles and no outside requests, so the content policy is unchanged.
- Admin clicks the map to set latitude and longitude; saved sites show as blue dots, the new site as orange; city centres as grey dots.
- Browser check: clicking Tabuk set 28.4147, 36.5536 (about 3 km from the city centre at this country-wide scale).
- The outline is hand-drawn and approximate. Street-level placement needs a street map, which means allowing a map tile host in the content policy. Not done; waiting for the user's decision.
- Tests: unit 81/81 (projection round-trip, outline and cities inside the map area, points outside rejected).
- Gates: eslint 0; tsc OK; build OK; visual audit EN no overflow, clipping or errors.

## Round: audit and bug fixes (attendance)

Audit of the attendance work, then fixes. Each bug has a test that failed before the fix.

- BUG: admin "Today's check-ins" only refreshed at sign-in, so new check-ins did not appear. Fixed: the page reads records from the server on open and every 15 s. Verified in a browser: the check-in appeared on the open admin page within 16 s, no reload.
- BUG: once every site was removed, an employee who was checked in could not check out. Fixed: check-out is allowed with no sites and is flagged "no site set"; check-in is still refused. Unit and API tests added.
- UX: the employee check-in message read "Checked out: Checked out · 21:00". Fixed: shows the action and time, and the status only when it adds something (late, flagged).
- Verified in a browser: employee check-out with a simulated device location, no page errors.
- Checked and found correct: client sync keys match the server pattern; the server refuses direct writes to the records key; cleanRules handles bad input; the record and session logic runs read-check-write without awaits in between, so two requests cannot both open a session.
- Known and left open: check-in records grow without limit in the workspace file; the admin page refreshes the whole workspace every 15 s (should be a records-only endpoint); location comes from the device and can be spoofed (a control, not proof); the country map outline is approximate.
- Gates: eslint 0; tsc OK; build OK; unit 83/83; API 81/81; smoke 50/50; risks 27/27; employee 14/14; payroll 16/16; visual audit EN and AR (1440 and 390 px) clean.

## 2026-12-24: attendance log, location trust, configuration hooks

- Attendance log: `server/attendance-log.mjs` (server-only punch log, summaries, monthly archive). Paged records endpoint, incremental 15 s polling, retention at startup and every 24 h. One-time move of old punches from workspace state.
- Location trust: `evaluateCheck` flags weak GPS, impossible travel, IP change and new device. Flagged punches need Admin or Manager review (Approve or Reject, once).
- Config: `server/config.mjs` builds the CSP from the environment (`style-src 'self'`, no inline). `GET /api/config` returns public flags only. `/api/zatca/*` is admin-only and returns 503 when off, 501 until live steps are built. `.env.example` documents every variable. `.env` is git-ignored. `npm start` loads `.env` if present.
- Brand: map colours use `--map-*` tokens in `src/brand.css`.
- WPS: `src/lib/wpsConfig.ts` holds the column order, decimal mark, date format and file settings. The defaults are unchanged from the HRSD spec and still unconfirmed with a bank.
- Tests: unit 97/97 (config tests added), API 93/93, smoke 50, risks 27, employee 14, payroll 16. Visual audit: 34 pages in EN and 34 in AR, zero overflow, clipped cells, console errors or SAR text. ESLint over the whole project: 0. Build OK; tsc OK.
- Live CSP header on `server/index.mjs` confirmed: `style-src 'self'`, `img-src 'self' data:`.
- Next: visual check of the Attendance review UI and Saudi map at 390, 1024 and 1440 px in both languages; then commit and push.

## 2026-12-24: site defaults, address lookup, map config, Arabic verification

- Sites: address and city optional. Each site has its own shift (08:00–17:00 default) and radius (150 m default), both editable via an Edit button. Late is judged against the nearest site's shift. Unit tests updated and extended.
- Address lookup: `server/addressLookup.mjs` behind `NATIONAL_ADDRESS_API_KEY` (unset = manual, `mock` = sample results, other = manual with notice). `GET /api/address/search` for Admin and Manager. The site form has a search row that fills address, city and coordinates.
- Map: `MAP_TILE_URL` (renamed from `ARCADA_MAP_TILE_URL`), off by default, with attribution config. `.env.example` documents the OpenStreetMap value. Tile renderer not built.
- Brand: `docs/BRAND.md` rewritten; favicon orange accent; `theme-color` `#1f5fa8`.
- Fixed: saves are flushed when the page is hidden or closing (`src/lib/session.ts`). Attendance tables use `table-scroll` (`table-wrap` had no CSS).
- Fixed: visual audit now saves the language on the server, so the Arabic runs test Arabic.
- Verified: attendance at 390, 1024 and 1440 px in EN and AR, zero overflow, clipping or console errors. Flagged check-in shows `Late (needs review)` with the Weak GPS flag and Approve and Reject buttons.
- Gates: eslint 0; tsc OK; build OK; unit 102/102; API 93/93; smoke 50/50; risks 27/27; employee 14/14; payroll 16/16; visual audit EN 34/34 and AR 34/34 clean.
- Not changed, awaiting decision: WPS format (TAB kept; see AUDIT WPS-01).

## 2026-12-24: per-user language and final decisions

- Language is saved per user: `PUT /api/me/language` (any signed-in role); `publicUser` and sessions carry `language`; the client applies it on sign-in (`src/Root.tsx`). Device default for the sign-in screen: `src/lib/language.ts` (`arcada.language`). Topbar toggle and MySpace switch both call `changeLanguage`.
- Fixed while testing: employees (MySpace) did not receive their account language (applied in App only). Now applied in Root.
- Decisions recorded: WPS stays Saudi TAB with `YYYY-MM-DD` dates in `wpsConfig.ts`; map tiles stay off (`MAP_TILE_URL` unset) and the Mercator renderer waits for an approved provider.
- Tests: `scripts/language.mjs` (`npm run test:language`) 16/16, separate server and temp data directory. Other gates as in AUDIT.md.

## 2026-12-24: permanent test accounts

- `server/test-accounts.mjs`: Admin, Manager, Finance, Viewer and Employee test accounts (`test.*@arcada.example`). Created or repaired on every start when `ARCADA_TEST_ACCOUNTS=1`. Refused when `ARCADA_DEMO_DATA=0`. Password from `ARCADA_TEST_PASSWORD` only; no password in code or docs.
- Accounts live in `users.json`, so a workspace reset (`state.json`) keeps them.
- `docs/TEST_ACCOUNTS.md` lists the accounts. `.env.example`: `ARCADA_DEMO_DATA=1` for development and staging; test flag and password variables.
- Tests: unit 107/107; `scripts/accounts.mjs` 13/13 (sign-in per role, reset survival, users-file loss, production refusal, flag off). Other gates as before.
- Open: no Vendor role exists. Needs a role definition before a Vendor test account can be added.

## 2026-12-24: Vendor role (client companies)

- New role `Vendor`, linked to one client company (`clientId`), like Employee is linked to a person record. Admins create it in Settings and must choose the company.
- Server: `server/vendor.mjs` (scoped views, decision and request checks, `client-portal.json` store). Routes `/api/vendor/portal`, `/api/vendor/decisions`, `/api/vendor/requests` (Vendor only). Staff inbox `/api/client-portal/inbox` and `PATCH /api/client-portal/requests/:id` (Admin and Manager). `/api/state` refuses Vendor.
- Client view: own workers and sites; timesheet totals per day with approve or dispute (dispute needs a reason); contracts and quotations; invoices and statements; incident and replacement requests. No payroll cost, bank or IBAN, GPS, IP, device, review notes, other clients, or settings.
- Demo data: `arcada-clients-v1` (2 companies), `arcada-client-contracts-v1`, `arcada-client-billing-v1`, and `clientId`/`siteId` on five workers. Generated by `scripts/build-demo-data.mjs` (not hand-edited).
- UI: `src/pages/VendorPortal.tsx`, styles in `src/brand.css`, translations (AR) added. `Root.tsx`: Vendor and Employee skip the full workspace load on session check and sign-in (`WORKSPACE_FREE_ROLES`). Vendor is excluded from the preview role switcher.
- Test account `test.vendor@arcada.example` (linked to CLI-1001) under `ARCADA_TEST_ACCOUNTS=1`. `docs/TEST_ACCOUNTS.md` updated.
- Tests: `scripts/rbac.mjs` (`node scripts/rbac.mjs`) 50/50: role boundaries, forbidden fields, decisions, requests, staff inbox, account creation. Unit 107/107. Accounts 13/13.
- Visual audit now covers 390, 1024 and 1440 px (previously 390 and 1440 only), plus the Vendor portal. 54 of 54 clean in EN and AR.
- Fixed while testing: Arabic labels on the Vendor portal were partly English; now translated. `scripts/language.mjs` now waits for the server to answer rather than sleeping, and a leftover server on its port made it test the wrong process.
- Known: on phones, wide tables in the Vendor portal scroll sideways inside their card (same pattern as the staff tables).

## 2026-12-24: client assignment history

- Problem found: a worker's client was a single current field, so reassigning a worker would have moved all past days to the new client.
- `arcada-client-assignments-v1` (server-owned, refused for direct writes) keeps each period as `{employeeId, clientId, siteId, from, to}`. `from` inclusive, `to` exclusive.
- A people save (`PUT /api/state/arcada-people-v1`) closes the previous period at the change date (Riyadh) and opens the new one. Workers that already had a client are treated as assigned from 1970-01-01, so no migration is needed.
- Vendor timesheets, decisions, and totals include a day only if the worker was assigned to that client on that day. Old clients keep their historical days and can still decide on them. The new client sees days from the change date.
- Tests: `scripts/rbac.mjs` 60/60 (reassignment checks added). Unit 107/107, API 93/93, accounts 13/13, language 16/16, smoke 50/50, risks 27/27, employee, payroll, lint, and tsc pass.
- Confirmed by the user: client, contract, and billing shapes for v1; `clientId` as the current assignment with history kept by period; horizontal scroll for mobile vendor tables.

## 2026-12-24: WPS date format and account file atomic writes

- `src/lib/wpsConfig.ts`: default value-date format is `YYYY-MM-DD` (the confirmed decision). `YYYYMMDD` stays as a one-line option.
- `server/auth.mjs`: `users.json` is saved through a temporary file and renamed into place, like the state, attendance and client files.
- Tests: unit 109/109 (WPS default and value date check; atomic account save check); API 93/93; accounts 13/13; RBAC 60/60; language 16/16; employee and payroll pass; smoke 50/50; risks 27/27; lint and build pass; typecheck passes.
- Open: the bank has not confirmed the column layout; the UI keeps the draft label.

## 2026-12-24: worker reassignment and transfer UI

- `server/assignments.mjs`: pure rules for the transfer. Validation (Riyadh dates, backdate 31 days, schedule 365 days), plan (old period closes the day before the effective date, new period starts on it), apply, sync of `people.clientId` and `siteId` to today, and the timeline.
- `server/index.mjs`: `/api/client-assignments` (directory, timeline, preview, transfer). Admin and Manager only. The state response omits the assignment history for other roles. Transfer requests from Vendor take a `siteId` that must belong to the company.
- `src/components/TransferWorker.tsx`: single and batch transfer form, preview, 409 handling, and the apply step. After a save the page reloads so this browser reads the server copy.
- `src/components/WorkerTimeline.tsx`: chronological history on the profile (past, current, upcoming).
- `src/components/ClientRequests.tsx`: staff inbox for client requests and disputed timesheets. A transfer request opens the form pre-filled and resolves the request when applied.
- `src/pages/People.tsx`: batch selection, reassign action per row, profile timeline. `src/pages/VendorPortal.tsx`: transfer request type with a site selector.
- Tests: unit 118/118 (split at the effective date, Riyadh dates, batch, scheduled and backdated transfers, decision conflicts, validation, timeline, historical timesheet isolation); RBAC 80/80 (403 for Employee, Viewer, Finance and Vendor; Vendor site rules; state redaction).
- Found while testing: `Date.parse` accepted impossible dates. Fixed with a round-trip check.
- Visual audit: new states added to `scripts/visual-audit.mjs`; EN and AR clean at 390, 1024 and 1440 px.
- Open: none for this feature. Live ZATCA and National Address remain gated on credentials.


## 2026-12-24: operations modules, owner confirmations for PR #7

**Owner confirmations for PR #7 (recorded here; they were confirmed in conversation and not yet in the docs).**
- A batch with any 409 blocks the whole batch. Nothing is saved.
- Transfer dates: 31 days back, 365 days ahead.
- The workspace reloads after a transfer is saved.
- Brand palette: blue and orange.
- Dev and staging test accounts take their password only from `ARCADA_TEST_PASSWORD`.
- ZATCA, National Address, and bank WPS column changes stay parked until credentials or templates are supplied.

**Operations modules (see `docs/OPERATIONS.md`)**
1. Client rate cards and draft invoices: daily or monthly rates, overtime multiplier, title tiers, and assignment-level rates. Drafts from approved timesheet days, with 15% VAT. Draft, issued and paid lifecycle. Vendors see only their own company's issued and paid invoices.
2. Compliance expiries (Iqama, passport, work permit, active contracts; 30, 60, 90-day badges) for Admin and Manager. Mark as Runaway / Absconded closes the placement, blocks punches and payroll runs, sets status `Runaway`, and archives the profile.
3. Sessions persisted atomically under `ARCADA_DATA_DIR` with hashed tokens and expiry. Append-only audit log, Admin only, filterable by actor, action, target and date.

**Verification.** See `docs/AUDIT.md`, round "operations modules". New suite: `npm run test:operations` (121 checks). Visual audit extended to the expiry dashboard, billing module, and audit log.

**Not done.** Live ZATCA clearance and National Address adapters wait for credentials. Overtime is still entered by hand. The 30-day due date and 744-hour overtime cap need Finance to confirm.

## 2026-12-24: operations owner confirmations and merge

Owner confirmations recorded in `docs/OPERATIONS.md` (section "Owner confirmations"):
- Net-30 payment terms are the default billing term.
- The 744-hour overtime cap is a safe monthly sanity cap.
- Runaway filings are not reversible from the UI, to protect compliance and audit integrity. The server enforces this: a people save cannot change a `Runaway` status (`409`).
- Manager RBAC in `scripts/risks.mjs` is confirmed: read-only access to invoicing and compliance, with write access for Finance and Admin only.

Correction to the earlier draft: the runaway section said Admin could correct a filing manually. No such path exists, so that sentence was removed.

Shipped in PR #8 (operations modules).

---

## Roadmap and open items

These are known gaps, grouped by what blocks them.

**Waiting for a decision or information from you**

- **WPS bank file: column layout.** The value date uses `YYYY-MM-DD`, the confirmed format (`valueDateFormat` in `src/lib/wpsConfig.ts`). The column order still needs your bank's confirmation, and the UI labels the file as a draft until then. If the bank requires `YYYYMMDD`, it is a one-line change.
- **Working-hour rules (Articles 99 and 100).** Recorded in `docs/SAUDI_RULES.md` as needing Ministry decisions. Not implemented.

**Waiting for credentials or approval**

- **ZATCA e-invoicing.** The mode gate and status are in place. Live steps need Fatoora credentials and the API documentation.
- **National Address lookup.** The adapter interface is in place with manual and mock modes. The live adapter needs `NATIONAL_ADDRESS_API_KEY` and its provider's documentation. No screen changes are needed.
- **Map tiles.** The tile renderer is not built. It waits for an approved tile provider. `MAP_TILE_URL` is accepted and allowed in the content policy, but nothing renders tiles yet.
- **Other integrations** (phase 2 and later) will be built once you supply their credentials.

**Accepted for now**

- On phones, wide tables in the client portal scroll sideways inside their card. This matches the staff tables.
- Existing data directories created before the client portal do not receive the demo client records automatically. Reset the workspace to load them.

## Attendance and Payroll layout pass

**Changed**

- Attendance and Payroll cards use a `form-card` body gutter, so fields no longer run into the card edge.
- Check-in sites list sits beside the map (stacked below 900 px). The map scales to its column.
- Today's check-ins merges distance and accuracy into one column. Status, reason, flags, and employee cells wrap, so the Review column is no longer hidden at 1440 px.
- The Payroll run table has visible inputs, a sticky header and Employee column, and a 640 px scroll frame. The run no longer stretches the page to about 17,000 px.
- Arabic dictionary gained the three combined outside-area statuses with "(needs review)".
- Attendance outside-area distance reads in km above 1 km.

**Checked**

- Attendance admin and employee flows in the browser: site add, edit, delete, and rules persist. Check-in and check-out update status. An outside check-in asks for a reason and is flagged. Out-of-country coordinates are refused.
- Payroll: a blocked draft refuses approval with a visible message and stays in Draft. The Manager role is correctly denied the Payroll page.
- Visual audit EN and AR at 390, 1024, and 1440 px: zero overflow and zero clipping across 78 checks per language.
- Unit, API, RBAC, payroll, operations, employee, language, and accounts suites pass. Lint and build pass.

**Accepted for now**

- On phones the nine-column check-in table scrolls sideways inside its card.
- The full payroll approve and bank-file path was not exercised end to end. The demo run is blocked by "Missing IBAN" on its employees, so approval is refused until IBANs are entered.
- Server-built check-in messages (for example the outside-area message) are English-only.

## Map, promo, and control placement pass

**Changed**

- Check-in map: real coastline data (Natural Earth 1:50m, public domain, via world-atlas 2.0.2). The data is committed as `src/lib/saudiGeoData.ts` and is not fetched at runtime. Saudi Arabia is centred in a full-width frame, with neighbouring countries drawn for context.
- Map pins: saved sites show as blue pins. The site being placed or edited shows as an orange pin with its check-in radius as a dashed circle. At country scale a 150 m radius is under a pixel, so the pin carries the marker.
- The map sits full width above the site list. Clicking still places the site, and the outside-Saudi check is unchanged.
- Dashboard: removed the "THE BIGGER PICTURE" promo card.
- Payroll: "Start or open this month" moved to its own row under the month field, instead of floating beside the label.
- Recruitment: on phones the five stage columns stack vertically instead of scrolling sideways. "Move to…" labels stay on one line with their arrow icon.

**Checked**

- A control audit on all 17 pages at 390, 1024, and 1440 px, in EN and AR: no overlapping controls, no icon/label misalignment, and no page overflow. Apart from the points listed below, every control sits inside its card.
- Visual audit EN and AR (390/1024/1440 px): zero overflow and zero clipping across 78 checks per language.
- Unit suite 118 of 118, including new checks on the coastline data and the Saudi path. Other suites, lint, and build pass.

**Accepted for now**

- Invoicing (Client billing): the "View lines" and "Mark paid" buttons sit in a table that scrolls sideways inside its frame on phones and tablets. They are reachable by scrolling, not hidden.
- Attendance table on phones: the check-in table scrolls sideways inside its frame.

## Dashboard insights and design audit

- "Room to recharge" takes the wide column (1 : 2 beside "Why employees leave"), and the row stacks below 1024 px.
- `transfer.css` brand literals now use `--brand` and `--accent-orange`. Greenish card tints are neutral.
- Full findings, including the open cascade cleanup (D-05), are in `docs/AUDIT.md` under "Design and code audit pass". The chart-palette exception is in `docs/BRAND.md`.
- Checks: tsc, lint, build, unit 118/118, the other suites, the control audit on 17 pages (no new issues), and the visual audit EN and AR (zero overflow or clipping).

## Reports as A4 pages, integration cards, neutral tints

- Reports: the four report pages are 210 mm sheets (794 px) on a grey desk, each with a page number. Print CSS sets A4 margins and one page per sheet. Phones get full-width sheets. Page 1 holds Workforce and Saudization; page 2 Document control; page 3 Payroll and Leave liability; page 4 Exits.
- Settings > Integrations: cards are compact rows (logo, name, description, status, and action). Height went from about 255 px to 98 px. Phones stack the status and action under the text.
- Neutral surfaces: 65 greenish-teal tint values across the stylesheets now use slate tints at the same lightness. A scan finds no green or teal hue in the app's styles.

**Checks:** tsc, lint, build, unit 118/118 and the other suites, the control audit, and the visual audit EN and AR (zero overflow or clipping, 78 checks each).

**Still open:** Arabic labels in server-built messages; the Invoicing buttons on phones (contained scroll); CSS override consolidation (D-05); module action tests for Compliance and Vendor portal; and the Arabic AI capability titles.

## Finish pass: invoices on phones, vendor request, server messages, module checks

**Fixed**

- Invoicing on phones: each invoice is a labelled card, and the actions stay together at the bottom. The line-items row keeps its full width. Previously the buttons sat in a table that scrolled sideways.
- Vendor portal: sending a client request threw a page error ("Cannot read properties of null (reading 'reset')") because the form was read after an await. The form is now captured first, so it clears after sending.
- Check-in messages: the server's outside-area and location-precision messages (which carry a distance or accuracy) now show in Arabic. The Arabic interface no longer shows them in English.

**Verified (no change needed)**

- Compliance tabs: all four tabs select and swap their panels, with no page errors.
- Attendance edit to coordinates outside Saudi Arabia: refused with the correct message. The row keeps its original coordinates, and the "updated" toast does not appear. The earlier toast does not reproduce.
- AI capability titles: already translated through the dictionary.
- Translation coverage: a scan of `t()` and `tr()` strings finds 4 without an Arabic entry. They are the brand name, a file path, and a deliberate bilingual label.

**Tests added:** `scripts/modules.mjs` (`npm run test:modules`): 10 of 10 checks pass, with 2 skipped in a fresh workspace (approve and dispute).

**Still open**

- CSS consolidation (D-05): many selectors are restated in later blocks in `index.css`. It works, but it needs a dedicated refactor pass.
- Literal English in attributes and placeholders is not fully audited. Only `t()`/`tr()` strings were scanned.
- Approve and dispute in the Vendor portal are not exercised in a fresh workspace. They need attendance records.
- "Mark as runaway" was not re-tested this round.

## Check in / Check out in the sidebar; geofence setup moved to Settings

**Changed**

- Sidebar: the Attendance item is now **Check in / Check out**. It shows today's punches and the review queue for staff. Employees still check in and out from My space; the server accepts punches only from Employee accounts.
- Settings → **Check-in geofence** (Admin only): check-in sites with the map, the site list, the site form (city, address, coordinates, radius, shift), and the attendance rules (work hours, grace period, location accuracy, outside-with-reason). The Check in / Check out page links to it with "Open geofence setup".
- Settings tabs now translate their labels into Arabic. Before, the tab names were shown in English in the Arabic interface.

**Verified**

- Browser: sidebar label, link opens Settings on the geofence tab, a site is added from the city list, and the site appears in the table. No page errors.
- `test:unit`, `test:api`, `test:rbac`, `test:payroll`, `test:operations`, `test:employee`, `test:language`, `test:accounts`, `test:modules`: all pass.
- Visual audit EN and AR: zero overflow and clipping.

## Reports & insights rebuilt as an app with A4 pages

**Changed**

- Layout: a report library on the left (seven reports) and one A4 page on the right. The earlier layout stacked four bordered cards inside a grey frame, which did not look like a page. The old A4 override CSS was removed.
- Each report is one page: a paper header (workspace, title, reference date, company address), the body, and a footer (confidentiality line and "Page n of 7"). The page keeps the A4 proportion (210 × 297 mm) and scales with the screen.
- Reports: Executive summary, Workforce by department, Saudization / Nitaqat, Document control, Payroll cost and WPS readiness, Leave liability, Exits and turnover reasons.
- Long lists show the first 12 rows and say so; the CSV has every row.
- Print or save as PDF prints only the open page as one A4 sheet.
- The compliance pack (HTML) button stays in the page header. Each report's CSV is exported from the toolbar.
- CSS for the old `.reports-page` and report-sheet blocks was removed. The base `.reports-grid` rules remain for the AI page.

**Verified**

- Each page measures 1.414 (A4) at 390 and 1440 px, in EN and AR, with no overflow and no content past the footer.
- Print produces one A4 page (595 × 842 pt).
- Visual audit EN and AR: exit 0, zero overflow and zero clipping.
- Lint, type-check, and build pass. The Arabic dictionary has entries for every new string.

## Reports: sign-off block and the two open checks closed

- Each A4 page ends with a sign-off block (Prepared by, Reviewed by, Approved by) with lines for name, signature, and date. It fills the lower part of the page with a working element.
- Checked at 1024 and 1440 px, EN and AR: every page keeps A4 proportion (1.414), has no body overflow, no sign-off overlap with content, the footer inside the page, and no page errors.
- Arabic print: the open page prints as one A4 sheet (595 × 842 pt), the same as English.

## Reports header redesign

- The page header is now a panel: eyebrow, title, a shorter description, four key facts (workspace, reference date, active headcount, Saudization rate), and the Compliance pack button on the right.
- Checked at 390, 1024 and 1440 px in EN and AR: no document overflow, no clipped text, no page errors.

## Architecture audit with the system-design skill

- Installed `pinchen147/system-design-skill` (`system-design`). The installer skipped it because of an unquoted YAML value in `SKILL.md`. A local copy with that one value quoted was installed. The skill text is unchanged.
- Ran the audit in repository mode. Register: `docs/design/arcada-architecture-audit/design.json` (findings, unverified checks), with `DESIGN.md` beside it. The HTML report was rendered to `/tmp` and not committed.
- Four findings, all low or medium (no blocking or high): workspace state authority is undeclared (medium); server/index.mjs routes everything in one file (medium); vercel.json does not match the disk-based data directory (low, confidence low); PROJECT_OVERVIEW contradicts the code on login and storage (low).
- Not established: categories other than coupling, data-ownership and obsolescence; dependency obsolescence (no lookup run); Vercel project settings; independent red-team checks (the lenses were run inline by the same agent).
