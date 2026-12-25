# Arcada People Workspace

Built from the two supplied reference files, downloaded under `inputs/`. The source HTML uses generated data and a browser-local REST simulator; this version keeps a clearly labeled browser-local demo and does not imply a live backend.

## Included
- People-only dashboard with department and period filters, workforce trends, hiring and departure movements, turnover reasons, team health, and leave snapshots.
- Employee directory, create/edit/departure flows, annual leave requests and approvals, balance tracking, an October vacation calendar that starts on Sunday and shades the Friday–Saturday weekend, candidate pipeline, performance summaries.
- Leave requests count Saudi working days (Sunday–Thursday) against the Friday–Saturday weekend; the shared engine lives in `src/lib/ksa.ts`.
- Compliance (Admin only): Saudi labour-law calculations (figures use the published rules, see `docs/AUDIT.md`): overtime under Article 107 at actual hourly wage plus 50% of basic hourly wage, with rest-day and public-holiday hours at the same statutory rate and Ramadan working-hour mode; GOSI at 9.75%/11.75% (Saudi, contributed before 3 July 2024), 10.75%/12.75% (Saudi new entrants from 1 July 2026), 0%/2% (Expat), with the SAR 45,000 contributory-wage cap; end-of-service award on the Article 84 path and the Article 85 resignation scale (nothing under 2 years, one third for 2–5 years, two thirds for over 5 to under 10, full from 10); 15% VAT with Saudi VAT-number validation; a ZATCA Phase 2 readiness checklist and a Base64 TLV QR payload preview stamped with the current time. Employees carry a basic salary and a monthly allowances figure; GOSI, overtime, leave liability, EOSB, Nitaqat and WPS use their sum. The overtime calculator takes its own inputs.
- Lifecycle: hire-to-exit journey with an employee document register (Iqama, national ID, passport, work permit, GOSI certificate, qualification), expiry tracking, Qiwa contract-authentication status, onboarding checklist with progress, transfer requests with approval, and an offboarding tab with an Article 84 estimate and closing checklist.
- Transfers take effect on their effective date. Approval records the decision, and the employee's department and title change once that date has arrived. Future-dated approvals show as "Scheduled".
- Expiry statuses, "expiring soon" counts and Reports use today's local date, not a fixed sample date. Dashboard period filters (month, quarter and year) are to-date from today. The team leave calendar and the headcount chart follow today's month and year. The sample seed data is dated 2026.
- Older saved leave, candidate, document, transfer and audit records are filled in with any newer fields from the seed shape instead of being discarded.
- Older saved employee records are upgraded in place. Missing nationality and salary are filled from the seed record when the ID matches; otherwise the record defaults to Expat with SAR 0, so it is never counted as Saudi and no salary is invented.
- Reports & insights: workforce-by-department headcount and nationality mix, weighted Saudization/Nitaqat rate using the 2026 counting rule (Qiwa-authenticated contract required; SAR 4,000+ = 1, SAR 3,000–3,999 = 0.5; basic salary is used as the wage, and the GOSI-registered wage may differ), document-control exceptions, monthly basic payroll and employer GOSI estimate, WPS/Mudad salary records (bank details are reported as not captured, because the workspace does not hold them yet), leave liability, exits and turnover reasons — all CSV-exportable.
- Document templates (Admin and Manager): 24 bilingual Saudi business and HR documents (10 commercial/B2B, 14 HR/labour), each as a two-column table with English on the left and Arabic (RTL) on the right. Standard placeholders such as [Date], [ID/Iqama], [CR Number] and [Amount] are filled in once and reused across templates. Each template ends with a sign-off block, plus a stamp box (الختم الرسمي) and, for clearance and settlement forms, a fingerprint box. Downloads are self-contained HTML files. Templates are starting points for review by counsel, not legal advice. Values entered on the page are used in both languages, so names must be entered as they should read in each.
- AI connections (Admin only): opt-in bring-your-own-provider setup for OpenAI, Anthropic, Gemini, Azure OpenAI, Bedrock or a custom endpoint. Stores a vault reference, never the provider secret, and makes no external call. Data-sharing scope, human review, and secret-storage controls are explicit; no AI action is automatic or irreversible.
- Deeper analytics: cohort retention with small-group suppression, hiring-stage conversion, interactive workforce scenarios, and CSV reports.
- Separate lazy-loaded Payroll, Expenses, and Invoicing workflows.
- Permission-aware navigation, guarded hash routes, and guarded people mutation handlers for Admin, Manager, Viewer, and Finance demo roles.
- Settings: workspace preferences, integration plans, administrator permission matrix and local audit history, local user directory, privacy preferences, component naming reference.

## Landing page and routes
- `#home` shows the marketing landing page (features, Saudi compliance reference table, placeholder pricing, security notes). Every other hash opens the app. The landing page uses only sample copy and placeholder prices; replace before launch.

## Verification
- `npm run build`
- `npm run lint`
- `node scripts/smoke.mjs` — browser workflow checks, using a temporary HTTP server that is shut down after testing. Requires a Playwright Chromium build.
- `node scripts/risks.mjs` — additional validation, permissions, analytics, and malformed-data tests.
- `npm run test:unit` (`scripts/unit.mjs`) — calculation-engine checks (overtime, GOSI, EOSB, VAT, ZATCA TLV, working days) and template checks (sign-off blocks, placeholders, HTML escaping).
- Browser suites need Chromium's shared libraries (for example `libnspr4`, `libnss3`). If the browser fails to launch with a missing `.so`, install the system packages or point `LD_LIBRARY_PATH` at them.
- `smoke.mjs` ignores the preview platform's telemetry beacon (`Failed to fetch` for `designarena.ai`) when asserting on uncaught page errors; the app itself makes no network calls.
- Desktop and mobile screenshots are saved under `artifacts/`.

## Production boundaries
This deployable frontend is a demonstration, not an authenticated HR backend. Do not enter real sensitive employee information. Data persists only in this browser and is not shared across devices. The role selector is explicitly a permission preview. UI permissions are not a security boundary.

Before operational use, integrate a trusted authentication provider, server-side authorization for every record and mutation, encrypted persistent storage, tenant isolation, immutable server audit logs, data-retention jobs, approval concurrency controls, and organization-specific leave policies. Connect integrations using server-side OAuth and secret storage. Finance actions update demo statuses only; they do not process payments, submit payroll, send invoices, or dispatch invitations. Privacy settings are saved preferences, not certification or active server policies.

Government connections (Qiwa, GOSI, Mudad, Muqeem, ZATCA) are tracked as local records, checklists and exports. They are **not** live integrations: Qiwa contract authentication, GOSI registration, Mudad WPS submission and Muqeem residency steps must be completed in the official portals. Mudad WPS submission in particular requires an approved banking channel, which this prototype does not implement. The Saudization weight applies the published MHRSD Decision 61706 counting rule to sample data; profession-level quotas, the April 2027/2028 wage-threshold changes and any certification status are out of scope and are not implied.

Analytics use the sample dataset. Headcount trends derive from start and departure dates; turnover uses the mean of opening and closing period headcount. Current workforce and on-leave KPIs remain current snapshots. Hiring-stage conversion uses a current pipeline snapshot, not historical transitions. Workforce planning is an explicit what-if calculation, not a prediction. The seven-day leave visualization and decorative KPI sparklines are illustrative. All employment decisions require human review and context.


## Saudi rules
The rule set, sources and known conflicts are in `docs/SAUDI_RULES.md`. Probation uses the 180-day cap from the 2025 amendment; the WPS deadline is not hard-coded.
