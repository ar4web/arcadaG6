# Operations modules: client billing, compliance and runaway, sessions and audit

This page is the reference for three server-backed modules. The rules here are the ones the code enforces. Where a rule was a judgement call, it is marked **Assumption**, so the owner can confirm or change it.

Code: `server/billing.mjs`, `server/compliance.mjs`, `server/runaway.mjs`, `server/audit-log.mjs`, `server/auth.mjs` (`createSessions`), `server/access.mjs` (billing read and write rules). UI: `src/components/ClientBilling.tsx`, `ComplianceExpiries.tsx`, `RunawayAction.tsx`, `AuditLog.tsx`, `operations.css`. Tests: `npm run test:operations` (121 checks), plus the RBAC, API and visual suites.

---

## 1. Client rate cards and automated invoicing

### Rate cards (`arcada-rate-cards-v1`)

One active card per client company. Finance and Admin edit them; Manager can read them. Saved through `PUT /api/state/arcada-rate-cards-v1` with the usual revision check.

| Field | Rule |
|---|---|
| `basis` | `daily` or `monthly` |
| `rate` | Above 0 and at most 100,000 |
| `standardHours` | Between 0 and 24 (default 8) |
| `overtimeMultiplier` | Between 1 and 3 (default 1.5, Labour Law Article 107) |
| `tiers` | `{match, rate}`. Applied when the worker's title matches `match` exactly (case-insensitive) |

**Rate order for each worker:** an assignment rate on the worker's placement (hourly, from the transfer form) wins; then a title tier; then the card's base rate.

**Daily equivalent:**
- Daily card: the rate is the day rate.
- Monthly card: monthly rate ÷ 30 × approved days. This is the owner's confirmed rule. The divisor is 30, not the calendar month.
- Assignment override: hourly rate × standard hours.

### Draft invoices

A draft is built from **vendor-approved** timesheet days for one client and one month:

