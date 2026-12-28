# Modules and workflows

How the main features work: attendance, client assignments, timesheet disputes, billing and compliance, payroll and the bank file, and language. Integration placeholders are in [INTEGRATIONS.md](INTEGRATIONS.md). Billing rules with a worked example are in [OPERATIONS.md](OPERATIONS.md).

## Core modules and workflows

## Attendance and geofencing

Admins set up check-in sites. Each site has a name, optional address and city, coordinates inside Saudi Arabia (latitude 16 to 32.2, longitude 34.5 to 55.7), and a radius. A site can be chosen by city or by clicking the map, then adjusted.

Defaults (`server/attendance.mjs`, `DEFAULT_ATTENDANCE_RULES`):

| Setting | Default |
|---|---|
| Site radius | 150 m (allowed range 20 to 2000 m) |
| Shift | 08:00 to 17:00, editable per site |
| Late after | Start time plus a 10-minute grace period |
| Maximum device accuracy | 50 m. Less accurate fixes are refused |
| Outside the radius | Allowed only with a written reason of at least 5 characters. Flagged for review |

The server decides each check-in: geofence, accuracy, Riyadh clock (`riyadhClock`), and one open session at a time. Employees check in and out from MySpace.

Raw punches older than `ARCADA_ATTENDANCE_RETENTION_DAYS` (default 365) move to monthly archive files. Daily summaries stay, so payroll and timesheets keep working.

## Worker-to-client assignment history

Workers link to a client company through `clientId` and a site through `siteId` on the person record. That field is the **current** assignment. History is kept separately:

- `arcada-client-assignments-v1` stores each period a worker belonged to a client: `{employeeId, clientId, siteId, from, to}`. `from` is inclusive and `to` is exclusive (`null` means still assigned). Dates are Riyadh calendar dates.
- When a people record is saved (`PUT /api/state/arcada-people-v1`), the server compares the old and new client and site. A change closes the previous period on the change date and opens a new one. Nothing is rewritten.
- A worker who already had a client before this history existed is treated as assigned from 1970-01-01. No migration is needed.
- Client timesheets, totals, and decision rights use the date. A client sees and decides only on the days when the worker was assigned to it. An old client keeps its historical days; the new client sees days from the change date onward.

## Client timesheet approval and dispute inbox

Each client sees its workers' attendance per day: first in, last out, minutes worked, late count, and open sessions. The client can:

- **Approve** a day, or
- **Dispute** a day with a reason of at least 5 characters.

Disputes appear in the staff client-portal inbox with the client name, worker, day, and reason. Staff resolve them by writing a resolution; the client sees it on its portal. Incident and replacement requests use the same inbox.

## Client billing, compliance expiries, and runaway archiving

- **Rate cards** per client company: daily or monthly rate, overtime multiplier, and title tiers. An assignment rate on a worker overrides the card. Monthly rates are prorated as monthly ÷ 30 × approved days.
- **Draft invoices** are built from Vendor-approved timesheet days for a month, with overtime entered by hand per worker, a 15% VAT line, and the total. A draft is saved, then issued, then marked paid. Issued invoices are final.
- **Expiry dashboard** (Admin and Manager) for Iqama, passport, work permit, and active client contracts, with Expired, 30, 60, and 90-day badges.
- **Mark as Runaway / Absconded** (Admin and Manager) records the incident date (up to 31 days back), closes the active client placement on that date, blocks future punches and payroll runs that include the worker, sets the status to `Runaway`, and archives the profile. History and audit trails are kept.

The rules, the worked invoice example, and the role matrix are in [docs/OPERATIONS.md](OPERATIONS.md).

## Sessions and the Admin audit log

- Sessions survive restarts and deploys. They are stored atomically under `ARCADA_DATA_DIR`, hashed, and expire after 8 hours.
- The audit log records sign-ins, reassignments, runaway filings, timesheet decisions and resolutions, and invoice steps. It is append-only and visible only to Admin, in Settings > Admin console, with filters for actor, action, target, and date range.

## Payroll, payslips, and the Saudi TAB bank file

Payroll is in the Finance and Admin pages. It runs the statutory calculation for each employee (`src/lib/payroll.ts`, `src/lib/ksa.ts`), then produces:

- **Payslips** (HTML, from `src/lib/payroll.ts`), shown to the employee in MySpace after the run.
- **Bank file** in the Saudi TAB layout (`src/lib/wpsFile.ts`, settings in `src/lib/wpsConfig.ts`): one header and one line per employee, Windows line endings (CRLF), file ends with a line starting with `-`, amounts with a comma decimal mark.

Rules that apply by default:

- GOSI contributions follow the statute rates in `ksa.ts`.
- **Overtime is excluded from the GOSI contributory wage by default.** Whether to include it is an employer choice and defaults to "no". There is no toggle to change this in the current build.
- Overtime follows Article 107 of the Labour Law.

The bank file layout is marked as a draft in the UI until your bank confirms the column layout (see [Roadmap](WORK_LOG.md#roadmap-and-open-items)). The file is generated in the browser from the payroll run and downloaded.

## Language and right-to-left layout

- Each account has its own language (`PUT /api/me/language`, values `en` or `ar` only). One user's change never changes the interface for anyone else.
- The sign-in screen uses the device's last choice (`arcada.language` in local storage) until the account is known.
- When the language is Arabic, the page is set to `dir="rtl"` and `lang="ar"` (`applyDocumentLanguage`). Translations live in `src/lib/i18n.ts`, keyed by the English source string.
- Layouts use logical properties so they mirror correctly. Visual checks run in both languages at 390, 1024 and 1440 px.

## Check-in geofence location

Check-in sites and attendance rules are set in **Settings → Check-in geofence** (Admin only). The sidebar item **Check in / Check out** shows today's punches and reviews; it links to the geofence setup.
