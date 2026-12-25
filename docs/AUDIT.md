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