- A day is billable when the Vendor approved it, the worker was placed with that client on that day (`arcada-client-assignments-v1`, with the person record as the current placement), and the approved attendance summary shows more than 0 minutes.
- Regular lines are grouped by rate. Each line shows the first and last day and the count of days.
- **Overtime** is entered by hand per worker per period (owner's confirmed rule). Hours are capped at 744 a month. **Confirmed by the owner:** 744 is a safe monthly sanity cap. The hourly base is the daily rate ÷ standard hours. Overtime = hours × hourly × multiplier.
- **VAT is 15%** of the subtotal, rounded to two decimals. Total = subtotal + VAT.
- Due date: issue date + 30 days. **Confirmed by the owner:** Net-30 is the default billing term.
- Numbers: `INV-YYYY-MM-NNN`, increasing within each month.

**Worked example** (monthly 9,000, 10 approved days, 4 overtime hours, standard 8 h, multiplier 1.5):

| Line | Calculation | Amount |
|---|---|---|
| Regular days | 10 × (9,000 ÷ 30) = 10 × 300 | 3,000.00 |
| Overtime | 4 × ((300 ÷ 8) × 1.5) = 4 × 56.25 | 225.00 |
| Subtotal | | 3,225.00 |
| VAT 15% | 3,225 × 0.15 | 483.75 |
| **Total** | | **3,708.75** |

The unit suite checks this exact example.

**Draft rules.** A new draft replaces an older draft for the same client and month. An issued or paid invoice is never replaced. A month with no approved days gives `409 no_approved_days`. Overtime for a worker with no approved days gives `400`.

### Lifecycle

`Draft` → `Issued` (Finance or Admin; sets `issuedOn` and `dueOn`) → `Paid` (Finance or Admin; sets `paidOn`). Each step only moves forward. Every step is audited.

### Who sees what

| Role | Rate cards | Drafts | Issued and paid invoices | Generate, issue, mark paid |
|---|---|---|---|---|
| Admin | read and write | yes | yes | yes |
| Finance | read and write | yes | yes | yes |
| Manager | read | yes | yes | no |
| Viewer | no | no | no | no |
| Employee | no | no | no | no |
| Vendor | no | **never** | own company only | no |

Vendor isolation is enforced in `vendorView()`: it removes drafts, other companies' invoices, and each line's `rateSource`. The `/api/vendor/portal` response also never includes the internal rate source. The RBAC and operations suites check both.

**Invoices cannot be written through `PUT /api/state/arcada-client-billing-v1`**, by any role, including Admin. This closes a gap where Manager could have edited invoices through the generic save route. The state read also removes billing and rate-card keys for roles outside Admin, Finance and Manager.

---

## 2. Compliance expiries and runaway archiving

### Expiry tracking

Tracked: **Iqama / residency**, **Passport**, **Work permit**, and **client contract end dates**. Passport is a document type in the Lifecycle screen.

| Window | Badge |
|---|---|
| Already expired (before today) | Expired (red) |
| 0 to 30 days | Within 30 days (orange) |
| 31 to 60 days | Within 60 days (amber) |
| 61 to 90 days | Within 90 days (blue) |

Anything further out is not listed. Runaway and exited workers are excluded. A contract counts only while its status is `Active`.

Visible to Admin and Manager (`GET /api/compliance/expiries`). Manager sees the expiry dashboard only. The labour-law calculators and ZATCA readiness stay with Admin.

### Mark as Runaway / Absconded

Available to Admin and Manager from the employee profile. Request: `POST /api/people/:id/runaway` with `{date, note}`.

- **Incident date:** not in the future (Riyadh date), and no more than 31 days back. The date picker enforces the same window.
- **Client placement:** the active placement is closed on the incident date (`to` = incident date). Any placement that starts on or after the incident date is removed. Earlier placements are kept.
- **Future attendance:** the check-in route refuses punches from an archived worker (`403`). Check-in and check-out are both blocked.
- **Payroll:** a payroll run for the incident month or later that newly includes the worker (in its adjustments or snapshot) is refused on save (`409`). Runs saved before the filing are not changed. The check runs on `PUT /api/state/arcada-payroll-runs-v1`.
- **Profile:** `status` becomes `Runaway`. `exitDate`, `exitReason`, `runawayOn` and `runawayNote` are set. The record is kept, not deleted. A worker in this state cannot be filed again (`409`).
- **Roster:** Runaway workers are removed from active lists, payroll rosters, headcount, and transfer targets. The filter is `CLOSED_STATUSES` (`Exited` and `Runaway`) in `src/lib/status.ts`.
- **Audit:** `worker.runaway` is recorded, with the incident date and the closed client.

**Confirmed by the owner:** runaway filings are not reversible from the UI. Locking a recorded filing protects compliance and audit integrity. The server enforces this: a people save cannot change a `Runaway` status (`409`), and the filing is audited.

---

## 3. Persistent sessions and the Admin audit log

### Sessions

- Stored in `ARCADA_DATA_DIR/sessions.json`. Tokens are stored as SHA-256 hashes. No raw token is on disk.
- Lifetime: 8 hours, matching the sign-in cookie.
- Written atomically (temporary file, then rename), mode `0600`.
- Expired sessions are removed on load and on each new sign-in.
- An unreadable session file signs everyone out, rather than trusting a broken store.
- Sessions survive a restart and a deploy that keeps the data directory. Sign-out ends the session, and it stays ended after a restart.

### Audit log

- `ARCADA_DATA_DIR/audit-log.jsonl`: one JSON object per line. Append only. The code has no update or delete path.
- Recorded actions (fixed list in `server/audit-log.mjs`): sign-ins and failed sign-ins, sign-outs, account creation, password resets, two-step sign-in removal, worker reassignments, runaway filings, Vendor timesheet decisions, Vendor request resolutions, invoice drafts, issues and payments, and rate-card saves.
- Each event: `id`, `at` (UTC), `actor`, `role`, `action`, `target`, `detail`. Passwords, codes, tokens and bank details are never written.
- **Admin only.** `GET /api/audit-log` with optional filters: `actor` (name, case-insensitive; sign-in events also keep the email in `target`), `action` (exact), `target`, `from` and `to` (YYYY-MM-DD, inclusive, UTC day), and `limit` (1 to 500, default 200). Results are newest first. Other roles get `403`.

**Not recorded (no route exists):** role changes and profile edits made through the workspace save. The product has no separate role-change endpoint, so these actions are not in the list. If one is added, add its action to `AUDIT_ACTIONS` and call `audit.record`.

---

## Owner confirmations

- **Net-30 payment terms:** confirmed as the default billing term.
- **744-hour overtime cap:** confirmed as a safe monthly sanity cap.
- **Runaway filings not reversible from the UI:** confirmed. Locking a recorded filing protects compliance and audit integrity.
- **Manager RBAC (`scripts/risks.mjs`):** confirmed. Manager has read-only access to invoicing and compliance. Write access is restricted to Finance and Admin.

## Open items

- ZATCA Phase 2 invoice clearing is still a placeholder. Billing drafts are not e-invoices. Live clearance waits for credentials (see `INTEGRATIONS.md`).
- Overtime is entered by hand. It is not yet fed from approved attendance.
- None of the rules above remain open. The owner confirmed the 30-day Net-30 term, the 744-hour cap, and that runaway filings are locked once recorded.
