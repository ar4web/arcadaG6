# Arcada: project overview

Arcada is a people and compliance workspace for Saudi employers. It covers employees, leave, recruitment, payroll, expenses, invoicing, Saudi labour-law and GOSI calculations, bilingual document templates, and a set of reports. It runs as a web app with no backend: everything is stored in the browser, and the sample data is for demonstration only.

## What it is today

### Pages (16, shown per role)
| Area | Pages | What it does |
|---|---|---|
| People | Dashboard, Employees, Leave & attendance, Recruitment, Performance, Lifecycle | Directory with effective-dated changes, leave requests, hiring pipeline, reviews, onboarding and offboarding (end-of-service estimate). |
| Insight | Analytics, Reports & insights | Headcount and nationality mix, Nitaqat estimate, payroll cost, WPS readiness, leave liability, document expiries. Reports has a compliance pack download (printable HTML). |
| Compliance | Compliance (Labor law, GOSI & EOSB, Leave & hours, ZATCA readiness) | Overtime, GOSI and end-of-service calculators, the labour-rules checks (leave, sick leave, probation, working hours, IBAN), and VAT and ZATCA readiness. |
| Documents | Document templates | 24 bilingual Arabic and English templates (commercial and HR). Fill fields directly in the document; download as HTML. |
| Finance | Payroll, Expenses, Invoicing | Sample ledgers with statuses. Finance role sees these pages. |
| Admin | AI connections, Settings, Help | Integration planning (local), user management, privacy settings, and FAQ. |

### Roles
Admin, Manager, Viewer and Finance. Roles decide which pages each person sees. The app has no server-side login, so this is a workspace layout, not a security boundary.

### Landing page
The landing page at `#home` presents the product. It has no pricing and no contact details, by your instruction.

### Calculations that follow Saudi rules
- Overtime (Art. 107), working hours and Ramadan (Arts. 98–104), annual and sick leave (Arts. 109, 111, 117), probation with the 180-day cap (Art. 53), end-of-service award (Arts. 84–85).
- GOSI by nationality and track, with the contribution cap, including the 2026 track for new entrants.
- Saudi IBAN check for WPS, VAT at 15%, VAT number format check.
- Each figure names the rule behind it, and a "planning aid, not a legal determination" note sits beside the results.

### Integration layer (not connected)
Five connectors (Qiwa, GOSI, Mudad, Muqeem, ZATCA) are defined with the environment variable names they need. Dry-run previews for GOSI and WPS show the rows that would be sent. Nothing is submitted. Connecting needs credentials and the official API specifications (see `docs/INTEGRATIONS.md`).

## How it is built
- **Stack:** React 19, TypeScript, Vite 7, Tailwind CSS v4, lucide icons.
- **Data:** browser storage (`localStorage`). Saved shapes are migrated when they change, so older saved data is kept.
- **Calculations:** `src/lib/ksa.ts` (Saudi rules), `src/lib/labour.ts` (labour rules), `src/lib/compliancePack.ts` (report), `src/lib/integrations.ts` (connector layer and dry runs), `src/lib/templates.ts` (documents), `src/lib/migrations.ts` (storage upgrades).
- **Tests:** `npm run test:unit` (41 checks on the rules and report), `scripts/smoke.mjs` (50 browser checks), `scripts/risks.mjs` (27 browser checks on risky flows). Run `npm run build` and `npm run lint` too.

## Documentation
- `docs/AUDIT.md`: the audit register with each finding and its status.
- `docs/WORK_LOG.md`: dated log of the work and verification.
- `docs/SAUDI_RULES.md`: the rules used and their sources.
- `docs/SAUDI_SAAS_REPORT.md`: the compliance coverage report and research notes.
- `docs/INTEGRATIONS.md`: how to connect the integrations.

## Known limits
- Sample data is dated 2026 and is for demonstration.
- No server: no shared data between users, no real sign-in, no audit held on a server.
- Integrations are planned, not live. WPS and ZATCA features check and estimate; they don't submit.
- Templates and statute figures need review by qualified counsel (open item L-01).
- Google Fonts loads from the web, which the sandbox blocks; the app then uses system fonts.
- The two telemetry scripts in `index.html` produce console errors in the sandbox (open item V-07).

## What you can add next
1. **Connect the integrations** once you provide credentials: a server to hold them, the live GOSI, Mudad, Qiwa, Muqeem and ZATCA calls, and the official WPS file format.
2. **A real backend and sign-in:** shared data, server-side roles, and a server-held audit log. This is needed before real employee data goes in.
3. **Payroll run:** an end-to-end monthly run that combines the calculations, produces payslips, and exports the bank file.
4. **Arabic interface:** the app is English with Arabic labels. A full Arabic UI with right-to-left layout would be a large addition.
5. **Saudi features still to build:** full Nitaqat planning (hiring scenarios), iqama and work-permit renewal reminders, and a mobile app for employees.
6. **Product:** pricing and sign-up, once you decide on plans. Account setup for multiple companies.
7. **Quality:** end-to-end tests for each page, accessibility review, and a legal review of templates and rules.

## Decisions waiting on you
- The colour scheme (the Saudi green palette is in place; not yet confirmed).
- Whether to remove the recording and telemetry scripts from `index.html`.
- The contact details and any pricing for the landing page (kept out for now).
