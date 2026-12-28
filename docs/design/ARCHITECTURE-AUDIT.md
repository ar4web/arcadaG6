# Architecture audit: server state and write paths

Scope: `server/index.mjs` and the modules it calls. Method: the `system-architecture-design` checklist (principles, external services and scaling), applied as a review of existing code. Read-only. No code was changed.

## Findings

| # | Area | Evidence | Severity | Confidence |
|---|------|----------|----------|------------|
| 1 | Multi-write atomicity | Runaway route (`server/index.mjs` ~241–243): `saveValue(ASSIGNMENTS_KEY…)`, then `saveValue('arcada-people-v1'…)`, then `audit.record`. Each `saveValue` is a separate read-modify-write of the whole state file. A crash between the two writes leaves an assignment closed while the worker still shows as active. | High | High |
| 2 | Multi-write atomicity | Transfer route (~365–369): assignments are saved, then the people sync is saved in a second call. Same risk as #1. | High | High |
| 3 | Data access / scaling | `readState()` (line 83) runs `JSON.parse` on the full `state.json` (about 178 KB). It is called 21 times in `index.mjs`, and `saveValue` also reads the file on every write. There is no in-process cache, so each request pays the full parse cost. Fine at current size; it will not scale. | Medium | High |
| 4 | Error handling | Global handler (722–736) returns "Something went wrong." for every 500 and logs the error. Callers cannot tell a failed write from a failed read, and failures are not translated at the data-access boundary. | Medium | High |
| 5 | External calls | No outbound `fetch` exists. `server/addressLookup.mjs` is a seam with no live adapter, so no timeout or retry policy is needed yet. Add timeouts when a live adapter is added. | Low (future) | Medium |
| 6 | Duplication | `SAUDI_BOUNDS` and `inSaudiArabia` / `eastLimit` appear in both `src/lib/saudiPlaces.ts` (lines 4–19) and `server/attendance.mjs` (lines 30–43). The two copies can drift, and the geofence check is a business rule. | Medium | High |
| 7 | Layering | `server/index.mjs` (about 736 lines, about 39 `/api` routes) mixes HTTP parsing, RBAC, business rules, and persistence. Routes that touch several keys have no shared unit of work. | Medium | High |

## Not confirmed

- Whether `writeState` (tmp file then rename) is safe under concurrent requests. Node is single-threaded, but every `saveValue` is synchronous, so interleaving within one process is unlikely. Two processes writing the same file were not tested.

## Recommended order

1. Fix #1 and #2 first: put the multi-key writes in one `writeState` call, or one unit of work, so each action commits or fails as a whole. Add a test that simulates a failure between writes.
2. Move `readState` behind a small data-access module with a cache keyed on file mtime (#3). Route handlers should not touch the file directly.
3. Keep 500 messages generic for users, but log a request ID and the failing operation (#4).
4. Share the Saudi bounds from one source, for example a generated JSON file consumed by both client and server (#6).
5. Split `index.mjs` by domain (assignments, billing, attendance, auth) once #1 and #2 are covered by tests (#7).

No code changes are included in this audit. The Reports A4 task is paused and is not affected.
