import { useState } from 'react';
import { CardHeader } from './UI';
import { DENSITY_LABELS, MODE_LABELS, THEME_LABELS, loadAppearance, saveAppearance, type Density, type Mode, type ThemeId } from '../lib/appearance';
import { t as tr } from '../lib/i18n';

// Settings control: pick the chart and KPI colour theme and the list density. Applies at once and is saved on this device.
export function AppearanceControls({ notify }: { notify: (s: string) => void }) {
  const [appearance, setAppearance] = useState(loadAppearance);

  function choose(next: typeof appearance) {
    setAppearance(next);
    saveAppearance(next);
    notify(tr('Appearance saved.'));
  }

  return <section className="card settings-card appearance-card">
    <CardHeader title={tr('Appearance')} subtitle={tr('Colour mode, colours for KPI cards and charts, and how tightly cards are spaced. Saved on this device.')} />
    <div className="appearance-group" role="group" aria-label={tr('Colour mode')}>
      <span className="appearance-label">{tr('Colour mode')}</span>
      {(Object.keys(MODE_LABELS) as Mode[]).map(id => (
        <button key={id} type="button" className={`appearance-option ${appearance.mode === id ? 'selected' : ''}`} aria-pressed={appearance.mode === id} onClick={() => choose({ ...appearance, mode: id })}>
          {tr(MODE_LABELS[id])}
        </button>
      ))}
    </div>
    <div className="appearance-group" role="group" aria-label={tr('Chart colours')}>
      <span className="appearance-label">{tr('Chart colours')}</span>
      {(Object.keys(THEME_LABELS) as ThemeId[]).map(id => (
        <button key={id} type="button" className={`appearance-option ${appearance.theme === id ? 'selected' : ''}`} aria-pressed={appearance.theme === id} onClick={() => choose({ ...appearance, theme: id })}>
          <span className="appearance-swatches" aria-hidden="true">
            {id === 'three'
              ? <><i style={{ background: 'var(--chart-1)' }} /><i style={{ background: 'var(--chart-2)' }} /><i style={{ background: 'var(--chart-3)' }} /></>
              : <><i style={{ background: '#a78bfa' }} /><i style={{ background: '#c4b5fd' }} /><i style={{ background: '#9ca3af' }} /></>}
          </span>
          {tr(THEME_LABELS[id])}
        </button>
      ))}
    </div>
    <div className="appearance-group" role="group" aria-label={tr('Spacing')}>
      <span className="appearance-label">{tr('Spacing')}</span>
      {(Object.keys(DENSITY_LABELS) as Density[]).map(id => (
        <button key={id} type="button" className={`appearance-option ${appearance.density === id ? 'selected' : ''}`} aria-pressed={appearance.density === id} onClick={() => choose({ ...appearance, density: id })}>
          {tr(DENSITY_LABELS[id])}
        </button>
      ))}
    </div>
  </section>;
}
