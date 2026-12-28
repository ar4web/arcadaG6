# Audit register

Status key: **Fixed** (changed and verified) · **Open** (known, not yet changed) · **Accepted** (deliberate, documented).

Chronological record: `docs/WORK_LOG.md`. Baseline for this pass: commit `6d3a46f`.

Verification used for every fix: `npm run build`, `npm run lint`, `npm run test:unit`, `node scripts/smoke.mjs` (50 checks), `node scripts/risks.mjs` (27 checks).

## Register

| ID | Area | Finding | Severity | Status |
|---|---|---|---|---|
| S-01 | Dependencies | `npm audit`: 3 vulnerabilities (vite critical, cross-spawn critical, react-router high) plus minimatch and semver moderate. | High | **Fixed** — `npm audit fix`; `npm audit` reports 0 vulnerabilities. |
| S-02 | Dependencies | `framer-motion` and `react-router-dom` declared but never imported. | Low | **Fixed** — uninstalled. |
| S-03 | Storage | Only the employee collection had a migration path. Leave, candidates, documents, transfers and audit fell back to seed data when the stored shape did not match, silently discarding user records if a field was added later. | Medium | **Fixed** — `recordMigration()` in `src/lib/store.ts` fills newer fields from the seed shape and keeps every object row. |
| S-04 | Repo hygiene | Unused Vite template assets (`src/App.css`, `src/assets/react.svg`, `public/vite.svg`). | Low | **Fixed** — removed. |
| C-01 | GOSI | Saudi rates modelled as 10% / 10%. Published rates: contributors before 3 July 2024 pay 9.75% employee / 11.75% employer; new entrants from 1 July 2026 pay 10.75% / 12.75%. Expat 0% / 2% is correct. | High | **Fixed** — `gosi(wage, nationality, track)` with `GosiTrack` and `gosiTrackFor(startDate)`; Compliance has a track selector; Reports uses each employee's track. |
| C-02 | GOSI | No contributory wage cap (SAR 45,000). | Medium | **Fixed** — `GOSI_MAX_CONTRIBUTORY_WAGE`; the UI shows "capped". |
| C-03 | EOSB Art. 85 | Resignation scale wrong: under 5 years gave one third; 5–10 gave two thirds. Correct: under 2 years nothing; 2–5 years inclusive one third; over 5 to under 10 two thirds; 10+ full. | High | **Fixed** — `eosb()` bands; tooltip text updated; unit tests cover the boundaries at 2 and 5 years. |
| C-04 | Overtime Art. 107 | Overtime was basic × 1.5 (weekday) or basic × 2.0 (Friday). Statute: actual hourly wage plus 50% of basic hourly wage; rest-day and public-holiday hours are overtime at the same statutory rate. The 200% holiday figure in some sources is company policy, not a statutory rate. | High | **Fixed** — `overtimePay()` takes wage-forming allowances; day types are "weekday" and "rest-day"; Compliance copy corrected; smoke expectations updated (SAR 450 rest-day, SAR 600 Ramadan 6 h). |
| C-05 | ZATCA QR | TLV was shown as hex. Phase 2 QR is Base64 of the TLV bytes. | Medium | **Fixed** — `tlvBase64()` (round-trip tested); the UI label reads "Base64 of TLV". `tlvHex` kept only as a helper. |
| C-06 | Compliance | Fixed invoice timestamp `2026-10-17T09:00:00Z` in the sample invoice. | Low | **Fixed** — timestamp is the time the calculator was opened. |
| C-07 | Reports | Employer GOSI estimate used a flat 10% for Saudis and ignored the track. | Medium | **Fixed** — per-employee track via `gosiTrackFor`; note explains the basic-only base. |
| C-08 | Overtime / EOSB base | Overtime and EOSB used basic salary only; wage-forming allowances were not stored on the employee. | Medium | **Fixed** — see D-01. |
| D-01 | Model | `salary` was basic only. GOSI contributory wage, overtime base, leave pay and EOSB wage can include housing and other contractual allowances. No allowance field existed on the employee record. | Medium | **Fixed** — `allowances` added to `Employee` (default 0 for older rows via `migrateEmployees`); employee form has an allowances input; `totalWage()` (basic + allowances) feeds Reports payroll, GOSI, leave liability, Nitaqat, WPS, and the Lifecycle EOSB estimate. Exit CSV keeps the basic-salary column. Sample employees have allowances 0 (no invented pay data). |
| D-02 | Dates | The leave calendar was a fixed October 2026 grid; the headcount chart covered 10 months of 2026 and hard-coded October and Q3 for the month and quarter views. | Low | **Fixed** — the calendar is built from today's month (correct first weekday and length), and the chart shows 12 months: year-to-date, the current quarter to date, or the current month. Future months are not plotted. Sample seed data remains dated 2026. |
| D-03 | IDs | Record IDs used `Date.now()` slices, which can collide. | Low | **Fixed** — `newId(prefix)` in `src/lib/data.ts` (8 random hex characters). |
| D-04 | Dashboard | Period windows and footer date hard-coded to 2026-10-17. | Low | **Fixed** — month, quarter and year are to-date from `workspaceToday()`; labels derived from today. |
| T-01 | Tests | No unit tests for calculation logic; templates had no automated check. | Medium | **Fixed** — `scripts/unit.mjs` (29 checks), run with `npm run test:unit`; now also covers the allowances wage, employee migration, and record migration. |
| T-03 | Build | `data.ts` imported `./ksa` without an extension, so the unit runner could not load it. | Low | **Fixed** — `./ksa.ts` (`allowImportingTsExtensions` is already enabled). |
| T-02 | Test environment | Browser suites fail to launch in this sandbox: Chromium needs `libnspr4`/`libnss3`. | Low | **Accepted** — environment issue; documented in `DEPLOYMENT_NOTES.md`. |
| X-01 | Dev server | `vite.config.ts` sets `allowedHosts: true` on the dev server. | Low | **Accepted** — needed for the preview host; dev only, not in the production build. |
| L-01 | Legal content | Document templates (24) and the statute figures are drafts. | High | **Open (by design)** — require review by Saudi legal counsel before use. Powers of attorney need notarisation. |

