import { MAP_WIDTH, MAP_HEIGHT, toXY, fromXY, outlinePath, pointInMapBounds } from '../lib/saudiMap';
import { SAUDI_CITIES } from '../lib/saudiPlaces';
import { t } from '../lib/i18n';

type Site = { id: string; name: string; lat: number; lng: number };
type Props = { sites: Site[]; pick: { lat: number; lng: number } | null; onPick: (lat: number, lng: number) => void };

// Click anywhere on the country to place the site. Outline is approximate: zoom in on a street map to confirm.
export default function SaudiMap({ sites, pick, onPick }: Props) {
  function handleClick(e: React.MouseEvent<SVGSVGElement>) {
    const svg = e.currentTarget;
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * MAP_WIDTH;
    const y = ((e.clientY - rect.top) / rect.height) * MAP_HEIGHT;
    const { lat, lng } = fromXY(x, y);
    if (pointInMapBounds(lat, lng)) onPick(lat, lng);
  }
  const pickXY = pick ? toXY(pick.lat, pick.lng) : null;
  return (
    <figure style={{ margin: 0 }}>
      <svg
        viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
        role="img"
        aria-label={t('Map of Saudi Arabia. Click to place the site.')}
        onClick={handleClick}
        style={{ width: '100%', maxWidth: '100%', height: 'auto', cursor: 'crosshair', background: 'var(--map-sea)', borderRadius: 12, border: '1px solid var(--border)' }}
      >
        <path d={outlinePath()} style={{ fill: 'var(--map-land)', stroke: 'var(--brand)' }} strokeWidth={1.5} />
        {SAUDI_CITIES.map(c => {
          const { x, y } = toXY(c.lat, c.lng);
          return <circle key={c.name} cx={x} cy={y} r={2.5} style={{ fill: 'var(--map-city)' }}><title>{c.name}</title></circle>;
        })}
        {sites.map(s => {
          const { x, y } = toXY(s.lat, s.lng);
          return (
            <g key={s.id}>
              <circle cx={x} cy={y} r={6} style={{ fill: 'var(--brand)', stroke: '#fff' }} strokeWidth={2}><title>{s.name}</title></circle>
            </g>
          );
        })}
        {pickXY && <circle cx={pickXY.x} cy={pickXY.y} r={8} style={{ fill: 'var(--accent-orange)', stroke: '#fff' }} strokeWidth={2.5} />}
      </svg>
      <figcaption className="form-note" style={{ marginTop: 6 }}>
        {t('Click the map to place the site. Blue dots are saved sites; orange is the new site. The outline is approximate, so check the exact spot against a street map.')}
      </figcaption>
    </figure>
  );
}
