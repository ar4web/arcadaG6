---
date: 2026-12-28
mode: repo
status: draft
decided: null
---

# Architecture audit: Arcada workspace

Repository mode, survey only. The audit compares the implemented app with the documents in `docs/`. No ADRs exist. No code was changed.

Observed commit: `700fa594e4cf1988625209487db97639dfb6d039`, uncommitted changes in scope: none.

## Findings

| # | Severity (confidence) | Category | Finding | Remedy |
|---|---|---|---|---|
| 1 | medium (medium) | data-ownership | Workspace state lives in browser storage and on the server. The server's authority and its conflict rule are not written down. | Document as an ADR; add a test for the 409 path. |
| 2 | medium (high) | coupling | server/index.mjs is 736 lines and routes every API call; role guards sit in one place. | Extract per-module routers, each keeping its own guards. |
| 3 | low (low) | obsolescence | vercel.json only rewrites to index.html, while the API needs a data directory. | Remove it or document it as static-only. |
| 4 | low (high) | obsolescence | docs/PROJECT_OVERVIEW.md says there is no server login or shared data. | Correct lines 18, 34 and 47. |

Severity comes from consequence and exposure only (see `AUDIT.md`). No finding violates a named invariant, so none is blocking or high.

## Not established

Categories not examined in this pass, the lookup that was not run, the unreadable Vercel settings, and the lenses that were not independent are listed in `design.json` under `debt.unverified`.

## Notes

Generated files tracked in `artifacts/` and `inputs/` are repository hygiene, not architecture, and are not recorded as debt.
