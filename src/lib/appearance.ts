// Appearance: a colour theme for KPI cards and charts, plus list density. Saved on this device.
// The theme only sets CSS variables (--chart-1..3); components read them with var(--chart-N).

export type ThemeId = 'three' | 'brand';
export type Density = 'comfortable' | 'compact';
export type Mode = 'dark' | 'light';
export const MODE_LABELS: Record<Mode, string> = { dark: 'Dark', light: 'Light' };
export interface Appearance { theme: ThemeId; density: Density; mode: Mode }

export const DEFAULT_APPEARANCE: Appearance = { theme: 'three', density: 'comfortable', mode: 'dark' };
export const THEME_LABELS: Record<ThemeId, string> = { three: 'Three colours', brand: 'Brand purple' };
export const DENSITY_LABELS: Record<Density, string> = { comfortable: 'Comfortable', compact: 'Compact' };

const KEY = 'arcada-appearance-v1';

export function loadAppearance(): Appearance {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (value && value.theme in THEME_LABELS && value.density in DENSITY_LABELS) {
      return { ...DEFAULT_APPEARANCE, ...value, mode: value.mode in MODE_LABELS ? value.mode : DEFAULT_APPEARANCE.mode } as Appearance;
    }
  } catch { /* unreadable saved value: use the default */ }
  return DEFAULT_APPEARANCE;
}

export function applyAppearance(a: Appearance) {
  const root = document.documentElement;
  root.dataset.theme = a.theme;
  root.dataset.density = a.density;
  root.classList.toggle('dark', a.mode === 'dark');
}

export function saveAppearance(a: Appearance) {
  localStorage.setItem(KEY, JSON.stringify(a));
  applyAppearance(a);
}

// Series colour by position. Three colours repeat in order, so neighbours always differ.
export const chartColor = (index: number) => `var(--chart-${(index % 3) + 1})`;
