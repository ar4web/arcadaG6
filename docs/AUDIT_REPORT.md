# Audit and verification report

Date: 2026-12-24. Branch `arena/3f5a772e-arcadag6`. Scope: every page (16), the server, the calculation engine, the self-service and payroll flows, and the test suites.

## 1. Test results (current tree)

| Check | Result |
|---|---|
| ESLint (whole repo) | 0 errors, 0 warnings |
| TypeScript (`tsc -b`) | Pass |
| Production build | Pass |
| `npm audit --omit=dev` | 0 vulnerabilities |
| `npm audit` (incl. dev) | 0 vulnerabilities |
| Unit (`scripts/unit.mjs`) | 51 / 51 |
| API (`scripts/api.mjs`) | 59 / 59 |
| Smoke (`scripts/smoke.mjs`) | 50 / 50 |
| Risks (`scripts/risks.mjs`) | 27 / 27 |
| Employee self-service, browser (`scripts/employee.mjs`) | 14 / 14 |
| Payroll run, browser (`scripts/payroll.mjs`) | 8 / 8 (16 lines printed, each check shown twice) |
| Visual audit, 16 pages x 2 widths x 2 languages (`scripts/visual-audit.mjs`) | No page overflow; no clipped headings, figures or badges; no page errors |

## 2. Findings and fixes in this pass

| # | Area | Finding | Severity | Status |
|---|---|---|---|---|
| R-01 | Server | A malformed percent-encoded path (for example `/%E0%A4%A`) threw `URIError` and returned 500. The process stayed up. | Low | **Fixed.** Returns 400. Regression check added to `scripts/api.mjs`. |
| R-02 | Security probe | Path traversal (`/..%2f..%2fetc%2fpasswd`) returns the app's index page, not a file. | — | **Verified safe.** |
| R-03 | Security probe | Unsigned-in requests to `/api/state` and `/api/users` return 401. Sign-in cookie is HttpOnly and SameSite=Strict. Oversized bodies are refused. Invalid JSON returns 400. | — | **Verified.** |
| R-04 | Tests | The payroll browser test had been removed and was not rebuilt. Rebuilt as `scripts/payroll.mjs`. | Medium | **Fixed.** |
| R-05 | Payroll data | A test IBAN failed the mod-97 check and kept the line blocked. The app correctly refused approval. | — | **Verified correct behaviour.** Test data corrected. |
| R-06 | Test hygiene | Crashed test runs left a server on the test port, so a later run talked to stale data. | Low | **Process fixed** (the stale process was stopped). Use `ps` to check before a run. |
| R-07 | Visual audit | The audit script was deleted in an earlier pass. Recreated as `scripts/visual-audit.mjs`, with `npm run audit:visual`. | Low | **Fixed.** |
| R-08 | Scripts | Payroll, employee and audit scripts were not in `package.json`. | Low | **Fixed.** `test:payroll`, `test:employee`, `audit:visual`. |
| R-09 | Reports | Document control status column was clipped. | Medium | **Fixed** in an earlier pass (full-width card). Verified in both languages. |

## 3. Open findings (not changed in this pass)

| # | Area | Finding | Severity | Recommendation |
|---|---|---|---|---|
| O-01 | Currency | "SAR" still appears on Compliance (7), Expenses (4), Invoicing (4) and Templates (1). The earlier request covered Reports only. | Low | Decide whether to remove it everywhere, then apply the same change. |
| O-02 | Security headers | The Content-Security-Policy allows `script-src 'unsafe-inline'`, which weakens XSS protection. The reason is the one inline script in `index.html` (`data-element-picker`). | Medium | Confirm whether this script is needed in production. If not, remove it and drop `unsafe-inline`. |
| O-03 | Cookies | The Secure cookie flag is off unless `ARCADA_SECURE_COOKIES=1`. | Medium (production) | Set it in every HTTPS deployment. Documented in `docs/BACKEND.md`. |
| O-04 | Rate limiting | Sign-in limits are keyed on the socket address with no trusted-proxy setting. Behind a reverse proxy, all users share one address and one bad actor can lock out everyone. | Medium (production) | Add a trusted-proxy setting that reads the forwarded address from a known proxy only. |
| O-05 | Payroll | GOSI contributory wage excludes overtime. This is a statute-interpretation decision. | High (before go-live) | Decide and document. |
| O-06 | Payroll | Bank file layout is a draft until the user confirms the WPS specification. | High (before go-live) | User to confirm. Not built or finalised, per instruction. |
| O-07 | Legal | Legal content review (register item L-01) has not been done by Saudi counsel. | High (before go-live) | Obtain review. |
| O-08 | Arabic | Sign-in screen and Help copy are not fully translated. Seed data (names, exit reasons, document types) stays English. | Low | Continue Arabic pass. |
| O-09 | Mobile | The Sign out button is fixed to the bottom and can cover the last rows of a long page. | Low | Move it into the page header on small screens. |
| O-10 | Tables | Wide tables scroll sideways on phones. The AI page has one table that scrolls on desktop. Both are by design; no text is clipped. | Info | None. |
| O-11 | Register | B-04 (per-page server enforcement) and B-06 (one workspace per server) are partly fixed. A-01, A-02, A-04 and A-05 (Arabic) are in progress. | Medium | Track in `docs/AUDIT.md`. |

## 4. Review notes

- **Access control**: role checks are enforced on the server. Viewers cannot write; Employees get 403 on the shared workspace and see only their own records; payroll keys are readable and writable only by Admin and Finance (fixed in `69400d6`).
- **Calculation engine**: the statute-based figures (GOSI tracks, EOSB bands, overtime under Article 107, leave, probation, working hours, IBAN validation) are unit-tested. The GOSI overtime question (O-05) is the only open calculation decision.
- **Dependencies**: no known vulnerabilities at the time of this run.
- **Visual**: the theme layer (`src/theme.css`) is scoped to the app shell. Visual review was done on Dashboard, Reports (both languages) and Employees in screenshots. The other pages were checked by the automated overflow and clipping audit only.
