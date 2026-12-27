# Arcada brand

One brand, one source for each part. Change a value in the source listed here and nowhere else.

| Element | Source | Value |
|---|---|---|
| Primary colour | `src/brand.css` `--brand` | `#1d7a56` |
| Hover, strong, tints, focus | `src/brand.css` | see file |
| Logo mark (sidebar, landing, sign-in) | `src/components/UI.tsx` `Logo` | hexagon with cut-out |
| Favicon | `public/favicon.svg` | same mark on `#1d7a56` tile |
| Browser theme colour | `index.html` `theme-color` | `#1d7a56` |
| Wordmark | `App.tsx` brand block | "arcada" with a brand-coloured period |
| Workspace mark | `App.tsx` | initial of the workspace name |
| Document templates | `src/lib/compliancePack.ts` | literal `#1d7a56` (printed documents do not read CSS) |

Rules
- Use `var(--brand*)` in stylesheets. Do not add new green or orange literals.
- The integration cards use a letter in brand colour. They show no third-party logos or colours.
- Keyboard focus uses `--brand-ring`; text selection uses `--brand-select`.
- The product name is "Arcada". The sign-in and landing copy use the same name.
