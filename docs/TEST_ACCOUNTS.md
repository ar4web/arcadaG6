# Test accounts (development and staging)

Permanent sign-in accounts for testing every role. They are created on every server start when the server is
set up for them, so a workspace reset does not remove them.

## Accounts

| Email | Role | Notes |
|---|---|---|
| test.admin@arcada.example | Admin | Full access |
| test.manager@arcada.example | Manager | Staff pages, attendance review |
| test.finance@arcada.example | Finance | Payroll and finance |
| test.viewer@arcada.example | Viewer | Read-only |
| test.employee@arcada.example | Employee | Self-service; linked to employee record EMP-1001 |
| test.vendor@arcada.example | Vendor | Client company portal; linked to client company CLI-1001 (Gulf Logistics Co.) |

**Password:** the value of `ARCADA_TEST_PASSWORD` in that environment's `.env` (12 characters or more). The password is
not stored in this repository. Ask the project owner for it or set your own.

## How they are set up

Set in the environment (see `.env.example`):

- `ARCADA_DEMO_DATA=1` (development and staging; default). Loads the sample workspace on a fresh data directory.
- `ARCADA_TEST_ACCOUNTS=1` creates or repairs the accounts above on every start.
- `ARCADA_TEST_PASSWORD=...` sets the password used when an account is first created.

Rules:

- A password that was changed on an account is kept on later starts.
- The role and employee link are set back to the values in this document on every start, so test scenarios stay valid.
- Deleting `state.json` (workspace reset) keeps the accounts; `scripts/accounts.mjs` checks this.
- Deleting `users.json` removes every account. The first admin comes back from `ARCADA_ADMIN_EMAIL` and `ARCADA_ADMIN_PASSWORD`, and the test accounts come back on the next start.

**Production:** set `ARCADA_DEMO_DATA=0`. Test accounts are then refused with an error in the log, even if
`ARCADA_TEST_ACCOUNTS=1` is set. Never use these accounts with real company data.

## Vendor role (client companies and sub-supplier partners)

A Vendor account is linked to one client company record (`clientId`), the same way an Employee account is linked to
a person record. It sees only that company:

- **Can view:** its assigned workers and their sites; daily and monthly attendance and timesheet totals for those
  workers; its active contracts and quotations; invoices and billing statements issued to its company.
- **Can do:** approve or dispute those workers' timesheets (a dispute needs a reason); submit incident and replacement
  requests.
- **Cannot see:** agency payroll costs, employee bank or IBAN details, GPS, IP, or device data, internal review notes,
  other client companies, or workspace settings. The whole workspace (`/api/state`) is refused for this role.

Admins create Vendor accounts in Settings and must choose the client company. Staff (Admin and Manager) read client
requests and disputes in the client-portal inbox and resolve requests there.

Run `npm run test:rbac` for the role checks (50 checks).

## Checks

- `npm run test:accounts`: end-to-end (sign-in per role, reset survival, production refusal, flag off).
- `scripts/unit.mjs`: creation, production refusal, missing password, repair of changed accounts.
- `npm run test:rbac`: Vendor scope, staff-only routes, timesheet decisions, requests, and account creation.

## Password and reset behaviour

Permanent sign-in accounts are created on every start when `ARCADA_TEST_ACCOUNTS=1`, so a workspace reset does not remove them.

The password is the value of `ARCADA_TEST_PASSWORD` in that environment's `.env`. It is never written into the repository. A changed password is kept on later starts. The role and link are reset to the values in the table on every start.
