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

