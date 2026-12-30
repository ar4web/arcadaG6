import { useState } from 'react';
import { CardHeader } from './UI';
import { DENSITY_LABELS, MODE_LABELS, PALETTE_LABELS, PALETTE_PREVIEW, loadAppearance, saveAppearance, type Density, type Mode, type PaletteId } from '../lib/appearance';
import { t as tr } from '../lib/i18n';

// Settings control: pick the colour palette, colour mode and list density. Applies at once and is saved on this device.
export function AppearanceControls({ notify }: { notify: (s: string) => void }) {
  const [appearance, setAppearance] = useState(loadAppearance);

  function choose(next: typeof appearance) {
    setAppearance(next);
    saveAppearance(next);
    notify(tr('Appearance saved.'));
  }

  return <section className="card settings-card appearance-card">
    <CardHeader title={tr('Appearance')} subtitle={tr('Colour mode, colour palette and spacing for the whole app. Saved on this device.')} />
    <div className="appearance-group" role="group" aria-label={tr('Colour mode')}>
      <span className="appearance-label">{tr('Colour mode')}</span>
      {(Object.keys(MODE_LABELS) as Mode[]).map(id => (
        <button key={id} type="button" className={`appearance-option ${appearance.mode === id ? 'selected' : ''}`} aria-pressed={appearance.mode === id} onClick={() => choose({ ...appearance, mode: id })}>
          {tr(MODE_LABELS[id])}
        </button>
      ))}
    </div>
    <div className="appearance-group" role="group" aria-label={tr('Colour palette')}>
      <span className="appearance-label">{tr('Colour palette')}</span>
      {(Object.keys(PALETTE_LABELS) as PaletteId[]).map(id => (
        <button key={id} type="button" className={`appearance-option ${appearance.palette === id ? 'selected' : ''}`} aria-pressed={appearance.palette === id} onClick={() => choose({ ...appearance, palette: id })}>
          <span className="appearance-swatches" aria-hidden="true">
            <i style={{ background: PALETTE_PREVIEW[id].light }} />
            <i style={{ background: PALETTE_PREVIEW[id].dark }} />
          </span>
          {tr(PALETTE_LABELS[id])}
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
