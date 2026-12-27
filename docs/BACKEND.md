# Backend: sign-in and workspace storage

## What it does
- Serves the built app (`dist/`) and a small API, with Node built-ins only (no extra packages).
- Sign-in with email and password. Passwords are stored as salted scrypt hashes, never in plain text.
- Optional two-step sign-in with an authenticator app (time-based 6-digit codes, RFC 6238). Each code works once.
- Users change their own password. Admins set a new password for an account (there is no email, so there is no emailed reset link). Admins can also turn off two-step sign-in for an account that lost its phone.
- Saves check the revision the browser last saw. If someone else saved a newer version, the browser shows a choice: keep its own changes, or use the latest version. Nothing is overwritten silently.
- The workspace data (every `arcada-…-v1` key) is stored on the server. The browser loads it at sign-in and saves each change back.
- Roles: Admin, Manager, Finance, Viewer (read-only), Employee (self-service) and Vendor (client portal). The full matrix is in [Roles, portals and write rules](#roles-portals-and-write-rules).
- Sign-in attempts are limited to 10 per address per 15 minutes.
- The landing page at `#home` stays public. The app asks for sign-in.

## Run it
```
npm install
npm run build
ARCADA_ADMIN_EMAIL=you@company.example ARCADA_ADMIN_PASSWORD='at-least-12-chars' npm start
```
- The first start creates the admin account from those two variables. Set them once; the server refuses to start with no users and no variables.
- Open http://localhost:3000. Use `PORT` and `HOST` to change the address.
- Put it behind HTTPS (a reverse proxy) and set `ARCADA_SECURE_COOKIES=1` so the session cookie is marked Secure.
- `ARCADA_DATA_DIR` sets where data is kept (default `data/`, git-ignored). Back this folder up. It holds `users.json` (hashed passwords) and `state.json` (the workspace).

## API (all under /api)

| Method and path | Who | Purpose |
|---|---|---|
| GET /api/session | anyone | Current user, or null |
| POST /api/login | anyone (rate limited) | Sign in; sets an HttpOnly session cookie |
| POST /api/logout | signed in | Sign out |
| GET /api/config | anyone | Public feature flags only, never keys (`publicConfig`) |
| GET /api/state | Admin, Manager, Finance, Viewer | Workspace keys, redacted by role: payroll keys only for Admin and Finance; billing keys for Admin, Finance and Manager; Viewers get no salary or bank fields. Employees and Vendors get 403 |
| PUT /api/state/:key | Admin, Manager, Finance (payroll keys: Admin, Finance; rate cards: Admin, Finance; Viewer: 403) | Save one key. Body: `value`, `base` (revision seen), `force`. Returns 409 with the latest value on a conflict. Client billing and assignment history cannot be written here |
| GET /api/me | Employee | Own profile (bank account masked to last 4), own leave, own payslips from approved or paid runs |
| POST /api/me/leave | Employee | Request leave. Checked for dates, working days (Fri and Sat are the weekend), overlaps and balance. Body: `type`, `start`, `end` |
| GET /api/me/attendance | Employee | Own check-in and check-out history |
| POST /api/me/attendance | Employee | Check in or out (geofence, accuracy, one open session at a time) |
| PUT /api/me/language | signed in | Own language, `en` or `ar` only |
| POST /api/account/password | signed in | Change own password (signs out everywhere) |
| POST /api/account/2fa/setup | signed in | Start two-step set-up; returns the key and an otpauth link |
| POST /api/account/2fa/enable | signed in | Turn on two-step sign-in with a code from the app |
| POST /api/account/2fa/disable | signed in | Turn off two-step sign-in (needs own password) |
| GET /api/users | Admin | List users (no password data) |
| POST /api/users | Admin | Add a user with a role and a 12+ character password. The Employee role requires `employeeId` |
| POST /api/users/reset-password | Admin | Set a new password for an account; ends its sessions |
| POST /api/users/two-factor-off | Admin | Turn off two-step sign-in for an account |
| GET /api/attendance/records | Admin, Manager | Raw punch list (`limit` 1 to 100, default 50) |
| PATCH /api/attendance/records/:id | Admin, Manager | Approve or reject a flagged punch (`review`, `note`) |
| GET /api/attendance/summary | Admin, Manager, Finance | Monthly summary (`month`, YYYY-MM) |
| GET /api/address/search | Admin, Manager | Address lookup (`q`). Placeholder, see [INTEGRATIONS.md](INTEGRATIONS.md) |
| GET /api/compliance/expiries | Admin, Manager | Expiry dashboard for Iqama, passport, work permit and contract |
| POST /api/people/:id/runaway | Admin, Manager | Record a runaway / absconded filing |
| GET /api/billing/invoices | Admin, Finance, Manager | Invoices (Manager: view only) |
| POST /api/billing/drafts | Admin, Finance | Generate a draft invoice for a client and period |
| POST /api/billing/invoices/:id/issue | Admin, Finance | Issue a draft |
| POST /api/billing/invoices/:id/paid | Admin, Finance | Mark an issued invoice as paid |
| GET /api/audit-log | Admin | Append-only audit log, with filters |
| GET /api/client-assignments | Admin, Manager | Transfer directory: client companies, sites, and each worker's current client and site |
| GET /api/client-assignments/:employeeId | Admin, Manager | One worker's assignment timeline |
| POST /api/client-assignments/preview | Admin, Manager | Check a transfer and show old and new periods, without saving |
| POST /api/client-assignments/transfer | Admin, Manager | Apply a transfer. A conflicting decision blocks the batch (409) |
| GET /api/client-portal/inbox | Admin, Manager | Client disputes, incident and replacement requests |
| PATCH /api/client-portal/requests/:id | Admin, Manager | Resolve a request (written resolution, at least 3 characters) |
| GET /api/vendor/portal?month=YYYY-MM | Vendor | The portal view for one client and month |
| POST /api/vendor/decisions | Vendor | Approve or dispute one worker's day (`employeeId`, `date`, `decision`, `note`) |
| POST /api/vendor/requests | Vendor | Incident, replacement or transfer request (`kind`, `employeeId`, `details`; a transfer also takes `siteId`) |
| GET /api/zatca/status | Admin | E-invoicing mode. Other `/api/zatca/*` paths are gated the same way, see [INTEGRATIONS.md](INTEGRATIONS.md) |

Sign-in with two-step sign-in on: the first request without a code returns 401 with `needsCode: true`; repeat it with `code`.

Requests that change data must be JSON, which blocks simple cross-site form posts.

## Security notes
- Sessions last 8 hours and are saved in `sessions.json`, so restarting the server or deploying does not sign everyone out.
- The content security policy allows inline scripts because `index.html` contains the preview's element-picker script. It is preview tooling, not app code. Remove it for production and tighten the policy to drop `'unsafe-inline'` for scripts.
- Fonts are self-hosted (npm packages), so the app makes no requests to Google or other font hosts.
- The session recorder and page-view tracker that came with the original upload were removed (they sent page views to an outside service and recorded everything on screen, including employee data).

## Limits (not built yet)
- One shared workspace per server. There are no separate companies.
- No email: no emailed password reset and no email invitations. Admins set passwords.
- No per-page permissions on the server. The role rules above are enforced by the server, but the app still hides pages by role.
- State is saved as one JSON document per key, not in a relational database. Fine for one organisation; move to a database before many users write at once.
- Conflicts are detected per storage key (one saved document per key). Two people changing the same key at the same time get the choice described above, not a silent overwrite. Changes to different keys never conflict.
- Payroll runs are saved in the workspace under payroll keys that only Admin and Finance can change. Bank files are generated in the browser from a run.

## Architecture and stack

### Stack

| Layer | Technology |
|---|---|
| Front end | React 19, TypeScript, Vite 7, Tailwind CSS v4 (`@tailwindcss/vite`), lucide-react icons |
| Fonts | Fontsource: Inter, Manrope, Noto Sans Arabic (self-hosted) |
| Server | Node.js HTTP server, no framework (`server/index.mjs`), ES modules |
| Storage | JSON files in `ARCADA_DATA_DIR` (no database) |
| Tests | Node scripts in `scripts/`, Playwright for browser checks |

The server also serves the built front end from `dist/`. Run `npm run build` before starting the server; otherwise it answers `503` with "Build the app first".

## Roles, portals and write rules

Six roles are defined in `server/auth.mjs` (`ROLES`). Each role sees only the pages and data listed here. The server enforces these limits; the navigation only hides what is not allowed.

| Role | Who | Portal | Can see | Can change | Cannot see or do |
|---|---|---|---|---|---|
| **Admin** | Company administrators | Full workspace | Every staff page, including payroll, finance, compliance, AI settings, the client inbox, and the ZATCA status | Everything, including user accounts, check-in sites and rules, and the client inbox | Nothing is withheld |
| **Manager** | HR and line managers | Staff workspace | Dashboard, employees, leave, attendance, recruitment, analytics, performance, lifecycle, reports, templates, help. Client requests and disputes (read and resolve). Address lookup. Rate cards and invoices (view only). Expiry dashboard | People operations, attendance review, recruitment, leave, client request resolution, runaway filing | Payroll, finance, invoice changes, AI settings, account administration, audit log, the ZATCA status |
| **Finance** | Payroll and finance team | Finance pages | Payroll, expenses, invoicing, help | Payroll runs, payslips, bank file, payroll settings, expenses, rate cards, draft invoices, issue and mark paid | Employee pages, attendance records, client portal |
| **Viewer** | Read-only stakeholders | Staff workspace (read-only) | Dashboard, employees, leave, analytics, help | Nothing. Writes return `403` | Payroll, finance, attendance, recruitment, settings |
| **Employee** | Every employee with a login | **MySpace** (self-service, `src/pages/MySpace.tsx`) | Own profile, own payslips, own leave, own check-in and check-out history | Own check-in and check-out (inside the site geofence), own leave requests, own password, own language | Any other employee, the workspace (`/api/state` returns `403`), attendance rules, payroll runs |
| **Vendor** (client company) | Client company users, and sub-supplier partners | **Client portal** (`src/pages/VendorPortal.tsx`) | Only the workers assigned to their company, their timesheet totals per day, their contracts and quotations, invoices and statements issued to their company | Approve or dispute timesheet days (a dispute needs a reason). Submit incident and replacement requests | Agency payroll costs, bank or IBAN details, GPS, IP, device data, internal review notes, other client companies, workspace settings. The whole workspace (`/api/state`) returns `403` |

### Employee self-service (MySpace)

An Employee account is linked to one employee record (`employeeId`). The MySpace endpoints (`/api/me/*`) return only that record.

### Client portal (Vendor)

A Vendor account is linked to one client company (`clientId`), in the same way an Employee account is linked to a person record. The client portal endpoints are:

- `GET /api/vendor/portal?month=YYYY-MM`: the whole portal view for one client and month
- `POST /api/vendor/decisions`: approve or dispute one worker's day (`{employeeId, date, decision, note}`)
- `POST /api/vendor/requests`: incident, replacement, or transfer request (`{kind, employeeId, details}`; a transfer also takes `siteId`, one of the company's own sites)

The server checks every request: a Vendor can act only on workers assigned to its company on the day in question. Responses are filtered in code; the test suite scans every client response for forbidden fields (bank, salary, GPS, IP, device, review notes, passwords, and similar).

Staff (Admin and Manager) read and resolve client requests in the client-portal inbox:

- `GET /api/client-portal/inbox`

Worker reassignment and transfer (Admin and Manager only; every other role gets 403):

- `GET /api/client-assignments`: the directory for the transfer form (client companies with sites, every worker with today's client and site, and today's date in `Asia/Riyadh`)
- `GET /api/client-assignments/:employeeId`: one worker's timeline, past, current and upcoming, with rate, shift and reason
- `POST /api/client-assignments/preview`: checks a transfer and returns each worker's old and new period without saving
- `POST /api/client-assignments/transfer`: applies it. A worker with an approved or disputed decision for another client on or after the effective date blocks the whole batch (409)

The effective date may be backdated up to 31 days or scheduled up to 365 days ahead. The old period closes the day before the effective date. Timesheets and decisions before that date stay with the client that was responsible. The state response omits the assignment history for every role except Admin and Manager, because it holds billing rates and internal reasons.
- `PATCH /api/client-portal/requests/:id` (a written resolution of at least 3 characters)

### Who can write what

- **Staff write roles** (Admin, Manager, Finance) can change the workspace. Viewer cannot.
- **Payroll data** (`arcada-payroll-runs-v1`, `arcada-payroll-settings-v1`, `arcada-finance-v1`) is writable only by Admin and Finance.
- **Attendance records** are written only by the check-in route, never by hand.
- **Attendance sites and rules** are changed only by Admin.
- **Client assignment history** (`arcada-client-assignments-v1`) is written only by the server, when a worker's client changes. Direct writes return `403`.
- **ZATCA status** is visible only to Admin.
- **Client billing** (`arcada-client-billing-v1`) changes only through the billing routes, by Finance and Admin. It cannot be written through the generic state route, by any role. Manager can view issued invoices; Vendors see issued and paid invoices for their own company only.
- **Runaway filing** is available to Admin and Manager. **Audit log** is readable by Admin only.
