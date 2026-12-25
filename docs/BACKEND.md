# Backend: sign-in and workspace storage

## What it does
- Serves the built app (`dist/`) and a small API, with Node built-ins only (no extra packages).
- Sign-in with email and password. Passwords are stored as salted scrypt hashes, never in plain text.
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
| GET /api/state | signed in | All workspace keys |
| PUT /api/state/:key | Admin, Manager, Finance | Save one key (must match `arcada-…-v1`) |
| GET /api/users | Admin | List users (no password data) |
| POST /api/users | Admin | Add a user with a role and a 12+ character password |

Requests that change data must be JSON, which blocks simple cross-site form posts.

## Security notes
- Sessions last 8 hours and are kept in memory, so restarting the server signs everyone out.
- The content security policy allows inline scripts, because the app's `index.html` includes two inline scripts (see V-07). Remove them and tighten the policy.
- Google Fonts is allowed in the policy. Self-host the fonts if you need a strict policy.

## Limits (not built yet)
- One shared workspace per server. There are no separate companies.
- No password reset, no two-factor sign-in, no email invitations. Admins set passwords.
- No per-page permissions on the server. The role rules above are enforced by the server, but the app still hides pages by role.
- State is saved as one JSON document per key, not in a relational database. Fine for one organisation; move to a database before many users write at once.
- Last write wins. Two people editing the same key at the same time can overwrite each other.
- Payroll runs and bank files are not on the server yet (next phase).