## Visual, colour and theme audit

Method: the production build was served and all 15 pages were captured at 1440 px and 390 px wide (`artifacts/visual-audit/`). A browser pass measured every visible text node: font size, computed text colour against the nearest opaque background, and horizontal overflow. Target: WCAG AA (4.5:1 for body text, 3:1 for text at 18.66px or larger, or 14px bold or larger).

| ID | Area | Finding | Severity | Status |
|---|---|---|---|---|
| V-01 | Typography | Text as small as 6.5–8px across the app (labels, chart axes, badges, avatars, footers). Too small to read. | High | **Fixed** — every `font-size` below 11px raised to 11px (338 declarations); `small` elements set to 11px (the browser default scaled them to 8.8px). |
| V-02 | Contrast | 113 text nodes below 4.5:1 (many at 1.5–3:1: pale greens and tan on white, white on orange primary button at 2.65:1, muted labels at 3.8:1). | High | **Fixed** — text colours darkened to at least 5.0:1 on their own background (222 declarations plus the `--muted` token); primary button fill darkened to `#a7633a` (white text at 4.6:1+). Result: 0 text nodes below 4.5:1 on any of the 15 pages. |
| V-03 | Layout | Sidebar promo title ran into the decorative leaf illustration. | Medium | **Fixed** — illustration reduced and moved; title reserves space on the right. |
| V-04 | Layout | Analytics page scrolled horizontally by 21–40 px on desktop. Cause: the section-icon rule (`.analytics-section-title>span`) also matched the "Advanced insights" badge, squeezing it to 36 px. | Medium | **Fixed** — selector limited to `:first-child`; section header wraps safely. Overflow now 0 on every page. |
| V-05 | Theme | Range sliders in "Plan your next chapter" rendered in default dark grey, outside the warm palette. | Low | **Fixed** — `accent-color` set to the brand accent. |
| V-06 | Theme | Avatar initials (`.avatar-0` to `.avatar-4`) fell below 4.5:1 on their tinted fills. | Medium | **Fixed** — each avatar text colour fitted to its own fill (5.0:1 target). |
| V-07 | Console | Four console errors on load: platform telemetry (`designarena.ai`), an rrweb CDN script, and Google Fonts. | Low | **Fixed** — the session recorder and page-view tracker were removed from `index.html`, fonts are self-hosted (`@fontsource-variable`), and the app makes no external requests. The only console message left is the sign-in check (`/api/session`) when the app runs without a server, which the app handles. |

Residual notes (not defects): large display headings (for example "Small steps.") meet the 3:1 large-text threshold at 4.4:1 or higher. The mobile Department health table scrolls horizontally inside its card by design.

## Theme, Saudi features and SaaS presentation (this pass)

| ID | Area | Finding | Severity | Status |
|---|---|---|---|---|
| TH-01 | Theme | Warm peach and sage palette. Requested a new theme. | Medium | **Fixed** — hue remap: orange family to Saudi green, olive/sage to teal, warm greys to cool slate. Brand accent `#1d7a56`; primary button `#1d7a56`; danger red kept red. |
| TH-02 | Theme regression | The first remap turned reds green, so danger and expired states showed green. | High | **Fixed** — true reds kept red; status badge `orange` is now amber and a new `red` tone marks expired documents. |
| TH-03 | Theme | Remap left some text below contrast (white on the danger button, Expired badges). | Medium | **Fixed** — contrast pass re-run; 0 text issues on all 16 views (15 app pages and the landing page, desktop and mobile). |
| LB-01 | Leave | No annual-leave entitlement logic (21 / 30 days). | High | **Fixed** — `annualLeaveEntitlement()`; Compliance tab "Leave & hours". Unit-tested. |
| LB-02 | Leave | No unused-leave settlement (Art. 111). | Medium | **Fixed** — `unusedLeavePayout()`. |
| LB-03 | Sick leave | No Art. 117 tiers. | Medium | **Fixed** — `sickLeave()` (30 full, 60 at 75%, 30 unpaid). |
| LB-04 | Probation | No probation tracking or 180-day cap check. | High | **Fixed** — `probation()`; cap and excluded days; Art. 53/54. |
| LB-05 | Working hours | No check against Art. 98, 101 and 104 limits. | High | **Fixed** — `workingHours()`: daily and weekly ceilings, Ramadan, break rule, presence limit, Friday rest, overtime above weekly limit. Variations (Art. 99/100) not modelled. |
| LB-06 | WPS | No bank-account validation before payroll. | Medium | **Fixed** — `validSaudiIban()` (24 characters, mod-97). The bank prepares the wage file; the app does not produce it. |
| LB-07 | Research | Two sources conflict on WPS deadline and fines; probation cap changed in 2025. | Medium | **Documented** — `docs/SAUDI_RULES.md`; WPS deadline not hard-coded. |
| SA-01 | Presentation | Product presented as an internal dashboard only. | Medium | **Fixed** — landing page at `#home` (features, Saudi compliance table with article references, placeholder pricing, security, disclaimers). No invented customers, testimonials or prices. |
| SA-02 | Landing | Logo letter and button text colours wrong on the landing page (inheritance). | Low | **Fixed** — specific selectors; contrast check passes. |
| T-04 | Lint | `main.tsx` exported a component, failing fast-refresh lint. | Low | **Fixed** — `Root.tsx` split out. |

**Still open**
- Browser tests do not yet cover the landing page or the Leave & hours tab (unit tests cover the rules).
- Penalties, Art. 99/100 variations, domestic-worker rules and live government integrations are not modelled.
- L-01 (legal review of templates and rules) remains open by design.

## Document templates: field format and direct fill

