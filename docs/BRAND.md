# Arcada brand

Blue is the primary brand colour. Orange is the accent. Change a value in the source listed here and nowhere else.

## Palette

Three colour palettes, each in dark and light. Users pick one in Settings → Appearance; it is saved on the device and set on `<html data-palette>`.

| Palette | Light brand | Dark brand |
|---|---|---|
| Purple (default) | `oklch(54.1% 0.281 293.009)` | `oklch(70.2% 0.183 293.541)` |
| Blue | `oklch(54.6% 0.245 262.881)` | `oklch(70.7% 0.165 254.624)` |
| Black | `oklch(20.5% 0 0)` | `oklch(92.2% 0 0)` |

Only `--palette-brand` and `--palette-brand-dark` (in `src/brand.css`) differ between palettes. Everything else derives from `--brand`. Checked by `npm run test:palette`: brand and chart colours at least 3:1 and primary button text at least 4.5:1 in all six combinations.


| Token | Value | Use |
|---|---|---|
| `--brand` | `oklch(54.1% 0.281 293.009)` (`#7c3aed`) | Brand colour of the active palette (Purple by default): buttons, links, active states, logo |
| `--brand-hover` | `#194e8a` | Hover on primary |
| `--brand-strong` | `#163f70` | Logo accents, text on blue tints |
| `--accent-orange` | `#f0822a` | Accent: wordmark period, heading dots, pending and attention |
| `--accent-orange-text` | `#9a4a0c` | Text on orange tints |
| `--map-sea`, `--map-land`, `--map-city` | `#eef4fa`, `#dce8f5`, `#8a9bb0` | Site map (Attendance) |

Source: `src/brand.css`, loaded before every other stylesheet.

## Where each element takes its colour

| Element | Source | Value |
|---|---|---|
| Stylesheets | `src/brand.css` tokens | `var(--brand*)`, `var(--accent-orange*)` |
| Site map | `src/brand.css` `--map-*` tokens | read by `src/components/SaudiMap.tsx` |
| Logo mark (sidebar, landing, sign-in) | `src/components/UI.tsx` `Logo` | hexagon with cut-out |
| Favicon | `public/favicon.svg` | violet tile `#7c3aed`, white mark, orange dot `#f0822a` |
| Browser theme colour | `index.html` `<meta name="theme-color">` | `#7c3aed` |
| Printed documents | `src/lib/compliancePack.ts`, `src/lib/templates.ts` | neutral print palette and navy headings `#1d417a`; no brand colour |

## Manual update

`index.html` and `public/favicon.svg` cannot read CSS variables. When the brand changes, update their literal values by hand so they match `--brand` and `--accent-orange`. Then run the visual audit and check the favicon in a browser tab.

## Rules

- Use `var(--brand*)` and `var(--accent-orange*)` in stylesheets. Do not add new literal brand colours.
- Status badges use semantic tones (`green`, `orange`, `red`, `gray`). The `green` tone renders slate-blue, not green.
- The integration cards use a letter in brand colour. They show no third-party logos or colours.
- Keyboard focus uses `--brand-ring`; text selection uses `--brand-select`.
- The product name is "Arcada". The sign-in and landing copy use the same name.
- Chart series colours (`Charts.tsx`, `AdvancedAnalytics.tsx`, the donut on the Dashboard) use a separate data palette of blues and oranges. They are data colours, not brand colours, so they stay as literals. Keep them distinct from the brand tokens when you change them.
- Neutral surfaces use slate tints. Do not add green-tinted surfaces; the brand has no green.
