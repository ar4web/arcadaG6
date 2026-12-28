# Testing

The test suites, what each one checks, the ports they use, and the visual audit. Run `npm run build` before the browser and visual checks, because they serve `dist/`.

## Verification and test commands

| Command | What it checks | Needs |
|---|---|---|
| `npm run lint` | ESLint across the project | Nothing |
| `npm run build` | TypeScript (`tsc -b`) and the Vite production build | Nothing |
| `npm run test:unit` | Pure logic and server modules: Saudi rules, payroll maths, WPS file, attendance geofence and summaries, client assignment history, test-account rules, password and email checks, the WPS date format, and atomic account saves (118 checks) | Nothing (no server) |
| `npm run test:api` | HTTP API: sign-in, sessions, roles, workspace saves and conflicts, attendance, address lookup, ZATCA gate, account security (93 checks) | Starts its own server |
| `npm run test:rbac` | Client (Vendor) role and staff boundaries: the Vendor sees only its own workers and days, no forbidden fields in any response, decisions and requests, the staff inbox, account creation, and reassignment history (80 checks) | Starts its own server on a temporary data directory |
| `npm run test:accounts` | Test accounts: sign-in for each role, survival after a workspace reset and after `users.json` is removed, production refusal, flag off (13 checks) | Starts its own server on a temporary data directory |
| `npm run test:operations` | Operations: invoice math (15% VAT, overtime, prorated monthly rates, worked example), Vendor invoice isolation, runaway auto-closure of placements, expiry windows, audit filters, sessions across a restart, and RBAC for billing, runaway and audit access (121 checks) |
| `npm run test:language` | Per-user language: each account keeps its own choice, other users and devices are unaffected, API and browser checks (16 checks) | Starts its own server; Playwright browser |
| `npm run test:employee` | Employee in the browser: lands on My space, does not see another employee's name, sees own payslip amount, submits a leave request | Starts its own server; Playwright browser |
| `npm run test:payroll` | Payroll in the browser: approval is refused while lines are blocked and succeeds once fixed, the bank file download starts, marking as paid records the run; an employee lands on My space, not the payroll run | Starts its own server; Playwright browser |
| `node scripts/smoke.mjs` | Full staff workflow in the browser on the built app (50 checks), including role-based navigation and mobile layout | `npm run build`; serves `dist/` on port 4178 |
| `node scripts/risks.mjs` | Risk checks in the browser (28 checks): stale and malformed data, role tampering, offboarding, WPS details, mobile navigation | `npm run build`; serves `dist/` on port 4179 |
| `npm run audit:visual` | Visual audit of every page at 390, 1024 and 1440 px, plus the client portal. Reports horizontal overflow, clipped text, leftover "SAR" codes, and browser errors (checks in both English and Arabic) | A running server on port 4210 with `dist/` built; `AUDIT_*` variables; `LANG_MODE=en` and `LANG_MODE=ar` |

Tests that start their own server use a fixed port: `test:api` 3310, `test:employee` 3331, `test:payroll` 3361, `test:language` 3371, `test:accounts` 3381, `test:rbac` 3391, `test:operations` 3395. The account, RBAC and language tests use a temporary data directory and do not touch your data. Stop any server left running on those ports before you run them.

The visual audit writes screenshots to `artifacts/visual-audit/`, which is git-ignored.

## Running the full set

```bash
npm run lint
npm run build
npm run test:unit
npm run test:api
npm run test:rbac
npm run test:accounts
npm run test:language
npm run test:employee
npm run test:payroll
npm run test:operations
node scripts/smoke.mjs
node scripts/risks.mjs
# visual audit, after starting the server on port 4210 with dist/ built:
LANG_MODE=en npm run audit:visual
LANG_MODE=ar npm run audit:visual
```

On Linux servers without the browser's system libraries, Playwright reports missing shared libraries (for example `libnspr4.so`). Install the Chromium system dependencies for your distribution.

## Audit variables

The visual audit reads these variables. The full list is in [DEPLOYMENT.md](DEPLOYMENT.md#environment-variables).


## Module action checks (`npm run test:modules`)

Browser checks for the Compliance tabs and the Vendor portal (approve, dispute, and client request). The script starts its own server on a temporary data directory. Set `ARCADA_TEST_PASSWORD` to a password of your choice; it is never stored in the repo. Approve and dispute are reported as SKIP in a fresh workspace, because they need attendance records to create a timesheet.
