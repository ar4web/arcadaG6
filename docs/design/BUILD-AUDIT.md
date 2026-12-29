# Build and test audit

Commit audited: `4ec7029` on `arena/3f5a772e-arcadag6`. Environment: sandbox without a browser.

## Results

| Check | Result |
|---|---|
| `npm run build` | Pass. Warning: JS bundle 720 kB (218 kB gzip) is over the 500 kB advisory limit. |
| `npx eslint .` | Pass, 0 problems |
| `npx tsc -b` | Pass |
| `npm audit --omit=dev` | 0 vulnerabilities |
| `test:unit` | 120 of 120 |
| `test:api` | 93 of 93 |
| `test:rbac` | 80 of 80 |
| `test:operations` | 121 of 121 |
| `test:accounts` | 13 of 13 |
| `test:payroll` | Not run: needs a browser (not installed in this sandbox) |
| `test:employee` | Not run: needs a browser |
| `test:language` | Not run: needs a browser |
| `test:modules` | Not run: needs `ARCADA_TEST_PASSWORD` |
| `audit:visual` | Not run: needs a browser and vendor account credentials |

## Open findings

1. Browser checks have not run since the layout, Settings, launcher, sign-in and theme changes. These need a machine with Chromium installed.
2. Bundle size: one 720 kB chunk. Split the heavier pages (Reports, Analytics, Templates) with dynamic imports.
3. `readState()` still parses the full state file on each call (see `ARCHITECTURE-AUDIT.md`, finding 3).
4. Error responses still hide 500 details, and the Saudi geofence bounds are still duplicated in client and server code (findings 4 and 6).
5. UI consistency work is not started. See `docs/DESIGN_PLAN.md`, steps 1 to 8.

## Fixed since the earlier architecture audit

- Runaway filing and batch transfer now save in one write (`server/state-batch.mjs`), with unit checks.