| ID | Area | Finding | Severity | Status |
|---|---|---|---|---|
| TP-01 | Templates | Placeholders shown as bracketed tokens ([Date]) and a separate form to fill them. Requested format: "Label [ Label ]" filled directly in the document. | Medium | **Fixed** — placeholders read `Date [ Date ]` (English) and `التاريخ [ التاريخ ]` (Arabic), derived from the existing field names. Values are entered inline in the document; the separate form is removed. |
| TP-02 | Templates | "English" and "العربية" header row above the two columns, repeated in the HTML export. Not wanted. | Low | **Fixed** — removed from the on-screen table and the HTML export. Search hint updated to "Search by document name". |
| TP-03 | Templates | Field values had to be entered in a form away from the document. | Medium | **Fixed** — each field is an inline input inside the document. The same field used in several places updates everywhere (shared values). Download HTML and Clear fields still work. |

Notes: the search list still shows each template's English and Arabic names, because they are names, not labels. The inline inputs have accessibility labels with the field name only.

## Visual and theme audit (V-series)

| ID | Area | Finding | Status |
|---|---|---|---|
| V-01 | Colour and contrast | 113 text elements below 4.5:1 at baseline. | **Fixed.** Re-checked 5,180 text elements over 16 pages at 1440 and 390 px: 0 below 4.5:1 (3:1 for large text). |
| V-02 | Typography | Text below 11px, including an 8.8px element on the AI page. | **Fixed.** Minimum rendered font size is 11px on all checked pages. |
| V-03 | Layout | Analytics had 21px horizontal overflow at 1440 px. | **Fixed.** No overflow at 1920, 1440, 1280, 1024 or 390 px on any of the 16 pages. |
| V-04 | Sidebar promo | Title and body text ran under the leaf illustration. | **Fixed.** Title and body both have right padding that clears the art; checked at 1280, 1440 and 1920 px. |
| V-05 | Theme variables | Two `--muted` declarations (#85898e and #61656c). The later one won. | **Fixed.** One declaration, `#61656c`. No visual change. |
| V-06 | Templates | Card headings sat about 21px inside the table edge (double padding). | **Fixed** (see WORK_LOG, Templates: heading alignment). |
| V-07 | Console errors | Four console errors on the dashboard. Three are blocked external requests (Google Fonts import, a session-recording script and a telemetry endpoint). | **Fixed.** Recorder and telemetry removed, fonts self-hosted (see S-01). The element picker in `index.html` is kept: it is preview tooling and makes no network calls. |

## Phase 1 (remaining items): storage migration

| ID | Area | Finding | Status |
|---|---|---|---|
| M-01 | Storage | Finance store (`arcada-finance-v1`) and the workspace users list (`arcada-users-v1`) had no migration path, so an older saved shape would reset to the seed and drop the user's records. | **Fixed.** `src/lib/migrations.ts`: `financeMigration` keeps saved rows per section and fills fields added since; `usersMigration` does the same for users. Unit checks 37 and 38. |

## Phase 2: reports, bank data and integration layer

| ID | Area | Finding | Status |
|---|---|---|---|
| P2-01 | Reports | No single compliance report for a monthly run. | **Fixed.** `src/lib/compliancePack.ts` builds an 8-section pack (summary, payroll and GOSI, EOSB, leave, Nitaqat, WPS bank readiness, document expiries, pending transfers). Reports > Compliance pack (HTML) downloads it, printable to PDF. Unit checks cover totals and HTML escaping. |
| P2-02 | WPS | WPS readiness showed "Not captured" for every employee: the employee record had no bank field. | **Fixed.** Optional `bankIban` on the employee record, entered in the employee form and checked with the Saudi IBAN check (24 characters, mod-97). Reports reads it. |
| P2-03 | Integrations | No connection layer; the Settings tab only planned connections locally. | **Built, not connected.** `src/lib/integrations.ts`: five connectors, credential names only, state from the server, and dry-run GOSI and WPS previews. `docs/INTEGRATIONS.md` explains how to connect. Live calls need credentials and API specs. |
| P2-04 | Layout | The new Reports header button pushed the page 43px wider on phones (smoke caught it). | **Fixed.** Header actions wrap. No overflow at 390, 1024 or 1440 px. |

## Phase 3a: backend and sign-in

| ID | Area | Finding | Status |
|---|---|---|---|
| B-01 | Access | No sign-in; anyone with the link could open and change the workspace. | **Fixed.** Email and password sign-in on the server; the app asks for sign-in before showing data. Local mode still works when no server is present (static preview). |
| B-02 | Storage | Data lived only in each browser. | **Fixed.** The server holds the workspace; every save goes to it; sign-out clears the browser copy. Verified in the browser: UI change saved to the server, survived reload, cleared at sign-out. |
| B-03 | Passwords | Not applicable before sign-in existed. | **Built correctly.** Salted scrypt hashes; no plain text stored (unit check). |
| B-04 | Roles | Roles were display-only. | **Partly fixed.** The server enforces: Viewer cannot write; only Admin can list or add users. Per-page server rules are not built (see docs/BACKEND.md). |
| B-05 | Abuse | No limit on sign-in attempts. | **Fixed.** 10 attempts per address per 15 minutes; JSON-only writes. |
| B-06 | Known limits | No password reset or two-factor; last write wins; one workspace per server. | **Partly fixed.** Added: users change their own password; admins reset passwords (no email, so no emailed reset); authenticator-app two-step sign-in with single-use codes; saves check the revision seen and show a keep-or-replace choice instead of overwriting. **Still open:** one workspace per server (needs a tenant model and a database; planned with the multi-company work). |
| SS-01 | Access | Viewers and Managers could read payroll and salary data; a Manager could overwrite payroll keys; no way for an employee to see only their own record. | High | **Fixed.** Per-role redaction on `GET /api/state`; payroll keys writable by Admin and Finance only; Employee role with own-record views (`server/access.mjs`); covered by `scripts/api.mjs` and `scripts/employee.mjs`. |

## Phase 3c: Arabic interface (first slice)

| ID | Area | Finding | Status |
|---|---|---|---|
| A-01 | Language | No Arabic interface and no right-to-left layout. | **Partly fixed.** Language switch in the top bar (العربية / English), stored with the other settings and synced when signed in. Right-to-left layout: sidebar on the right, page margins mirrored, drawer on phones, email and IBAN fields kept left-to-right. Verified at 390, 767, 1024 and 1440 px with no overflow. |
| A-02 | Language | Page bodies, forms, sign-in, and the landing page are still English (about 800 strings across 15 files). | **In progress.** Lifecycle, Reports, Analytics and AI connections now translated (see WORK_LOG Phase 3c long tail); Compliance, Payroll, Expenses, Invoicing, Settings, Help, Templates text and the sign-in and landing pages remain. Shell, navigation, page titles, and the top bar are translated (`src/lib/i18n.ts`). Remaining pages to follow. Mixed English text in right-to-left blocks puts punctuation at the wrong end until those pages are translated. |
| A-03 | Language | Server error messages are English. | **Fixed.** Every server message has an Arabic entry and the client translates it (`src/lib/session.ts`, `src/components/AccountSecurity.tsx`). |
| A-04 | Language | Dashboard in Arabic: heading, tabs, card titles and department names are translated. 74 English runs remain (descriptions, tooltips, sample names and dates). | **In progress.** |
| A-05 | Language | Employees, Leave, Recruitment and Performance: about 90 strings translated (People.tsx). Bottom-sidebar Settings and Help translated. All-page check: 16 pages, no overflow, no page errors; English text remains on every page (table in WORK_LOG). | **In progress.** Lifecycle (333 runs) and Reports (172) are the largest remaining. |
| A-06 | Language | Phone top bar: Arabic page titles (e.g. AI connections) pushed search and profile controls off screen at 390 px. | Medium | **Fixed** — title truncates with an ellipsis at ≤560 px (`src/index.css`). Re-checked at 390, 1024, 1440 px in both directions. |
| A-07 | Language | Sidebar promo card: English punctuation sits on the wrong side in Arabic. | Low | **Fixed (removed).** The promo card was removed from the sidebar at the user's request. |
| B-07 | Sync | Failed saves (network error or expired session) were dropped silently; changes could be lost without a warning. | High | **Fixed** — failed saves retry every 3 s and stay queued; an expired session returns to sign-in and queued changes are sent after sign-in (`src/lib/session.ts`, `src/Root.tsx`). Verified in a browser. |
| B-08 | Sign-in | Sign-in for an unknown email skipped the password hash, so it returned faster than for a real account (account probing). | Low | **Fixed** — both paths run the same hash check (`server/index.mjs`). |
| P-01 | Code hygiene | Styles for the removed sidebar promo card were still in `src/index.css`. | Low | **Fixed** — removed. |

| S-01 | Privacy | The original upload included a session recorder (rrweb, loaded from a CDN, recording the screen including employee data) and a page-view tracker sending data to an outside service. For an HR product this is a privacy risk. | High | **Fixed** — both removed from `index.html`. Nothing from the screen is recorded or sent elsewhere. |
| S-02 | Sign-in | The sign-in page did not follow the saved language, and the saved-language check ran after the page had rendered. | Low | **Fixed** — the language is applied before the app renders (`src/Root.tsx`). |
| S-03 | Settings | In server mode, Settings "User management" added local demo records that could not sign in. | Medium | **Fixed** — with the server, the tab is "Accounts" and manages real sign-in accounts (password, two-step, admin reset). The local demo list is kept only for the static preview. || F-01 | Payroll | The Payroll page was a list with fixed totals (EUR), not a calculation; no payslips and no bank file. | High | **Fixed** — monthly run in `src/pages/Payroll.tsx` with calculations in `src/lib/payroll.ts`: overtime (Article 107), unpaid days, bonus, loan and other deductions, GOSI by start-date track, approval that locks the figures, bank file (draft layout), printable payslips. Blocking lines for missing or invalid IBAN and negative net pay. Bank layout still needs confirming with the bank and Mudad. |
| F-02 | Finance | Expenses and Invoicing were in EUR. | Medium | **Fixed** — SAR throughout. |
| A-02 | Arabic | Remaining English after this pass: sidebar workspace labels ("People workspace", "Workspace admin · Demo"), data values (names, IDs, file names), the brand "arcada", and the source-file path in Compliance. | Low | **Mostly fixed** — Payroll, Expenses, Invoicing, Settings, Help, Compliance, Labour rules, Templates text, landing page and sign-in translated. Sidebar workspace labels remain. |

## Round: SAR removal, CSP, GOSI overtime (2026-12-24)

| ID | Area | Finding | Severity | Status |
|---|---|---|---|---|
| U-01 | Currency | "SAR" code shown on money values across pages, exports on screen and i18n. | Medium | **Fixed** — removed everywhere on screen; CSV headers keep "(SAR)" by design. Bank file header still says SAR until the WPS layout is supplied. |
| U-02 | Security | Inline `data-element-picker` script in `index.html`; CSP allowed inline scripts. | Medium | **Fixed** — script removed; CSP `script-src 'self'`. Verified: 0 violations on the live server. |
| U-03 | Security | CSP `style-src` still allows `'unsafe-inline'`. | Low | **Open**. |
| U-04 | Regression | Tightened CSP blocked the embedded `data:` fonts. | Medium | **Fixed** in this round — `font-src 'self' data:` added. |
| U-05 | Payroll | GOSI contributory wage excluded overtime with no choice for the user. | High (decision) | **Fixed** — user-selectable setting, default unchanged until chosen; Admin and Finance only. |
| U-06 | Tests | Smoke expected "SAR …" text, now stale. | Low | **Fixed** — expectations updated to bare amounts. |
| U-07 | UI | AI page desktop table scroller; sign-out covers last rows on phones. | Low | **Open**. |


## Round: one brand and open items (2026-12-24)

| ID | Area | Finding | Severity | Status |
|---|---|---|---|---|
| BR-01 | Brand | Favicon and theme colour were orange; the product accent was green; the logo differed between the sidebar, landing ("a" tile) and sign-in (lock icon). | Medium | **Fixed** — one brand source (`src/brand.css`, `docs/BRAND.md`), one logo component, one favicon. |
| BR-02 | Brand | Workspace tile hard-coded "Q". | Low | **Fixed** — initial of the workspace name. |
| BR-03 | Brand | Integration tiles used random letters and vendor colours. | Low | **Fixed** — letter in brand colour. |
| U-03 | Security | CSP `style-src` allowed `'unsafe-inline'`. | Low | **Fixed** — `style-src 'self'`; no violations on the live server. |
| U-07a | UI | AI page desktop table scrolled sideways at 1440 px (global `nowrap`). | Low | **Fixed** at 1440 px; still scrolls by about 70 px at 1024 px. |
| U-07b | UI | Floating Sign out button covered the last rows on phones. | Medium | **Fixed** — bottom padding on phones while the button is present. |
| A-08 | Arabic | Help and sign-in copy listed as untranslated. | Low | **Already done** — the dictionary has the entries; the note was stale. |
| A-09 | Arabic | Sample seed data (names, reasons) is English in Arabic mode. | Low | **Open** — product decision on sample data. |

## Round: open items (2026-12-24)

| ID | Area | Finding | Status |
|---|---|---|---|
| U-07c | UI | AI page table scrolled sideways at 1024 px. | **Fixed** — transport moves under the model name at ≤1200 px; no sideways scroll at 1024 or 1440 px. |
| A-09 | Arabic | Sample labels (job titles, departments, locations, statuses, reasons, task names) showed in English in Arabic mode. | **Fixed** for the directory, profile, Lifecycle and task lists — 55 labels added. Person names remain English by design (sample records). |
| W-01 | Payroll | Bank file (WPS) layout. | **Waiting on user** — needs the WPS specification letter. |
| G-01 | Payroll | GOSI overtime inclusion default. | **Waiting on user** — user chooses in Payroll settings; not decided by the team. |
| T-01 | Brand | Colour theme. | **Waiting on user** — confirmation. |

## Round: audit and fixes before PR (2026-12-27)

| ID | Area | Finding | Severity | Status |
|---|---|---|---|---|
| BUG-01 | Leave | Approving several pending annual-leave requests for one employee in one action checked each request against the full balance, not the total. Two 10-day requests against 12 days both passed; the balance clamped to zero. | High | **Fixed** — check the total per employee (`src/App.tsx`, `handleLeaveUpdate`). Not covered by an automated test (UI-only logic). |
| BUG-02 | Leave | Self-service leave POST read the workspace state before awaiting the request body, so a request saved in between could be overwritten. | Medium | **Fixed by ordering** — state is read after the body (`server/index.mjs`). The new parallel test passes on the old code too, so it does not reproduce the race; it guards against lost updates only. |
| G-01 | Payroll | GOSI overtime inclusion default. | — | **Fixed (per user instruction)** — overtime is excluded from the contributory wage by default; there is no toggle. |
| W-01 | Payroll | Bank file built for the UAE SIF layout, which is not the Saudi format. | High | **Fixed** — rebuilt to the HRSD WPS wages file (tab-separated text, header and one row per employee, end line ). Source and open points in `docs/WPS.md`. Not yet confirmed by the bank or Mudad. |
| DEM-01 | Data | Fresh servers started empty; only browsers had demo data. | Medium | **Fixed** — the server loads `server/demo-data.json` once on first start (`ARCADA_DEMO_DATA=0` disables). |
| T-01 | Brand | Colour theme. | — | **Applied** — blue primary and orange accent. Awaiting the user's confirmation. |

Gates on this round: eslint 0; `tsc -b` OK; build OK; unit 56/56; API 62/62; smoke 50/50; risks 27/27; employee 14/14; payroll 16/16.

## Round: attendance and visual audit fixes

| ID | Area | Finding | Severity | Status |
|---|---|---|---|---|
| ATT-01 | Attendance | Staff roles could overwrite check-in records through the generic state route. | High | **Fixed** — records key is refused for every role (`server/index.mjs`); covered by API test. |
| ATT-02 | Attendance | Managers could change check-in sites and rules. | Medium | **Fixed** — settings key is Admin only; the page is read-only for other roles. |
| ATT-03 | Attendance | Geofence, accuracy, duplicate session and outside-reason logic had no tests. | High | **Fixed** — 16 unit checks and 11 API checks. |
| VIS-01 | Visual audit | Audit ran on the sign-in screen (no sign-in step), so pages were not measured. | High | **Fixed** — audit signs in (`AUDIT_EMAIL`, `AUDIT_PASSWORD`) and fails if the workspace does not render. |
| VIS-02 | Visual audit | "SAR" check matched "SARIE" (bank code), giving a false payroll hit. | Low | **Fixed** — whole-word match. |
| VIS-03 | Layout | Floating Sign out button covered the last row of content on desktop. | Medium | **Fixed** — bottom space reserved at all widths. |
| VIS-04 | Layout | Attendance checkbox sat above its label; buttons touched the card edge. | Low | **Fixed**. |
| PAY-01 | Payroll test | The bank-file filename regex had doubled backslashes, so the check never matched. | Medium | **Fixed**. |

Gates: eslint 0; tsc OK; build OK; unit 73/73; API 75/75; smoke 50/50; risks 27/27; employee 14/14; payroll 16/16; visual audit EN and AR clean (mobile tables scroll inside their own wrappers by design).

| ATT-04 | Attendance | Sites could be set at any coordinates, including outside Saudi Arabia; the address and city were not recorded. | High | **Fixed** — address and city required; coordinates must be inside Saudi Arabia (server and client); tests for UAE, Qatar, Bahrain, Kuwait and Oman. |
| ATT-05 | Attendance | Address search needs a mapping or National Address key. | — | **Open** — waiting for the user's key; the admin uses city centres and coordinates until then. |

| ATT-06 | Attendance | Admin had to type coordinates by hand; no map. | Medium | **Fixed** — clickable Saudi map sets the coordinates (browser-checked). Outline approximate; street-level map is open pending a decision on allowing a tile host. |

| ATT-07 | Attendance | Admin "Today's check-ins" did not refresh after a new check-in. | Medium | **Fixed** — reads from the server on open and every 15 s; verified in a browser. |
| ATT-08 | Attendance | Employee checked in could not check out after all sites were removed. | High | **Fixed** — check-out allowed with no sites, flagged; tests at unit and API level. |
| UX-02 | Attendance | Check-in message repeated the action ("Checked out: Checked out"). | Low | **Fixed**. |
| ATT-09 | Attendance | Records grow without limit; admin refresh loads the whole workspace every 15 s. | Medium | **Open** — add a records-only endpoint and a retention rule. |

## Round: attendance log, location trust, hooks, CSP (2026-12-24, latest)

| ID | Area | Finding | Severity | Status |
|---|---|---|---|---|
| ATT-09 | Attendance | Records grew without limit; admin refresh loaded the whole workspace every 15 s. | Medium | **Fixed** — punches move to `attendance-log.json` (server-only). Paged `GET /api/attendance/records` (`afterSeq`) and incremental polling every 15 s. Raw punches older than `ARCADA_ATTENDANCE_RETENTION_DAYS` (default 365) move to `archive/attendance-YYYY-MM.json`. Daily summaries are kept for payroll (`GET /api/attendance/summary`). |
| LOC-01 | Attendance | GPS was treated as proof of location. | High | **Fixed** — accuracy over 25 m, impossible travel over 250 km/h, IP change within 30 min and new device are flagged `(needs review)`. Admin and Manager approve or reject once. Client sends a device ID. `ARCADA_TRUST_PROXY=1` is needed before `X-Forwarded-For` is used. |
| A-09 | Arabic | Sample data English in Arabic mode. | Low | **Fixed** (previous round). Still server-side seed decision open. |
| U-03 | Security | `'unsafe-inline'` in CSP. | Low | **Fixed** — CSP built in `server/config.mjs`: `style-src 'self'`, no inline styles or scripts. |
| U-07 | UI | AI table clipped wide columns. | Low | **Verified fixed** — measured at 1024, 1280 and 1440 px: no sideways scroll, no clipped cells. |
| HYG-01 | Repo | `artifacts/dashboard-*.png` diffs. | Low | **Fixed** — restored from HEAD. The visual audit rewrites them, so restore again after running it. |
| CFG-01 | Hooks | Map tiles, National Address, ZATCA and brand config had no hooks. | Medium | **Hooks in place, features off** — `.env.example`; `ARCADA_MAP_TILE_URL` adds its host to `img-src` only; `ARCADA_SPL_KEY` is server-side and unused until the adapter exists; `ARCADA_ZATCA_MODE=off` (sandbox/production return 501 until built, admin only); `GET /api/config` exposes flags, never secrets. Brand map colours moved to `--map-*` tokens in `src/brand.css`. |

Open after this round: the map tile renderer and National Address adapter are not built (features stay manual). The HTML theme colour and favicon cannot read CSS variables and must be updated by hand with `src/brand.css`. Live ZATCA steps need credentials and the Fatoora API documentation. The attendance site form still lacks address and city. The WPS column order and date format are unconfirmed against a bank or Mudad template.

## Round: site defaults, address lookup, map config, Arabic verification (2026-12-24, latest)

| ID | Area | Finding | Severity | Status |
|---|---|---|---|---|
| SITE-01 | Attendance | Address and city were required for a site. | Medium | **Fixed** — optional. Name and coordinates inside Saudi Arabia are still required. |
| SITE-02 | Attendance | Shift hours were company-wide only. | Medium | **Fixed** — each site has its own shift (defaults 08:00–17:00), used for Late. Radius defaults to 150 m. Sites can be edited (Edit button); previously only added or removed. |
| ADDR-01 | Attendance | No National Address lookup hook. | Medium | **Adapter in place** — `server/addressLookup.mjs`, `GET /api/address/search` (Admin and Manager). With `NATIONAL_ADDRESS_API_KEY` unset: manual entry. `mock`: labelled sample results only. Any other value: manual entry with notice (live adapter not built). |
| MAP-01 | Config | Tile setting named `ARCADA_MAP_TILE_URL`; default URL in the request was malformed. | Low | **Renamed** to `MAP_TILE_URL`. Off by default; the vector outline is the offline fallback. Documented OSM value is `https://tile.openstreetmap.org/{z}/{x}/{y}.png` (usage policy applies). Attribution config added (`mapAttribution`). Tile renderer **not built**. |
| BRAND-01 | Brand | `docs/BRAND.md` listed the old green. | Low | **Fixed** — rewritten for the blue and orange tokens. Favicon has an orange accent dot. `theme-color` is `#1f5fa8`. |
| SAVE-01 | Data | Changes made just before closing a tab could be lost (saves are debounced 400 ms; nothing flushed on exit). | High | **Fixed** — pending saves flush on `pagehide` and when the tab is hidden, using `keepalive` for payloads under 60 KB. |
| UI-01 | Attendance | Tables used the `table-wrap` class, which has no CSS, so wide tables broke out of their cards and the page widened (390 px: 626 px; 1024 px: 234 px). | High | **Fixed** — use the app's `table-scroll` class. Page overflow now 0 at 390, 1024 and 1440 px. |
| QA-01 | Visual audit | Arabic runs were English: the language was set in local storage, which is cleared when the workspace loads. | High | **Fixed** — audit saves the language on the server. Verified: Arabic runs show `lang=ar`, `dir=rtl` and Arabic navigation. The earlier "AR" audit results did not test Arabic. |
| WPS-01 | Bank file | Request: Mudad CSV/SIF columns with YYYY-MM-DD dates. Earlier instruction: Saudi TAB layout. | Medium | **Not changed — needs your confirmation.** The current file is the HRSD TAB layout. SIF is the UAE format and does not apply to Saudi. Date format and column order stay editable in `src/lib/wpsConfig.ts`. |

Verification on this round: attendance layout at 390, 1024 and 1440 px in EN and AR (zero page overflow, zero clipped cells, zero console errors, and no SAR text). Full visual audit EN and AR: 34 pages each, clean. Gates: eslint 0; tsc OK; build OK; unit 102/102; API 93/93; smoke 50; risks 27; employee 14; payroll 16.

Open: tile renderer (Mercator, with attribution) not built; live National Address adapter not built; ZATCA live steps need credentials; the language preference is saved workspace-wide, so one user's Arabic choice changes it for everyone. This is a product decision to confirm (per-user preference would be the usual design).

## Round: final decisions (2026-12-24, latest)

| ID | Area | Decision and result | Status |
|---|---|---|---|
| WPS-01 | Bank file | Saudi TAB layout kept (HRSD 2017 spec). Date format and column order stay in `src/lib/wpsConfig.ts` (`YYYY-MM-DD` as set by the user). UAE SIF not used. | **Resolved** |
| LANG-01 | Language | Language was one workspace setting: one user's change flipped the UI for everyone. | **Fixed** — stored per user on the account (`PUT /api/me/language`, validated `en` or `ar`), returned in the session, applied when the user signs in (employees and staff). The device remembers the last choice only for the sign-in screen (`arcada.language`, not workspace data). The old `arcada-language-v1` workspace key is no longer used. |
| MAP-02 | Map | External tiles stay off by default (`MAP_TILE_URL` unset). The Mercator tile renderer is not built until a tile provider is approved. | **Held by decision** |

Verification: `scripts/language.mjs` (16 checks: API, then browser). Shows that a user's choice is saved to their own record, that Nadia (employee) sees English while admin uses Arabic, that the choice is kept after reload and sign-in, and that a second device stays isolated. Also: `scripts/api.mjs` 93/93 (conflict test key renamed to `arcada-conflict-test-v1`); unit 102/102; smoke 50; risks 27; employee 14; payroll 16; visual audit EN 34/34 and AR 34/34 clean; eslint 0; tsc OK; build OK.

## Round: Vendor role and visual coverage (2026-12-24)

| ID | Area | Finding | Status |
|---|---|---|---|
| VEN-01 | Access | Vendor sees only its linked client company (workers, timesheets, contracts, invoices). Other clients, payroll, bank, location, device, and settings are refused or absent. | **Verified** (`scripts/rbac.mjs` 50/50) |
| VEN-02 | Leak | Client responses are scanned for forbidden keys (IBAN, salary, GPS, IP, device, review notes, etc.). | **Verified** |
| VEN-03 | Preview | The in-app preview role switcher listed Vendor and would have loaded the staff workspace. Excluded. | **Fixed** |
| VEN-04 | Session | Sign-in still loaded the workspace for Vendor (403 on `/api/state`). Shared `WORKSPACE_FREE_ROLES` used by both paths. | **Fixed** |
| VEN-05 | i18n | Vendor portal labels were partly English in Arabic. 50 keys added. | **Fixed** |
| VIS-01 | Coverage | Visual audit covered 390 and 1440 px only. Now 390, 1024, 1440 px plus the Vendor portal. | **Fixed** |
| VIS-02 | Result | `scripts/visual-audit.mjs`: 54 of 54 clean in EN and AR (overflow 0, clipped 0, SAR 0, console errors 0). | **Passed** |
| TST-01 | Harness | `scripts/language.mjs` used a fixed sleep and could talk to a stale server on its port. Now waits for readiness. | **Fixed** |
| DATA-01 | Data | Hand edits to `server/demo-data.json` would be lost on rebuild. Moved into `scripts/build-demo-data.mjs`. | **Fixed** |

Gates at this round: eslint 0; tsc OK; build OK; unit 107/107; API 93/93; smoke 50/50; risks 27/27; employee OK; payroll OK; language 16/16; accounts 13/13; RBAC 50/50; visual EN 54/54 and AR 54/54 clean.
Note: `test:smoke` and `test:risks` are run as `node scripts/smoke.mjs` and `node scripts/risks.mjs` (no npm script).

## Round: client assignment history (2026-12-24)

| ID | Area | Finding | Status |
|---|---|---|---|
| VEN-06 | Data history | Reassigning a worker moved all past attendance to the new client. Fixed with period history; past days stay with the client that was responsible on that day. | **Fixed and verified** (`scripts/rbac.mjs` reassignment checks) |
| VEN-07 | Integrity | The assignment history cannot be written by any client; it is recorded only on a people save. | **Verified** (403 check) |

Gates: rbac 60/60; unit 107/107; API 93/93; accounts 13/13; language 16/16; smoke 50/50; risks 27/27; employee, payroll; lint and tsc clean.

## Round: WPS date format and account file writes (2026-12-24)

| ID | Area | Finding | Status |
|---|---|---|---|
| WPS-02 | Bank file | Default value-date format was `YYYYMMDD`, not the confirmed `YYYY-MM-DD`. Changed in `src/lib/wpsConfig.ts`. | **Fixed** (unit check added) |
| DATA-02 | Accounts | `users.json` was written directly, so a crash mid-write could corrupt accounts. Now temp file plus rename. | **Fixed** (unit check added) |

Gates: lint 0; typecheck OK; build OK; unit 109/109; API 93/93; accounts 13/13; RBAC 60/60; language 16/16; employee and payroll pass; smoke 50/50; risks 27/27.

## Round: worker reassignment and transfer UI (2026-12-24)

| ID | Area | Finding | Status |
|---|---|---|---|
| RA-01 | Feature | No screen for moving a worker to another client company or site; reassignment only happened through a workspace save. | **Fixed.** Transfer modal (single and batch), preview, timeline, and inbox shortcut. |
| RA-02 | Validation | `Date.parse` accepted `2026-02-30` as a valid date and rolled it over to March. | **Fixed** with a round-trip check (unit check added). |
| RA-03 | Integrity | A transfer could move a worker while another client held approved or disputed decisions on or after the effective date. | **Fixed.** The whole batch is refused with 409 and nothing is saved. |
| RA-04 | RBAC | The assignment history (rates and internal reasons) was visible in the workspace state response to every role that could read state. | **Fixed.** Only Admin and Manager receive it. RBAC checks cover Employee, Viewer, Finance and Vendor (403 on preview, transfer and timeline). |
| RA-05 | Vendor | A Vendor's transfer request could name a site of another company. | **Fixed.** The site must belong to the requesting company (API check). |
| RA-06 | Localisation | 85 new strings for the transfer, timeline and inbox had no Arabic. | **Fixed.** EN and AR (RTL) checked by the language suite and the visual audit. |

Gates: unit 118/118; RBAC 80/80; API 93/93; accounts 13/13; language 16/16; smoke 50/50; risks 27/27; employee and payroll pass; lint and `tsc -b` clean; visual audit EN and AR 69/69 lines clean at 390, 1024 and 1440 px, including the transfer form, preview, batch bar, inbox and profile timeline.


## Round: operations modules (client billing, compliance, runaway, sessions, audit) (2026-12-24)

| ID | Area | Finding | Status |
|---|---|---|---|
| OP-01 | Integrity | Manager (a staff write role) could change invoices through the generic `PUT /api/state/arcada-client-billing-v1`, bypassing the draft, issue and paid rules. | **Fixed.** Invoices are refused on the generic route for every role. Checks for Finance, Manager and Admin in `scripts/operations.mjs`. |
| OP-02 | RBAC | Rate cards and invoices (internal margins) were in the workspace state that Viewer and Employee could read. | **Fixed.** Billing keys are removed for roles outside Admin, Finance and Manager (`redactStateFor`). Checked for Viewer, Employee and Manager. |
| OP-03 | Integrity | A runaway profile had status `Runaway` but still counted as active in payroll rosters, headcount, analytics, Reports and transfer targets, because those filters checked only `Exited`. | **Fixed.** One shared `CLOSED_STATUSES` list (`src/lib/status.ts`) is used everywhere. The server transfer check also refuses Runaway workers. |
| OP-04 | Integrity | Archived runaway workers could still punch in or out. Payroll runs could still be saved with them. | **Fixed.** Punches return `403`. A payroll run for the incident month or later that newly includes the worker returns `409`. Both checked end to end. |
| OP-05 | Audit | `user.updated` and `user.role-changed` were listed as audited actions, but no route exists to make those changes. | **Fixed.** Removed from the list. Documented in `docs/OPERATIONS.md`. |
| OP-06 | Sessions | Sessions were held in memory, so every restart signed everyone out. | **Fixed.** Stored atomically under `ARCADA_DATA_DIR`, hashed, purged on load and on sign-in. Checked across a real restart, and unreadable files sign everyone out. |
| OP-07 | RBAC scope | Manager could open the whole Compliance page, including Admin-only labour and ZATCA readiness panels. | **Fixed.** Manager sees the expiry dashboard only. `scripts/risks.mjs` updated to match. |
| OP-08 | Layout | The expiry table overflowed the page at 390 px (349 px wider than the screen in EN, 344 px in AR). | **Fixed.** The table is in a scrollable wrapper. Visual audit clean in both languages. |
| OP-09 | Build | A circular import between `data.ts` and `ksa.ts` (through the new status list) caused a runtime error in the unit runner. | **Fixed.** The list moved to a leaf module with no imports. |
| OP-10 | Localisation | 89 new strings had no Arabic. | **Fixed.** EN and AR (RTL) entries added. Language suite and visual audit checked. |
| OP-11 | Test scope | `risks.mjs` asserted that Managers could not reach invoicing or compliance at all. Both assertions conflicted with the confirmed requirements. | **Changed on purpose.** Now asserts that Manager cannot reach payroll, can view invoices without draft or issue controls, and sees expiries only. |

Gates (final): lint 0; `tsc -b` OK; build OK; unit 118/118; API 93/93; accounts 13/13; RBAC 80/80; operations 121/121; language 16/16; employee and payroll pass; smoke 50/50; risks 28/28; visual audit EN 78/78 and AR 78/78 lines clean at 390, 1024 and 1440 px (zero overflow, clipping, SAR code or console errors), including the new expiry dashboard, billing module and audit log.

**Environment note.** The Playwright browser download is blocked in this sandbox. The browser suites were run with a Chromium binary from the npm registry, placed outside the repository. This does not change the test code.

## Design and code audit pass (dashboard insights, brand rules)

**Method:** scanned `src/**/*.css`, `src/**/*.tsx`, and `index.html` for literal colours by hue, `!important`, inline colour styles, and focus styles. Ran `tsc -b`, lint, and build. Checked the rules in `docs/BRAND.md`.

| # | Area | Finding | Severity | Status |
|---|---|---|---|---|
| D-01 | Dashboard | "Room to recharge" card was squeezed into a third of the row. | Medium | **Fixed.** Insights row is 1 : 2 at desktop and stacks below 1024 px. |
| D-02 | Brand | `transfer.css` used the brand blue and orange as literal hex values. The brand rule says to use tokens. | Medium | **Fixed.** Now `var(--brand)` and `var(--accent-orange)`. |
| D-03 | Brand | Eight near-white card gradients carried a green hue, against the blue-and-orange brand. | Low | **Fixed.** Neutral slate tints. A scan finds no green-hue literals now. |
| D-04 | Brand | Chart series use literal blue and orange values. | Info | **By design.** Documented as a data palette in `docs/BRAND.md`. |
| D-05 | CSS | Overrides are stacked: `index.css` sets some selectors (for example `.insights-grid`, `.leave-card-bottom`) in many layered blocks. Later blocks win by source order. | Low (maintainability) | **Open.** Consolidate per component in a later pass; the cascade works today. |
| D-06 | CSS | 11 `!important` declarations: the landing-page text colours (`.lp-*`), two wrapping rules, and the self-service bottom padding. | Low | **Accepted.** Each one overrides a rule from a later block; none is used for layout hacks elsewhere. |
| D-07 | TSX | Six inline colour styles, all chart and palette values. | Info | **Accepted** (data palette). |
| D-08 | HTML | `index.html`: `lang="en"`, the `theme-color` and favicon match the brand tokens, and the description is present. Arabic switches `dir` at runtime. | — | **Verified.** |
| D-09 | Focus | Focus styles are defined (`:focus-visible` uses `--brand-ring`). | — | **Verified.** |

Checks after the pass: `tsc -b` pass, lint 0, build pass.
