// Appearance: a colour palette (Purple, Blue or Black) in dark or light mode, and list density. Saved on this device.
// The palette sets CSS variables on <html data-palette> (see src/brand.css); components read the tokens, never the palette name.

export type PaletteId = 'purple' | 'blue' | 'black';
export type Density = 'comfortable' | 'compact';
export type Mode = 'dark' | 'light';
export const MODE_LABELS: Record<Mode, string> = { dark: 'Dark', light: 'Light' };
export interface Appearance { palette: PaletteId; density: Density; mode: Mode }

export const DEFAULT_APPEARANCE: Appearance = { palette: 'purple', density: 'comfortable', mode: 'dark' };
export const PALETTE_LABELS: Record<PaletteId, string> = { purple: 'Purple', blue: 'Blue', black: 'Black' };
// Preview colours for the Settings swatches only. The palette itself is defined in src/brand.css; keep these in step with it.
export const PALETTE_PREVIEW: Record<PaletteId, { light: string; dark: string }> = {
  purple: { light: 'oklch(54.1% 0.281 293.009)', dark: 'oklch(70.2% 0.183 293.541)' },
  blue: { light: 'oklch(54.6% 0.245 262.881)', dark: 'oklch(70.7% 0.165 254.624)' },
  black: { light: 'oklch(20.5% 0 0)', dark: 'oklch(92.2% 0 0)' },
};
export const DENSITY_LABELS: Record<Density, string> = { comfortable: 'Comfortable', compact: 'Compact' };

const KEY = 'arcada-appearance-v1';

export function loadAppearance(): Appearance {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (value && typeof value === 'object') {
      // Saved values from the earlier "theme" option (three / brand) map to Purple.
      const palette = value.palette in PALETTE_LABELS ? value.palette : 'purple';
      const density = value.density in DENSITY_LABELS ? value.density : DEFAULT_APPEARANCE.density;
      const mode = value.mode in MODE_LABELS ? value.mode : DEFAULT_APPEARANCE.mode;
      return { palette, density, mode } as Appearance;
    }
  } catch { /* unreadable saved value: use the default */ }
  return DEFAULT_APPEARANCE;
}

export function applyAppearance(a: Appearance) {
  const root = document.documentElement;
  root.dataset.palette = a.palette;
  root.dataset.density = a.density;
  root.classList.toggle('dark', a.mode === 'dark');
}

export function saveAppearance(a: Appearance) {
  localStorage.setItem(KEY, JSON.stringify(a));
  applyAppearance(a);
}

// Series colour by position. Three colours repeat in order, so neighbours always differ.
export const chartColor = (index: number) => `var(--chart-${(index % 3) + 1})`;
