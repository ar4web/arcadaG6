# Backend: sign-in and workspace storage

## What it does
- Serves the built app (`dist/`) and a small API, with Node built-ins only (no extra packages).
- Sign-in with email and password. Passwords are stored as salted scrypt hashes, never in plain text.
- Optional two-step sign-in with an authenticator app (time-based 6-digit codes, RFC 6238). Each code works once.
- Users change their own password. Admins set a new password for an account (there is no email, so there is no emailed reset link). Admins can also turn off two-step sign-in for an account that lost its phone.
- Saves check the revision the browser last saw. If someone else saved a newer version, the browser shows a choice: keep its own changes, or use the latest version. Nothing is overwritten silently.
- The workspace data (every `arcada-…-v1` key) is stored on the server. The browser loads it at sign-in and saves each change back.
- Roles: Admin (manage users, change data), Manager (change data), Finance (change data), Viewer (read-only).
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
| GET /api/state | Admin, Manager, Viewer, Finance | Workspace keys, redacted by role: payroll keys only for Admin and Finance; Viewers get no salary or bank fields. Employees get 403 |
| PUT /api/state/:key | Admin, Manager, Finance (payroll keys: Admin, Finance only) | Save one key. Body: `value`, `base` (revision seen), `force`. Returns 409 with the latest value on a conflict |
| GET /api/users | Admin | List users (no password data) |
| POST /api/users | Admin | Add a user with a role and a 12+ character password. The Employee role requires `employeeId` |
| POST /api/users/reset-password | Admin | Set a new password for an account; ends its sessions |
| POST /api/users/two-factor-off | Admin | Turn off two-step sign-in for an account |
| POST /api/account/password | signed in | Change own password (signs out everywhere) |
| POST /api/account/2fa/setup | signed in | Start two-step set-up; returns the key and an otpauth link |
| POST /api/account/2fa/enable | signed in | Turn on two-step sign-in with a code from the app |
| POST /api/account/2fa/disable | signed in | Turn off two-step sign-in (needs own password) |
| GET /api/me | Employee | Own profile (bank account masked to last 4), own leave, own payslips from approved or paid runs |
| POST /api/me/leave | Employee | Request leave. Checked for dates, working days (Fri and Sat are the weekend), overlaps and balance. Body: `type`, `start`, `end` |

Sign-in with two-step sign-in on: the first request without a code returns 401 with `needsCode: true`; repeat it with `code`.

Requests that change data must be JSON, which blocks simple cross-site form posts.

## Security notes
- Sessions last 8 hours and are kept in memory, so restarting the server signs everyone out.
- The content security policy allows inline scripts because `index.html` contains the preview's element-picker script. It is preview tooling, not app code. Remove it for production and tighten the policy to drop `'unsafe-inline'` for scripts.
- Fonts are self-hosted (npm packages), so the app makes no requests to Google or other font hosts.
- The session recorder and page-view tracker that came with the original upload were removed (they sent page views to an outside service and recorded everything on screen, including employee data).

## Limits (not built yet)
- One shared workspace per server. There are no separate companies.
- No email: no emailed password reset and no email invitations. Admins set passwords.
- No per-page permissions on the server. The role rules above are enforced by the server, but the app still hides pages by role.
- State is saved as one JSON document per key, not in a relational database. Fine for one organisation; move to a database before many users write at once.
- Conflicts are detected per storage key (one saved document per key). Two people changing the same key at the same time get the choice described above, not a silent overwrite. Changes to different keys never conflict.
- Payroll runs and bank files are not on the server yet (next phase).
