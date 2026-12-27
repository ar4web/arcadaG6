<div align="center">

# Arcada — HRplus

**Saudi HR, attendance, WPS payroll and manpower workforce management, in one bilingual workspace.**

![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-7-646CFF?logo=vite&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-22-339933?logo=nodedotjs&logoColor=white)
![EN / AR RTL](https://img.shields.io/badge/EN%20%2F%20AR-RTL-f0822a)
![Unit](https://img.shields.io/badge/unit-118%20checks-1f5fa8)
![Operations](https://img.shields.io/badge/operations-121%20checks-1f5fa8)
![RBAC](https://img.shields.io/badge/RBAC-80%20checks-1f5fa8)
![API](https://img.shields.io/badge/API-93%20checks-1f5fa8)

</div>

![HRplus Dashboard](docs/images/dashboard-preview.png)

*The Admin dashboard in English, with demo data.*

Test counts are from the last local run and are fixed numbers. There is no hosted CI yet.

## Key highlights

- **Geofenced attendance.** Sites inside Saudi Arabia, a 150 m default radius, a 08:00 to 17:00 shift, and manager review of flagged punches.
- **Assignment history and batch transfers.** Each worker's client and site are kept by period. Admin and Manager preview and apply transfers in one batch, and past timesheets stay with the client that was responsible.
- **Client / Vendor portal.** Each client company sees only its own workers and days. It approves or disputes timesheets and raises incident, replacement, and transfer requests.
- **Rate cards and 15% VAT invoicing.** Daily or monthly rates, overtime, and itemised drafts from approved days, then issued and marked paid.
- **Runaway and compliance tracking.** Iqama, passport, work permit, and contract expiry at 30, 60, and 90 days. A runaway filing closes the placement and freezes further attendance and payroll.
- **Saudi TAB WPS payroll.** Payroll runs, payslips, and a bank file in the Saudi TAB layout. GOSI overtime is excluded by default.
- **Persistent sessions and Admin audit log.** Sessions survive restarts and deploys. An append-only log records sign-ins, role changes, reassignments, runaway filings, timesheet disputes, and invoice steps.
- **Per-user EN / AR RTL.** Each user picks their own language, with right-to-left layout in Arabic. One user's choice never changes the screen for anyone else.

## Interface gallery

| Native Arabic RTL interface | Client / Vendor portal |
|:---:|:---:|
| ![Arabic RTL dashboard](docs/images/arabic-rtl-preview.png) | ![Client portal](docs/images/vendor-portal-preview.png) |
| The Admin dashboard in Arabic, mirrored right-to-left. Some chart labels still show English. | A client company's view of its workers, timesheets and contracts. It contains no internal rates or margins. |

## Roles at a glance

| Role | Who | What they can do |
|---|---|---|
| **Admin** | Company administrators | Everything: people, attendance rules and sites, payroll, rate cards and invoices, runaway filing, user accounts, audit log |
| **Manager** | HR and line managers | People, attendance review, leave, recruitment, transfers, client requests, runaway filing, expiry dashboard. Invoices view only |
| **Finance** | Payroll and finance team | Payroll runs, bank file, rate cards, draft invoices, issue and mark paid |
| **Viewer** | Read-only stakeholders | Dashboard, employees, leave, analytics. Cannot change anything |
| **Employee** | Every employee with a login | MySpace: own profile, payslips, leave, and check-in and check-out inside the site geofence |
| **Vendor** | Client company users | Client portal: own workers, approve or dispute days, own issued invoices and statements |

The full matrix, with what each role cannot see, is in [docs/BACKEND.md](docs/BACKEND.md#roles-portals-and-write-rules).

## Quick start

```bash
git clone https://github.com/ar4web/arcadaG6.git && cd arcadaG6
npm install
cp .env.example .env    # set ARCADA_DEMO_DATA=1, ARCADA_TEST_ACCOUNTS=1 and the admin and test passwords
npm run build
npm start               # http://localhost:3000
```

- Sign in with a test account for each role: [docs/TEST_ACCOUNTS.md](docs/TEST_ACCOUNTS.md).
- Production and environment variables: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Quality

- **Checks:** lint, typecheck and build; unit, operations, API, RBAC, accounts, language, employee, payroll, smoke and risk suites; a visual audit at 390, 1024 and 1440 px in English and Arabic.
- **Full command list, ports and run order:** [docs/TESTING.md](docs/TESTING.md).
- **Open items** (ZATCA and National Address credentials, the bank's WPS column layout, map tiles) are in [docs/WORK_LOG.md](docs/WORK_LOG.md#roadmap-and-open-items).

## Documentation

| File | Contents |
|---|---|
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Requirements, environment variables, storage files, security posture, production checklist |
| [docs/BACKEND.md](docs/BACKEND.md) | Architecture, API endpoints, roles and write rules |
| [docs/MODULES.md](docs/MODULES.md) | Attendance, assignments, timesheet disputes, payroll and bank file, language |
| [docs/OPERATIONS.md](docs/OPERATIONS.md) | Billing rules and worked example, expiry windows, runaway archiving, sessions and audit log |
| [docs/TESTING.md](docs/TESTING.md) | Test commands, ports, full run order, visual audit |
| [docs/TEST_ACCOUNTS.md](docs/TEST_ACCOUNTS.md) | Test accounts for each role, setup, reset and production rules |
| [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md) | Connectors and placeholder hooks (ZATCA, National Address, map tiles) |
| [docs/WPS.md](docs/WPS.md) | Bank file (WPS) specification notes |
| [docs/SAUDI_RULES.md](docs/SAUDI_RULES.md) | Labour law and GOSI rules used in the calculations |
| [docs/PROJECT_OVERVIEW.md](docs/PROJECT_OVERVIEW.md) | Project overview |
| [docs/BRAND.md](docs/BRAND.md) | Brand colours, theme-color and favicon |
| [docs/AUDIT.md](docs/AUDIT.md) | Audit findings and their status, round by round |
| [docs/AUDIT_REPORT.md](docs/AUDIT_REPORT.md) | Earlier audit report |
| [docs/SAUDI_SAAS_REPORT.md](docs/SAUDI_SAAS_REPORT.md) | Saudi SaaS market and compliance report |
| [docs/WORK_LOG.md](docs/WORK_LOG.md) | Work log, round by round, roadmap and open items |
| [.env.example](.env.example) | Environment variables with comments |
