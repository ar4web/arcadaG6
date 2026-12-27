# Arcada

**HR, attendance, payroll and client-workforce management for Saudi companies.**

Arcada is a Saudi-focused HR, attendance, payroll, and client-workforce system. It runs as one Node.js server that serves a React single-page app, with the data kept in plain JSON files on the server. The interface is available in English and Arabic (right-to-left).

![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-7-646CFF?logo=vite&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-22-339933?logo=nodedotjs&logoColor=white)
![Unit](https://img.shields.io/badge/unit-118%20checks-1f5fa8)
![Operations](https://img.shields.io/badge/operations-121%20checks-1f5fa8)
![RBAC](https://img.shields.io/badge/RBAC-80%20checks-1f5fa8)
![API](https://img.shields.io/badge/API-93%20checks-1f5fa8)

The counts are from the last local run of the test suites. Each badge is a fixed number, not a live CI result. There is no hosted CI pipeline yet.

![HRplus Dashboard](docs/images/dashboard-preview.png)

*The Admin dashboard at 1440 × 900 with demo data.*

Status: working build with sign-in, role-based access, attendance with geofencing, a client (Vendor) portal, payroll and a Saudi TAB bank file, and automated tests. Live integrations (ZATCA e-invoicing, National Address lookup, map tiles) are wired as placeholders until credentials and approvals are in place. See [Roadmap and open items](#roadmap-and-open-items).

## Key capabilities

- **Geofenced attendance.** Check-in sites inside Saudi Arabia, a 150 m default radius, and a 08:00 to 17:00 shift, all editable by Admin. Punches are checked against the site geofence.
- **Client assignment history and reassignment.** Each worker's client and site periods are kept by date. Admin and Manager can preview and apply transfers in one batch. Past timesheets stay with the client that was responsible.
- **Client (Vendor) portal.** Each client company sees only its own workers and days, approves or disputes timesheet days, and raises incident, replacement, and transfer requests.
- **Rate cards and VAT invoicing.** Daily or monthly rate cards per client, overtime multipliers, and tier and assignment overrides. Finance and Admin generate itemised drafts from approved days, with 15% VAT, then issue and mark them paid.
- **Runaway and compliance tracking.** Iqama, passport, work permit, and contract expiry with 30, 60, and 90-day badges. Marking a worker as Runaway / Absconded closes the active client placement, freezes future attendance and payroll, and archives the profile with its history.
- **Saudi TAB WPS payroll.** Payroll runs, payslips, and a bank file in the Saudi TAB layout. GOSI overtime is excluded by default.
- **Persistent sessions and Admin audit log.** Sessions survive restarts and deploys. An append-only audit log records sign-ins, role and reassignment changes, runaway filings, timesheet disputes, and invoice steps, filterable by actor, action, target, and date.
- **Bilingual EN and Arabic RTL.** Each user chooses their own language. Changing it never affects anyone else.

## Roles at a glance

This is a summary. The full table, with what each role cannot see, is in [Roles and portals](#roles-and-portals).

| Area | Admin | Manager | Finance | Viewer | Employee (MySpace) | Vendor (client) |
|---|---|---|---|---|---|---|
| Workspace pages | Full | Staff pages | Finance pages | Read-only | Own record only | Client portal only |
| Attendance sites and rules | Change | — | — | — | Check in and out | Approve or dispute days |
| Reassign and transfer workers | Yes | Yes | — | — | — | Request a transfer |
| Payroll runs and bank file | Yes | — | Yes | — | Own payslip | — |
| Rate cards and invoices | Yes | View only | Yes (draft, issue, paid) | — | — | Own issued and paid invoices |
| Expiry dashboard and runaway filing | Yes | Yes | — | — | — | — |
| Audit log | Yes | — | — | — | — | — |

## Quick start

Requires Node.js 22 and npm.

```bash
git clone https://github.com/ar4web/arcadaG6.git
cd arcadaG6
npm install
cp .env.example .env    # set ARCADA_DEMO_DATA=1, ARCADA_TEST_ACCOUNTS=1, and the admin and test passwords
npm run build
npm start               # http://localhost:3000
```

Sign in as `test.admin@arcada.example`, or any other role listed in [docs/TEST_ACCOUNTS.md](docs/TEST_ACCOUNTS.md). The full environment reference and production checklist are in [Quick start and environment reference](#quick-start-and-environment-reference).

---

## Contents

1. [System overview and architecture](#system-overview-and-architecture)
2. [Roles and portals](#roles-and-portals)
3. [Core modules and workflows](#core-modules-and-workflows)
4. [Quick start and environment reference](#quick-start-and-environment-reference)
5. [Verification and test commands](#verification-and-test-commands)
6. [Roadmap and open items](#roadmap-and-open-items)
7. [Documentation index](#documentation-index)

---

## System overview and architecture

### Stack

| Layer | Technology |
|---|---|
| Front end | React 19, TypeScript, Vite 7, Tailwind CSS v4 (`@tailwindcss/vite`), lucide-react icons |
| Fonts | Fontsource: Inter, Manrope, Noto Sans Arabic (self-hosted) |
| Server | Node.js HTTP server, no framework (`server/index.mjs`), ES modules |
| Storage | JSON files in `ARCADA_DATA_DIR` (no database) |
| Tests | Node scripts in `scripts/`, Playwright for browser checks |

The server also serves the built front end from `dist/`. Run `npm run build` before starting the server; otherwise it answers `503` with "Build the app first".

### Data storage (`ARCADA_DATA_DIR`)

Everything the server keeps lives under `ARCADA_DATA_DIR` (default: `./data` inside the project). Nothing is stored in the browser except the device's sign-in language.

| File | What it holds |
|---|---|
| `state.json` | The shared workspace: people, leave, recruitment, documents, clients, contracts, billing, payroll settings, attendance sites and rules, with a revision counter for conflict detection |
| `users.json` | Accounts: name, email, role, linked employee or client record, password hash (scrypt), optional TOTP secret, language |
| `attendance-log.json` | Raw check-in and check-out punches, including GPS, accuracy, IP and device. Server-only; never sent to the browser |
| `attendance-summary.json` | One summary per employee per day. Kept after raw punches are archived; payroll reads these |
| `archive/attendance-YYYY-MM.json` | Raw punches older than the retention period, moved out by month |
| `client-portal.json` | Client (Vendor) timesheet decisions and incident or replacement requests |
| `sessions.json` | Signed-in sessions. Tokens are stored as SHA-256 hashes, with an 8-hour lifetime. Written atomically, mode `0600`, so restarts and deploys do not sign users out |
| `audit-log.jsonl` | Append-only audit log: sign-ins, user and account changes, reassignments, runaway filings, Vendor decisions, invoice steps. Admin reads it through `/api/audit-log` |

`state.json`, the attendance files and `client-portal.json` are written through a temporary file that is then renamed into place. `users.json` uses the same pattern (temporary file, then rename), so an account file is never left half-written. Sessions are saved in `sessions.json` in the same atomic way, so a restart or deploy does not sign users out.

Workspace data is saved through `PUT /api/state/:key` with a revision check. A save from a browser that is out of date returns `409`, and the app asks the user which version to keep.

**In the browser:** the app keeps a local copy of the workspace in local storage (keys starting with `arcada-`, replaced when the workspace is loaded). The sign-in screen remembers the device's language as `arcada.language`. Sign out on shared devices.

### Security posture

- **Content Security Policy** (`server/config.mjs`, `buildCsp`): `default-src 'self'`, `script-src 'self'`, `style-src 'self'`, `connect-src 'self'`, `font-src 'self' data:`, `img-src 'self' data:`. The map tile host is added to `img-src` only when `MAP_TILE_URL` is a valid `https` URL. No inline scripts or styles.
- **Headers:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: same-origin`. API responses are `Cache-Control: no-store`.
- **Sessions:** cookie `arcada_session` (HttpOnly, SameSite=Strict; `Secure` when `ARCADA_SECURE_COOKIES=1`). Sessions last 8 hours.
- **Sign-in limit:** 10 attempts per IP address per 15 minutes (`429` after that).
- **Passwords:** 12 to 256 characters, stored as scrypt hashes. Optional two-step sign-in with an authenticator app (TOTP).
- **Secrets stay on the server.** `/api/config` returns only feature flags (`publicConfig`), never keys.
- **Behind a proxy:** set `ARCADA_TRUST_PROXY=1` only when a proxy you control sets `X-Forwarded-For`.

### Language and right-to-left layout

- Each account has its own language (`PUT /api/me/language`, values `en` or `ar` only). One user's change never changes the interface for anyone else.
- The sign-in screen uses the device's last choice (`arcada.language` in local storage) until the account is known.
- When the language is Arabic, the page is set to `dir="rtl"` and `lang="ar"` (`applyDocumentLanguage`). Translations live in `src/lib/i18n.ts`, keyed by the English source string.
- Layouts use logical properties so they mirror correctly. Visual checks run in both languages at 390, 1024 and 1440 px.

---

## Roles and portals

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

---

## Core modules and workflows

### Attendance and geofencing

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

### Worker-to-client assignment history

Workers link to a client company through `clientId` and a site through `siteId` on the person record. That field is the **current** assignment. History is kept separately:

- `arcada-client-assignments-v1` stores each period a worker belonged to a client: `{employeeId, clientId, siteId, from, to}`. `from` is inclusive and `to` is exclusive (`null` means still assigned). Dates are Riyadh calendar dates.
- When a people record is saved (`PUT /api/state/arcada-people-v1`), the server compares the old and new client and site. A change closes the previous period on the change date and opens a new one. Nothing is rewritten.
- A worker who already had a client before this history existed is treated as assigned from 1970-01-01. No migration is needed.
- Client timesheets, totals, and decision rights use the date. A client sees and decides only on the days when the worker was assigned to it. An old client keeps its historical days; the new client sees days from the change date onward.

### Client timesheet approval and dispute inbox

Each client sees its workers' attendance per day: first in, last out, minutes worked, late count, and open sessions. The client can:

- **Approve** a day, or
- **Dispute** a day with a reason of at least 5 characters.

Disputes appear in the staff client-portal inbox with the client name, worker, day, and reason. Staff resolve them by writing a resolution; the client sees it on its portal. Incident and replacement requests use the same inbox.

### Client billing, compliance expiries, and runaway archiving

- **Rate cards** per client company: daily or monthly rate, overtime multiplier, and title tiers. An assignment rate on a worker overrides the card. Monthly rates are prorated as monthly ÷ 30 × approved days.
- **Draft invoices** are built from Vendor-approved timesheet days for a month, with overtime entered by hand per worker, a 15% VAT line, and the total. A draft is saved, then issued, then marked paid. Issued invoices are final.
- **Expiry dashboard** (Admin and Manager) for Iqama, passport, work permit, and active client contracts, with Expired, 30, 60, and 90-day badges.
- **Mark as Runaway / Absconded** (Admin and Manager) records the incident date (up to 31 days back), closes the active client placement on that date, blocks future punches and payroll runs that include the worker, sets the status to `Runaway`, and archives the profile. History and audit trails are kept.

The rules, the worked invoice example, and the role matrix are in [docs/OPERATIONS.md](docs/OPERATIONS.md).

### Sessions and the Admin audit log

- Sessions survive restarts and deploys. They are stored atomically under `ARCADA_DATA_DIR`, hashed, and expire after 8 hours.
- The audit log records sign-ins, reassignments, runaway filings, timesheet decisions and resolutions, and invoice steps. It is append-only and visible only to Admin, in Settings > Admin console, with filters for actor, action, target, and date range.

### Payroll, payslips, and the Saudi TAB bank file

Payroll is in the Finance and Admin pages. It runs the statutory calculation for each employee (`src/lib/payroll.ts`, `src/lib/ksa.ts`), then produces:

- **Payslips** (HTML, from `src/lib/payroll.ts`), shown to the employee in MySpace after the run.
- **Bank file** in the Saudi TAB layout (`src/lib/wpsFile.ts`, settings in `src/lib/wpsConfig.ts`): one header and one line per employee, Windows line endings (CRLF), file ends with a line starting with `-`, amounts with a comma decimal mark.

Rules that apply by default:

- GOSI contributions follow the statute rates in `ksa.ts`.
- **Overtime is excluded from the GOSI contributory wage by default.** Whether to include it is an employer choice and defaults to "no". There is no toggle to change this in the current build.
- Overtime follows Article 107 of the Labour Law.

The bank file layout is marked as a draft in the UI until your bank confirms the column layout (see [Roadmap](#roadmap-and-open-items)). The file is generated in the browser from the payroll run and downloaded.

### Placeholder hooks (not live)

| Hook | Current behaviour | To make it live |
|---|---|---|
| **National Address** (`server/addressLookup.mjs`, `GET /api/address/search`, staff only) | `NATIONAL_ADDRESS_API_KEY` unset: manual entry. Set to `mock`: clearly labelled sample results, not real addresses. Any other value: manual entry with a notice that live lookup is not connected | Build the live adapter behind the same interface. No screen changes are needed |
| **Map tiles** (`MAP_TILE_URL`) | Off by default. The map uses the built-in Saudi outline, which needs no external service. `publicConfig.mapTiles` stays `false` until the tile renderer exists | Build the renderer, approve a tile provider, set `MAP_TILE_URL` (https) and `MAP_TILE_ATTRIBUTION` |
| **ZATCA e-invoicing** (`ARCADA_ZATCA_MODE`, `/api/zatca/*`, Admin only) | `off` (default): `503`, "E-invoicing is off". `sandbox` or `production` with no live steps built: `501`, "Live e-invoicing steps are not built yet". `GET /api/zatca/status` reports the mode | Credentials and the Fatoora API documentation, then the live steps |

Integrations are built only when their credentials are supplied. Nothing calls an external service today.

---

## Quick start and environment reference

### Requirements

- Node.js 22 (the start script uses `--env-file-if-exists`, which needs a recent Node 22 release)
- npm

### Development and staging

```bash
npm install
cp .env.example .env        # then fill in ARCADA_ADMIN_EMAIL, ARCADA_ADMIN_PASSWORD, ARCADA_TEST_PASSWORD
npm run build               # the server serves dist/
npm start                   # http://localhost:3000 (PORT and HOST can change this)
```

For front-end work with hot reload, use `npm run dev` (Vite, separate from the Arcada server).

### Environment variables

Values are read from `.env` by `npm start`. Real names are from the code (`process.env` and the `env` argument in `server/`).

| Variable | Default | Development and staging | Production | Purpose |
|---|---|---|---|---|
| `ARCADA_ADMIN_EMAIL` | none | Set | Set | First administrator's email. Used only when the first start finds no users |
| `ARCADA_ADMIN_PASSWORD` | none | Set | Set | First administrator's password (12+ characters) |
| `ARCADA_ADMIN_NAME` | `Administrator` | Optional | Optional | Display name of the first administrator |
| `ARCADA_DATA_DIR` | `./data` | Optional | Set to a path outside the code folder, with backups | Where `state.json`, `users.json` and the attendance and client files are kept |
| `ARCADA_DEMO_DATA` | `1` (on unless set to `0`) | **`1`** | **`0`** | `1` loads sample workspace records when `state.json` does not exist. `0` starts empty |
| `ARCADA_TEST_ACCOUNTS` | off | **`1`** | Leave unset or `0` | Creates or repairs the permanent test accounts on every start. Ignored and refused when `ARCADA_DEMO_DATA=0` |
| `ARCADA_TEST_PASSWORD` | none | Set (12+ characters), never committed | Leave unset | Password for all test accounts |
| `ARCADA_ATTENDANCE_RETENTION_DAYS` | `365` | Optional | Confirm your retention period | Raw punches older than this move to monthly archive files. The default is a placeholder until confirmed |
| `ARCADA_SECURE_COOKIES` | off | Optional (`1` behind HTTPS) | **`1`** behind HTTPS | Adds `Secure` to the session cookie |
| `ARCADA_TRUST_PROXY` | `0` | `0` (or `1` behind your own proxy) | `1` only behind your own proxy | Reads the client address from `X-Forwarded-For` |
| `ARCADA_ZATCA_MODE` | `off` | `off` | `off` until credentials exist | `off`, `sandbox` or `production`. See [placeholder hooks](#placeholder-hooks-not-live) |
| `NATIONAL_ADDRESS_API_KEY` | empty | Empty, or `mock` for testing | Empty until the live adapter exists | Server-side only. Unset means manual entry |
| `MAP_TILE_URL` | empty | Empty | Empty unless a tile provider is approved | https tile template. Adds that host to the content policy. Rendering not built yet |
| `MAP_TILE_ATTRIBUTION` | `Map data © OpenStreetMap contributors` | Optional | Optional | Shown when tiles are enabled |
| `PORT` | `3000` | Optional | Set by your host | HTTP port |
| `HOST` | `0.0.0.0` | Optional | Optional | Bind address |

Scripts also read `ARCADA_TEST_PASSWORD` and the audit variables below. The audit variables are only needed by `npm run audit:visual`.

| Audit variable | Used by |
|---|---|
| `AUDIT_EMAIL`, `AUDIT_PASSWORD` | Staff account for the visual audit (any role that can open every page, for example `test.admin@arcada.example`) |
| `AUDIT_VENDOR_EMAIL`, `AUDIT_VENDOR_PASSWORD` | Client account for the visual audit (`test.vendor@arcada.example`) |
| `LANG_MODE` | `en` or `ar` (default `en`) |
| `BASE` | Server address (default `http://127.0.0.1:4210`) |

### Production checklist

1. `ARCADA_DEMO_DATA=0`. No sample records, and test accounts are refused.
2. `ARCADA_TEST_ACCOUNTS` unset or `0`.
3. `ARCADA_ADMIN_EMAIL` and `ARCADA_ADMIN_PASSWORD` set for the first start. Change the password after sign-in.
4. `ARCADA_DATA_DIR` on storage you back up. Back up `state.json`, `users.json`, `attendance-log.json`, `attendance-summary.json`, `archive/` and `client-portal.json`.
5. `ARCADA_SECURE_COOKIES=1` and HTTPS in front of the server.
6. `ARCADA_TRUST_PROXY=1` only if your own proxy sets `X-Forwarded-For`.
7. `ARCADA_ATTENDANCE_RETENTION_DAYS` confirmed.
8. Leave `ARCADA_ZATCA_MODE=off`, `MAP_TILE_URL` and `NATIONAL_ADDRESS_API_KEY` empty until those integrations are approved.

### Test accounts

Permanent sign-in accounts for testing each role in development and staging. They are created on every start when `ARCADA_TEST_ACCOUNTS=1`, so a workspace reset does not remove them. Details are in [docs/TEST_ACCOUNTS.md](docs/TEST_ACCOUNTS.md).

| Email | Role | Linked to |
|---|---|---|
| `test.admin@arcada.example` | Admin | |
| `test.manager@arcada.example` | Manager | |
| `test.finance@arcada.example` | Finance | |
| `test.viewer@arcada.example` | Viewer | |
| `test.employee@arcada.example` | Employee | employee `EMP-1001` |
| `test.vendor@arcada.example` | Vendor | client company `CLI-1001` (Gulf Logistics Co.) |

The password is the value of `ARCADA_TEST_PASSWORD` in that environment's `.env`. It is never written into the repository. A changed password is kept on later starts. The role and link are reset to the values in the table on every start.

### Demo data

With `ARCADA_DEMO_DATA=1`, the first start loads `server/demo-data.json`, which is generated by `scripts/build-demo-data.mjs` from the seed data. It includes 261 employees, leave, candidates, documents, transfers, two client companies (`CLI-1001` Gulf Logistics Co. with sites in Riyadh and Jeddah; `CLI-1002` Eastern Hospitality Group with a site in Dammam), their contracts and invoices, and the client links on five workers. Demo data is not loaded when `state.json` already exists, so existing data directories do not receive it automatically.

---

## Verification and test commands

Run `npm run build` before the browser and visual checks, because they serve `dist/`.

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

### Running the full set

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

---

## Roadmap and open items

These are known gaps, grouped by what blocks them.

**Waiting for a decision or information from you**

- **WPS bank file: column layout.** The value date uses `YYYY-MM-DD`, the confirmed format (`valueDateFormat` in `src/lib/wpsConfig.ts`). The column order still needs your bank's confirmation, and the UI labels the file as a draft until then. If the bank requires `YYYYMMDD`, it is a one-line change.
- **Working-hour rules (Articles 99 and 100).** Recorded in `docs/SAUDI_RULES.md` as needing Ministry decisions. Not implemented.

**Waiting for credentials or approval**

- **ZATCA e-invoicing.** The mode gate and status are in place. Live steps need Fatoora credentials and the API documentation.
- **National Address lookup.** The adapter interface is in place with manual and mock modes. The live adapter needs `NATIONAL_ADDRESS_API_KEY` and its provider's documentation. No screen changes are needed.
- **Map tiles.** The tile renderer is not built. It waits for an approved tile provider. `MAP_TILE_URL` is accepted and allowed in the content policy, but nothing renders tiles yet.
- **Other integrations** (phase 2 and later) will be built once you supply their credentials.

**Accepted for now**

- On phones, wide tables in the client portal scroll sideways inside their card. This matches the staff tables.
- Existing data directories created before the client portal do not receive the demo client records automatically. Reset the workspace to load them.

---

## Documentation index

| File | Contents |
|---|---|
| [docs/PROJECT_OVERVIEW.md](docs/PROJECT_OVERVIEW.md) | Project overview |
| [docs/BACKEND.md](docs/BACKEND.md) | Server design |
| [docs/TEST_ACCOUNTS.md](docs/TEST_ACCOUNTS.md) | Test accounts, setup, reset and production rules |
| [docs/SAUDI_RULES.md](docs/SAUDI_RULES.md) | Labour law and GOSI rules used in the calculations, and rules not yet implemented |
| [docs/WPS.md](docs/WPS.md) | Bank file (WPS) specification notes |
| [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md) | Integration plan and placeholders |
| [docs/BRAND.md](docs/BRAND.md) | Brand colours, theme-color and favicon |
| [docs/AUDIT.md](docs/AUDIT.md) | Audit findings and their status, round by round |
| [docs/AUDIT_REPORT.md](docs/AUDIT_REPORT.md) | Earlier audit report |
| [docs/SAUDI_SAAS_REPORT.md](docs/SAUDI_SAAS_REPORT.md) | Saudi SaaS market and compliance report |
| [docs/WORK_LOG.md](docs/WORK_LOG.md) | Work log, round by round |
| [docs/images/dashboard-preview.png](docs/images/dashboard-preview.png) | Dashboard screenshot used on this page (regenerate with `scripts/capture-dashboard.mjs`) |
| [docs/OPERATIONS.md](docs/OPERATIONS.md) | Client billing rules, expiry windows, runaway archiving, sessions and the audit log |
| [.env.example](.env.example) | Environment variables with comments |
