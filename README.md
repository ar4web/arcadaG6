# Arcada

**HR, attendance, payroll and client-workforce management for Saudi companies.**

![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-7-646CFF?logo=vite&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-22-339933?logo=nodedotjs&logoColor=white)
![Unit](https://img.shields.io/badge/unit-118%20checks-1f5fa8)
![Operations](https://img.shields.io/badge/operations-121%20checks-1f5fa8)
![RBAC](https://img.shields.io/badge/RBAC-80%20checks-1f5fa8)
![API](https://img.shields.io/badge/API-93%20checks-1f5fa8)

The counts are from the last local run of the test suites. They are fixed numbers, not a live CI result.

![HRplus Dashboard](docs/images/dashboard-preview.png)

## Key capabilities

- **Saudi HR core.** Employee records, leave with the Friday and Saturday weekend and balances, recruitment, documents, and lifecycle.
- **Geofenced attendance.** Check-in sites inside Saudi Arabia, a 150 m default radius, a 08:00 to 17:00 shift, and manager review of flagged punches.
- **Client portal.** Each client company sees only its own workers and days, approves or disputes timesheets, and tracks transfers, with a full assignment history.
- **Rate cards and VAT invoicing.** Daily or monthly rates, overtime, and drafts built from approved days with 15% VAT, then issued and marked paid.
- **Compliance and runaway tracking.** Iqama, passport, work permit, and contract expiry at 30, 60, and 90 days. Marking a worker as Runaway / Absconded closes the placement and freezes further attendance and payroll.
- **Saudi TAB WPS payroll.** Payroll runs, payslips, and a bank file in the Saudi TAB layout. GOSI overtime is excluded by default.
- **Persistent sessions and Admin audit log.** Sessions survive restarts and deploys. An append-only log records sign-ins, role and reassignment changes, runaway filings, timesheet disputes, and invoice steps.
- **Bilingual EN and Arabic RTL.** Each user chooses their own language. Arabic lays out right-to-left, and no one else's view changes.

## Roles at a glance

| Area | Admin | Manager | Finance | Viewer | Employee (MySpace) | Vendor (client) |
|---|---|---|---|---|---|---|
| Workspace pages | Full | Staff pages | Finance pages | Read-only | Own record only | Client portal only |
| Attendance sites and rules | Change | — | — | — | Check in and out | Approve or dispute days |
| Reassign and transfer workers | Yes | Yes | — | — | — | Request a transfer |
| Payroll runs and bank file | Yes | — | Yes | — | Own payslip | — |
| Rate cards and invoices | Yes | View only | Yes (draft, issue, paid) | — | — | Own issued and paid invoices |
| Expiry dashboard and runaway filing | Yes | Yes | — | — | — | — |
| Audit log | Yes | — | — | — | — | — |

The full matrix, with what each role cannot see, is in [docs/BACKEND.md](docs/BACKEND.md#roles-portals-and-write-rules).

## Quick start

```bash
git clone https://github.com/ar4web/arcadaG6.git && cd arcadaG6
npm install
cp .env.example .env    # set ARCADA_DEMO_DATA=1, ARCADA_TEST_ACCOUNTS=1, and the admin and test passwords
npm run build
npm start               # http://localhost:3000
```

Test accounts for each role: [docs/TEST_ACCOUNTS.md](docs/TEST_ACCOUNTS.md). Deployment and the production checklist: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Documentation

| File | Contents |
|---|---|
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Requirements, every environment variable, storage files, security posture, demo data, production checklist |
| [docs/BACKEND.md](docs/BACKEND.md) | Architecture and stack, full API endpoint list, roles and write rules, sign-in and workspace storage |
| [docs/MODULES.md](docs/MODULES.md) | Attendance and geofencing, client assignments, timesheet disputes, payroll and bank file, language |
| [docs/OPERATIONS.md](docs/OPERATIONS.md) | Client billing rules and worked example, expiry windows, runaway archiving, sessions and audit log |
| [docs/TESTING.md](docs/TESTING.md) | Every test command, what it checks, ports, the full run order, visual audit |
| [docs/TEST_ACCOUNTS.md](docs/TEST_ACCOUNTS.md) | Permanent test accounts for each role, setup, reset and production rules |
| [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md) | Integration plan, connectors, and placeholder hooks (ZATCA, National Address, map tiles) |
| [docs/WPS.md](docs/WPS.md) | Bank file (WPS) specification notes |
| [docs/SAUDI_RULES.md](docs/SAUDI_RULES.md) | Labour law and GOSI rules used in the calculations, and rules not yet implemented |
| [docs/PROJECT_OVERVIEW.md](docs/PROJECT_OVERVIEW.md) | Project overview |
| [docs/BRAND.md](docs/BRAND.md) | Brand colours, theme-color and favicon |
| [docs/AUDIT.md](docs/AUDIT.md) | Audit findings and their status, round by round |
| [docs/AUDIT_REPORT.md](docs/AUDIT_REPORT.md) | Earlier audit report |
| [docs/SAUDI_SAAS_REPORT.md](docs/SAUDI_SAAS_REPORT.md) | Saudi SaaS market and compliance report |
| [docs/WORK_LOG.md](docs/WORK_LOG.md) | Work log, round by round, and the roadmap and open items |
| [.env.example](.env.example) | Environment variables with comments |
